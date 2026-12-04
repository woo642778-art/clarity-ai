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

  function fetchImage(msg) {
    var url = msg.url;
    if (!/^https?:\/\//.test(url)) return Promise.reject(new Error('unsupported image url'));
    return fetch(url, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('image HTTP ' + r.status);
      return r.blob();
    }).then(blobToDataUrl);
  }

  // ---- on-device OCR (one job at a time: a WASM session is single-threaded) ----
  var ocrChain = Promise.resolve();
  function serial(fn) {
    var p = ocrChain.then(fn, fn);
    ocrChain = p.catch(function () { /* keep the chain alive */ });
    return p;
  }

  function decodeImage(url) {
    return fetch(url, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('image HTTP ' + r.status);
      return r.blob();
    }).then(function (blob) {
      if (typeof createImageBitmap === 'function') {
        return createImageBitmap(blob).catch(function () { return loadViaImg(blob); });
      }
      return loadViaImg(blob);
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

  function ocrImage(msg) {
    var key = msg.url;
    return loadCaches().then(function () {
      if (key && imgCache[key]) return imgCache[key];
      return serial(function () {
        return TBTOCR.init(api.runtime.getURL('')).then(function () {
          return decodeImage(msg.url);
        }).then(function (img) {
          var W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
          return TBTOCR.recognize(img).then(function (lines) {
            if (img.close) img.close();
            return { w: W, h: H, lines: lines };
          });
        });
      }).then(function (r) {
        var blocks = TBT.buildBlocks(r.lines);
        var texts = blocks.map(function (b) { return b.text; });
        return (texts.length ? translate({ texts: texts, sl: 'auto', tl: 'ko' }) : Promise.resolve([])).then(function (tr) {
          var result = {
            w: r.w, h: r.h,
            blocks: blocks.map(function (b, i) {
              return { text: b.text, ko: tr[i] || '', box: b.box, vertical: b.vertical,
                lines: b.lines.map(function (l) { return { box: l.box }; }) };
            })
          };
          if (key) { imgCache[key] = result; scheduleSave(); }
          return result;
        });
      });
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
