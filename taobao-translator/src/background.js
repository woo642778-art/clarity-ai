/*
 * Background page: performs all cross-origin network work (translation,
 * image download, OCR) and keeps a persistent translation cache.
 */
(function () {
  'use strict';
  var api = TBT.ext();
  var store = api && api.storage && api.storage.local;

  var TEXT_CACHE_MAX = 6000;
  var IMG_CACHE_MAX = 300;
  var textCache = null;   // { "ko|<text>": "<translation>" }
  var imgCache = null;    // { "<url>": { w, h, blocks } }
  var saveTimer = null;

  function loadCaches() {
    if (textCache && imgCache) return Promise.resolve();
    return TBT.callApi(store, 'get', [['tcache', 'icache']], 4000).then(function (r) {
      textCache = (r && r.tcache) || {};
      imgCache = (r && r.icache) || {};
    }).catch(function () { textCache = textCache || {}; imgCache = imgCache || {}; });
  }

  function trim(obj, max) {
    var keys = Object.keys(obj);
    if (keys.length <= max) return obj;
    // Objects keep insertion order: drop the oldest entries.
    var out = {};
    keys.slice(keys.length - Math.floor(max * 0.8)).forEach(function (k) { out[k] = obj[k]; });
    return out;
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      textCache = trim(textCache, TEXT_CACHE_MAX);
      imgCache = trim(imgCache, IMG_CACHE_MAX);
      TBT.callApi(store, 'set', [{ tcache: textCache, icache: imgCache }], 6000).catch(function () { /* storage full or unavailable */ });
    }, 5000);
  }

  function translate(msg) {
    var texts = msg.texts || [], sl = msg.sl || 'auto', tl = msg.tl || 'ko';
    return Promise.all([loadCaches(), TBT.loadSettings()]).then(function (res) {
      var settings = res[1];
      var out = new Array(texts.length), missing = [], missIdx = [];
      texts.forEach(function (t, i) {
        var key = tl + '|' + t;
        if (Object.prototype.hasOwnProperty.call(textCache, key) && textCache[key]) out[i] = textCache[key];
        else { missing.push(t); missIdx.push(i); }
      });
      if (!missing.length) return out;
      return TBT.translateTexts(missing, sl, tl, settings).then(function (tr) {
        tr.forEach(function (t, j) {
          out[missIdx[j]] = t;
          if (typeof t === 'string' && t) textCache[tl + '|' + missing[j]] = t;
        });
        scheduleSave();
        return out;
      });
    });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error || new Error('read failed')); };
      fr.readAsDataURL(blob);
    });
  }

  // The page asks for the image bytes (to repaint) and for OCR at the same
  // time: download once and share the blob for a minute.
  var blobs = new Map();
  function getBlob(url) {
    if (!/^https?:\/\//.test(url)) return Promise.reject(new Error('unsupported image url'));
    var hit = blobs.get(url);
    if (hit) return hit.p;
    var p = fetch(url, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('image HTTP ' + r.status);
      return r.blob();
    });
    blobs.set(url, { p: p });
    p.catch(function () { blobs.delete(url); });
    setTimeout(function () { blobs.delete(url); }, 60000);
    if (blobs.size > 40) blobs.delete(blobs.keys().next().value);
    return p;
  }

  function fetchImage(msg) { return getBlob(msg.url).then(blobToDataUrl); }

  function decodePixels(blob) {
    var bmp = typeof createImageBitmap === 'function'
      ? createImageBitmap(blob).catch(function () { return loadViaImg(blob); })
      : loadViaImg(blob);
    return bmp.then(function (img) {
      var px = TBTOCR.pixelsFrom(img);
      if (img.close) img.close();
      return px;
    });
  }

  function loadViaImg(blob) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); resolve(im); };
      im.onerror = function () { URL.revokeObjectURL(u); reject(new Error('image decode failed')); };
      im.src = u;
    });
  }

  // ---- on-device OCR engine: a Web Worker when possible, else this thread ----
  var BASE = api.runtime.getURL('');
  var stats = { mode: '', initMs: 0, images: 0, totalMs: 0, lastError: '', queue: 0 };
  var engine = null;

  function startWorker() {
    var w;
    try { w = new Worker(BASE + 'src/ocr-worker.js'); } catch (e) {
      // Pages that host this script outside the extension origin (tests) need a same-origin wrapper.
      var src = 'self.TBT_BASE=' + JSON.stringify(BASE) + ';importScripts(' + JSON.stringify(BASE + 'src/ocr-worker.js') + ');';
      w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    }
    var seq = 0, waiting = new Map(), dead = null;
    function failAll(err) { dead = err; waiting.forEach(function (cb) { cb.reject(err); }); waiting.clear(); }
    w.onmessage = function (e) {
      var m = e.data || {}, cb = waiting.get(m.id);
      if (!cb) return;
      waiting.delete(m.id);
      if (m.ok) cb.resolve(m.result); else cb.reject(new Error(m.error));
    };
    w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); failAll(new Error('worker: ' + ((e && e.message) || 'failed'))); };
    function call(msg, transfer) {
      if (dead) return Promise.reject(dead);
      return new Promise(function (resolve, reject) {
        msg.id = ++seq; waiting.set(msg.id, { resolve: resolve, reject: reject });
        w.postMessage(msg, transfer || []);
      });
    }
    return {
      init: function () { return call({ type: 'init', base: BASE }); },
      recognize: function (px, maxBase) {
        var buf = px.data.buffer;
        return call({ type: 'recognize', buf: buf, width: px.width, height: px.height, maxBase: maxBase }, [buf]);
      },
      kill: function () { try { w.terminate(); } catch (e) { /* gone */ } }
    };
  }

  var inThread = {
    init: function () { return TBTOCR.init(BASE); },
    recognize: function (px, maxBase) { return TBTOCR.recognize(px, { maxBase: maxBase }); }
  };

  function getEngine() {
    if (engine) return engine;
    var t0 = Date.now();
    engine = Promise.resolve().then(function () {
      if (typeof Worker === 'undefined') throw new Error('no Worker');
      var w = startWorker();
      return new Promise(function (resolve, reject) {
        var t = setTimeout(function () { reject(new Error('worker init timeout')); }, 45000);
        w.init().then(function () { clearTimeout(t); resolve(); }, function (e) { clearTimeout(t); reject(e); });
      }).then(function () { stats.mode = 'worker'; return w; }, function (err) { w.kill(); throw err; });
    }).catch(function (err) {
      stats.lastError = 'worker unavailable: ' + ((err && err.message) || err);
      return inThread.init().then(function () { stats.mode = 'main'; return inThread; });
    }).then(function (e) { stats.initMs = Date.now() - t0; return e; }, function (err) {
      engine = null; stats.lastError = String((err && err.message) || err); throw err;
    });
    return engine;
  }

  // One recognition at a time (single WASM session); others wait in order.
  var ocrChain = Promise.resolve();
  function serial(fn) {
    stats.queue++;
    var p = ocrChain.then(fn, fn);
    ocrChain = p.catch(function () { /* keep the chain alive */ });
    return p.then(function (v) { stats.queue--; return v; }, function (e) { stats.queue--; throw e; });
  }

  function ocrWarm() { return getEngine().then(function () { return stats.mode; }); }

  var ocrJobs = new Map(); // url|maxBase -> in-flight promise (dedupe)

  function ocrImage(msg) {
    var key = TBT.imageKey(msg.url), maxBase = Math.max(320, Math.min(960, +msg.maxBase || 960));
    var need = (+msg.naturalWidth || 0) * 0.9;
    return loadCaches().then(function () {
      var c = key && imgCache[key];
      if (c && (c.maxBase || 960) >= maxBase && c.w >= need) return c;
      var jk = key + '|' + maxBase;
      if (ocrJobs.has(jk)) return ocrJobs.get(jk);
      var job = Promise.all([getEngine(), getBlob(msg.url).then(decodePixels)]).then(function (r) {
        var eng = r[0], px = r[1], W = px.width, H = px.height;
        return serial(function () {
          var t0 = Date.now();
          return eng.recognize(px, maxBase).then(function (lines) {
            stats.images++; stats.totalMs += Date.now() - t0;
            return { w: W, h: H, lines: lines };
          });
        });
      }).then(function (r) {
        var blocks = TBT.buildBlocks(r.lines);
        var texts = blocks.map(function (b) { return b.text; });
        return (texts.length ? translate({ texts: texts, sl: 'auto', tl: 'ko' }) : Promise.resolve([])).then(function (tr) {
          var result = {
            w: r.w, h: r.h, maxBase: maxBase,
            blocks: blocks.map(function (b, i) {
              return { text: b.text, ko: tr[i] || '', box: b.box, vertical: b.vertical,
                lines: b.lines.map(function (l) { return { box: l.box }; }) };
            })
          };
          // Cache only complete results so a failed translation is retried later.
          if (key && result.blocks.every(function (b) { return b.ko; })) { imgCache[key] = result; scheduleSave(); }
          return result;
        });
      }).catch(function (err) { stats.lastError = String((err && err.message) || err); throw err; });
      ocrJobs.set(jk, job);
      job.then(function () { ocrJobs.delete(jk); }, function () { ocrJobs.delete(jk); });
      return job;
    });
  }

  function diag() {
    return loadCaches().then(function () {
      return { version: TBT.VERSION, engine: TBT.engineInfo(), ocr: {
        mode: stats.mode || '대기', initMs: stats.initMs, images: stats.images,
        avgMs: stats.images ? Math.round(stats.totalMs / stats.images) : 0, queue: stats.queue, lastError: stats.lastError },
        cache: { texts: Object.keys(textCache).length, images: Object.keys(imgCache).length } };
    });
  }

  function clearCache() {
    textCache = {}; imgCache = {};
    return TBT.callApi(store, 'set', [{ tcache: {}, icache: {} }], 4000).then(function () { return true; });
  }

  function cacheStats() {
    return loadCaches().then(function () {
      return { texts: Object.keys(textCache).length, images: Object.keys(imgCache).length };
    });
  }

  function handle(msg) {
    switch (msg && msg.type) {
      case 'translate': return translate(msg);
      case 'fetchImage': return fetchImage(msg);
      case 'ocrImage': return ocrImage(msg);
      case 'ocrWarm': return ocrWarm();
      case 'diag': return diag();
      case 'clearCache': return clearCache();
      case 'cacheStats': return cacheStats();
      case 'ping': return Promise.resolve({ version: TBT.VERSION });
      default: return Promise.reject(new Error('unknown message'));
    }
  }

  if (api && api.runtime && api.runtime.onMessage) {
    api.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      handle(msg).then(function (result) {
        sendResponse({ ok: true, result: result });
      }, function (err) {
        sendResponse({ ok: false, error: (err && err.message) || String(err) });
      });
      return true; // keep the channel open for the async response
    });
  }
})();
