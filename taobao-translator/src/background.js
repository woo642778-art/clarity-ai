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
        if (Object.prototype.hasOwnProperty.call(textCache, key)) out[i] = textCache[key];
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

  function ocrImage(msg) {
    return Promise.all([loadCaches(), TBT.loadSettings()]).then(function (res) {
      var settings = res[1];
      var key = msg.cacheKey;
      if (key && imgCache[key]) return imgCache[key];
      if (!TBT.ocrReady(settings)) throw new Error('이미지 번역용 OCR API 키가 설정되지 않았습니다');
      return TBT.ocr(msg.base64, settings).then(function (blocks) {
        var han = blocks.filter(function (b) { return TBT.hasHan(b.text); });
        var texts = han.map(function (b) { return b.text; });
        return (texts.length ? translate({ texts: texts, sl: 'auto', tl: 'ko' }) : Promise.resolve([])).then(function (tr) {
          var result = {
            w: msg.w, h: msg.h,
            blocks: han.map(function (b, i) {
              return { text: b.text, ko: tr[i] || '', box: b.box, lines: b.lines.map(function (l) { return { box: l.box }; }) };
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
