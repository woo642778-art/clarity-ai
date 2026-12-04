/*
 * On-device Chinese OCR (PaddleOCR PP-OCRv5 mobile, ONNX Runtime Web / WASM).
 * No API key, no server: the models ship inside the extension.
 * Works on raw RGBA pixels, so it runs in a Web Worker as well as on a page.
 *
 *   TBTOCR.init(baseUrl)              load runtime + models (baseUrl ends with '/')
 *   TBTOCR.recognize(pixels, opts)    pixels: { data: RGBA bytes, width, height }
 *                                     opts.maxBase: detection resolution cap (px)
 *                                     -> [{ text, score, box:{x,y,w,h}, vertical }]
 *   TBTOCR.pixelsFrom(drawable)       <img>/<canvas>/ImageBitmap -> pixels (needs a canvas)
 */
var TBTOCR = (function () {
  'use strict';

  var DET = { thresh: 0.3, boxThresh: 0.6, unclip: 1.5, minSide: 3, tile: 960, overlap: 128, maxCandidates: 1000 };
  var REC = { height: 48, batch: 8, minWidth: 320, maxRatio: 30, minScore: 0.5 };
  var MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

  var state = { ready: null, det: null, rec: null, chars: null, base: '' };

  function getOrt() {
    if (typeof ort !== 'undefined') return ort;
    if (typeof self !== 'undefined' && self.ort) return self.ort;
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
      state.chars = [''].concat(dict, [' ']);
      return o.InferenceSession.create(new Uint8Array(res[0]), opts).then(function (det) {
        state.det = det;
        return o.InferenceSession.create(new Uint8Array(res[1]), opts);
      }).then(function (rec) { state.rec = rec; return true; });
    }).catch(function (e) { state.ready = null; throw e; });
    return state.ready;
  }

  // Let other work (messages, page events) run between heavy steps.
  function yieldToEvents() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /** Bilinear sample of channel c at a fractional source position (clamped). */
  function sampler(px) {
    var W = px.width, H = px.height, d = px.data;
    return function (x, y, out) {
      if (x < 0) x = 0; else if (x > W - 1) x = W - 1;
      if (y < 0) y = 0; else if (y > H - 1) y = H - 1;
      var x0 = x | 0, y0 = y | 0, x1 = x0 + 1 < W ? x0 + 1 : x0, y1 = y0 + 1 < H ? y0 + 1 : y0;
      var fx = x - x0, fy = y - y0;
      var a = (y0 * W + x0) * 4, b = (y0 * W + x1) * 4, c = (y1 * W + x0) * 4, e = (y1 * W + x1) * 4;
      for (var k = 0; k < 3; k++) {
        out[k] = (d[a + k] * (1 - fx) + d[b + k] * fx) * (1 - fy) + (d[c + k] * (1 - fx) + d[e + k] * fx) * fy;
      }
    };
  }

  // ---------------------------------------------------------------- detection
  function detScale(W, H, maxBase) {
    var tall = H > W * 1.4;
    var base = tall ? W : Math.max(W, H);
    var cap = Math.min(DET.tile, maxBase || DET.tile);
    if (base > cap) return cap / base;
    if (base < 480) return Math.min(2, 720 / base);
    return 1;
  }

  /** Normalised BGR tensor of one tile of the scaled image, padded to /32. */
  function detTensor(px, s, ty, SW, th) {
    var o = getOrt(), sample = sampler(px), rgb = [0, 0, 0], acc = [0, 0, 0];
    var W = Math.max(32, Math.ceil(SW / 32) * 32), H = Math.max(32, Math.ceil(th / 32) * 32);
    var n = W * H, data = new Float32Array(3 * n);   // zero = mean colour padding
    var inv = 1 / s, smooth = s < 0.6;                 // 4-tap average when shrinking a lot
    var q = 0.25 * inv;
    for (var y = 0; y < th; y++) {
      var sy = (y + ty + 0.5) * inv - 0.5;
      for (var x = 0; x < SW; x++) {
        var sx = (x + 0.5) * inv - 0.5;
        if (smooth) {
          acc[0] = acc[1] = acc[2] = 0;
          sample(sx - q, sy - q, rgb); acc[0] += rgb[0]; acc[1] += rgb[1]; acc[2] += rgb[2];
          sample(sx + q, sy - q, rgb); acc[0] += rgb[0]; acc[1] += rgb[1]; acc[2] += rgb[2];
          sample(sx - q, sy + q, rgb); acc[0] += rgb[0]; acc[1] += rgb[1]; acc[2] += rgb[2];
          sample(sx + q, sy + q, rgb); acc[0] += rgb[0]; acc[1] += rgb[1]; acc[2] += rgb[2];
          rgb[0] = acc[0] / 4; rgb[1] = acc[1] / 4; rgb[2] = acc[2] / 4;
        } else sample(sx, sy, rgb);
        var j = y * W + x;
        // BGR channel order, ImageNet normalisation (PaddleOCR DetResizeForTest/NormalizeImage)
        data[j] = (rgb[2] / 255 - MEAN[0]) / STD[0];
        data[n + j] = (rgb[1] / 255 - MEAN[1]) / STD[1];
        data[2 * n + j] = (rgb[0] / 255 - MEAN[2]) / STD[2];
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

  function detect(px, maxBase) {
    var s = detScale(px.width, px.height, maxBase);
    var SW = Math.max(1, Math.round(px.width * s)), SH = Math.max(1, Math.round(px.height * s));
    var tiles = [], step = DET.tile - DET.overlap;
    if (SH <= DET.tile) tiles.push(0);
    else for (var t = 0; ; t += step) { if (t + DET.tile >= SH) { tiles.push(Math.max(0, SH - DET.tile)); break; } tiles.push(t); }
    var all = [];
    return tiles.reduce(function (p, ty, ti) {
      return p.then(yieldToEvents).then(function () {
        var th = Math.min(DET.tile, SH - ty);
        var inp = detTensor(px, s, ty, SW, th);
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

  function recognizeBoxes(px, boxes) {
    var o = getOrt(), Hh = REC.height, sample = sampler(px), rgb = [0, 0, 0];
    var items = boxes.map(function (b, i) {
      var vertical = b.h >= b.w * 1.5 && b.h > Hh * 0.8;
      var ratio = vertical ? b.h / b.w : b.w / b.h;
      return { i: i, b: b, vertical: vertical, ratio: Math.min(REC.maxRatio, Math.max(0.3, ratio)) };
    }).sort(function (a, b) { return a.ratio - b.ratio; });
    var results = new Array(boxes.length), batches = [];
    for (var i = 0; i < items.length; i += REC.batch) batches.push(items.slice(i, i + REC.batch));
    return batches.reduce(function (p, batch) {
      return p.then(yieldToEvents).then(function () {
        var maxR = Math.max(REC.minWidth / Hh, batch[batch.length - 1].ratio);
        var W = Math.ceil(Hh * maxR / 8) * 8;
        var plane = Hh * W, data = new Float32Array(batch.length * 3 * plane); // zero padding = grey
        batch.forEach(function (it, bi) {
          var b = it.b, tw = Math.min(W, Math.max(8, Math.ceil(Hh * it.ratio))), off = bi * 3 * plane;
          for (var y = 0; y < Hh; y++) for (var x = 0; x < tw; x++) {
            if (it.vertical) {
              // Rotate 90° counter-clockwise (PaddleOCR rot90): the column reads left-to-right.
              sample(b.x + b.w - (y + 0.5) * b.w / Hh - 0.5, b.y + (x + 0.5) * b.h / tw - 0.5, rgb);
            } else {
              sample(b.x + (x + 0.5) * b.w / tw - 0.5, b.y + (y + 0.5) * b.h / Hh - 0.5, rgb);
            }
            var d = y * W + x;
            data[off + d] = rgb[2] / 127.5 - 1;              // B
            data[off + plane + d] = rgb[1] / 127.5 - 1;      // G
            data[off + 2 * plane + d] = rgb[0] / 127.5 - 1;  // R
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

  function recognize(px, opts) {
    opts = opts || {};
    if (!state.ready) return Promise.reject(new Error('OCR not initialised'));
    return state.ready.then(function () { return detect(px, opts.maxBase); }).then(function (boxes) {
      if (!boxes.length) return [];
      return recognizeBoxes(px, boxes);
    }).then(function (lines) {
      return lines.filter(function (l) { return l && l.text && l.score >= REC.minScore; });
    });
  }

  function pixelsFrom(src) {
    var w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, c;
    if (typeof OffscreenCanvas !== 'undefined') { try { c = new OffscreenCanvas(w, h); } catch (e) { c = null; } }
    if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; }
    var ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(src, 0, 0, w, h);
    var d = ctx.getImageData(0, 0, w, h);
    return { data: d.data, width: w, height: h };
  }

  return { init: init, recognize: recognize, pixelsFrom: pixelsFrom,
    _dbBoxes: dbBoxes, _detScale: detScale, _sampler: sampler, DET: DET, REC: REC };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TBTOCR;
