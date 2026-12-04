/*
 * Taobao Korean Translator - shared core.
 * Loaded in the background page, the popup and every content script.
 * Pure helpers + network translation/OCR engines. No DOM writes here.
 */
var TBT = (function () {
  'use strict';

  var VERSION = '1.0.0';

  var DEFAULTS = {
    enabled: true,            // master switch
    showOriginal: false,      // show original Chinese instead of translation
    engine: 'google-free',    // 'google-free' | 'google-cloud'
    cloudKey: '',             // Google Cloud API key (Translation and/or Vision)
    imageMode: 'auto',        // 'off' | 'manual' | 'auto'
    autoThumbs: false,        // auto-translate small images (thumbnails) too
    ocrEngine: 'google-vision', // 'google-vision' | 'ocrspace'
    ocrSpaceKey: '',          // OCR.space API key
    searchAuto: true,         // translate Korean search queries to Chinese
    inputHelper: true,        // Korean->Chinese bar for text fields (chat)
    fab: true                 // floating control button
  };

  // ---------- language detection ----------
  var HAN_RE = /[㐀-䶿一-鿿豈-﫿]/;
  var HANGUL_RE = /[ᄀ-ᇿ㄰-㆏가-힯]/;

  function hasHan(s) { return !!s && HAN_RE.test(s); }
  function hasHangul(s) { return !!s && HANGUL_RE.test(s); }

  // ---------- Taobao glossary (exact UI strings, zh -> ko) ----------
  // Machine translation renders many shop terms literally ("baby", "kiss");
  // exact matches are replaced with the commonly used Korean wording.
  var GLOSSARY = {
    '包邮': '무료배송', '免邮': '무료배송', '全国包邮': '전국 무료배송',
    '已售': '판매', '月销': '월 판매', '销量': '판매량', '付款': '결제', '人付款': '명 결제',
    '天猫': '티몰', '淘宝': '타오바오', '天猫超市': '티몰 마트', '旗舰店': '공식 스토어',
    '旺旺': '왕왕(판매자 채팅)', '阿里旺旺': '왕왕(판매자 채팅)', '客服': '고객센터',
    '联系客服': '판매자 문의', '联系卖家': '판매자 문의', '掌柜': '판매자', '卖家': '판매자',
    '宝贝': '상품', '宝贝详情': '상품 상세', '商品详情': '상품 상세', '图文详情': '상세 이미지',
    '宝贝评价': '상품 리뷰', '评价': '리뷰', '买家秀': '구매자 사진', '问大家': '구매자 Q&A',
    '店铺': '스토어', '进店': '스토어 방문', '进入店铺': '스토어 방문', '关注': '팔로우',
    '收藏': '찜', '加入购物车': '장바구니 담기', '加购物车': '장바구니 담기', '购物车': '장바구니',
    '立即购买': '바로 구매', '马上抢': '바로 구매', '领券购买': '쿠폰 받고 구매',
    '领券': '쿠폰 받기', '优惠券': '쿠폰', '店铺券': '스토어 쿠폰', '满减': '금액별 할인',
    '券后': '쿠폰 적용가', '到手价': '최종가', '原价': '정가', '预售': '예약 판매',
    '运费': '배송비', '运费险': '반품배송비 보험', '退货宝': '반품 보장',
    '七天无理由退换': '7일 무조건 반품', '7天无理由退换': '7일 무조건 반품',
    '七天无理由': '7일 무조건 반품', '7天无理由': '7일 무조건 반품',
    '假一赔四': '가품 시 4배 보상', '正品保障': '정품 보장', '极速退款': '빠른 환불',
    '发货': '발송', '48小时发货': '48시간 내 발송', '24小时发货': '24시간 내 발송',
    '颜色分类': '색상', '尺码': '사이즈', '尺寸': '사이즈', '规格': '옵션', '数量': '수량',
    '库存': '재고', '选择': '선택', '确定': '확인', '取消': '취소', '发送': '보내기',
    '亲': '고객님', '亲亲': '고객님', '在吗': '계신가요?', '有货吗': '재고 있나요?',
    '搜索': '검색', '综合': '종합', '筛选': '필터', '价格': '가격', '首页': '홈',
    '我的淘宝': '마이 타오바오', '消息': '메시지', '订单': '주문', '全部': '전체'
  };

  function glossary(text) {
    if (!text) return null;
    var k = text.trim();
    return Object.prototype.hasOwnProperty.call(GLOSSARY, k) ? GLOSSARY[k] : null;
  }

  // ---------- helpers ----------
  function chunk(items, maxItems, maxChars) {
    var out = [], cur = [], chars = 0;
    for (var i = 0; i < items.length; i++) {
      var len = items[i].length;
      if (cur.length && (cur.length >= maxItems || chars + len > maxChars)) {
        out.push(cur); cur = []; chars = 0;
      }
      cur.push(items[i]); chars += len;
    }
    if (cur.length) out.push(cur);
    return out;
  }

  var ENTITY_MAP = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ' };
  function decodeEntities(s, original) {
    if (typeof s !== 'string' || s.indexOf('&') < 0) return s;
    if (original && /&(amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/i.test(original)) return s;
    return s.replace(/&(amp|lt|gt|quot|nbsp|#39|#x27);/gi, function (m) {
      return ENTITY_MAP[m.toLowerCase()] || m;
    }).replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(+d); });
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error((label || 'request') + ' timeout')); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  function fetchJson(url, opts, ms) {
    return withTimeout(fetch(url, opts || {}), ms || 15000, 'fetch').then(function (r) {
      return r.text().then(function (txt) {
        if (!r.ok) {
          var msg = 'HTTP ' + r.status;
          try { var j = JSON.parse(txt); if (j && j.error && j.error.message) msg += ': ' + j.error.message; } catch (e) { /* not json */ }
          throw new Error(msg);
        }
        try { return JSON.parse(txt); } catch (e) { throw new Error('Unexpected response (blocked or rate-limited)'); }
      });
    });
  }

  function mapLimit(items, limit, fn) {
    var results = new Array(items.length), idx = 0;
    function worker() {
      if (idx >= items.length) return Promise.resolve();
      var i = idx++;
      return Promise.resolve(fn(items[i], i)).then(function (v) { results[i] = v; return worker(); });
    }
    var workers = [];
    for (var w = 0; w < Math.min(limit, items.length); w++) workers.push(worker());
    return Promise.all(workers).then(function () { return results; });
  }

  // ---------- Google (free web endpoint) ----------
  var GT = 'https://translate.googleapis.com/translate_a/';

  // Parse the batch endpoint. Known shapes: ["a","b"] when sl is fixed,
  // [["a","zh-CN"],["b","zh-CN"]] when sl=auto, and for one q sometimes "a"
  // or ["a","zh-CN"]. Returns null when the shape cannot be trusted.
  function parseBatch(data, n) {
    if (typeof data === 'string') return n === 1 ? [data] : null;
    if (!Array.isArray(data)) return null;
    if (n === 1 && data.length === 2 && typeof data[0] === 'string' && typeof data[1] === 'string' && /^[a-z]{2,3}(-[A-Za-z]+)?$/.test(data[1])) {
      return [data[0]];
    }
    if (data.length !== n) return null;
    var out = [];
    for (var i = 0; i < n; i++) {
      var e = data[i];
      if (typeof e === 'string') out.push(e);
      else if (Array.isArray(e) && typeof e[0] === 'string') out.push(e[0]);
      else return null;
    }
    return out;
  }

  // Parse translate_a/single?dt=t : [[["tr","src",...],...], ...]
  function parseSingle(data) {
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    var s = '';
    for (var i = 0; i < data[0].length; i++) {
      var seg = data[0][i];
      if (Array.isArray(seg) && typeof seg[0] === 'string') s += seg[0];
    }
    return s || null;
  }

  function googleFreeSingle(text, sl, tl) {
    var url = GT + 'single?client=gtx&dt=t&sl=' + encodeURIComponent(sl) + '&tl=' + encodeURIComponent(tl) + '&q=' + encodeURIComponent(text);
    return fetchJson(url, null, 12000).then(function (d) {
      var r = parseSingle(d);
      if (r == null) throw new Error('Unexpected translation response');
      return r;
    });
  }

  function googleFreeBatch(texts, sl, tl) {
    var body = texts.map(function (t) { return 'q=' + encodeURIComponent(t); }).join('&');
    var url = GT + 't?client=gtx&sl=' + encodeURIComponent(sl) + '&tl=' + encodeURIComponent(tl);
    return fetchJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: body
    }, 15000).then(function (d) {
      var r = parseBatch(d, texts.length);
      if (!r) throw new Error('batch-shape');
      return r;
    }).catch(function () {
      // Fall back to one request per string (slower, but stable format).
      return mapLimit(texts, 4, function (t) { return googleFreeSingle(t, sl, tl); });
    });
  }

  // ---------- Google Cloud Translation v2 (API key) ----------
  function googleCloudBatch(texts, sl, tl, key) {
    if (!key) return Promise.reject(new Error('Google Cloud API 키가 없습니다'));
    var payload = { q: texts, target: tl, format: 'text' };
    if (sl && sl !== 'auto') payload.source = sl;
    return fetchJson('https://translation.googleapis.com/language/translate/v2?key=' + encodeURIComponent(key), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
    }, 15000).then(function (d) {
      var tr = d && d.data && d.data.translations;
      if (!Array.isArray(tr) || tr.length !== texts.length) throw new Error('Unexpected Cloud Translation response');
      return tr.map(function (x) { return x.translatedText; });
    });
  }

  /**
   * Translate an array of strings. Returns an array of the same length.
   * sl: 'auto' | 'zh-CN' | 'ko', tl: 'ko' | 'zh-CN'
   */
  function translateTexts(texts, sl, tl, settings) {
    settings = settings || DEFAULTS;
    var out = new Array(texts.length), todo = [], todoIdx = [];
    for (var i = 0; i < texts.length; i++) {
      var g = tl === 'ko' ? glossary(texts[i]) : null;
      if (g != null) out[i] = g;
      else { todo.push(texts[i]); todoIdx.push(i); }
    }
    if (!todo.length) return Promise.resolve(out);
    var groups = chunk(todo, 40, 3500);
    var useCloud = settings.engine === 'google-cloud' && settings.cloudKey;
    return mapLimit(groups, 2, function (g) {
      return useCloud ? googleCloudBatch(g, sl, tl, settings.cloudKey) : googleFreeBatch(g, sl, tl);
    }).then(function (res) {
      var flat = [].concat.apply([], res);
      for (var j = 0; j < flat.length; j++) out[todoIdx[j]] = decodeEntities(flat[j], todo[j]);
      return out;
    });
  }

  // ---------- OCR ----------
  function bboxOf(vertices) {
    var xs = [], ys = [];
    (vertices || []).forEach(function (v) { xs.push(v.x || 0); ys.push(v.y || 0); });
    if (!xs.length) return null;
    var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
    return { x: x0, y: y0, w: Math.max.apply(null, xs) - x0, h: Math.max.apply(null, ys) - y0 };
  }
  function unionBox(a, b) {
    if (!a) return b; if (!b) return a;
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }

  /**
   * Convert a Vision API fullTextAnnotation into blocks:
   * [{ text, box:{x,y,w,h}, lines:[{text, box}] }]
   */
  function parseVision(resp) {
    var r = resp && resp.responses && resp.responses[0];
    if (r && r.error) throw new Error('Vision: ' + (r.error.message || 'error'));
    var fta = r && r.fullTextAnnotation;
    var blocks = [];
    if (!fta || !fta.pages) return blocks;
    fta.pages.forEach(function (page) {
      (page.blocks || []).forEach(function (block) {
        (block.paragraphs || []).forEach(function (para) {
          var lines = [], line = { text: '', box: null };
          (para.words || []).forEach(function (word) {
            (word.symbols || []).forEach(function (sym) {
              line.text += sym.text || '';
              line.box = unionBox(line.box, bboxOf(sym.boundingBox && sym.boundingBox.vertices));
              var br = sym.property && sym.property.detectedBreak && sym.property.detectedBreak.type;
              if (br === 'SPACE' || br === 'SURE_SPACE') line.text += ' ';
              if (br === 'EOL_SURE_SPACE' || br === 'LINE_BREAK' || br === 'HYPHEN') {
                if (line.text.trim()) lines.push({ text: line.text.trim(), box: line.box });
                line = { text: '', box: null };
              }
            });
          });
          if (line.text.trim()) lines.push({ text: line.text.trim(), box: line.box });
          if (!lines.length) return;
          var box = null, text = '';
          lines.forEach(function (l) {
            box = unionBox(box, l.box);
            // Chinese lines join without spaces; latin text keeps a space.
            text += (text && /[A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(l.text)) ? ' ' + l.text : l.text;
          });
          blocks.push({ text: text, box: box || bboxOf(para.boundingBox && para.boundingBox.vertices), lines: lines.filter(function (l) { return l.box; }) });
        });
      });
    });
    return blocks.filter(function (b) { return b.box && b.box.w > 2 && b.box.h > 2; });
  }

  /** Convert OCR.space overlay lines into blocks by merging close lines. */
  function parseOcrSpace(resp) {
    if (!resp) return [];
    if (resp.IsErroredOnProcessing) {
      var em = resp.ErrorMessage;
      throw new Error('OCR.space: ' + (Array.isArray(em) ? em.join(' ') : (em || 'error')));
    }
    var lines = [];
    (resp.ParsedResults || []).forEach(function (pr) {
      var ov = pr.TextOverlay && pr.TextOverlay.Lines;
      (ov || []).forEach(function (ln) {
        var box = null, text = '';
        (ln.Words || []).forEach(function (w) {
          box = unionBox(box, { x: w.Left, y: w.Top, w: w.Width, h: w.Height });
          text += (text && /[A-Za-z0-9]$/.test(text) && /^[A-Za-z0-9]/.test(w.WordText)) ? ' ' + w.WordText : w.WordText;
        });
        if (box && text) lines.push({ text: ln.LineText || text, box: box });
      });
    });
    return mergeLines(lines);
  }

  // Group lines that are vertically adjacent and horizontally overlapping.
  function mergeLines(lines) {
    lines.sort(function (a, b) { return a.box.y - b.box.y || a.box.x - b.box.x; });
    var blocks = [];
    lines.forEach(function (l) {
      var last = blocks[blocks.length - 1];
      if (last) {
        var prev = last.lines[last.lines.length - 1].box, b = l.box;
        var gap = b.y - (prev.y + prev.h);
        var overlap = Math.min(prev.x + prev.w, b.x + b.w) - Math.max(prev.x, b.x);
        var similarH = Math.abs(prev.h - b.h) < Math.max(prev.h, b.h) * 0.35;
        if (gap >= -prev.h * 0.3 && gap < prev.h * 0.6 && overlap > Math.min(prev.w, b.w) * 0.3 && similarH) {
          last.lines.push(l); last.box = unionBox(last.box, b); last.text += l.text; return;
        }
      }
      blocks.push({ text: l.text, box: l.box, lines: [l] });
    });
    return blocks;
  }

  function ocrGoogleVision(base64, key) {
    if (!key) return Promise.reject(new Error('Google Cloud API 키가 필요합니다 (설정에서 입력)'));
    return fetchJson('https://vision.googleapis.com/v1/images:annotate?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests: [{
        image: { content: base64 },
        features: [{ type: 'TEXT_DETECTION' }],
        imageContext: { languageHints: ['zh', 'zh-Hant', 'en'] }
      }] })
    }, 30000).then(parseVision);
  }

  function ocrSpace(base64, key) {
    if (!key) return Promise.reject(new Error('OCR.space API 키가 필요합니다 (설정에서 입력)'));
    var fd = new FormData();
    fd.append('apikey', key);
    fd.append('language', 'chs');
    fd.append('isOverlayRequired', 'true');
    fd.append('OCREngine', '1');
    fd.append('scale', 'true');
    fd.append('base64Image', 'data:image/jpeg;base64,' + base64);
    return fetchJson('https://api.ocr.space/parse/image', { method: 'POST', body: fd }, 40000).then(parseOcrSpace);
  }

  function ocr(base64, settings) {
    settings = settings || DEFAULTS;
    if (settings.ocrEngine === 'ocrspace') return ocrSpace(base64, settings.ocrSpaceKey);
    return ocrGoogleVision(base64, settings.cloudKey);
  }

  function ocrReady(settings) {
    if (!settings) return false;
    return settings.ocrEngine === 'ocrspace' ? !!settings.ocrSpaceKey : !!settings.cloudKey;
  }

  // ---------- search query handling ----------
  var QUERY_KEYS = ['q', 'keyword', 'keywords', 'k', 'key', 'query', 'searchKey', 'search_key', 'searchText', 'kw'];

  /** Find the first query param that contains Hangul. Returns {where,key,value} or null. */
  function findKoreanQuery(href) {
    var u;
    try { u = new URL(href); } catch (e) { return null; }
    for (var i = 0; i < QUERY_KEYS.length; i++) {
      var v = u.searchParams.get(QUERY_KEYS[i]);
      if (v && hasHangul(v)) return { where: 'search', key: QUERY_KEYS[i], value: v };
    }
    var h = u.hash, qi = h.indexOf('?');
    if (qi >= 0) {
      var hp = new URLSearchParams(h.slice(qi + 1));
      for (var j = 0; j < QUERY_KEYS.length; j++) {
        var hv = hp.get(QUERY_KEYS[j]);
        if (hv && hasHangul(hv)) return { where: 'hash', key: QUERY_KEYS[j], value: hv };
      }
    }
    return null;
  }

  function replaceQuery(href, found, translated) {
    var u = new URL(href);
    if (found.where === 'search') {
      u.searchParams.set(found.key, translated);
      return u.toString();
    }
    var h = u.hash, qi = h.indexOf('?');
    var hp = new URLSearchParams(h.slice(qi + 1));
    hp.set(found.key, translated);
    u.hash = h.slice(0, qi + 1) + hp.toString();
    return u.toString();
  }

  // ---------- extension API wrapper (chrome callbacks or browser promises) ----------
  function ext() {
    try { return (typeof browser !== 'undefined' && browser.runtime) ? browser : (typeof chrome !== 'undefined' ? chrome : null); }
    catch (e) { return null; }
  }

  function callApi(obj, method, args, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () { finish(false, new Error(method + ' timeout')); }, ms || 8000);
      function finish(ok, v) { if (done) return; done = true; clearTimeout(t); ok ? resolve(v) : reject(v); }
      if (!obj || typeof obj[method] !== 'function') { finish(false, new Error(method + ' unavailable')); return; }
      var cb = function (v) {
        var le; try { var a = ext(); le = a && a.runtime && a.runtime.lastError; } catch (e) { /* ignore */ }
        if (le) finish(false, new Error(le.message || String(le))); else finish(true, v);
      };
      try {
        var r = obj[method].apply(obj, args.concat([cb]));
        if (r && typeof r.then === 'function') r.then(function (v) { finish(true, v); }, function (e) { finish(false, e); });
      } catch (e) {
        // Promise-only implementations reject the extra callback argument.
        try {
          var r2 = obj[method].apply(obj, args);
          if (r2 && typeof r2.then === 'function') r2.then(function (v) { finish(true, v); }, function (e2) { finish(false, e2); });
          else finish(true, r2);
        } catch (e3) { finish(false, e3); }
      }
    });
  }

  function loadSettings() {
    var a = ext();
    return callApi(a && a.storage && a.storage.local, 'get', [['settings']], 4000).then(function (r) {
      var s = {}, k;
      for (k in DEFAULTS) s[k] = DEFAULTS[k];
      var saved = r && r.settings;
      if (saved) for (k in saved) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k)) s[k] = saved[k];
      return s;
    }).catch(function () {
      var s = {}; for (var k in DEFAULTS) s[k] = DEFAULTS[k]; return s;
    });
  }

  function saveSettings(s) {
    var a = ext();
    return callApi(a && a.storage && a.storage.local, 'set', [{ settings: s }], 4000);
  }

  function sendMessage(msg, ms) {
    var a = ext();
    return callApi(a && a.runtime, 'sendMessage', [msg], ms || 20000).then(function (r) {
      if (!r) throw new Error('no response from background');
      if (!r.ok) throw new Error(r.error || 'background error');
      return r.result;
    });
  }

  return {
    VERSION: VERSION, DEFAULTS: DEFAULTS, GLOSSARY: GLOSSARY,
    hasHan: hasHan, hasHangul: hasHangul, glossary: glossary, chunk: chunk,
    decodeEntities: decodeEntities, parseBatch: parseBatch, parseSingle: parseSingle,
    translateTexts: translateTexts, parseVision: parseVision, parseOcrSpace: parseOcrSpace,
    mergeLines: mergeLines, ocr: ocr, ocrReady: ocrReady,
    findKoreanQuery: findKoreanQuery, replaceQuery: replaceQuery,
    ext: ext, callApi: callApi, loadSettings: loadSettings, saveSettings: saveSettings,
    sendMessage: sendMessage, mapLimit: mapLimit
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TBT;
