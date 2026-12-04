/*
 * Web Worker host for the OCR engine, so recognition never blocks the
 * background page (which also answers text-translation requests).
 * Messages: {id, type:'init', base} | {id, type:'recognize', buf, width, height, maxBase}
 */
(function () {
  'use strict';
  var base = self.TBT_BASE || String(self.location.href).replace(/src\/ocr-worker\.js.*$/, '');
  if (typeof TBTOCR === 'undefined') importScripts(base + 'ort/ort.wasm.min.js', base + 'src/ocr.js');

  self.onmessage = function (e) {
    var m = e.data || {};
    var job = m.type === 'init'
      ? TBTOCR.init(m.base || base).then(function () { return true; })
      : TBTOCR.recognize({ data: new Uint8ClampedArray(m.buf), width: m.width, height: m.height }, { maxBase: m.maxBase });
    job.then(function (result) { self.postMessage({ id: m.id, ok: true, result: result }); },
      function (err) { self.postMessage({ id: m.id, ok: false, error: String((err && err.message) || err) }); });
  };
})();
