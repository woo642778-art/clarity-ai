/*
 * Taobao Korean Translator - shared core.
 * Loaded in the background page, the popup and every content script.
 * Pure helpers + network translation/OCR engines. No DOM writes here.
 */
var TBT = (function () {
  'use strict';

  var VERSION = '1.3.0';

  var DEFAULTS = {
    enabled: true,            // master switch
    showOriginal: false,      // show original Chinese instead of translation
    engine: 'auto',           // 'auto' (Google, then Microsoft) | 'google' | 'microsoft'
    imageMode: 'auto',        // 'off' | 'manual' | 'auto'
    autoThumbs: true,         // auto-translate small images (thumbnails) too
    searchAuto: true,         // translate Korean search queries to Chinese
    inputHelper: true,        // preview bar with the translation while typing in a text field
    chatAuto: true,           // translate Korean/English chat messages when they are sent
    chatTarget: 'zh-CN',      // language sent to the seller: 'zh-CN' | 'en'
    fab: true                 // floating control button
  };

  // ---------- language detection ----------
  var HAN_RE = /[㐀-䶿一-鿿豈-﫿]/;
  var HANGUL_RE = /[ᄀ-ᇿ㄰-㆏가-힯]/;

  function hasHan(s) { return !!s && HAN_RE.test(s); }
  function hasHangul(s) { return !!s && HANGUL_RE.test(s); }

  /** Language of a message the user typed: 'ko', 'en', or null (Chinese, numbers, emoji only). */
  function sourceLang(s) {
    if (!s) return null;
    if (hasHangul(s)) return 'ko';
    if (hasHan(s)) return null;
    var letters = s.match(/[A-Za-z]/g);
    return letters && letters.length >= 3 && /[A-Za-z]{2,}/.test(s) ? 'en' : null;
  }

  /** What to do with an outgoing message: { sl, tl } to translate, or null to send as typed. */
  function chatPlan(s, target) {
    var src = sourceLang(s), tl = target === 'en' ? 'en' : 'zh-CN';
    if (!src || (src === 'en' && tl === 'en')) return null;
    // 'auto' copes with mixed input such as a pasted Chinese product name in a Korean question.
    return { src: src, sl: 'auto', tl: tl };
  }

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

  function httpStatus(err) {
    var m = /HTTP (\d{3})/.exec(String(err && err.message));
    return m ? +m[1] : 0;
  }
  // Rate limits and blocks: switch engine instead of hammering per-string requests.
  function isBlocked(err) { var s = httpStatus(err); return s === 429 || s === 403 || s === 503; }

  // Several strings in one `single` request, separated by newlines. Google keeps
  // line breaks, so the translation splits back into the same number of parts.
  function googleJoined(texts, sl, tl) {
    var joined = texts.map(function (t) { return t.replace(/[\r\n\u2028\u2029]+/g, ' '); }).join('\n');
    var url = GT + 'single?client=gtx&dt=t&sl=' + encodeURIComponent(sl) + '&tl=' + encodeURIComponent(tl);
    return fetchJson(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: 'q=' + encodeURIComponent(joined)
    }, 15000).then(function (d) {
      var r = parseSingle(d);
      if (r == null) throw new Error('Unexpected translation response');
      var parts = r.replace(/\r/g, '').split('\n');
      while (parts.length > texts.length && parts[parts.length - 1].trim() === '') parts.pop();
      if (parts.length !== texts.length) throw new Error('joined-count');
      return parts.map(function (x) { return x.trim(); });
    });
  }

  var batchBrokenUntil = 0;   // the `t` endpoint answered in an unknown shape

  function googleFreeBatch(texts, sl, tl) {
    function perItem() { return mapLimit(texts, 3, function (t) { return googleFreeSingle(t, sl, tl); }); }
    function joined() {
      if (texts.length === 1) return perItem();
      return googleJoined(texts, sl, tl).catch(function (err) {
        if (isBlocked(err)) throw err;
        return perItem();
      });
    }
    if (Date.now() < batchBrokenUntil) return joined();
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
    }).catch(function (err) {
      if (isBlocked(err)) throw err;
      batchBrokenUntil = Date.now() + 30 * 60000;
      return joined();
    });
  }

  // ---------- Microsoft Translator (Edge's keyless endpoint) ----------
  var msToken = null, msTokenExp = 0;
  var MS_LANG = { 'zh-CN': 'zh-Hans', 'ko': 'ko', 'auto': '' };

  function msAuth() {
    var now = Date.now();
    if (msToken && now < msTokenExp) return Promise.resolve(msToken);
    return withTimeout(fetch('https://edge.microsoft.com/translate/auth'), 10000, 'auth').then(function (r) {
      if (!r.ok) throw new Error('Microsoft auth HTTP ' + r.status);
      return r.text();
    }).then(function (tok) {
      tok = (tok || '').trim();
      if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(tok)) throw new Error('Microsoft auth: unexpected token');
      var exp = now + 8 * 60000;
      try {
        var payload = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.exp) exp = Math.min(exp, payload.exp * 1000 - 60000);
      } catch (e) { /* keep default lifetime */ }
      msToken = tok; msTokenExp = exp;
      return tok;
    });
  }

  function microsoftBatch(texts, sl, tl) {
    return msAuth().then(function (tok) {
      var from = MS_LANG[sl] != null ? MS_LANG[sl] : sl;
      var url = 'https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&textType=plain&to=' +
        encodeURIComponent(MS_LANG[tl] || tl) + (from ? '&from=' + encodeURIComponent(from) : '');
      return fetchJson(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
        body: JSON.stringify(texts.map(function (t) { return { Text: t }; }))
      }, 15000);
    }).then(function (d) {
      if (!Array.isArray(d) || d.length !== texts.length) throw new Error('Unexpected Microsoft response');
      return d.map(function (x) { return x && x.translations && x.translations[0] ? x.translations[0].text : ''; });
    }).catch(function (e) { msToken = null; throw e; });
  }

  // When Google fails (rate limit, format change), use Microsoft for a while.
  var googleDownUntil = 0;

  var lastEngine = '';
  function used(name) { return function (r) { lastEngine = name; return r; }; }

  function engineBatch(texts, sl, tl, engine) {
    if (engine === 'microsoft') return microsoftBatch(texts, sl, tl).then(used('microsoft'));
    if (engine === 'google') return googleFreeBatch(texts, sl, tl).then(used('google'));
    if (Date.now() < googleDownUntil) {
      return microsoftBatch(texts, sl, tl).then(used('microsoft'))
        .catch(function () { return googleFreeBatch(texts, sl, tl).then(used('google')); });
    }
    return googleFreeBatch(texts, sl, tl).then(used('google')).catch(function (err) {
      googleDownUntil = Date.now() + (isBlocked(err) ? 10 : 3) * 60000;
      return microsoftBatch(texts, sl, tl).then(used('microsoft')).catch(function () { throw err; });
    });
  }

  function engineInfo() {
    var now = Date.now();
    return { last: lastEngine, googlePausedSec: Math.max(0, Math.round((googleDownUntil - now) / 1000)),
      googleBatchFallback: now < batchBrokenUntil };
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
    return mapLimit(groups, 2, function (g) {
      return engineBatch(g, sl, tl, settings.engine || 'auto');
    }).then(function (res) {
      var flat = [].concat.apply([], res);
      for (var j = 0; j < flat.length; j++) out[todoIdx[j]] = decodeEntities(flat[j], todo[j]);
      return out;
    });
  }

  // Alibaba CDNs serve one picture under many sizes/hosts:
  //   .../bao/uploaded/i4/X.jpg_460x460q90.jpg_.webp  and  .../bao/uploaded/i4/X.jpg
  // share one OCR result (boxes are stored relative to the analysed size).
  function imageKey(url) {
    var u = String(url || '').split(/[?#]/)[0];
    var m = /\/((?:bao\/uploaded|imgextra)\/.+?\.(?:jpe?g|png|webp|gif))(?:_[^\/]*)?$/i.exec(u);
    return m ? 'ali:' + m[1] : String(url || '');
  }

  // ---------- OCR post-processing ----------
  function unionBox(a, b) {
    if (!a) return b; if (!b) return a;
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }

  function joinText(a, b) {
    return (a && /[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b)) ? a + ' ' + b : a + b;
  }

  // Group OCR lines that belong to one paragraph (vertically adjacent,
  // horizontally overlapping, similar height) so they are translated together.
  function mergeLines(lines) {
    lines = lines.slice().sort(function (a, b) { return a.box.y - b.box.y || a.box.x - b.box.x; });
    var blocks = [];
    lines.forEach(function (l) {
      if (!l.vertical) {
        for (var k = blocks.length - 1; k >= 0 && k >= blocks.length - 4; k--) {
          var last = blocks[k];
          if (last.vertical) continue;
          var prev = last.lines[last.lines.length - 1].box, b = l.box;
          var gap = b.y - (prev.y + prev.h);
          var overlap = Math.min(prev.x + prev.w, b.x + b.w) - Math.max(prev.x, b.x);
          var similarH = Math.abs(prev.h - b.h) < Math.max(prev.h, b.h) * 0.2;
          // Paragraph lines share a left edge or a centre line; separate slogans usually do not
          // sit this close together with the same size and alignment.
          var aligned = Math.abs(prev.x - b.x) < prev.h * 0.6 ||
            Math.abs((prev.x + prev.w / 2) - (b.x + b.w / 2)) < prev.h * 0.6;
          // A wrapped sentence fills its line; a list item ("品牌：…") or a line that ends
          // early is a deliberate break and stays a separate block.
          var prevText = last.lines[last.lines.length - 1].text;
          var hardBreak = /[：:。！？!?；;]\s*$/.test(prevText) || /[：:]/.test(prevText) || /[：:]/.test(l.text) ||
            prev.w < last.box.w * 0.85 || prev.w < b.w * 0.85;
          if (!hardBreak && gap >= -prev.h * 0.3 && gap < prev.h * 0.45 && overlap > Math.min(prev.w, b.w) * 0.3 && similarH && aligned) {
            last.lines.push(l); last.box = unionBox(last.box, b); last.text = joinText(last.text, l.text); return;
          }
        }
      }
      blocks.push({ text: l.text, box: l.box, lines: [l], vertical: !!l.vertical });
    });
    return blocks;
  }

  /** OCR lines -> blocks that contain Chinese (the only ones worth translating). */
  function buildBlocks(lines) {
    return mergeLines(lines.filter(function (l) { return l && l.text && l.box; }))
      .filter(function (b) { return hasHan(b.text); });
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
    hasHan: hasHan, hasHangul: hasHangul, sourceLang: sourceLang, chatPlan: chatPlan, glossary: glossary, chunk: chunk,
    decodeEntities: decodeEntities, parseBatch: parseBatch, parseSingle: parseSingle,
    translateTexts: translateTexts, microsoftBatch: microsoftBatch, mergeLines: mergeLines, buildBlocks: buildBlocks,
    findKoreanQuery: findKoreanQuery, replaceQuery: replaceQuery,
    ext: ext, callApi: callApi, loadSettings: loadSettings, saveSettings: saveSettings,
    sendMessage: sendMessage, mapLimit: mapLimit, engineInfo: engineInfo, imageKey: imageKey,
    _reset: function () { googleDownUntil = 0; batchBrokenUntil = 0; msToken = null; lastEngine = ''; }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = TBT;
