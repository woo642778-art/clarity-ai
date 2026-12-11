/* Clarity 5.21.0: read-aloud player for novel chapters.
   Uses the device's own speech engine (Web Speech API): no account, no key, works offline. On iPhone the downloadable Korean
   "고품질/향상된" voices are neural voices and sound natural; the player picks the best Korean voice the device has.
   The chapter text comes from the quiet view's novel detection (ClarityNovel521.box). It is split into paragraphs and sentences;
   each sentence is spoken on its own (long utterances get cut off on iOS), with pauses after sentences and longer ones after
   paragraphs, dialogue in a slightly different pitch, the spoken sentence highlighted and kept in view. Speed, pitch, dialogue
   pitch, pause length and voice can be changed; the position is remembered per page; at the end of a chapter the next one can
   start by itself (iOS may ask for one tap); the screen can be kept on; a sleep timer stops it. */
(()=>{'use strict';if(window!==top||!/^https?:$/.test(location.protocol))return;
 const api=globalThis.browser||globalThis.chrome,R=globalThis.ClarityReader41,synth=globalThis.speechSynthesis;if(!R||!api?.storage?.local||!synth||!globalThis.SpeechSynthesisUtterance)return;
 const SKEY='clarityTts521',PKEY='clarityTtsPos521',NEXT='clarity521.next';
 let prefs={voice:'',rate:1,pitch:1,dlg:.12,pause:350,auto:true,wake:true,sleep:0};
 let segs=[],idx=0,playing=false,tok=0,host=null,root=null,voices=[],wakeLock=null,sleepAt=0,box=null,raf=0,startedAt=0,lastSave=0;
 const $=s=>root?.querySelector(s);const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

 /* ---------------- text: paragraphs and sentences, with ranges for highlighting ---------------- */
 const SKIPTAG=/^(?:SCRIPT|STYLE|NOSCRIPT|BUTTON|SELECT|OPTION|TEXTAREA|INPUT|SVG|IFRAME|CANVAS|VIDEO|AUDIO|IMG|NAV|HEADER|FOOTER|ASIDE|FORM)$/;
 const SKIPSEL='[data-cq-host],[id*="comment" i],[class*="comment" i],[class*="cmt" i],[class*="reply" i],[id*="bo_vc" i],.toon-nav,nav,[class*="navi" i],[class*="-nav" i],[class*="nav-" i],[class*="_nav" i]';
 const BLOCK=/^(?:P|DIV|LI|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE|TD|PRE|DD|DT|FIGCAPTION|MAIN|TR|UL|OL)$/;
 const parentOf=n=>n.parentNode&&n.parentNode.nodeType===11?n.parentNode.host:n.parentNode;
 function blockOf(n){for(let e=parentOf(n);e;e=parentOf(e)){if(e.nodeType===1&&BLOCK.test(e.tagName))return e;}return null;}
 function collect(el){const items=[];const visit=n=>{if(n.nodeType===3){if(/\S/.test(n.nodeValue||''))items.push({node:n,block:blockOf(n)});return;}
   if(n.nodeType===1){if(SKIPTAG.test(n.tagName)||n.matches?.(SKIPSEL))return;if(n.tagName==='BR'){items.push({br:true,block:blockOf(n)});return;}
    let cs=null;try{cs=getComputedStyle(n);}catch{}if(cs&&(cs.display==='none'||cs.visibility==='hidden'))return;
    // text the page draws as generated content (::before / ::after) cannot be highlighted, but can be read
    for(const ps of ['::before','::after']){try{const c=getComputedStyle(n,ps).content;if(c&&c!=='none'&&c!=='normal'&&/^["'].*["']$/.test(c)&&c.length>3)items.push({text:c.slice(1,-1),block:BLOCK.test(n.tagName)?n:blockOf(n),el:n});}catch{}}
    if(n.shadowRoot){for(const c of n.shadowRoot.childNodes)visit(c);return;}}
   if(n.nodeType===1||n.nodeType===11)for(const c of n.childNodes)visit(c);};
  visit(el);
  const paras=[];let cur=null;for(const it of items){if(it.br){if(cur&&cur.text.trim())paras.push(cur);cur=null;continue;}
   if(!cur||cur.block!==it.block){if(cur&&cur.text.trim())paras.push(cur);cur={block:it.block,text:'',parts:[]};}
   const t=it.node?it.node.nodeValue:it.text;cur.parts.push({node:it.node||null,el:it.el||null,start:cur.text.length,len:t.length});cur.text+=t;}
  if(cur&&cur.text.trim())paras.push(cur);return paras;}
 // Sentence ends: . ! ? … 。 followed by closing quotes or brackets and a space or the end. Long sentences break at a comma.
 function sentences(text){const out=[];const re=/[^.!?…。！？]+(?:[.!?…。！？]+["'”’」』)\]]*)?/g;let m;
  while((m=re.exec(text))){let s=m[0],st=m.index;if(!s.trim())continue;
   while(s.length>170){const cut=Math.max(s.lastIndexOf(', ',150),s.lastIndexOf('，',150),s.lastIndexOf(' ',150));if(cut<40)break;out.push({start:st,end:st+cut+1});st+=cut+1;s=s.slice(cut+1);}
   out.push({start:st,end:st+s.length});}
  return out.filter(x=>/[가-힣A-Za-z0-9]/.test(text.slice(x.start,x.end)));}
 function rangeFor(p,start,end){const r=document.createRange?.();if(!r)return null;let sN=null,sO=0,eN=null,eO=0;
  for(const part of p.parts){if(!part.node)continue;const a=part.start,b=part.start+part.len;if(!sN&&start<b){sN=part.node;sO=Math.max(0,start-a);}if(end<=b){eN=part.node;eO=Math.max(0,end-a);break;}eN=part.node;eO=part.len;}
  if(!sN||!eN)return null;try{r.setStart(sN,Math.min(sO,sN.nodeValue.length));r.setEnd(eN,Math.min(eO,eN.nodeValue.length));return r;}catch{return null;}}
 const DIALOG=/^\s*["“'‘「『(（]/;
 /* 5.23.0: text the page holds but does not expose (a declarative shadow DOM template, server-written text hidden from
    scripts) can still be in the page's own HTML. The chapter page is fetched again from the same site (same address, the
    reader's own cookies) and the largest block of Korean text found there is read, without highlighting. */
 let fetched=null;
 async function fromHtml(){if(fetched)return fetched;try{const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),8000);const r=await fetch(location.href,{credentials:'include',signal:ctl.signal});clearTimeout(t);if(!r.ok)return null;
   const doc=new DOMParser().parseFromString(await r.text(),'text/html');const roots=[doc.body,...[...doc.querySelectorAll('template')].map(x=>x.content)].filter(Boolean);
   // Score each block by the Korean text in its own paragraphs (text nodes and leaf blocks right under it), so the paragraph container wins over the page wrapper.
   const KO=t=>((t||'').match(/[가-힣]/g)||[]).length,SKIP='script,style,noscript,nav,header,footer,[id*="comment" i],[class*="comment" i]';
   const own=e=>{let k=0,n=0;for(const c of e.childNodes){if(c.nodeType===3)k+=KO(c.nodeValue);else if(c.nodeType===1&&!/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(c.tagName)&&!c.querySelector('div,p,section,article,table,ul,ol,li')){const x=KO(c.textContent);k+=x;if(x)n++;}}return n>=3||k>=800?k:0;};
   let best=null,bs=0;for(const rt of roots){for(const e of [rt,...rt.querySelectorAll('div,article,section,main,td,pre,p,span,font')]){if(e.closest&&e.closest(SKIP))continue;const k=own(e);if(k>bs){bs=k;best=e;}}}
   if(!best||bs<800)return null;const paras=[];const walk=n=>{for(const c of n.childNodes){if(c.nodeType===3){const t=c.nodeValue.replace(/\s+/g,' ').trim();if(t)paras.push(t);}else if(c.nodeType===1&&!/^(SCRIPT|STYLE|NOSCRIPT)$/.test(c.tagName)){if(c.tagName==='BR')continue;if(/^(P|DIV|LI|H\d|BLOCKQUOTE)$/.test(c.tagName)&&c.children.length===0){const t=(c.textContent||'').replace(/\s+/g,' ').trim();if(t)paras.push(t);}else walk(c);}}};walk(best);
   fetched=paras.length?paras:null;return fetched;}catch{return null;}}
 function buildFrom(paras){segs=[];paras.forEach((t,pi)=>{const ss=sentences(t);ss.forEach((s,si)=>{const text=t.slice(s.start,s.end).replace(/\s+/g,' ').trim();if(text)segs.push({text,dialog:DIALOG.test(text)||DIALOG.test(t),para:pi,paraEnd:si===ss.length-1,range:null,block:null});});});return segs.length>0;}
 function build(){box=globalThis.ClarityNovel521?.box?.()||null;if(!box)return false;const paras=collect(box);segs=[];
  paras.forEach((p,pi)=>{const ss=sentences(p.text);ss.forEach((s,si)=>{const text=p.text.slice(s.start,s.end).replace(/\s+/g,' ').trim();if(!text)return;
   segs.push({text,dialog:DIALOG.test(text)||DIALOG.test(p.text),para:pi,paraEnd:si===ss.length-1,range:rangeFor(p,s.start,s.end),block:p.block});});});
  return segs.length>0;}
 // What the voice should say: ellipses as pauses, endless ㅋㅋㅋ shortened, decorative symbols dropped.
 const say=t=>t.replace(/[…⋯]{1,}|\.{3,}/g,', ').replace(/([ㅋㅎㅠㅜ])\1{3,}/g,'$1$1$1').replace(/[＊*◆◇■□●○★☆♡♥※]+/g,' ').replace(/[\-=~─━]{3,}/g,' ').replace(/\s+/g,' ').trim()||t;

 /* ---------------- voices ---------------- */
 const quality=v=>/premium|고품질/i.test(v.name)?3:/enhanced|향상|neural|natural|siri/i.test(v.name)?2:v.localService===false?1.5:1;
 const qLabel=v=>quality(v)>=3?'고품질':quality(v)>=2?'향상된':v.localService===false?'온라인':'기본';
 function loadVoices(){voices=(synth.getVoices()||[]).filter(v=>/^ko/i.test(v.lang||'')).sort((a,b)=>quality(b)-quality(a)||a.name.localeCompare(b.name));if(root)fillVoices();}
 const voice=()=>voices.find(v=>v.voiceURI===prefs.voice)||voices[0]||null;
 synth.addEventListener?.('voiceschanged',loadVoices);

 /* ---------------- speaking ---------------- */
 function speak(i,fromTap){if(!segs.length&&!build()&&!(fetched&&buildFrom(fetched))){toast('이 페이지에서 읽을 본문을 찾지 못했습니다');return;}idx=clamp(i,0,segs.length-1);const s=segs[idx],my=++tok;playing=true;
  const u=new SpeechSynthesisUtterance(say(s.text));const v=voice();u.lang=v?.lang||'ko-KR';if(v)u.voice=v;u.rate=clamp(prefs.rate,.5,2);u.pitch=clamp(prefs.pitch+(s.dialog?prefs.dlg:0),.1,2);u.volume=1;
  u.onstart=()=>{if(my===tok){startedAt=Date.now();$('.prompt')&&($('.prompt').hidden=true);}};
  u.onend=()=>{if(my!==tok||!playing)return;savePos();if(sleepAt&&Date.now()>=sleepAt){pause();toast('수면 타이머로 멈췄습니다');return;}
   const wait=(s.paraEnd?prefs.pause*1.7:prefs.pause)/Math.max(.6,prefs.rate);setTimeout(()=>{if(my!==tok||!playing)return;if(idx+1<segs.length)speak(idx+1);else finished();},wait);};
  u.onerror=e=>{if(my!==tok||/interrupted|canceled/.test(e?.error||''))return;if(/not-allowed/.test(e?.error||'')){playing=false;showPrompt('재생하려면 한 번 눌러 주세요');paint();return;}setTimeout(()=>{if(my===tok&&playing&&idx+1<segs.length)speak(idx+1);},200);};
  // iOS drops an utterance queued right after cancel(), so cancel only when something is speaking.
  if(synth.speaking||synth.pending){synth.cancel();setTimeout(()=>{if(my===tok)synth.speak(u);},fromTap?0:60);}else synth.speak(u);
  if(synth.paused)synth.resume();keepAwake(true);highlight(true);paint();}
 function pause(){playing=false;tok++;synth.cancel();keepAwake(false);savePos(true);paint();}
 function toggle(){if(playing)pause();else{if(prefs.sleep)sleepAt=Date.now()+prefs.sleep*60000;else sleepAt=0;speak(idx,true);}}
 function finished(){playing=false;keepAwake(false);savePos(true);paint();const N=globalThis.ClarityNovel521;
  if(prefs.auto&&N?.hasNext?.()){try{sessionStorage.setItem(NEXT,String(Date.now()));}catch{}toast('다음 화로 넘어갑니다');setTimeout(()=>N.next(),900);}else toast('이 화를 다 읽었습니다');}
 function step(d){const i=clamp(idx+d,0,segs.length-1);if(playing)speak(i,true);else{idx=i;highlight(true);paint();}}
 function stepPara(d){if(!segs.length)return;let p=segs[idx].para+d;if(d<0&&segs.findIndex(s=>s.para===segs[idx].para)<idx)p=segs[idx].para;const i=segs.findIndex(s=>s.para===p);if(i>=0){if(playing)speak(i,true);else{idx=i;highlight(true);paint();}}}
 async function keepAwake(on){try{if(on&&prefs.wake&&navigator.wakeLock&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener?.('release',()=>{wakeLock=null;});}else if(!on&&wakeLock){await wakeLock.release();wakeLock=null;}}catch{wakeLock=null;}}
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&playing)keepAwake(true);});

 /* ---------------- highlight and follow ---------------- */
 function rectsOf(s){if(!s)return [];if(s.range){const rs=[...s.range.getClientRects()].filter(r=>r.width>1&&r.height>1);if(rs.length)return rs;}const b=s.block?.getBoundingClientRect?.();return b?[b]:[];}
 function highlight(follow){if(!root)return;const layer=$('.hl');layer.textContent='';const s=segs[idx];const rs=rectsOf(s);
  for(const r of rs.slice(0,24)){const d=document.createElement('div');d.className='mark';d.style.cssText=`left:${r.left-3}px;top:${r.top-2}px;width:${r.width+6}px;height:${r.height+4}px`;layer.append(d);}
  if(follow&&rs.length){const top=rs[0].top,bottom=rs[rs.length-1].bottom,barH=($('.bar')?.getBoundingClientRect().bottom||120)+16;if(top<barH||bottom>innerHeight*.78)scrollBy({top:top-Math.max(barH,innerHeight*.3),behavior:'smooth'});}}
 const repaint=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;if(host)highlight(false);});};
 addEventListener('scroll',repaint,{passive:true});addEventListener('resize',repaint);

 /* ---------------- position memory ---------------- */
 const here=()=>R.page?R.page(location.href):location.href.split('#')[0];
 async function savePos(force){if(!segs.length||(!force&&Date.now()-lastSave<4000))return;lastSave=Date.now();try{const all=(await R.storage('get',[PKEY]))?.[PKEY]||{};all[here()]={i:idx,n:segs.length,at:Date.now()};
  const keep=Object.entries(all).sort((a,b)=>b[1].at-a[1].at).slice(0,80);await R.storage('set',{[PKEY]:Object.fromEntries(keep)});}catch{}}
 async function loadPos(){try{const v=(await R.storage('get',[PKEY]))?.[PKEY]?.[here()];if(v&&v.i>0&&v.i<segs.length-1&&Math.abs(v.n-segs.length)<=Math.max(3,segs.length*.05))return v.i;}catch{}return 0;}
 async function loadPrefs(){try{const v=(await R.storage('get',[SKEY]))?.[SKEY];if(v&&typeof v==='object')prefs={...prefs,...v};}catch{}}
 const savePrefs=()=>R.storage('set',{[SKEY]:prefs}).catch(()=>{});

 /* ---------------- player UI ---------------- */
 const ICON={prev:'<path d="M15 6l-6 6 6 6"/>',next:'<path d="M9 6l6 6-6 6"/>',pprev:'<path d="M18 6l-6 6 6 6M11 6l-6 6 6 6"/>',pnext:'<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>',play:'<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',pause:'<path d="M8.5 5.5v13M15.5 5.5v13"/>',gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'};
 const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
 const CSS=`:host{all:initial}*{box-sizing:border-box;font-family:-apple-system,"Apple SD Gothic Neo",system-ui,sans-serif}
 .hl{position:fixed;inset:0;pointer-events:none}.mark{position:fixed;border-radius:6px;background:rgba(255,214,102,.28);box-shadow:0 0 0 1px rgba(255,214,102,.35);transition:all .18s}
 .bar{position:fixed;left:10px;right:10px;top:calc(10px + env(safe-area-inset-top));max-width:560px;margin:0 auto;pointer-events:auto;color:#f5f5f7;text-shadow:0 1px 3px rgba(0,0,0,.3);${globalThis.ClarityGlass530?.fill||'background:rgba(22,22,28,.72)'};border-radius:30px;padding:12px 14px 14px}
 .head{display:flex;align-items:center;gap:8px;font-size:13px}.head b{font-weight:600}.pos{color:rgba(255,255,255,.55);font-variant-numeric:tabular-nums;flex:1;text-align:right}
 .x{width:32px;height:32px;border:0;border-radius:50%;background:rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.22);color:#fff;font-size:17px;line-height:1;cursor:pointer}
 .ctl{display:flex;align-items:center;justify-content:space-between;margin-top:8px}
 .ctl button{border:0;background:none;color:#fff;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;cursor:pointer}
 .ctl svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
 .ctl .play{width:60px;height:60px;background:linear-gradient(180deg,#fff,rgb(235 235 240));color:#111;box-shadow:inset 0 1px 0 #fff,0 6px 20px rgba(0,0,0,.35)}.ctl button{transition:transform .2s cubic-bezier(.3,1.5,.5,1)}.ctl button:active{transform:scale(.9)}.ctl .play svg{width:24px;height:24px}
 .ctl .set{background:rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.18)}.ctl .set[aria-expanded=true]{background:rgba(255,255,255,.26)}
 .now{margin-top:8px;font-size:13px;line-height:1.45;color:rgba(255,255,255,.75);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:keep-all}
 .sheet{margin-top:10px;border-top:1px solid rgba(255,255,255,.1);padding-top:10px;display:flex;flex-direction:column;gap:10px;max-height:54vh;overflow:auto}
 label.r{display:grid;grid-template-columns:76px 1fr 44px;align-items:center;gap:10px;font-size:13px;color:rgba(255,255,255,.8)}
 label.r output{text-align:right;font-variant-numeric:tabular-nums;color:#fff}
 input[type=range]{width:100%;-webkit-appearance:none;appearance:none;height:28px;background:transparent}input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:999px;background:rgba(255,255,255,.22)}input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:30px;height:22px;margin-top:-8px;border-radius:999px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.3)}
 select{width:100%;font-size:14px;padding:10px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.1);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.18)}
 select option{color:#111}
 .tg{display:flex;align-items:center;justify-content:space-between;font-size:13px;color:rgba(255,255,255,.85)}
 .tg input{-webkit-appearance:none;appearance:none;width:56px;height:28px;border-radius:999px;background:rgba(255,255,255,.2);position:relative;margin:0;cursor:pointer}
 .tg input::after{content:"";position:absolute;top:2px;left:2px;width:34px;height:24px;border-radius:999px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:transform .32s cubic-bezier(.3,1.4,.5,1)}.tg input:checked{background:#34c759}.tg input:checked::after{transform:translateX(18px)}
 .seg{display:flex;gap:2px;padding:3px;border-radius:999px;background:rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}.seg button{flex:1;border:0;background:none;color:#fff;border-radius:999px;padding:8px 0;font-size:13px;font-weight:600;cursor:pointer;transition:background .25s}.seg button[aria-pressed=true]{background:rgba(255,255,255,.92);color:#111;box-shadow:0 2px 8px rgba(0,0,0,.25)}
 .hint{font-size:12px;line-height:1.5;color:rgba(255,255,255,.55)}.hint b{color:rgba(255,255,255,.85);font-weight:600}
 .try{border:0;border-radius:999px;background:rgba(255,255,255,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.2);color:#fff;padding:9px;font-size:13px;cursor:pointer}
 .prompt{margin-top:10px}.prompt button{width:100%;border:0;border-radius:999px;background:linear-gradient(180deg,rgb(64 156 255/.96),rgb(10 120 245/.92));color:#fff;font-weight:700;font-size:15px;padding:14px;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),0 6px 18px rgba(10,132,255,.35)}
 .toast{position:fixed;left:50%;bottom:calc(30px + env(safe-area-inset-bottom));transform:translateX(-50%);${globalThis.ClarityGlass530?.fill||'background:rgba(20,20,24,.92)'};color:#fff;font-size:14px;font-weight:600;border-radius:999px;padding:11px 18px;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap}
 [hidden]{display:none!important}`;
 function mount(){if(host)return;host=document.createElement('div');host.setAttribute('data-cq-host','tts');host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;z-index:2147483646!important;pointer-events:none!important;';
  root=host.attachShadow({mode:'closed'});root.innerHTML=`<style>${CSS}</style><div class="hl"></div><div class="bar" role="region" aria-label="읽어 주기">
  <div class="head"><b>읽어 주기</b><span class="pos"></span><button class="x" aria-label="닫기" type="button">×</button></div>
  <div class="ctl"><button class="pp" aria-label="이전 문단" type="button">${svg('pprev')}</button><button class="ps" aria-label="이전 문장" type="button">${svg('prev')}</button><button class="play" aria-label="재생" type="button">${svg('play')}</button><button class="ns" aria-label="다음 문장" type="button">${svg('next')}</button><button class="np" aria-label="다음 문단" type="button">${svg('pnext')}</button><button class="set" aria-label="설정" aria-expanded="false" type="button">${svg('gear')}</button></div>
  <div class="now"></div>
  <div class="prompt" hidden><button class="go" type="button">이어서 듣기</button></div>
  <div class="sheet" hidden>
   <select class="voice" aria-label="목소리"></select>
   <label class="r">속도<input class="rate" type="range" min="0.5" max="2" step="0.05"/><output class="rateV"></output></label>
   <label class="r">높낮이<input class="pitch" type="range" min="0.5" max="1.5" step="0.02"/><output class="pitchV"></output></label>
   <label class="r">대사 높낮이<input class="dlg" type="range" min="0" max="0.35" step="0.01"/><output class="dlgV"></output></label>
   <label class="r">문장 사이 쉼<input class="pause" type="range" min="0" max="900" step="25"/><output class="pauseV"></output></label>
   <div class="tg">다음 화 이어서 읽기<input class="auto" type="checkbox"/></div>
   <div class="tg">읽는 동안 화면 켜 두기<input class="wake" type="checkbox"/></div>
   <div><div class="tg" style="margin-bottom:6px">수면 타이머</div><div class="seg sleep"><button data-m="0" type="button">끔</button><button data-m="15" type="button">15분</button><button data-m="30" type="button">30분</button><button data-m="60" type="button">60분</button></div></div>
   <button class="try" type="button">이 목소리로 미리 듣기</button>
   <p class="hint">더 자연스러운 목소리: iPhone <b>설정 → 손쉬운 사용 → 읽기 및 말하기 → 음성 → 한국어</b>에서 <b>고품질</b> 또는 <b>향상된</b> 목소리를 내려받은 뒤 이 목록에서 고르세요. 본문을 누르면 그 문장부터 읽습니다. 화면이 잠기면 읽기가 멈출 수 있습니다.</p>
  </div></div><div class="toast"></div>`;
  document.documentElement.append(host);
  $('.x').onclick=close;$('.play').onclick=toggle;$('.ps').onclick=()=>step(-1);$('.ns').onclick=()=>step(1);$('.pp').onclick=()=>stepPara(-1);$('.np').onclick=()=>stepPara(1);
  $('.set').onclick=()=>{const sh=$('.sheet');sh.hidden=!sh.hidden;$('.set').setAttribute('aria-expanded',String(!sh.hidden));};
  $('.go').onclick=()=>{$('.prompt').hidden=true;speak(idx,true);};
  const slider=(cls,key,fmt)=>{const el=$('.'+cls);el.value=prefs[key];$('.'+cls+'V').textContent=fmt(prefs[key]);el.oninput=()=>{prefs[key]=Number(el.value);$('.'+cls+'V').textContent=fmt(prefs[key]);};el.onchange=()=>{savePrefs();if(playing)speak(idx,true);};};
  slider('rate','rate',v=>v.toFixed(2)+'×');slider('pitch','pitch',v=>v.toFixed(2));slider('dlg','dlg',v=>'+'+v.toFixed(2));slider('pause','pause',v=>(v/1000).toFixed(2)+'초');
  for(const k of ['auto','wake']){const el=$('.'+k);el.checked=!!prefs[k];el.onchange=()=>{prefs[k]=el.checked;savePrefs();if(k==='wake')keepAwake(playing&&el.checked);};}
  for(const b of root.querySelectorAll('.sleep button')){b.onclick=()=>{prefs.sleep=Number(b.dataset.m);savePrefs();sleepAt=prefs.sleep&&playing?Date.now()+prefs.sleep*60000:0;paintSleep();toast(prefs.sleep?`${prefs.sleep}분 뒤에 멈춥니다`:'수면 타이머를 껐습니다');};}
  $('.voice').onchange=()=>{prefs.voice=$('.voice').value;savePrefs();if(playing)speak(idx,true);};
  $('.try').onclick=()=>{const v=voice();const u=new SpeechSynthesisUtterance('안녕하세요. 이 목소리로 소설을 읽어 드릴게요.');if(v){u.voice=v;u.lang=v.lang;}u.rate=prefs.rate;u.pitch=prefs.pitch;if(playing)pause();synth.cancel();synth.speak(u);};
  fillVoices();paintSleep();}
 function fillVoices(){const sel=$('.voice');if(!sel)return;sel.textContent='';if(!voices.length){const o=document.createElement('option');o.textContent='한국어 목소리를 찾는 중';sel.append(o);return;}
  for(const v of voices){const o=document.createElement('option');o.value=v.voiceURI;o.textContent=`${v.name.replace(/\s*\(.*?\)\s*/g,' ').trim()} · ${qLabel(v)}`;if(v.voiceURI===(voice()?.voiceURI))o.selected=true;sel.append(o);}}
 function paintSleep(){for(const b of root?.querySelectorAll('.sleep button')||[])b.setAttribute('aria-pressed',String(Number(b.dataset.m)===(prefs.sleep||0)));}
 function paint(){if(!root)return;$('.play').innerHTML=playing?svg('pause'):svg('play');$('.play').setAttribute('aria-label',playing?'일시 정지':'재생');$('.pos').textContent=segs.length?`${idx+1} / ${segs.length} 문장`:'';$('.now').textContent=segs[idx]?.text||'';}
 function showPrompt(text){if(!root)return;$('.go').textContent=text;$('.prompt').hidden=false;}
 let toastT=0;function toast(t){if(!root){mount();}const el=$('.toast');el.textContent=t;el.style.opacity='1';clearTimeout(toastT);toastT=setTimeout(()=>el.style.opacity='0',2200);}
 async function open(userTap){await loadPrefs();loadVoices();let ok=build();if(!ok){const p=await fromHtml();if(p)ok=buildFrom(p);}if(!ok){const fresh=!host;mount();if(fresh)$('.bar').hidden=true;toast('이 페이지에서 읽을 소설 본문을 찾지 못했습니다');if(fresh)setTimeout(()=>{if($('.bar')?.hidden)close();},2600);return {ok:false,reason:'no-text'};}
  mount();idx=await loadPos();paint();highlight(true);
  if(idx>0)showPrompt(`${idx+1}번째 문장부터 이어서 듣기`);else if(userTap)speak(0,true);else showPrompt('듣기 시작');return {ok:true,count:segs.length,from:idx};}
 function close(){pause();host?.remove();host=root=null;}
 // Tap on the text while the player is open: read from that sentence.
 document.addEventListener('click',e=>{if(!host||!box||e.composedPath().includes(host))return;if(!box.contains(e.target)&&!(e.target.shadowRoot))return;
  let i=-1;try{const c=document.caretRangeFromPoint?.(e.clientX,e.clientY);if(c)i=segs.findIndex(s=>s.range&&s.range.isPointInRange(c.startContainer,c.startOffset));}catch{}
  if(i<0){let best=1e9;segs.forEach((s,k)=>{const r=rectsOf(s)[0];if(r){const d=Math.abs((r.top+r.bottom)/2-e.clientY);if(d<best){best=d;i=k;}}});if(best>80)i=-1;}
  if(i>=0){if(playing)speak(i,true);else{idx=i;highlight(false);paint();showPrompt(`${i+1}번째 문장부터 듣기`);}}},true);
 addEventListener('pagehide',()=>{if(playing){savePos(true);synth.cancel();}});

 // Continue after moving to the next chapter: iOS lets speech start only after a tap, so a button appears if it does not start.
 (async()=>{let t=0;try{t=Number(sessionStorage.getItem(NEXT)||0);}catch{}if(!t||Date.now()-t>90000)return;try{sessionStorage.removeItem(NEXT);}catch{}
  for(let i=0;i<40&&!globalThis.ClarityNovel521?.box?.();i++)await new Promise(r=>setTimeout(r,300));const r=await open(false);if(!r?.ok)return;idx=0;
  speak(0,false);setTimeout(()=>{if(!startedAt||Date.now()-startedAt>4000){if(!synth.speaking){playing=false;paint();showPrompt('다음 화 이어서 듣기');}}},1600);})();

 api.runtime?.onMessage?.addListener((m,s,reply)=>{if(m?.type!=='clarity521-tts')return;const p=(m.action==='close'?Promise.resolve((close(),{ok:true})):open(false)).catch(e=>({ok:false,reason:String(e?.message||e)}));if(typeof reply==='function'){p.then(reply);return true;}return p;});
 globalThis.ClarityTTS521={open:t=>open(t),close,toggle,state:()=>({playing,idx,count:segs.length,voice:voice()?.name||'',voices:voices.length})};
})();
