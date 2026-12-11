/* Clarity 5.2: automatic image enhancement pipeline.
   Classical, measured image analysis drives WebGL2 filters; no network, no generative content.
   analyze()  -> blockiness (8x8 grid), noise sigma (Immerkaer), banding, line-art/photo, text bubbles, tone, colour
   plan()     -> per-image strengths and the upscaler choice (Adaptive Super Resolution)
   pre()      -> before upscaling: JPEG deblocking + deringing (Decompression), edge-preserving denoise, debanding
   post()     -> after upscaling: line recovery, text recovery, colour regions, local tone mapping (HDR/shadows),
                 Custom LUT Studio adjustments and .cube LUT, final dither
   Every stage is a no-op when WebGL2 is unavailable; the caller keeps the unfiltered pixels. */
/* 5.7.1: a second injection (background self-repair) keeps the running instance and its GPU context. */
var ClarityEnhance52 = globalThis.ClarityEnhance52 || (() => {
  'use strict';
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const cache = new Map();
  const stats = { gpu: '대기', last: '', error: '' };

  /* ---------------- analysis ---------------- */
  function readRegion(src, x, y, w, h, dw = w, dh = h) {
    const c = document.createElement('canvas');
    c.width = dw; c.height = dh;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, x, y, w, h, 0, 0, dw, dh);
    const d = g.getImageData(0, 0, dw, dh).data;
    c.width = c.height = 1;
    return d;
  }
  function lumaArray(d) {
    const a = new Float32Array(d.length / 4);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) a[j] = luma(d[i], d[i + 1], d[i + 2]) / 255;
    return a;
  }
  function median(arr) {
    if (!arr.length) return 0;
    const s = Float32Array.from(arr).sort();
    return s[s.length >> 1];
  }
  // Native-resolution windows: the JPEG grid and noise only exist at 1:1.
  function nativeMetrics(src, W, H) {
    const S = Math.min(192, W, H), n = Math.max(1, Math.min(4, Math.floor(H / S)));
    let colAt = new Float64Array(8), colN = new Float64Array(8), rowAt = new Float64Array(8), rowN = new Float64Array(8);
    const lap = [], zero = [0], small = [0], flatN = [0];
    let edge = 0, flat = 0, total = 0;
    for (let k = 0; k < n; k++) {
      const x = Math.max(0, Math.floor((W - S) / 2)), y = Math.floor((k + 0.5) * H / n - S / 2);
      const yy = clamp(y, 0, H - S);
      const d = readRegion(src, x, yy, S, S), L = lumaArray(d);
      for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
        const p = j * S + i, c = L[p];
        const gx = L[p + 1] - L[p - 1], gy = L[p + S] - L[p - S], g = Math.abs(gx) + Math.abs(gy);
        total++;
        if (g > 0.15) edge++;
        if (g < 0.012) flat++;
        // Grid phase statistics, using the absolute pixel coordinate in the source.
        const ax = (x + i) & 7, ay = (yy + j) & 7;
        colAt[ax] += Math.abs(c - L[p - 1]); colN[ax]++;
        rowAt[ay] += Math.abs(c - L[p - S]); rowN[ay]++;
        // Immerkaer Laplacian on low-gradient pixels only (texture would inflate it).
        if (g < 0.06) {
          const v = 4 * c - 2 * (L[p - 1] + L[p + 1] + L[p - S] + L[p + S]) + (L[p - S - 1] + L[p - S + 1] + L[p + S - 1] + L[p + S + 1]);
          lap.push(Math.abs(v));
        }
        // Banding: long runs of identical 8-bit values with 1-3 level steps in smooth areas.
        if (g < 0.03) {
          flatN[0]++;
          const q = Math.abs(d[p * 4] - d[(p - 1) * 4]) + Math.abs(d[p * 4 + 1] - d[(p - 1) * 4 + 1]) + Math.abs(d[p * 4 + 2] - d[(p - 1) * 4 + 2]);
          if (q === 0) zero[0]++; else if (q <= 4) small[0]++;
        }
      }
    }
    const phase = (at, nn) => {
      const v = Array.from(at, (s, i) => s / Math.max(1, nn[i]));
      let best = 0;
      for (let i = 1; i < 8; i++) if (v[i] > v[best]) best = i;
      const others = v.filter((_, i) => i !== best), mean = others.reduce((a, b) => a + b, 0) / others.length;
      return { phase: best, ratio: mean > 1e-6 ? v[best] / mean : 1 };
    };
    const cx = phase(colAt, colN), cy = phase(rowAt, rowN);
    // Mean absolute Laplacian on low-gradient pixels (Immerkaer); a median is 0 on quantised flat JPEG areas.
    const sigma = lap.length ? Math.sqrt(Math.PI / 2) * lap.reduce((a, b) => a + b, 0) / lap.length / 6 : 0;
    const fN = Math.max(1, flatN[0]);
    return {
      blockRatio: Math.min(cx.ratio, cy.ratio), phaseX: cx.phase, phaseY: cy.phase,
      sigma, edgeShare: edge / Math.max(1, total), flatShare: flat / Math.max(1, total),
      bandZero: zero[0] / fN, bandSmall: small[0] / fN, bandArea: fN / Math.max(1, total)
    };
  }
  // Whole-image downsample: tone, colour regions and speech bubbles.
  function globalMetrics(src, W, H) {
    const dw = Math.min(160, W), dh = Math.max(8, Math.min(1600, Math.round(H * dw / W)));
    const d = readRegion(src, 0, 0, W, H, dw, dh), hist = new Uint32Array(64);
    let n = 0, sat = 0, dark = 0, bright = 0, skin = 0, sky = 0, bubble = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = luma(r, g, b);
      n++; hist[Math.min(63, Math.floor(l * 64))]++;
      const s = mx > 0 ? (mx - mn) / mx : 0;
      sat += s;
      if (l < 0.2) dark++;
      if (l > 0.85) bright++;
      if (r > g && g > b && s > 0.12 && s < 0.6 && mx > 0.35 && (r - b) < 0.45) skin++;
      if (b > r && b >= g * 0.95 && s > 0.18 && mx > 0.45) sky++;
      if (l > 0.9 && s < 0.08) bubble++;
    }
    const q = p => { let c = 0; for (let i = 0; i < 64; i++) { c += hist[i]; if (c >= n * p) return (i + 0.5) / 64; } return 1; };
    return { p02: q(0.02), p50: q(0.5), p98: q(0.98), satMean: sat / n, darkShare: dark / n, brightShare: bright / n, skinShare: skin / n, skyShare: sky / n, bubbleShare: bubble / n };
  }
  function analyze(src, key) {
    if (key && cache.has(key)) return cache.get(key);
    const W = src.width || src.naturalWidth, H = src.height || src.naturalHeight;
    if (!W || !H || W < 32 || H < 32) return null;
    const m = { W, H, ...nativeMetrics(src, W, H), ...globalMetrics(src, W, H) };
    if (key) {
      cache.set(key, m);
      while (cache.size > 64) cache.delete(cache.keys().next().value);
    }
    return m;
  }

  /* ---------------- plan (Adaptive Super Resolution and stage strengths) ---------------- */
  const page = [];
  function plan(m, opts = {}) {
    if (!m) return null;
    const deblock = clamp((m.blockRatio - 1.04) / 0.3);
    const noise = clamp((m.sigma - 0.0035) / 0.018);
    const banding = clamp((m.bandZero - 0.45) / 0.3) * clamp(m.bandSmall * 12) * clamp(m.bandArea * 4);
    const lineArt = m.flatShare > 0.38 && m.edgeShare < 0.3;
    const photo = m.flatShare < 0.18 && m.edgeShare > 0.18;
    const text = clamp(m.bubbleShare * 6) * (lineArt ? 1 : 0.6);
    // Tone: page-smoothed so consecutive images of one scene get the same treatment.
    const toneNow = { range: m.p98 - m.p02, dark: m.darkShare, bright: m.brightShare, sat: m.satMean, mid: m.p50 };
    page.push(toneNow); if (page.length > 12) page.shift();
    const avg = k => page.reduce((s, x) => s + x[k], 0) / page.length;
    const mix = k => toneNow[k] * 0.3 + avg(k) * 0.7;
    const range = mix('range'), dark = mix('dark'), bright = mix('bright'), satM = mix('sat');
    const hdr = clamp((0.82 - range) / 0.4) * 0.6 + clamp((bright - 0.35) / 0.4) * 0.25;
    const shadow = clamp((dark - 0.18) / 0.35) * 0.8;
    const vibrance = clamp((0.42 - satM) / 0.35) * 0.45;
    const scale = opts.scale || 2;
    const sr = photo ? 'livecnn' : 'anime4k-restore';
    return {
      sr, lineArt, photo,
      deblock, phaseX: m.phaseX, phaseY: m.phaseY,
      denoise: Math.max(noise, deblock * 0.5),
      dering: clamp(deblock * 0.9 + noise * 0.4),
      sigR: clamp(0.02 + m.sigma * 2.6 + deblock * 0.03, 0.02, 0.09),
      deband: banding,
      line: (lineArt ? 0.75 : photo ? 0.2 : 0.5) * clamp(0.6 + (scale - 1) * 0.25, 0.6, 1),
      text, hdr: clamp(hdr), shadow, vibrance,
      skyBoost: clamp(m.skyShare * 3) * 0.18,
      skinProtect: clamp(m.skinShare * 6),
      label: [(deblock > 0.1 || noise > 0.3) && '압축 복원', (noise > 0.1) && '노이즈 제거', banding > 0.1 && '디밴딩', '선화 복원', text > 0.1 && '글자 복원', (hdr > 0.08 || shadow > 0.08) && '톤 매핑', '색감 영역 보정', photo ? '사진형 SR' : '선화형 SR'].filter(Boolean).join(' · ')
    };
  }

  /* ---------------- WebGL2 runtime ---------------- */
  let gl = null, glc = null, vao = null, failed = false;
  const progs = {};
  const VS = '#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}';
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler3D;uniform sampler2D src;uniform ivec2 size;out vec4 frag;\n' +
    'vec3 at(ivec2 p){return texelFetch(src,clamp(p,ivec2(0),size-1),0).rgb;}\nfloat luma(vec3 c){return dot(c,vec3(.299,.587,.114));}\n' +
    'float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}\n';
  const FS = {
    copy: 'void main(){frag=vec4(at(ivec2(gl_FragCoord.xy)),1.);}',
    // 9-tap Catmull-Rom resampling from the source texture (LINEAR) to the target size: the instant display tier.
    upcr: 'uniform vec2 srcSize,outSize;void main(){vec2 uv=gl_FragCoord.xy/outSize;vec2 pos=uv*srcSize;vec2 tc=floor(pos-.5)+.5;vec2 f=pos-tc;' +
      'vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);vec2 w12=w1+w2,o12=w2/w12;' +
      'vec2 t0=(tc-1.)/srcSize,t3=(tc+2.)/srcSize,t12=(tc+o12)/srcSize;vec3 c=texture(src,vec2(t0.x,t0.y)).rgb*w0.x*w0.y+texture(src,vec2(t12.x,t0.y)).rgb*w12.x*w0.y+texture(src,vec2(t3.x,t0.y)).rgb*w3.x*w0.y' +
      '+texture(src,vec2(t0.x,t12.y)).rgb*w0.x*w12.y+texture(src,vec2(t12.x,t12.y)).rgb*w12.x*w12.y+texture(src,vec2(t3.x,t12.y)).rgb*w3.x*w12.y' +
      '+texture(src,vec2(t0.x,t3.y)).rgb*w0.x*w3.y+texture(src,vec2(t12.x,t3.y)).rgb*w12.x*w3.y+texture(src,vec2(t3.x,t3.y)).rgb*w3.x*w3.y;frag=vec4(clamp(c,0.,1.),1.);}',
    // Present: flip rows for the default framebuffer and add a +-0.5 LSB triangular dither against 8-bit banding.
    present: 'uniform float dither;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(ivec2(p.x,size.y-1-p.y));float n=(hash(vec2(p))+hash(vec2(p)+71.3)-1.)*dither/255.;frag=vec4(clamp(c+n,0.,1.),1.);}',
    // JPEG deblocking across 8x8 boundaries: only small steps with low activity on both sides are treated as artefacts.
    deblock: 'uniform int dir;uniform ivec2 ph;uniform float s,thr;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);ivec2 e=dir==0?ivec2(1,0):ivec2(0,1);int coord=dir==0?p.x:p.y;int o=dir==0?ph.x:ph.y;int m=((coord-o)%8+8)%8;' +
      'if(m!=6&&m!=7&&m!=0&&m!=1){frag=vec4(c,1.);return;}ivec2 b=m>=6?p+e*(8-m):p-e*m;vec3 q0=at(b),q1=at(b+e),p0=at(b-e),p1=at(b-2*e);float D=abs(luma(q0)-luma(p0));float act=abs(luma(p1)-luma(p0))+abs(luma(q1)-luma(q0));' +
      'if(D>thr||act>thr*1.3||D<.6/255.){frag=vec4(c,1.);return;}float t=m==6?0.:(m==7?1./3.:(m==0?2./3.:1.));vec3 lin=mix(p1,q1,t);float w=s*(1.-D/thr)*((m==6||m==1)?.5:1.);frag=vec4(mix(c,lin,w),1.);}',
    // Deringing (mosquito noise): near a strong edge, average only neighbours on the same side of the edge (range gate tau).
    dering: 'uniform float tau,amt;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);float lc=luma(c),mn=1.,mx=0.;vec3 s=vec3(0.);float n=0.;' +
      'for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){vec3 q=at(p+ivec2(i,j));float lq=luma(q);mn=min(mn,lq);mx=max(mx,lq);if(abs(lq-lc)<tau){float w=1./(1.+float(i*i+j*j)*.15);s+=q*w;n+=w;}}' +
      'float edge=smoothstep(.18,.4,mx-mn);if(n<=0.||edge<=0.){frag=vec4(c,1.);return;}frag=vec4(mix(c,s/n,amt*edge),1.);}',
    // Edge-preserving bilateral: removes mosquito noise and grain, keeps line art (large range differences).
    denoise: 'uniform float sigR,amt;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);vec3 acc=vec3(0.);float ws=0.;float lc=luma(c),var=0.,mu=0.;' +
      'for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec3 q=at(p+ivec2(i,j));float d=distance(q,c);float w=exp(-float(i*i+j*j)/4.5-d*d/(2.*sigR*sigR));acc+=q*w;ws+=w;float lq=luma(q);mu+=lq;var+=lq*lq;}' +
      'mu/=25.;var=max(var/25.-mu*mu,0.);float texture_=smoothstep(sigR*sigR*2.,sigR*sigR*9.,var);vec3 f=acc/ws;frag=vec4(mix(c,f,amt*(1.-.55*texture_)),1.);}',
    // Debanding: replace a pixel by a rotated-ring average only when every ring sample is within the quantisation threshold.
    deband: 'uniform float thr,amt,radius;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);float a=hash(vec2(p))*6.2831853;float r=radius*(.5+.5*hash(vec2(p)+17.));vec3 s=c;' +
      'for(int k=0;k<4;k++){float ang=a+float(k)*1.5707963;vec3 q=at(p+ivec2(round(vec2(cos(ang),sin(ang))*r)));if(any(greaterThan(abs(q-c),vec3(thr)))){frag=vec4(c,1.);return;}s+=q;}frag=vec4(mix(c,s/5.,amt),1.);}',
    // Line recovery: anti-alias along the edge tangent (structure from Sobel), clamped unsharp across, thin dark strokes kept dense.
    line: 'uniform float amt,kick,darken;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);float l[9];vec3 mn=vec3(1.),mx=vec3(0.),bl=vec3(0.);int k=0;' +
      'for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 q=at(p+ivec2(i,j));l[k]=luma(q);mn=min(mn,q);mx=max(mx,q);bl+=q;k++;}bl/=9.;' +
      'float gx=(l[2]+2.*l[5]+l[8])-(l[0]+2.*l[3]+l[6]);float gy=(l[6]+2.*l[7]+l[8])-(l[0]+2.*l[1]+l[2]);float g=length(vec2(gx,gy));if(g<.06||amt<=0.){frag=vec4(c,1.);return;}' +
      'vec2 t=normalize(vec2(-gy,gx));vec2 px=1./vec2(size);vec2 uv=(vec2(p)+.5)*px;vec3 along=(2.*c+texture(src,uv+t*px).rgb+texture(src,uv-t*px).rgb+.5*(texture(src,uv+2.*t*px).rgb+texture(src,uv-2.*t*px).rgb))/5.;' +
      'float coh=smoothstep(.06,.45,g);vec3 o=mix(c,along,amt*.75*coh);o=o+(o-bl)*amt*kick*coh;float lo=luma(o),mid=(luma(mn)+luma(mx))*.5,span=luma(mx)-luma(mn);' +
      'if(lo<mid&&span>.22)o*=1.-amt*darken*clamp((mid-lo)/span,0.,1.);frag=vec4(clamp(o,mn,mx),1.);}',
    // Text recovery: inside bright, low-saturation bubble neighbourhoods with dark strokes, sharpen the glyph contour by a local S-curve.
    text: 'uniform float amt;uniform int R;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);if(amt<=0.){frag=vec4(c,1.);return;}float mn=1.,mx=0.,mu=0.,ch=0.;' +
      'for(int j=-3;j<=3;j++)for(int i=-3;i<=3;i++){vec3 q=at(p+ivec2(i,j)*R);float lq=luma(q);mn=min(mn,lq);mx=max(mx,lq);mu+=lq;ch+=max(q.r,max(q.g,q.b))-min(q.r,min(q.g,q.b));}mu/=49.;ch/=49.;' +
      'float bubble=smoothstep(.62,.8,mu)*smoothstep(.84,.93,mx)*(1.-smoothstep(.45,.6,mn))*(1.-smoothstep(.1,.2,ch));if(bubble<=0.){frag=vec4(c,1.);return;}' +
      'float l=luma(c);float lo=mn+(mx-mn)*.18,hi=mx-(mx-mn)*.18;float l2=mn+(mx-mn)*smoothstep(lo,hi,l);frag=vec4(clamp(c+(l2-l)*amt*bubble,0.,1.),1.);}',
    // Box-downsample luma by 8 for the tone-mapping base layer.
    down: 'uniform ivec2 big;uniform sampler2D full;void main(){ivec2 p=ivec2(gl_FragCoord.xy)*8;float s=0.;for(int j=0;j<8;j++)for(int i=0;i<8;i++)s+=luma(texelFetch(full,clamp(p+ivec2(i,j),ivec2(0),big-1),0).rgb);frag=vec4(vec3(s/64.),1.);}',
    blur: 'uniform ivec2 dirv;void main(){ivec2 p=ivec2(gl_FragCoord.xy);float w[5]=float[5](.227,.194,.121,.054,.016);float s=at(p).r*w[0];for(int i=1;i<5;i++){s+=at(p+dirv*i).r*w[i]+at(p-dirv*i).r*w[i];}frag=vec4(vec3(s),1.);}',
    // Tone and colour: local tone mapping on a blurred base (HDR + shadow recovery, black point kept), colour regions, user studio, .cube LUT.
    tone: 'uniform sampler2D base;uniform sampler3D lut;uniform float hdr,shadow,vib,skyB,skinP,lutAmt,lutN,lutProt,localBase;uniform vec4 u1;uniform vec4 u2;uniform vec3 hsl[6];' +
      'vec3 rgb2hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);float e=1e-10;return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x);}' +
      'vec3 hsv2rgb(vec3 c){vec4 K=vec4(1.,2./3.,1./3.,3.);vec3 p=abs(fract(c.xxx+K.xyz)*6.-K.www);return c.z*mix(K.xxx,clamp(p-K.xxx,0.,1.),c.y);}' +
      'float band(float h,float a,float b){float lo=smoothstep(a-.03,a+.02,h),hi=1.-smoothstep(b-.02,b+.03,h);return lo*hi;}' +
      'float tcurve(float x){float lift=shadow*.4*x*pow(1.-clamp(x/.5,0.,1.),2.);float y=x+lift;float k=max(y-.68,0.)/.32;return y-hdr*.09*k*k;}' +
      'void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=at(p);vec2 uv=(vec2(p)+.5)/vec2(size);float L=luma(c);float B=localBase>.5?texture(base,uv).r:L;' +
      'float D=L-B;float L2=tcurve(B)+D*(1.+hdr*.35+shadow*.15*(1.-smoothstep(.0,.4,B)));L2=mix(L,L2,smoothstep(.015,.05,L));c*=clamp((L2+.002)/(L+.002),.5,2.);c=clamp(c,0.,1.);' +
      'vec3 h=rgb2hsv(c);float skin=(band(h.x,0.,.11)+band(h.x,.95,1.05))*smoothstep(.1,.2,h.y)*(1.-smoothstep(.55,.72,h.y))*smoothstep(.3,.45,h.z);' +
      'float sky=band(h.x,.5,.68)*smoothstep(.15,.3,h.y)*smoothstep(.45,.6,h.z);float leaf=band(h.x,.2,.45)*smoothstep(.15,.3,h.y);' +
      'float sg=1.+vib*(1.-h.y)*(1.-skin*(.5+.5*skinP))+skyB*sky+skyB*.5*leaf;sg*=1.-shadow*.15*(1.-smoothstep(.04,.14,h.z));float l0=luma(c);c=clamp(mix(vec3(l0),c,sg),0.,1.);' +
      // Custom LUT Studio: u1 = exposure(EV), contrast, saturation, temperature; u2 = shadows, mids, highlights, enabled
      'if(u2.w>.5){c*=exp2(u1.x);c=(c-.5)*u1.y+.5;float lx=luma(c);c=mix(vec3(lx),c,u1.z);c.r*=1.+u1.w*.08;c.b*=1.-u1.w*.08;c=clamp(c,0.,1.);' +
      'float ly=luma(c);float ws=1.-smoothstep(0.,.45,ly),wm=1.-abs(ly-.5)*2.,wh=smoothstep(.55,1.,ly);float ly2=clamp(ly+u2.x*.2*ws+u2.y*.2*max(wm,0.)+u2.z*.2*wh,0.,1.);c*=clamp((ly2+.002)/(ly+.002),.4,2.5);c=clamp(c,0.,1.);' +
      'vec3 hv=rgb2hsv(c);float cen[6]=float[6](0.,.083,.167,.333,.6,.78);vec3 acc=vec3(0.);float wsum=0.;for(int i=0;i<6;i++){float d=abs(hv.x-cen[i]);d=min(d,1.-d);float w=max(0.,1.-d/.11)*smoothstep(.04,.15,hv.y);acc+=hsl[i]*w;wsum+=w;}' +
      'if(wsum>0.){vec3 a=acc/max(wsum,1.);hv.x=fract(hv.x+a.x/360.);hv.y=clamp(hv.y*(1.+a.y),0.,1.);hv.z=clamp(hv.z*(1.+a.z*.5),0.,1.);c=hsv2rgb(hv);}}' +
      'if(lutAmt>0.){vec3 l=texture(lut,c*(lutN-1.)/lutN+.5/lutN).rgb;float a=lutAmt;if(lutProt>.5){float ch=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)),lm=luma(c);a*=.25+.75*max(smoothstep(0.,1.,ch/.12),smoothstep(0.,1.,min(lm,1.-lm)/.1));}c=mix(c,l,a);}frag=vec4(clamp(c,0.,1.),1.);}'
  };
  /* 5.7.0: the last pass of a chain renders straight to the default framebuffer with the row flip and dither that the separate
     'present' pass used to add, saving one full-resolution pass per chain. Same arithmetic: logical pixel = flipped fragment row,
     dither hashed on the output fragment, as before. */
  function finalSource(name) {
    return 'uniform float ditherOut_;ivec2 fc_(){ivec2 p=ivec2(gl_FragCoord.xy);return ivec2(p.x,size.y-1-p.y);}\n' +
      FS[name].split('ivec2(gl_FragCoord.xy)').join('fc_()').replace('void main(){', 'void main0_(){') +
      'void main(){main0_();ivec2 q=ivec2(gl_FragCoord.xy);float n=(hash(vec2(q))+hash(vec2(q)+71.3)-1.)*ditherOut_/255.;frag=vec4(clamp(frag.rgb+n,0.,1.),1.);}';
  }
  function compile(name) {
    if (progs[name]) return progs[name];
    const fin = name.endsWith('#final'), base = fin ? name.slice(0, -6) : name;
    const mk = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(name + ' shader: ' + gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, HEAD + (fin ? finalSource(base) : FS[base])));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ' link: ' + gl.getProgramInfoLog(p));
    const loc = {};
    progs[name] = { p, u: n => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
    return progs[name];
  }
  /* 5.7.0: hand the finished frame to a display canvas. With an OffscreenCanvas context the drawing buffer is transferred
     (no pixel copy) into a 'bitmaprenderer' canvas; otherwise it is copied with drawImage as before. */
  function present(W, H) {
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    if (typeof glc.transferToImageBitmap === 'function') {
      const bmp = glc.transferToImageBitmap();
      /* 5.26.1: copied into a plain 2D canvas instead of handed to a 'bitmaprenderer' canvas: its pixels can then be checked
         (a blank black or white result is never shown, see flat526 in engine-400.js) and WebKit has no second way to show it. */
      out.getContext('2d').drawImage(bmp, 0, 0); bmp.close(); stats.present = 'bitmap copy'; return out;
    }
    out.getContext('2d').drawImage(glc, 0, 0); stats.present = 'copy';
    return out;
  }
  function context() {
    if (failed) return null;
    if (gl && !gl.isContextLost()) return gl;
    for (const k in progs) delete progs[k];
    const attrs = { premultipliedAlpha: false, preserveDrawingBuffer: false, antialias: false, depth: false, stencil: false, alpha: false };
    gl = null;
    try { if (typeof OffscreenCanvas === 'function') { glc = new OffscreenCanvas(1, 1); gl = glc.getContext('webgl2', attrs); } } catch { gl = null; }
    if (!gl) { glc = document.createElement('canvas'); gl = glc.getContext('webgl2', attrs); }
    if (!gl) { failed = true; stats.gpu = 'WebGL2 없음 · 향상 생략'; return null; }
    glc.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; stats.gpu = 'GPU context lost'; });
    vao = gl.createVertexArray();
    stats.gpu = 'WebGL2';
    return gl;
  }
  function tex(w, h, source, linear = false) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    const f = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return t;
  }
  function target(w, h, linear) { const t = tex(w, h, null, linear), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, fb, w, h }; }
  function run(name, input, out, w, h, set, final = false) {
    const pr = compile(final ? name + '#final' : name);
    gl.useProgram(pr.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.fb : null);
    gl.viewport(0, 0, out ? out.w : w, out ? out.h : h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, input);
    gl.uniform1i(pr.u('src'), 0);
    gl.uniform2i(pr.u('size'), w, h);
    if (set) set(pr);
    if (final) gl.uniform1f(pr.u('ditherOut_'), 1);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // Runs a chain of passes on a canvas and writes the result back into the same canvas.
  function chain(canvas, passes) {
    const W = canvas.width, H = canvas.height;
    if (!passes.length) return false;
    if (!context()) return false;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (W > max || H > max || W * H > 16e6) { stats.last = '크기 제한 · 향상 생략'; return false; }
    const made = [];
    try {
      glc.width = W; glc.height = H;
      let cur = tex(W, H, canvas, true); made.push({ t: cur });
      passes.forEach((ps, i) => {
        if (ps.prep) ps.prep(cur, made);
        if (i === passes.length - 1) { run(ps.name, cur, null, W, H, ps.set, true); return; }
        const o = target(W, H, true); made.push(o);
        run(ps.name, cur, o, W, H, ps.set);
        cur = o.t;
      });
      const g = canvas.getContext('2d');
      g.globalCompositeOperation = 'copy';
      g.drawImage(glc, 0, 0);
      g.globalCompositeOperation = 'source-over';
      const err = gl.getError();
      if (err && err !== gl.CONTEXT_LOST_WEBGL) throw Error('GL error ' + err);
      return true;
    } catch (e) {
      stats.error = String(e.message || e).slice(0, 160);
      return false;
    } finally {
      for (const m of made) { if (m.fb) gl.deleteFramebuffer(m.fb); if (m.t) gl.deleteTexture(m.t); }
      for (const x of chain.extra || []) gl.deleteTexture(x);
      chain.extra = [];
      if (glc) { glc.width = glc.height = 1; }
    }
  }

  /* ---------------- stages ---------------- */
  function pre(canvas, p) {
    if (!p) return false;
    const passes = [];
    if (p.deblock > 0.08) {
      const thr = 0.035 + p.deblock * 0.05;
      for (const dir of [0, 1]) passes.push({ name: 'deblock', set: pr => { gl.uniform1i(pr.u('dir'), dir); gl.uniform2i(pr.u('ph'), p.phaseX, p.phaseY); gl.uniform1f(pr.u('s'), 0.5 + p.deblock * 0.5); gl.uniform1f(pr.u('thr'), thr); } });
    }
    if (p.dering > 0.06) passes.push({ name: 'dering', set: pr => { gl.uniform1f(pr.u('tau'), 0.1 + p.dering * 0.06); gl.uniform1f(pr.u('amt'), clamp(0.55 + p.dering * 0.45)); } });
    if (p.denoise > 0.06) passes.push({ name: 'denoise', set: pr => { gl.uniform1f(pr.u('sigR'), p.sigR); gl.uniform1f(pr.u('amt'), clamp(0.35 + p.denoise * 0.6)); } });
    if (p.deband > 0.08) for (const radius of [8, 16]) passes.push({ name: 'deband', set: pr => { gl.uniform1f(pr.u('thr'), (2.5 + p.deband * 3) / 255); gl.uniform1f(pr.u('amt'), clamp(0.6 + p.deband * 0.4)); gl.uniform1f(pr.u('radius'), radius); } });
    const ok = passes.length ? chain(canvas, passes) : false;
    stats.last = p.label;
    return ok;
  }
  let lutTex = null, lutKey = '';
  function post(canvas, p, studio, scale = 2, opt = {}) {
    if (!p && !studio?.enabled && !opt.bake) return false;
    p = p || { line: 0, text: 0, hdr: 0, shadow: 0, vibrance: 0, skyBoost: 0, skinProtect: 0 };
    if (!context()) return false;
    const W = canvas.width, H = canvas.height, passes = [];
    /* 5.32.0: how hard edges are pushed (kick) and lines darkened (darken) comes from 설정 > 선명도; 5.31.0 used 1.1 and .12 */
    if (p.line > 0.05) passes.push({ name: 'line', set: pr => { gl.uniform1f(pr.u('amt'), p.line); gl.uniform1f(pr.u('kick'), opt.kick ?? 1.1); gl.uniform1f(pr.u('darken'), opt.darken ?? 0.12); } });
    if (p.text > 0.05) passes.push({ name: 'text', set: pr => { gl.uniform1f(pr.u('amt'), clamp(p.text)); gl.uniform1i(pr.u('R'), Math.max(1, Math.round(scale))); } });
    const st = studio && studio.enabled ? studio : null;
    const cube = st && st.cube && st.cube.n >= 2 && st.cube.data ? st.cube : (opt.bake && opt.bake.n >= 2 && opt.bake.bytes ? opt.bake : null);
    const local = !opt.strip;
    /* 5.7.0: the base layer only enters through the HDR and shadow terms (with both at zero the tone curve returns the pixel's
       own luma exactly), so it is built only when one of them is active, and the tone pass is skipped when nothing in it acts. */
    const needBase = local && (p.hdr > 0.005 || p.shadow > 0.005);
    const toneIdle = !cube && !st && p.hdr <= 0.005 && p.shadow <= 0.005 && p.vibrance <= 0.005 && p.skyBoost <= 0.003;
    if (!toneIdle) passes.push({
      name: 'tone',
      prep: (cur, made) => {
        post.base = null;
        if (needBase) {
        // Base layer: 1/8 luma, separable blur.
        const bw = Math.max(1, Math.ceil(W / 8)), bh = Math.max(1, Math.ceil(H / 8));
        const a = target(bw, bh, true), b = target(bw, bh, true); made.push(a, b);
        const pd = compile('down'); gl.useProgram(pd.p); gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); gl.viewport(0, 0, bw, bh);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cur); gl.uniform1i(pd.u('full'), 1); gl.uniform2i(pd.u('big'), W, H);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cur); gl.uniform1i(pd.u('src'), 0); gl.uniform2i(pd.u('size'), W, H);
        gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
        run('blur', a.t, b, bw, bh, pr => gl.uniform2i(pr.u('dirv'), 1, 0));
        run('blur', b.t, a, bw, bh, pr => gl.uniform2i(pr.u('dirv'), 0, 1));
        post.base = a.t;
        }
        if (cube) {
          let hsh = 2166136261; if (!cube.key) for (let i = 0; i < cube.data.length; i += 7) hsh = Math.imul(hsh ^ cube.data.charCodeAt(i), 16777619);
          const key = cube.n + '|' + (cube.key || (cube.data.length + '|' + (hsh >>> 0)));
          if (!lutTex || lutKey !== key) {
            if (lutTex) gl.deleteTexture(lutTex);
            const raw = cube.bytes || Uint8Array.from(atob(cube.data), ch => ch.charCodeAt(0));
            lutTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, lutTex);
            gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
            gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, cube.n, cube.n, cube.n, 0, gl.RGB, gl.UNSIGNED_BYTE, raw);
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
            lutKey = key;
          }
        }
      },
      set: pr => {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, post.base); gl.uniform1i(pr.u('base'), 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, cube ? lutTex : null); gl.uniform1i(pr.u('lut'), 2);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1f(pr.u('hdr'), p.hdr); gl.uniform1f(pr.u('shadow'), p.shadow); gl.uniform1f(pr.u('vib'), p.vibrance);
        gl.uniform1f(pr.u('skyB'), p.skyBoost); gl.uniform1f(pr.u('skinP'), p.skinProtect);
        gl.uniform1f(pr.u('lutAmt'), cube ? (cube.bytes ? clamp(cube.amount) : clamp((st.cubeAmount ?? 100) / 100)) : 0); gl.uniform1f(pr.u('lutN'), cube ? cube.n : 2); gl.uniform1f(pr.u('lutProt'), cube && cube.bytes ? 1 : 0); gl.uniform1f(pr.u('localBase'), needBase ? 1 : 0);
        const v = k => Number.isFinite(+st?.[k]) ? +st[k] : 0;
        gl.uniform4f(pr.u('u1'), v('exposure') / 100, 1 + v('contrast') / 100, 1 + v('saturation') / 100, v('temperature') / 100);
        gl.uniform4f(pr.u('u2'), v('shadows') / 100, v('mids') / 100, v('highlights') / 100, st ? 1 : 0);
        const h = Array.isArray(st?.hsl) ? st.hsl : [];
        const flat = new Float32Array(18);
        for (let i = 0; i < 6; i++) { const b = h[i] || [0, 0, 0]; flat[i * 3] = +b[0] || 0; flat[i * 3 + 1] = (+b[1] || 0) / 100; flat[i * 3 + 2] = (+b[2] || 0) / 100; }
        gl.uniform3fv(pr.u('hsl'), flat);
      }
    });
    return chain(canvas, passes);
  }

  /* ---------------- instant tier ---------------- */
  // One GPU chain from the original to display resolution: Catmull-Rom -> line recovery -> tone/LUT -> present.
  // Returns a new 2D canvas, or null without WebGL2. Typically tens of milliseconds, so it can run while scrolling.
  function fastUpscale(source, W, H, opt = {}) {
    if (!context()) return null;
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (!sw || !sh || W > max || H > max || sw > max || sh > max || W * H > 12e6) return null;
    const made = [];
    try {
      glc.width = W; glc.height = H;
      const srcT = tex(sw, sh, source, true); made.push({ t: srcT });
      const a = target(W, H, true); made.push(a);
      const pu = compile('upcr'); gl.useProgram(pu.p); gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb); gl.viewport(0, 0, W, H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcT); gl.uniform1i(pu.u('src'), 0); gl.uniform2i(pu.u('size'), sw, sh);
      gl.uniform2f(pu.u('srcSize'), sw, sh); gl.uniform2f(pu.u('outSize'), W, H); gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      let cur = a.t;
      const cube = opt.bake && opt.bake.bytes ? opt.bake : null;
      const lineSet = pr => gl.uniform1f(pr.u('amt'), opt.line ?? 0.7);
      if (!cube) run('line', cur, null, W, H, lineSet, true);
      else { const b = target(W, H, true); made.push(b); run('line', cur, b, W, H, lineSet); cur = b.t; }
      if (cube) {
        const key = cube.n + '|' + (cube.key || '');
        if (!lutTex || lutKey !== key) {
          if (lutTex) gl.deleteTexture(lutTex);
          lutTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, lutTex);
          gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE);
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, cube.n, cube.n, cube.n, 0, gl.RGB, gl.UNSIGNED_BYTE, cube.bytes); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
          lutKey = key;
        }
        run('tone', cur, null, W, H, pr => {
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, cur); gl.uniform1i(pr.u('base'), 1);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, lutTex); gl.uniform1i(pr.u('lut'), 2); gl.activeTexture(gl.TEXTURE0);
          for (const k of ['hdr', 'shadow', 'vib', 'skyB', 'skinP']) gl.uniform1f(pr.u(k), 0);
          gl.uniform1f(pr.u('lutAmt'), clamp(cube.amount)); gl.uniform1f(pr.u('lutN'), cube.n); gl.uniform1f(pr.u('lutProt'), 1); gl.uniform1f(pr.u('localBase'), 0);
          gl.uniform4f(pr.u('u1'), 0, 1, 1, 0); gl.uniform4f(pr.u('u2'), 0, 0, 0, 0); gl.uniform3fv(pr.u('hsl'), new Float32Array(18));
        }, true);
      }
      return present(W, H);
    } catch (e) {
      stats.error = String(e.message || e).slice(0, 160);
      return null;
    } finally {
      for (const m of made) { if (m.fb) gl.deleteFramebuffer(m.fb); if (m.t) gl.deleteTexture(m.t); }
      if (glc) glc.width = glc.height = 1;
    }
  }

  /* ---------------- .cube parsing (Custom LUT Studio) ---------------- */
  function parseCube(text) {
    let n = 0; const vals = [];
    let dmin = [0, 0, 0], dmax = [1, 1, 1];
    for (const raw of String(text).split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line[0] === '#') continue;
      const parts = line.split(/\s+/);
      const key = parts[0].toUpperCase();
      if (key === 'LUT_3D_SIZE') { n = parseInt(parts[1], 10); continue; }
      if (key === 'LUT_1D_SIZE') throw Error('1D LUT은 지원하지 않습니다');
      if (key === 'DOMAIN_MIN') { dmin = parts.slice(1, 4).map(Number); continue; }
      if (key === 'DOMAIN_MAX') { dmax = parts.slice(1, 4).map(Number); continue; }
      if (/^[A-Z_]+$/.test(key)) continue;
      const v = parts.slice(0, 3).map(Number);
      if (v.length === 3 && v.every(Number.isFinite)) vals.push(v);
    }
    if (!(n >= 2 && n <= 65)) throw Error('LUT_3D_SIZE 오류');
    if (vals.length !== n * n * n) throw Error('LUT 데이터 개수 불일치 (' + vals.length + ' / ' + n * n * n + ')');
    // .cube order: red fastest, then green, then blue; matches a TEXTURE_3D upload with x=r, y=g, z=b.
    const out = new Uint8Array(n * n * n * 3);
    for (let i = 0; i < vals.length; i++) for (let k = 0; k < 3; k++) {
      const t = (vals[i][k] - dmin[k]) / Math.max(1e-6, dmax[k] - dmin[k]);
      out[i * 3 + k] = Math.round(clamp(t) * 255);
    }
    let s = '';
    for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode(...out.subarray(i, i + 8192));
    return { n, data: btoa(s) };
  }

  return { analyze, plan, pre, post, fastUpscale, parseCube, stats, _cache: cache };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ClarityEnhance52;
