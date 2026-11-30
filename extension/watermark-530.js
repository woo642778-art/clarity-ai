/* Clarity 5.3: repeated semi-transparent overlay removal (site stamps such as URL text and mascots).
   Discovery: Harris keypoints + BRIEF descriptors are matched between images of the same page; a compact
   cluster of matches with one common translation, whose surrounding context differs, is the same overlay
   placed over different artwork. Three such instances form a template.
   Removal (5.3.0): the template's consistent-gradient support, dilated, is the inpainting mask; the engine fills
   it with MI-GAN on the device (Neural29 'lama' plans). Classical removal attempts are kept in research/README.md.
   Templates are kept per site so later pages are cleaned from the first image. Nothing leaves the device. */
var ClarityWatermark53 = (() => {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const N_KP = 900, PATCH = 12, HAM = 52;
  const state = { images: [], templates: [], learned: 0, detected: 0, last: '' };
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

  function learnFrame(instances0, P0) {
    // Grow the common frame to everything that is consistent across instances (whole text block and logo).
    const base = instances0[0];
    // Grow each side by P0, limited by the room every instance has inside its image.
    const L = Math.min(P0, ...instances0.map(s0 => s0.x)), T = Math.min(P0, ...instances0.map(s0 => s0.y));
    const Rr = Math.min(P0, ...instances0.map(s0 => s0.img.W - (s0.x + s0.w))), Bb = Math.min(P0, ...instances0.map(s0 => s0.img.H - (s0.y + s0.h)));
    if (L < 0 || T < 0 || Rr < 0 || Bb < 0) return null;
    const inst = instances0.map(s0 => ({ ...s0, x: s0.x - L, y: s0.y - T }));
    const w = base.w + L + Rr, h = base.h + T + Bb;
    const room = { l: L === P0, t: T === P0, r: Rr === P0, b: Bb === P0 };
    if (w < 24 || h < 12) return null;
    const K = inst.length, n = w * h;
    const Ps = inst.map(s => patch(s.img.d, s.img.W, s.x, s.y, w, h));
    // Median gradient per channel: the overlay's own gradient field (backgrounds differ, so their gradients cancel).
    const GX = new Float32Array(n * 3), GY = new Float32Array(n * 3), mag = new Float32Array(n), strict = new Float32Array(n), tx = new Float32Array(K), ty = new Float32Array(K);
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
      // Strict support: an overlay edge is present in every instance (background edges rarely coincide in all).
      let mn = 1e9;
      for (let k = 0; k < K; k++) { const P = Ps[k]; let gk = 0; for (let c = 0; c < 3; c++) gk += Math.abs(P[(i + 1) * 3 + c] - P[i * 3 + c]) + Math.abs(P[(i + w) * 3 + c] - P[i * 3 + c]); if (gk / 3 < mn) mn = gk / 3; }
      strict[i] = mn;
    }
    // Crop to the consistent support.
    let x0 = w, y0 = h, x1 = 0, y1 = 0, cnt = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (strict[y * w + x] > 0.035) { cnt++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    if (cnt < 60) return null;
    const touches = (x0 <= 1 && room.l) || (y0 <= 1 && room.t) || (x1 >= w - 2 && room.r) || (y1 >= h - 2 && room.b);
    x0 = Math.max(0, x0 - 4); y0 = Math.max(0, y0 - 4); x1 = Math.min(w - 1, x1 + 4); y1 = Math.min(h - 1, y1 + 4);
    const tw = x1 - x0 + 1, th = y1 - y0 + 1, tn = tw * th;
    const tGX = new Float32Array(tn * 3), tGY = new Float32Array(tn * 3), tmed = new Float32Array(tn), M = new Uint8Array(tn);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const s0 = (y + y0) * w + x + x0, t0 = y * tw + x; tmed[t0] = strict[s0]; for (let c = 0; c < 3; c++) { tGX[t0 * 3 + c] = GX[s0 * 3 + c]; tGY[t0 * 3 + c] = GY[s0 * 3 + c]; } }
    // Mask: overlay edges, closed (dilate 3, erode 2) so stroke interiors are included, enclosed counters filled,
    // then grown 2 px to cover the anti-aliased halo outside the strokes.
    const E = new Uint8Array(tn); for (let q = 0; q < tn; q++) E[q] = tmed[q] > 0.035 ? 1 : 0;
    const dil = (A, r) => { const o = new Uint8Array(tn); for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (A[y * tw + x]) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < tw && Y < th) o[Y * tw + X] = 1; } return o; };
    const ero = (A, r) => { const o = new Uint8Array(tn); for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let all = 1; for (let j = -r; j <= r && all; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= tw || Y >= th || !A[Y * tw + X]) { all = 0; break; } } o[y * tw + x] = all; } return o; };
    let C = ero(dil(E, 3), 2);
    const seen = new Uint8Array(tn), stack = [];
    for (let x = 0; x < tw; x++) for (const y of [0, th - 1]) if (!C[y * tw + x]) { seen[y * tw + x] = 1; stack.push(y * tw + x); }
    for (let y = 0; y < th; y++) for (const x of [0, tw - 1]) if (!C[y * tw + x] && !seen[y * tw + x]) { seen[y * tw + x] = 1; stack.push(y * tw + x); }
    while (stack.length) { const q = stack.pop(), x = q % tw, y = (q / tw) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= tw || Y >= th) continue; const r = Y * tw + X; if (!seen[r] && !C[r]) { seen[r] = 1; stack.push(r); } } }
    for (let q = 0; q < tn; q++) if (!C[q] && !seen[q]) C[q] = 1;
    // Keep only the overlay body: drop isolated components smaller than 4% of the mask (coincident art edges).
    { const lab = new Int32Array(tn).fill(-1), sizes = []; for (let q0 = 0; q0 < tn; q0++) { if (!C[q0] || lab[q0] >= 0) continue; const id = sizes.length; let n0 = 0; const st = [q0]; lab[q0] = id; while (st.length) { const q = st.pop(); n0++; const x = q % tw, y = (q / tw) | 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= tw || Y >= th) continue; const r = Y * tw + X; if (C[r] && lab[r] < 0) { lab[r] = id; st.push(r); } } } sizes.push(n0); }
      const total = sizes.reduce((a, b) => a + b, 0), keep = sizes.map(v => v >= Math.max(60, total * 0.04));
      for (let q = 0; q < tn; q++) if (C[q] && !keep[lab[q]]) C[q] = 0; }
    C = dil(C, 2);
    for (let q = 0; q < tn; q++) M[q] = C[q];
    // Tighten the frame to the kept mask.
    { let a0 = tw, b0 = th, a1 = -1, b1 = -1; for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) if (M[y * tw + x]) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
      if (a1 < 0) return null;
      a0 = Math.max(0, a0 - 2); b0 = Math.max(0, b0 - 2); a1 = Math.min(tw - 1, a1 + 2); b1 = Math.min(th - 1, b1 + 2);
      if (a0 > 0 || b0 > 0 || a1 < tw - 1 || b1 < th - 1) {
        const nw = a1 - a0 + 1, nh = b1 - b0 + 1, nM = new Uint8Array(nw * nh), nMed = new Float32Array(nw * nh);
        for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { nM[y * nw + x] = M[(y + b0) * tw + x + a0]; nMed[y * nw + x] = tmed[(y + b0) * tw + x + a0]; }
        return finishTemplate(inst, x0 + a0, y0 + b0, nw, nh, nM, nMed, K, touches);
      } }
    return finishTemplate(inst, x0, y0, tw, th, M, tmed, K, touches);
  }
  function finishTemplate(inst, x0, y0, tw, th, M, tmed, K, touches) {
    // Template keypoints from the first instance (inside the new frame).
    const f0 = inst[0].img.f, ox = inst[0].x + x0, oy = inst[0].y + y0, kps = [];
    for (let k = 0; k < f0.n; k++) { const x = f0.xs[k] - ox, y = f0.ys[k] - oy; if (x >= 0 && y >= 0 && x < tw && y < th && M[y * tw + x]) kps.push(k); }
    if (kps.length < 8) return null;
    const tf = { n: kps.length, xs: new Int32Array(kps.length), ys: new Int32Array(kps.length), desc: new Uint32Array(kps.length * 8) };
    kps.forEach((k, t) => { tf.xs[t] = f0.xs[k] - ox; tf.ys[t] = f0.ys[k] - oy; for (let wd = 0; wd < 8; wd++) tf.desc[t * 8 + wd] = f0.desc[k * 8 + wd]; });
    return { v: 4, w: tw, h: th, M, med: tmed, tf, K, touches, at: { x: inst[0].x + x0, y: inst[0].y + y0 }, made: Date.now() };
  }
  function learn(instances0) {
    // Grow the frame until the overlay support no longer touches it; reject an overlay that cannot be covered whole.
    const b = instances0[0];
    for (const P0 of [48, Math.round(Math.max(96, b.w * 0.7)), Math.round(Math.max(160, b.w * 1.2))]) {
      const t = learnFrame(instances0, P0);
      if (!t) return null;
      if (!t.touches) return t;
    }
    return null;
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
      const strong = ms.length >= Math.max(12, t.tf.n * 0.15);
      if (bxy && (best > 0.45 || (strong && best > 0.2)) && !hits.some(h => Math.abs(h.x - bxy[0]) < t.w / 2 && Math.abs(h.y - bxy[1]) < t.h / 2)) hits.push({ x: bxy[0], y: bxy[1], score: best, votes: ms.length });
    }
    return hits;
  }
  // Serialise a template to a compact object for extension storage.
  function pack(t) {
    const raw = u => { const v = new Uint8Array(u.buffer, u.byteOffset, u.byteLength); let s = ''; for (let i = 0; i < v.length; i += 8192) s += String.fromCharCode(...v.subarray(i, i + 8192)); return btoa(s); };
    return { v: 4, w: t.w, h: t.h, M: raw(t.M), med: raw(Float32Array.from(t.med)), n: t.tf.n, xs: raw(t.tf.xs), ys: raw(t.tf.ys), desc: raw(t.tf.desc), K: t.K };
  }
  function unpack(o) {
    const bytes = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
    return { v: 4, w: o.w, h: o.h, M: bytes(o.M), med: new Float32Array(bytes(o.med).buffer), K: o.K, tf: { n: o.n, xs: new Int32Array(bytes(o.xs).buffer), ys: new Int32Array(bytes(o.ys).buffer), desc: new Uint32Array(bytes(o.desc).buffer) } };
  }
  /* Detection entry: returns overlay hits with pixel masks in source coordinates; does not modify the canvas. */
  let idSeq = 0;
  function maskOf(t, grow) {
    const { w, h, M } = t, out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (M[y * w + x]) for (let j = -grow; j <= grow; j++) for (let i = -grow; i <= grow; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) out[Y * w + X] = 1; }
    return out;
  }
  function detect(canvas, opts = {}) {
    const W = canvas.width, H = canvas.height;
    // Discovery costs CPU per image; stop looking after 15 images of a page without a repeated overlay.
    state.seen = (state.seen || 0) + 1;
    if (!state.templates.length && state.seen > 15) { state.last = '반복 워터마크 없음 · 탐지 중지'; return []; }
    if (W < 120 || H < 80 || W * H > 6e6) return [];
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const d = g.getImageData(0, 0, W, H).data;
    const img = { id: ++idSeq, W, H, d, f: features(d, W, H) }, hits = [];
    const add = (t, x, y, how) => { if (x < 0 || y < 0 || x + t.w > W || y + t.h > H) return; if (hits.some(h => Math.abs(h.x - x) < t.w / 2 && Math.abs(h.y - y) < t.h / 2)) return; hits.push({ x, y, w: t.w, h: t.h, mask: maskOf(t, 0), mw: t.w, mh: t.h, kind: 'overlay', how }); };
    for (const t of state.templates) for (const hit of locate(t, img)) add(t, hit.x, hit.y, 'template');
    if (!hits.length && opts.learn !== false) {
      // Pairwise links are remembered; a template needs three images joined by links (A-B and B-C is enough).
      const ov = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y; return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0; };
      const alive = im => state.images.includes(im) || im === img;
      state.links = (state.links || []).filter(l => alive(l.a.img) && alive(l.b.img));
      const fresh = [];
      for (const old of state.images) for (const p of findPairs(img, old)) fresh.push({ a: { img, x: p.x, y: p.y, w: p.w, h: p.h }, b: { img: old, x: p.x + p.dx, y: p.y + p.dy, w: p.w, h: p.h } });
      let made = null;
      search: for (const f of fresh) {
        // third instance via another fresh link (current matched two images) or via a stored link touching f.b
        const cands = [];
        for (const g of fresh) if (g !== f && g.b.img !== f.b.img && ov(g.a, f.a) > 0.5) cands.push({ z: g.b, shift: { x: g.b.x - g.a.x, y: g.b.y - g.a.y }, from: 'a' });
        for (const l of state.links) for (const [u, v] of [[l.a, l.b], [l.b, l.a]]) if (u.img === f.b.img && v.img !== img && v.img !== f.b.img && ov(u, f.b) > 0.5) cands.push({ z: v, shift: { x: v.x - u.x, y: v.y - u.y }, from: 'b' });
        for (const c of cands) {
          const w = f.a.w, h = f.a.h;
          const zx = (c.from === 'a' ? f.a.x : f.b.x) + c.shift.x, zy = (c.from === 'a' ? f.a.y : f.b.y) + c.shift.y;
          const inst = [{ img, x: f.a.x, y: f.a.y, w, h }, { img: f.b.img, x: f.b.x, y: f.b.y, w, h }, { img: c.z.img, x: zx, y: zy, w, h }];
          if (inst.some(s0 => s0.x < 0 || s0.y < 0 || s0.x + w > s0.img.W || s0.y + h > s0.img.H)) continue;
          const t = learn(inst);
          if (t) { made = t; break search; }
        }
      }
      state.links.push(...fresh);
      while (state.links.length > 24) state.links.shift();
      if (made && state.templates.length < 4) {
        state.templates.push(made); state.learned++;
        if (opts.onLearn) try { opts.onLearn(pack(made)); } catch {}
        add(made, made.at.x, made.at.y, 'learned');
      }
    }
    if (opts.learn !== false) { state.images.push(img); while (state.images.length > 5) state.images.shift(); }
    state.detected += hits.length;
    state.last = state.templates.length ? '템플릿 ' + state.templates.length + ' · 탐지 ' + state.detected : '학습 중 (반복 오버레이 대기)';
    return hits;
  }
  function load(list) { for (const o of list || []) try { if (o && o.v === 4 && state.templates.length < 4) state.templates.push(unpack(o)); } catch {} }
  return { detect, load, state, _internal: { features, findPairs, learn, learnFrame, locate, vote, pack, unpack } };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ClarityWatermark53;
