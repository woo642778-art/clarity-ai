/* Clarity 5.3: repeated semi-transparent overlay removal (site stamps such as URL text and mascots).
   Discovery: Harris keypoints + BRIEF descriptors are matched between images of the same page; a compact
   cluster of matches with one common translation, whose surrounding context differs, is the same overlay
   placed over different artwork. Three such instances form a template.
   Removal: the overlay is modelled as I = (1 - a) * B + c per pixel. a (shared by RGB) and c are fitted by
   least squares over the aligned instances, with the background inside the mask estimated by diffusion from
   the mask border. The fit is inverted on every new instance, B = (I - c) / (1 - a); nearly opaque pixels
   (a > 0.85) are diffusion-filled. Templates are kept per site so later pages are cleaned from the first image.
   Pure CPU on ImageData; nothing leaves the device. */
var ClarityWatermark53 = (() => {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const N_KP = 900, PATCH = 12, HAM = 52;
  const state = { images: [], templates: [], learned: 0, removed: 0, last: '', site: '' };
  // Fixed BRIEF sampling pattern (seeded) inside a 25x25 window.
  const PAIRS = (() => { let s = 1234567; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 4.2; }; const a = new Int8Array(256 * 4); for (let i = 0; i < 256; i++) for (let k = 0; k < 4; k++) a[i * 4 + k] = clamp(Math.round(g()), -PATCH, PATCH); return a; })();
  const pop = v => { v = v - ((v >>> 1) & 0x55555555); v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0xf0f0f0f) * 0x1010101) >>> 24; };

  function lumaOf(d, W, H) { const L = new Float32Array(W * H); for (let i = 0, j = 0; j < L.length; i += 4, j++) L[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255; return L; }
  function blur3(L, W, H) { const o = new Float32Array(L.length), t = new Float32Array(L.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; t[i] = (L[i - (x > 0)] + L[i] + L[i + (x < W - 1)]) / 3; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; o[i] = (t[i - (y > 0) * W] + t[i] + t[i + (y < H - 1) * W]) / 3; } return o; }
  function gradMag(L, W, H) { const g = new Float32Array(L.length); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; const gx = L[i + 1] - L[i - 1], gy = L[i + W] - L[i - W]; g[i] = Math.abs(gx) + Math.abs(gy); } return g; }

  function features(d, W, H) {
    const L = lumaOf(d, W, H), S = blur3(L, W, H);
    const ix = new Float32Array(W * H), iy = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; ix[i] = S[i + 1] - S[i - 1]; iy[i] = S[i + W] - S[i - W]; }
    // Harris response, 3x3 non-maximum suppression over the whole image. Semi-transparent overlays have
    // medium local contrast, so very strong ink corners (contrast > 0.55) are not used for discovery.
    const R = new Float32Array(W * H), B = PATCH + 3;
    for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) {
      let a = 0, b = 0, c = 0;
      for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const q = (y + j) * W + x + k, u = ix[q], v = iy[q]; a += u * u; b += v * v; c += u * v; }
      R[y * W + x] = a * b - c * c - 0.04 * (a + b) * (a + b);
    }
    const cand = [];
    for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) {
      const i = y * W + x, r = R[i];
      if (r < 2e-5 || r < R[i - 1] || r < R[i + 1] || r < R[i - W] || r < R[i + W] || r < R[i - W - 1] || r < R[i - W + 1] || r < R[i + W - 1] || r < R[i + W + 1]) continue;
      let mn = 1, mx = 0; for (let j = -3; j <= 3; j += 1) for (let k = -3; k <= 3; k += 1) { const v = S[i + j * W + k]; if (v < mn) mn = v; if (v > mx) mx = v; }
      if (mx - mn < 0.06 || mx - mn > 0.55) continue;
      cand.push([r, i]);
    }
    cand.sort((p, q) => q[0] - p[0]);
    const kp = cand.slice(0, N_KP), n = kp.length, xs = new Int32Array(n), ys = new Int32Array(n), desc = new Uint32Array(n * 8);
    for (let k = 0; k < n; k++) {
      const p = kp[k][1], x = p % W, y = (p / W) | 0; xs[k] = x; ys[k] = y;
      for (let b = 0; b < 256; b++) { const o = b * 4; if (S[(y + PAIRS[o + 1]) * W + x + PAIRS[o]] < S[(y + PAIRS[o + 3]) * W + x + PAIRS[o + 2]]) desc[k * 8 + (b >> 5)] |= 1 << (b & 31); }
    }
    return { xs, ys, desc, n, L };
  }
  function vote(fa, fb, maskA) {
    // Translation votes from mutual-best descriptor matches (ratio test).
    const votes = new Map(), pairs = [];
    for (let i = 0; i < fa.n; i++) {
      if (maskA && !maskA(fa.xs[i], fa.ys[i])) continue;
      let b1 = 999, b2 = 999, bj = -1;
      for (let j = 0; j < fb.n; j++) { let h = 0; for (let w = 0; w < 8; w++) { h += pop(fa.desc[i * 8 + w] ^ fb.desc[j * 8 + w]); if (h >= b2) break; } if (h < b1) { b2 = b1; b1 = h; bj = j; } else if (h < b2) b2 = h; }
      if (bj < 0 || b1 > HAM || b1 > b2 * 0.82) continue;
      const dx = fb.xs[bj] - fa.xs[i], dy = fb.ys[bj] - fa.ys[i], key = Math.round(dx / 3) + ',' + Math.round(dy / 3);
      pairs.push({ i, j: bj, dx, dy, key });
      votes.set(key, (votes.get(key) || 0) + 1);
    }
    return { votes, pairs };
  }
  function corr(La, Wa, xa, ya, Lb, Wb, xb, yb, w, h, ring) {
    // Pearson correlation of luma between aligned windows; ring=true samples only a border band.
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      if (ring && x > 10 && x < w - 10 && y > 10 && y < h - 10) continue;
      const a = La[(ya + y) * Wa + xa + x], b = Lb[(yb + y) * Wb + xb + x];
      n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
    }
    if (n < 20) return 1;
    const va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
    if (va < 1e-5 && vb < 1e-5) return 1;
    return (sab / n - (sa / n) * (sb / n)) / Math.sqrt(Math.max(1e-9, va * vb));
  }
  function findPairs(cur, old) {
    const { votes, pairs } = vote(cur.f, old.f);
    const out = [];
    for (const [key, cnt] of [...votes].sort((a, b) => b[1] - a[1]).slice(0, 3)) {
      if (cnt < 9) break;
      const [qx, qy] = key.split(',').map(Number);
      const ms = pairs.filter(p => Math.abs(p.dx / 3 - qx) <= 1 && Math.abs(p.dy / 3 - qy) <= 1);
      if (ms.length < 9) continue;
      const dx = Math.round(ms.reduce((s, p) => s + p.dx, 0) / ms.length), dy = Math.round(ms.reduce((s, p) => s + p.dy, 0) / ms.length);
      if (cur.id === old.id) continue;
      // Robust bbox of the agreeing keypoints in the current image.
      const X = ms.map(p => cur.f.xs[p.i]).sort((a, b) => a - b), Y = ms.map(p => cur.f.ys[p.i]).sort((a, b) => a - b);
      const q = (a, f) => a[Math.min(a.length - 1, Math.max(0, Math.round((a.length - 1) * f)))];
      let x0 = q(X, 0.03) - 14, x1 = q(X, 0.97) + 14, y0 = q(Y, 0.03) - 14, y1 = q(Y, 0.97) + 14;
      x0 = clamp(x0, 0, cur.W - 1); y0 = clamp(y0, 0, cur.H - 1); x1 = clamp(x1, 0, cur.W); y1 = clamp(y1, 0, cur.H);
      const w = x1 - x0, h = y1 - y0;
      if (w < 24 || h < 12 || w * h > cur.W * cur.H * 0.12 || w > cur.W * 0.9) continue;
      if (x0 + dx < 0 || y0 + dy < 0 || x1 + dx > old.W || y1 + dy > old.H) continue;
      // Same overlay, different artwork: inside agrees, surrounding band does not.
      const pad = 18, ex0 = Math.max(0, x0 - pad), ey0 = Math.max(0, y0 - pad), ew = Math.min(cur.W, x1 + pad) - ex0, eh = Math.min(cur.H, y1 + pad) - ey0;
      if (ex0 + dx < 0 || ey0 + dy < 0 || ex0 + ew + dx > old.W || ey0 + eh + dy > old.H) continue;
      const inner = corr(cur.f.L, cur.W, x0, y0, old.f.L, old.W, x0 + dx, y0 + dy, w, h, false);
      const outer = corr(cur.f.L, cur.W, ex0, ey0, old.f.L, old.W, ex0 + dx, ey0 + dy, ew, eh, true);
      if (outer > 0.75) continue; // repeated artwork, not an overlay
      out.push({ x: x0, y: y0, w, h, dx, dy, votes: ms.length, inner, outer });
    }
    return out;
  }
  function diffuse(P, M, w, h, iters) {
    // Fill masked pixels of a float RGB patch from their neighbours (Jacobi), border fixed.
    const o = Float32Array.from(P);
    for (let i = 0; i < w * h; i++) if (M[i]) { o[i * 3] = o[i * 3 + 1] = o[i * 3 + 2] = NaN; }
    // initialise with nearest valid average along rows
    for (let y = 0; y < h; y++) { let last = -1; for (let x = 0; x < w; x++) { const i = y * w + x; if (!M[i]) last = i; else if (last >= 0) for (let c = 0; c < 3; c++) o[i * 3 + c] = o[last * 3 + c]; } }
    for (let i = 0; i < w * h; i++) if (Number.isNaN(o[i * 3])) o[i * 3] = o[i * 3 + 1] = o[i * 3 + 2] = 0.5;
    for (let it = 0; it < iters; it++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!M[i]) continue; for (let c = 0; c < 3; c++) o[i * 3 + c] = (o[(i - 1) * 3 + c] + o[(i + 1) * 3 + c] + o[(i - w) * 3 + c] + o[(i + w) * 3 + c]) * 0.25; }
    return o;
  }
  function patch(d, W, x, y, w, h) { const P = new Float32Array(w * h * 3); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = ((y + j) * W + x + i) * 4, t = (j * w + i) * 3; P[t] = d[s] / 255; P[t + 1] = d[s + 1] / 255; P[t + 2] = d[s + 2] / 255; } return P; }
  function lumaPatch(P, n) { const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = P[i * 3] * 0.299 + P[i * 3 + 1] * 0.587 + P[i * 3 + 2] * 0.114; return L; }

  function learn(instances0) {
    // Grow the common frame to everything that is consistent across instances (whole text block and logo).
    const P0 = 48, base = instances0[0];
    const gx0 = Math.max(0, base.x - P0), gy0 = Math.max(0, base.y - P0);
    const inst = instances0.map(s => ({ ...s, x: s.x - (base.x - gx0), y: s.y - (base.y - gy0) }));
    let w = Math.min(...inst.map(s => s.img.W - s.x)), h = Math.min(...inst.map(s => s.img.H - s.y));
    w = Math.min(w, base.w + 2 * P0); h = Math.min(h, base.h + 2 * P0);
    if (inst.some(s => s.x < 0 || s.y < 0) || w < 24 || h < 12) return null;
    const K = inst.length, n = w * h;
    const Ps = inst.map(s => patch(s.img.d, s.img.W, s.x, s.y, w, h));
    // Median gradient per channel: the overlay's own gradient field (backgrounds differ, so their gradients cancel).
    const GX = new Float32Array(n * 3), GY = new Float32Array(n * 3), mag = new Float32Array(n), tx = new Float32Array(K), ty = new Float32Array(K);
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = y * w + x; let m = 0;
      for (let c = 0; c < 3; c++) {
        for (let k = 0; k < K; k++) { const P = Ps[k]; tx[k] = P[(i + 1) * 3 + c] - P[i * 3 + c]; ty[k] = P[(i + w) * 3 + c] - P[i * 3 + c]; }
        tx.sort(); ty.sort();
        // Median over instances; tiny medians are background noise.
        const mx = tx[K >> 1], my = ty[K >> 1], gx = Math.abs(mx) > 0.012 ? mx : 0, gy = Math.abs(my) > 0.012 ? my : 0;
        GX[i * 3 + c] = gx; GY[i * 3 + c] = gy; m += Math.abs(gx) + Math.abs(gy);
      }
      mag[i] = m / 3;
    }
    // Crop to the consistent support.
    let x0 = w, y0 = h, x1 = 0, y1 = 0, cnt = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mag[y * w + x] > 0.04) { cnt++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (cnt < 60) return null;
    x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(w - 1, x1 + 4); y1 = Math.min(h - 1, y1 + 4);
    const tw = x1 - x0 + 1, th = y1 - y0 + 1, tn = tw * th;
    const tGX = new Float32Array(tn * 3), tGY = new Float32Array(tn * 3), tmed = new Float32Array(tn), M = new Uint8Array(tn);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const s0 = (y + y0) * w + x + x0, t0 = y * tw + x; tmed[t0] = mag[s0]; for (let c = 0; c < 3; c++) { tGX[t0 * 3 + c] = GX[s0 * 3 + c]; tGY[t0 * 3 + c] = GY[s0 * 3 + c]; } }
    // Mask: overlay gradient support dilated by 2 px (stroke interiors between its edges).
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (tmed[y * tw + x] > 0.04) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X > 0 && Y > 0 && X < tw - 1 && Y < th - 1) M[Y * tw + X] = 1; }
    // Template keypoints from the first instance (inside the new frame).
    const f0 = inst[0].img.f, ox = inst[0].x + x0, oy = inst[0].y + y0, kps = [];
    for (let k = 0; k < f0.n; k++) { const x = f0.xs[k] - ox, y = f0.ys[k] - oy; if (x >= 0 && y >= 0 && x < tw && y < th && M[y * tw + x]) kps.push(k); }
    if (kps.length < 8) return null;
    const tf = { n: kps.length, xs: new Int32Array(kps.length), ys: new Int32Array(kps.length), desc: new Uint32Array(kps.length * 8) };
    kps.forEach((k, t) => { tf.xs[t] = f0.xs[k] - ox; tf.ys[t] = f0.ys[k] - oy; for (let wd = 0; wd < 8; wd++) tf.desc[t * 8 + wd] = f0.desc[k * 8 + wd]; });
    const t = { v: 3, w: tw, h: th, M, GX: tGX, GY: tGY, med: tmed, tf, K, at: { x: inst[0].x + x0, y: inst[0].y + y0 }, made: Date.now() };
    return t;
  }
  function locate(t, img) {
    // Matches template keypoints to the image; refines the translation by gradient correlation.
    const { votes, pairs } = vote(t.tf, img.f);
    const hits = [];
    const G = img.G || (img.G = gradMag(img.f.L, img.W, img.H));
    for (const [key, cnt] of [...votes].sort((a, b) => b[1] - a[1]).slice(0, 4)) {
      if (cnt < Math.max(8, Math.min(16, t.tf.n * 0.22))) break;
      const [qx, qy] = key.split(',').map(Number);
      const ms = pairs.filter(p => Math.abs(p.dx / 3 - qx) <= 1 && Math.abs(p.dy / 3 - qy) <= 1);
      const bx = Math.round(ms.reduce((s, p) => s + p.dx, 0) / ms.length), by = Math.round(ms.reduce((s, p) => s + p.dy, 0) / ms.length);
      let best = -1, bxy = null;
      for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
        const x0 = bx + ox, y0 = by + oy;
        if (x0 < 0 || y0 < 0 || x0 + t.w > img.W || y0 + t.h > img.H) continue;
        let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
        for (let y = 1; y < t.h - 1; y += 1) for (let x = 1; x < t.w - 1; x += 2) { const a = t.med[y * t.w + x], b = G[(y0 + y) * img.W + x0 + x]; n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; }
        const r = (sab / n - sa * sb / n / n) / Math.sqrt(Math.max(1e-12, (saa / n - (sa / n) ** 2) * (sbb / n - (sb / n) ** 2)));
        if (r > best) { best = r; bxy = [x0, y0]; }
      }
      if (bxy && best > 0.45 && !hits.some(h => Math.abs(h.x - bxy[0]) < t.w / 2 && Math.abs(h.y - bxy[1]) < t.h / 2)) hits.push({ x: bxy[0], y: bxy[1], score: best, votes: ms.length });
    }
    return hits;
  }
  function gradientClean(t, P) {
    // Gradient-domain removal: subtract the overlay gradient field inside the mask and re-integrate (Poisson, SOR)
    // with the surrounding pixels as boundary. Background lines crossing the overlay keep their own gradients.
    const { w, h, M, GX, GY } = t, n = w * h;
    const U = Float32Array.from(P);
    const gx = c => (i) => (P[(i + 1) * 3 + c] - P[i * 3 + c]) - GX[i * 3 + c];
    const gy = c => (i) => (P[(i + w) * 3 + c] - P[i * 3 + c]) - GY[i * 3 + c];
    const div = new Float32Array(n * 3);
    for (let c = 0; c < 3; c++) { const fx = gx(c), fy = gy(c); for (let yy = 1; yy < h - 1; yy++) for (let xx = 1; xx < w - 1; xx++) { const i = yy * w + xx; if (!M[i]) continue; div[i * 3 + c] = fx(i) - fx(i - 1) + fy(i) - fy(i - w); } }
    const omega = 1.9;
    for (let it = 0; it < 400; it++) {
      let delta = 0;
      for (let yy = 1; yy < h - 1; yy++) for (let xx = 1; xx < w - 1; xx++) {
        const i = yy * w + xx; if (!M[i]) continue;
        for (let c = 0; c < 3; c++) { const k = i * 3 + c, v = (U[k - 3] + U[k + 3] + U[k - w * 3] + U[k + w * 3] - div[k]) * 0.25, nv = U[k] + omega * (v - U[k]); delta = Math.max(delta, Math.abs(nv - U[k])); U[k] = nv; }
      }
      if (delta < 1e-4) break;
    }
    return U;
  }
  function remove(t, d, W, H, x, y) {
    const { w, h, M } = t, n = w * h;
    if (x < 0 || y < 0 || x + w > W || y + h > H) return;
    const P = patch(d, W, x, y, w, h), U = gradientClean(t, P);
    // Residual ghost over flat cel shading: where the cleaned background is locally flat (ignoring the overlay
    // area itself), fill the overlay pixels from the surrounding flat colour. Detailed areas keep the gradient result.
    const L = lumaPatch(U, n), flat = new Uint8Array(n);
    for (let yy = 3; yy < h - 3; yy++) for (let xx = 3; xx < w - 3; xx++) {
      const q = yy * w + xx; if (!M[q]) continue;
      let s0 = 0, s1 = 0, m = 0;
      for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const r = q + j * w + k; if (M[r]) continue; const v = L[r]; s0 += v; s1 += v * v; m++; }
      if (m >= 6 && s1 / m - (s0 / m) ** 2 < 0.0009) flat[q] = 1;
    }
    const F = flat.some(v => v) ? diffuse(U, flat, w, h, 260) : U;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i; if (!M[q]) continue;
      const s0 = ((y + j) * W + x + i) * 4;
      for (let c = 0; c < 3; c++) d[s0 + c] = Math.round(clamp(flat[q] ? F[q * 3 + c] : U[q * 3 + c], 0, 1) * 255);
    }
  }
  // Serialise a template to a compact object for extension storage.
  function pack(t) {
    const f32 = a => { const v = new Uint8Array(Float32Array.from(a).buffer); let s = ''; for (let i = 0; i < v.length; i += 8192) s += String.fromCharCode(...v.subarray(i, i + 8192)); return btoa(s); };
    const raw = u => { const v = new Uint8Array(u.buffer, u.byteOffset, u.byteLength); let s = ''; for (let i = 0; i < v.length; i += 8192) s += String.fromCharCode(...v.subarray(i, i + 8192)); return btoa(s); };
    return { v: 3, w: t.w, h: t.h, M: raw(t.M), GX: f32(t.GX), GY: f32(t.GY), med: f32(t.med), n: t.tf.n, xs: raw(t.tf.xs), ys: raw(t.tf.ys), desc: raw(t.tf.desc), K: t.K };
  }
  function unpack(o) {
    const bytes = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
    const f32 = s => new Float32Array(bytes(s).buffer);
    return { v: 3, w: o.w, h: o.h, M: bytes(o.M), GX: f32(o.GX), GY: f32(o.GY), med: f32(o.med), K: o.K, tf: { n: o.n, xs: new Int32Array(bytes(o.xs).buffer), ys: new Int32Array(bytes(o.ys).buffer), desc: new Uint32Array(bytes(o.desc).buffer) } };
  }
  /* Main entry: canvas in place. Returns the number of overlays removed. */
  let idSeq = 0;
  function process(canvas, opts = {}) {
    const W = canvas.width, H = canvas.height;
    if (W < 120 || H < 80 || W * H > 6e6) return 0;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const id = g.getImageData(0, 0, W, H), d = id.data;
    const img = { id: ++idSeq, W, H, d, f: features(d, W, H) };
    let removed = 0;
    // 1) Known templates first.
    for (const t of state.templates) for (const hit of locate(t, img)) { remove(t, d, W, H, hit.x, hit.y); removed++; }
    // 2) Discovery against recent images (only when no template matched, and only for whole images).
    if (!removed && opts.learn !== false) {
      const groups = [];
      for (const old of state.images) for (const p of findPairs(img, old)) groups.push({ old, ...p });
      // A third, independent image must confirm the same overlay size.
      for (let a = 0; a < groups.length && state.templates.length < 4; a++) for (let b = a + 1; b < groups.length; b++) {
        const A = groups[a], B = groups[b];
        if (A.old === B.old) continue;
        const ox = Math.max(A.x, B.x), oy = Math.max(A.y, B.y), ow = Math.min(A.x + A.w, B.x + B.w) - ox, oh = Math.min(A.y + A.h, B.y + B.h) - oy;
        if (ow < 24 || oh < 12 || ow * oh < 0.5 * Math.min(A.w * A.h, B.w * B.h)) continue;
        const inst = [{ img, x: ox, y: oy, w: ow, h: oh }, { img: A.old, x: ox + A.dx, y: oy + A.dy, w: ow, h: oh }, { img: B.old, x: ox + B.dx, y: oy + B.dy, w: ow, h: oh }];
        if (inst.some(s => s.x < 0 || s.y < 0 || s.x + ow > s.img.W || s.y + oh > s.img.H)) continue;
        const t = learn(inst);
        if (!t) continue;
        state.templates.push(t); state.learned++;
        state.last = '템플릿 학습 ' + ow + '×' + oh;
        if (opts.onLearn) try { opts.onLearn(pack(t)); } catch {}
        remove(t, d, W, H, t.at.x, t.at.y); removed++;
        break;
      }
    }
    if (removed) { g.putImageData(id, 0, 0); state.removed += removed; state.last = '오버레이 ' + removed + '개 제거'; }
    // Keep a short history of whole images for discovery (pixel data is needed to fit the matte).
    if (opts.learn !== false) { state.images.push(img); while (state.images.length > 5) state.images.shift(); }
    return removed;
  }
  function load(list) { for (const o of list || []) try { if (o && o.v === 3) state.templates.push(unpack(o)); } catch {} }
  return { process, load, state, _internal: { features, findPairs, learn, locate, remove, pack, unpack } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ClarityWatermark53;
