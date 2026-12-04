/*
 * On-device Chinese OCR (PaddleOCR PP-OCRv5 mobile, ONNX Runtime Web / WASM).
 * No API key, no server: the models ship inside the extension.
 *
 *   TBTOCR.init(baseUrl)        load runtime + models (baseUrl ends with '/')
 *   TBTOCR.recognize(source)    source: <img>/<canvas>/ImageBitmap
 *                               -> [{ text, score, box:{x,y,w,h}, vertical }]
 */
var TBTOCR = (function () {
  'use strict';

  var DET = { thresh: 0.3, boxThresh: 0.6, unclip: 1.5, minSide: 3, tile: 960, overlap: 128, maxCandidates: 1000 };
  var REC = { height: 48, batch: 8, maxRatio: 30, minScore: 0.5 };
  var MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

  var state = { ready: null, det: null, rec: null, chars: null, base: '' };

  function getOrt() {
    if (typeof ort !== 'undefined') return ort;
    if (typeof globalThis !== 'undefined' && globalThis.ort) return globalThis.ort;
    throw new Error('ONNX Runtime not loaded');
  }

  function fetchBuf(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('load failed: ' + url + ' (' + r.status + ')');
      return r.arrayBuffer();
    });
  }

  function init(base) {
    if (state.ready) return state.ready;
    state.base = base;
    var o = getOrt();
    o.env.wasm.wasmPaths = base + 'ort/';
    o.env.wasm.numThreads = 1;   // threads need cross-origin isolation
    o.env.wasm.proxy = false;
    o.env.logLevel = 'error';
    var opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    state.ready = Promise.all([
      fetchBuf(base + 'models/ppocrv5_mobile_det.onnx'),
      fetchBuf(base + 'models/ppocrv5_mobile_rec.onnx'),
      fetch(base + 'models/ppocrv5_dict.txt').then(function (r) { return r.text(); })
    ]).then(function (res) {
      // CTC classes: 0 = blank, 1..N = dictionary, N+1 = space.
      var dict = res[2].replace(/\r/g, '').split('\n');
      if (dict.length && dict[dict.length - 1] === '') dict.pop();
      state.chars = ['', ].concat(dict, [' ']);
      return o.InferenceSession.create(new Uint8Array(res[0]), opts).then(function (det) {
        state.det = det;
        return o.InferenceSession.create(new Uint8Array(res[1]), opts);
      }).then(function (rec) { state.rec = rec; return true; });
    }).catch(function (e) { state.ready = null; throw e; });
    return state.ready;
  }

  function canvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') {
      try { return new OffscreenCanvas(w, h); } catch (e) { /* fall through */ }
    }
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }

  // Let queued messages (text translation requests) run between heavy steps.
  function yieldToEvents() { return new Promise(function (r) { setTimeout(r, 0); }); }

  function sourceSize(src) {
    return { w: src.naturalWidth || src.videoWidth || src.width, h: src.naturalHeight || src.videoHeight || src.height };
  }

  // ---------------------------------------------------------------- detection
  function detScale(W, H) {
    var tall = H > W * 1.4;
    var base = tall ? W : Math.max(W, H);
    if (base > DET.tile) return DET.tile / base;
    if (base < 480) return Math.min(2, 720 / base);
    return 1;
  }

  function toDetTensor(img, w, h) {
    var o = getOrt();
    var W = Math.max(32, Math.ceil(w / 32) * 32), H = Math.max(32, Math.ceil(h / 32) * 32);
    var n = W * H, data = new Float32Array(3 * n);  // zero = mean colour padding
    var px = img.data;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4, j = y * W + x;
        // BGR channel order, ImageNet normalisation (PaddleOCR DetResizeForTest/NormalizeImage)
        data[j] = (px[i + 2] / 255 - MEAN[0]) / STD[0];
        data[n + j] = (px[i + 1] / 255 - MEAN[1]) / STD[1];
        data[2 * n + j] = (px[i] / 255 - MEAN[2]) / STD[2];
      }
    }
    return { tensor: new o.Tensor('float32', data, [1, 3, H, W]), W: W, H: H };
  }

  /** DB post-processing: connected components -> scored, unclipped boxes. */
  function dbBoxes(prob, W, H, w, h) {
    var n = W * H, seen = new Uint8Array(n), stack = new Int32Array(n), boxes = [];
    for (var start = 0; start < n; start++) {
      if (seen[start] || prob[start] <= DET.thresh) continue;
      var sx = start % W, sy = (start / W) | 0;
      if (sx >= w || sy >= h) { seen[start] = 1; continue; }
      var top = 0, minX = sx, maxX = sx, minY = sy, maxY = sy, sum = 0, cnt = 0;
      stack[top++] = start; seen[start] = 1;
      while (top) {
        var p = stack[--top], x = p % W, y = (p / W) | 0;
        sum += prob[p]; cnt++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (x > 0 && !seen[p - 1] && prob[p - 1] > DET.thresh) { seen[p - 1] = 1; stack[top++] = p - 1; }
        if (x < W - 1 && !seen[p + 1] && prob[p + 1] > DET.thresh) { seen[p + 1] = 1; stack[top++] = p + 1; }
        if (y > 0 && !seen[p - W] && prob[p - W] > DET.thresh) { seen[p - W] = 1; stack[top++] = p - W; }
        if (y < H - 1 && !seen[p + W] && prob[p + W] > DET.thresh) { seen[p + W] = 1; stack[top++] = p + W; }
      }
      var bw = maxX - minX + 1, bh = maxY - minY + 1;
      if (Math.min(bw, bh) < DET.minSide) continue;
      if (sum / cnt < DET.boxThresh) continue;
      var d = (bw * bh * DET.unclip) / (2 * (bw + bh)); // Vatti-style unclip distance for a rectangle
      var x0 = Math.max(0, minX - d), y0 = Math.max(0, minY - d);
      var x1 = Math.min(w, maxX + 1 + d), y1 = Math.min(h, maxY + 1 + d);
      if (Math.min(x1 - x0, y1 - y0) < DET.minSide + 2) continue;
      boxes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, score: sum / cnt });
      if (boxes.length >= DET.maxCandidates) break;
    }
    return boxes;
  }

  function detect(src) {
    var sz = sourceSize(src), s = detScale(sz.w, sz.h);
    var SW = Math.max(1, Math.round(sz.w * s)), SH = Math.max(1, Math.round(sz.h * s));
    var tiles = [], step = DET.tile - DET.overlap;
    if (SH <= DET.tile) tiles.push(0);
    else for (var t = 0; ; t += step) { if (t + DET.tile >= SH) { tiles.push(Math.max(0, SH - DET.tile)); break; } tiles.push(t); }
    var c = canvas(SW, Math.min(SH, DET.tile)), ctx = c.getContext('2d', { willReadFrequently: true });
    var all = [];
    return tiles.reduce(function (p, ty, ti) {
      return p.then(yieldToEvents).then(function () {
        var th = Math.min(DET.tile, SH - ty);
        ctx.clearRect(0, 0, c.width, c.height);
        // Draw the tile region of the scaled image.
        ctx.drawImage(src, 0, ty / s, sz.w, th / s, 0, 0, SW, th);
        var img = ctx.getImageData(0, 0, SW, th);
        var inp = toDetTensor(img, SW, th);
        var feeds = {}; feeds[state.det.inputNames[0]] = inp.tensor;
        return state.det.run(feeds).then(function (out) {
          var prob = out[state.det.outputNames[0]].data;
          var lo = ti > 0 ? DET.overlap / 2 : -1, hi = ti < tiles.length - 1 ? th - DET.overlap / 2 : th + 1;
          dbBoxes(prob, inp.W, inp.H, SW, th).forEach(function (b) {
            var cy = b.y + b.h / 2;
            if (cy < lo || cy >= hi) return; // the neighbouring tile owns it
            all.push({ x: b.x / s, y: (b.y + ty) / s, w: b.w / s, h: b.h / s, score: b.score });
          });
        });
      });
    }, Promise.resolve()).then(function () {
      all.sort(function (a, b) { return (Math.abs(a.y - b.y) < Math.min(a.h, b.h) / 2) ? a.x - b.x : a.y - b.y; });
      return all;
    });
  }

  // -------------------------------------------------------------- recognition
  function decode(probs, T, C, offset) {
    var text = '', last = 0, conf = 0, k = 0;
    for (var t = 0; t < T; t++) {
      var base = offset + t * C, best = 0, bv = -Infinity;
      for (var c = 0; c < C; c++) { var v = probs[base + c]; if (v > bv) { bv = v; best = c; } }
      if (best !== 0 && best !== last) { text += state.chars[best] || ''; conf += bv; k++; }
      last = best;
    }
    return { text: text.trim(), score: k ? conf / k : 0 };
  }

  function recognizeBoxes(src, boxes) {
    var o = getOrt(), Hh = REC.height;
    var items = boxes.map(function (b, i) {
      var vertical = b.h >= b.w * 1.5 && b.h > Hh * 0.8;
      var ratio = vertical ? b.h / b.w : b.w / b.h;
      return { i: i, b: b, vertical: vertical, ratio: Math.min(REC.maxRatio, Math.max(0.3, ratio)) };
    }).sort(function (a, b) { return a.ratio - b.ratio; });
    var results = new Array(boxes.length);
    var batches = [];
    for (var i = 0; i < items.length; i += REC.batch) batches.push(items.slice(i, i + REC.batch));
    return batches.reduce(function (p, batch) {
      return p.then(yieldToEvents).then(function () {
        var maxR = Math.max(320 / Hh, batch[batch.length - 1].ratio);
        var W = Math.ceil(Hh * maxR / 8) * 8;
        var plane = Hh * W, data = new Float32Array(batch.length * 3 * plane);
        var c = canvas(W, Hh), ctx = c.getContext('2d', { willReadFrequently: true });
        batch.forEach(function (it, bi) {
          var b = it.b, tw = Math.min(W, Math.max(8, Math.ceil(Hh * it.ratio)));
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, W, Hh);
          if (it.vertical) {
            // Rotate 90° counter-clockwise (PaddleOCR rot90) so the column reads left-to-right.
            ctx.translate(0, Hh); ctx.rotate(-Math.PI / 2);
            ctx.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, Hh, tw);
          } else {
            ctx.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, tw, Hh);
          }
          var px = ctx.getImageData(0, 0, tw, Hh).data, off = bi * 3 * plane;
          for (var y = 0; y < Hh; y++) for (var x = 0; x < tw; x++) {
            var s = (y * tw + x) * 4, d = y * W + x;
            data[off + d] = px[s + 2] / 127.5 - 1;          // B
            data[off + plane + d] = px[s + 1] / 127.5 - 1;  // G
            data[off + 2 * plane + d] = px[s] / 127.5 - 1;  // R
          }
        });
        var feeds = {}; feeds[state.rec.inputNames[0]] = new o.Tensor('float32', data, [batch.length, 3, Hh, W]);
        return state.rec.run(feeds).then(function (out) {
          var t = out[state.rec.outputNames[0]], T = t.dims[1], C = t.dims[2];
          batch.forEach(function (it, bi) {
            var r = decode(t.data, T, C, bi * T * C);
            results[it.i] = { text: r.text, score: r.score, box: { x: it.b.x, y: it.b.y, w: it.b.w, h: it.b.h }, vertical: it.vertical };
          });
        });
      });
    }, Promise.resolve()).then(function () { return results; });
  }

  function recognize(src) {
    return init(state.base).then(function () { return detect(src); }).then(function (boxes) {
      if (!boxes.length) return [];
      return recognizeBoxes(src, boxes);
    }).then(function (lines) {
      return lines.filter(function (l) { return l && l.text && l.score >= REC.minScore; });
    });
  }

  return { init: init, recognize: recognize, _dbBoxes: dbBoxes, _detScale: detScale, DET: DET, REC: REC };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TBTOCR;
