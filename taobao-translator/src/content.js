/*
 * Content script: translates Taobao/Tmall pages into Korean.
 *  - page text and attributes (live, follows infinite scroll and chat)
 *  - product images via OCR (auto for large images, manual for the rest)
 *  - Korean search queries -> Chinese (URL rewrite + Enter interception)
 *  - Korean -> Chinese helper bar for any text field (seller chat)
 */
(function () {
  'use strict';
  if (window.__tbtLoaded) return;
  window.__tbtLoaded = true;

  var IS_TOP = (function () { try { return window === window.top; } catch (e) { return false; } })();
  var S = {}; for (var dk in TBT.DEFAULTS) S[dk] = TBT.DEFAULTS[dk];
  var started = false;

  // ======================================================================
  // Transport
  // ======================================================================
  var memo = new Map(); // tl|text -> translation (page-local cache)

  function translateRemote(texts, sl, tl) {
    return TBT.sendMessage({ type: 'translate', texts: texts, sl: sl, tl: tl }, 25000).catch(function (err) {
      // Background unavailable: try direct requests from the page context.
      if (/unavailable|timeout|no response|Receiving end|Could not establish/i.test(String(err && err.message))) {
        return TBT.translateTexts(texts, sl, tl, S);
      }
      throw err;
    });
  }

  function translate(texts, sl, tl) {
    var out = new Array(texts.length), miss = [], missIdx = [];
    texts.forEach(function (t, i) {
      var k = tl + '|' + t;
      if (memo.has(k)) out[i] = memo.get(k); else { miss.push(t); missIdx.push(i); }
    });
    if (!miss.length) return Promise.resolve(out);
    return translateRemote(miss, sl, tl).then(function (tr) {
      tr.forEach(function (t, j) { out[missIdx[j]] = t; if (t) memo.set(tl + '|' + miss[j], t); });
      return out;
    });
  }

  function useOriginal() { return !S.enabled || S.showOriginal; }

  // ======================================================================
  // UI (shadow DOM so page CSS cannot touch it and it is never translated)
  // ======================================================================
  var ui = null;

  function buildUi() {
    if (ui || !document.documentElement) return ui;
    var host = document.createElement('div');
    host.setAttribute('data-tbt-ui', '');
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;';
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    var style = document.createElement('style');
    style.textContent = [
      ':host{all:initial}',
      '*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;-webkit-tap-highlight-color:transparent}',
      '.fab{position:fixed;right:12px;bottom:110px;width:46px;height:46px;border-radius:23px;border:0;background:#ff5000;color:#fff;font-size:17px;font-weight:700;box-shadow:0 3px 12px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;touch-action:none}',
      '.fab.off{background:#8a8a8a}',
      '.fab .dot{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#1a73e8;color:#fff;font-size:11px;line-height:18px;text-align:center;display:none}',
      '.fab.busy .dot{display:block}',
      '.menu{position:fixed;right:12px;bottom:164px;width:230px;background:#fff;border-radius:14px;box-shadow:0 6px 24px rgba(0,0,0,.25);padding:6px;display:none;color:#222}',
      '.menu.open{display:block}',
      '.menu button{display:block;width:100%;border:0;background:none;text-align:left;padding:12px 12px;font-size:15px;color:#222;border-radius:10px}',
      '.menu button:active{background:#f2f2f2}',
      '.menu .meta{font-size:11px;color:#888;padding:6px 12px 4px}',
      '.toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);max-width:88vw;background:rgba(30,30,30,.92);color:#fff;font-size:13px;line-height:1.4;padding:9px 14px;border-radius:10px;display:none}',
      '.toast.show{display:block}',
      '.bar{position:fixed;left:8px;right:8px;background:#fff;border:1px solid #ddd;border-radius:12px;box-shadow:0 4px 16px rgba(0,0,0,.2);padding:8px 10px;display:none;color:#222}',
      '.bar.show{display:flex;gap:8px;align-items:center}',
      '.bar .txt{flex:1;min-width:0}',
      '.bar .zh{font-size:15px;line-height:1.35;word-break:break-all;max-height:4.1em;overflow:auto}',
      '.bar .back{font-size:11px;color:#777;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.bar button{border:0;border-radius:9px;padding:9px 11px;font-size:14px;font-weight:600;white-space:nowrap}',
      '.bar .apply{background:#ff5000;color:#fff}',
      '.bar .close{background:#eee;color:#444;padding:9px 9px}'
    ].join('\n');
    root.appendChild(style);

    var fab = document.createElement('button');
    fab.className = 'fab'; fab.textContent = '한';
    var dot = document.createElement('span'); dot.className = 'dot'; fab.appendChild(dot);
    var menu = document.createElement('div'); menu.className = 'menu';
    var toast = document.createElement('div'); toast.className = 'toast';
    var bar = document.createElement('div'); bar.className = 'bar';
    bar.innerHTML = '<div class="txt"><div class="zh"></div><div class="back"></div></div><button class="apply">바꾸기</button><button class="close">✕</button>';
    root.appendChild(fab); root.appendChild(menu); root.appendChild(toast); root.appendChild(bar);
    document.documentElement.appendChild(host);

    ui = { host: host, root: root, fab: fab, dot: dot, menu: menu, toast: toast, bar: bar };
    setupFab();
    return ui;
  }

  function ensureUiAttached() {
    if (ui && !ui.host.isConnected && document.documentElement) document.documentElement.appendChild(ui.host);
  }

  var toastTimer = null, lastToast = '', lastToastAt = 0;
  function toast(msg, ms) {
    if (!IS_TOP && !ui) buildUi();
    if (!buildUi()) return;
    var now = Date.now();
    if (msg === lastToast && now - lastToastAt < 20000) return; // do not spam
    lastToast = msg; lastToastAt = now;
    ui.toast.textContent = msg;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.classList.remove('show'); }, ms || 3500);
  }

  function setupFab() {
    var fab = ui.fab, menu = ui.menu;
    fab.style.display = (IS_TOP && S.fab) ? '' : 'none';
    var startX = 0, startY = 0, moved = false, baseRight = 12, baseBottom = 110;
    fab.addEventListener('touchstart', function (e) {
      var t = e.touches[0]; startX = t.clientX; startY = t.clientY; moved = false;
      baseRight = parseFloat(fab.style.right) || 12; baseBottom = parseFloat(fab.style.bottom) || 110;
    }, { passive: true });
    fab.addEventListener('touchmove', function (e) {
      var t = e.touches[0], dx = t.clientX - startX, dy = t.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 8) return;
      moved = true; e.preventDefault();
      var r = Math.min(Math.max(4, baseRight - dx), window.innerWidth - 50);
      var b = Math.min(Math.max(4, baseBottom - dy), window.innerHeight - 50);
      fab.style.right = r + 'px'; fab.style.bottom = b + 'px';
      menu.style.right = r + 'px'; menu.style.bottom = (b + 54) + 'px';
    }, { passive: false });
    fab.addEventListener('click', function () {
      if (moved) { moved = false; return; }
      renderMenu(); menu.classList.toggle('open');
    });
    document.addEventListener('click', function (e) {
      if (e.target !== ui.host) menu.classList.remove('open');
    }, true);
  }

  function renderMenu() {
    var m = ui.menu;
    m.innerHTML = '';
    function item(label, fn) {
      var b = document.createElement('button'); b.textContent = label;
      b.addEventListener('click', function (e) { e.stopPropagation(); m.classList.remove('open'); fn(); });
      m.appendChild(b);
    }
    item(S.enabled ? '번역 끄기' : '번역 켜기', function () { updateSetting({ enabled: !S.enabled }); });
    if (S.enabled) item(S.showOriginal ? '번역 보기' : '원문(중국어) 보기', function () { updateSetting({ showOriginal: !S.showOriginal }); });
    if (S.enabled && S.imageMode !== 'off') item('화면의 이미지 번역', function () { translateVisibleImages(true); });
    item('페이지 다시 번역', function () { memo.clear(); rescanAll(true); });
    if (S.enabled) item('판매자에게 보낼 언어: ' + langName(S.chatTarget) + (S.chatAuto ? '' : ' (자동 번역 꺼짐)') + ' → ' +
      langName(S.chatTarget === 'en' ? 'zh-CN' : 'en') + '로', function () {
      updateSetting({ chatTarget: S.chatTarget === 'en' ? 'zh-CN' : 'en', chatAuto: true });
      toast('이제 판매자에게 ' + langName(S.chatTarget) + '로 보냅니다');
    });
    item('진단 정보', showDiagnostics);
    var meta = document.createElement('div'); meta.className = 'meta';
    meta.textContent = '텍스트 ' + translatedCount + '개 · 이미지 ' + imagesDone + '개 번역됨 (이미지는 기기 안에서 인식)';
    m.appendChild(meta);
  }

  function showDiagnostics() {
    var local = '대기 ' + pendingText.size + ' · 요청 중 ' + inFlight + ' · 실패 후 재시도 ' + failedCount +
      ' · 이미지 완료 ' + imagesDone + ' / 대기 ' + imgQueue.length + ' / 오류 ' + imgErrors;
    TBT.sendMessage({ type: 'diag' }, 5000).then(function (d) {
      var o = d.ocr, e = d.engine;
      toast(local + ' | 엔진 ' + (e.last || '-') + (e.googlePausedSec ? ' (Google 휴식 ' + e.googlePausedSec + '초)' : '') +
        ' | OCR ' + o.mode + (o.initMs ? ' 로드 ' + (o.initMs / 1000).toFixed(1) + '초' : '') +
        (o.images ? ' · 평균 ' + (o.avgMs / 1000).toFixed(1) + '초/장' : '') + ' · 대기열 ' + o.queue +
        ((o.lastError || lastError || lastImageError) ? ' | 마지막 오류: ' + (o.lastError || lastError || lastImageError) : ''), 12000);
    }, function () { toast(local + (lastError ? ' | 마지막 오류: ' + lastError : ''), 12000); });
  }

  function updateSetting(patch) {
    for (var k in patch) S[k] = patch[k];
    TBT.saveSettings(S).catch(function () { /* storage unavailable: apply locally only */ });
    applySettings();
  }

  var busyCount = 0;
  function setBusy(delta) {
    busyCount = Math.max(0, busyCount + delta);
    if (!ui) return;
    ui.fab.classList.toggle('busy', busyCount > 0);
    ui.dot.textContent = busyCount > 99 ? '99+' : String(busyCount);
    ui.fab.classList.toggle('off', !S.enabled);
  }

  // ======================================================================
  // Text translation
  // ======================================================================
  // Page opt-out markers (.notranslate, translate="no") are ignored on purpose:
  // shops put them on prices, badges and titles the user needs to read.
  var SKIP_SEL = 'script,style,noscript,textarea,code,pre,[contenteditable=""],[contenteditable="true"],[data-tbt-ui]';
  var ATTRS = ['placeholder', 'title', 'alt', 'aria-label'];

  var textRec = new WeakMap();   // Text -> { orig, tr, applied }
  var tracked = new Set();       // Text nodes we changed (for toggling)
  var attrRec = new WeakMap();   // Element -> { attr: { orig, tr, applied } }
  var trackedEls = new Set();
  var pendingText = new Set();
  var pendingAttr = [];
  var attempts = new Map();      // text -> failed attempts (retried with backoff)
  var translatedCount = 0, failedCount = 0, lastError = '';
  var flushTimer = null, inFlight = 0;
  var MAX_IN_FLIGHT = 3;

  function splitWs(s) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    return { lead: m[1], core: m[2], trail: m[3] };
  }

  function skipElement(el) {
    if (!el) return true;
    try { return !!el.closest(SKIP_SEL); } catch (e) { return false; }
  }

  var churn = new WeakMap();      // Text -> { n, t0 } page-driven rewrites

  function cachedKo(core) { return memo.get('ko|' + core); }

  function considerText(node) {
    var v = node.nodeValue;
    if (!v || !TBT.hasHan(v)) return;
    var rec = textRec.get(node);
    if (rec) {
      if (v === rec.applied) return;                // our own write
      if (v === rec.orig) {
        // The framework re-rendered the same source text: put the translation back now.
        rec.applied = useOriginal() ? rec.orig : rec.tr;
        if (node.nodeValue !== rec.applied) node.nodeValue = rec.applied;
        return;
      }
      // Countdown timers and tickers write new text every second:
      // stop re-translating a node that gets more than 4 new values a minute.
      var now = Date.now(), c = churn.get(node);
      if (!c || now - c.t0 > 60000) { c = { n: 0, t0: now }; churn.set(node, c); }
      if (++c.n > 4) return;
    }
    if (skipElement(node.parentElement)) return;
    // Text already translated on this page (lists repeat a lot): apply without waiting.
    var p = splitWs(v), ko = p.core && cachedKo(p.core);
    if (ko) { applyEntry({ kind: 'text', node: node, orig: v, lead: p.lead, trail: p.trail }, p.lead + ko + p.trail); return; }
    pendingText.add(node);
  }

  function considerAttrs(el) {
    // A text box's own placeholder/title is translated; what the user typed never is.
    if (!el || el.nodeType !== 1 || skipElement(el.tagName === 'TEXTAREA' ? el.parentElement : el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (!v || !TBT.hasHan(v)) continue;
      var r = attrRec.get(el);
      if (r && r[a] && r[a].applied === v) continue;
      pendingAttr.push({ el: el, attr: a });
    }
    if ((el.tagName === 'INPUT') && /^(button|submit|reset)$/i.test(el.type) && TBT.hasHan(el.value)) {
      pendingAttr.push({ el: el, attr: 'value' });
    }
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { considerText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    var el = root.nodeType === 1 ? root : null;
    if (el && skipElement(el)) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = walker.nextNode())) considerText(n);
    if (el) { considerAttrs(el); if (el.shadowRoot) adoptShadow(el); }
    if (root.querySelectorAll) {
      var hosts = root.querySelectorAll('*');
      for (var h = 0; h < hosts.length; h++) if (hosts[h].shadowRoot) adoptShadow(hosts[h]);
      var list = root.querySelectorAll('[placeholder],[title],[alt],[aria-label],input[type=button],input[type=submit]');
      for (var i = 0; i < list.length; i++) considerAttrs(list[i]);
      if (S.imageMode !== 'off') {
        var imgs = root.tagName === 'IMG' ? [root] : root.querySelectorAll('img');
        for (var j = 0; j < imgs.length; j++) watchImage(imgs[j]);
      }
    }
    scheduleFlush();
  }

  // Open shadow roots (web components) are separate trees: observe and scan each one.
  var shadowSeen = new WeakSet();
  function adoptShadow(host) {
    var sr = host.shadowRoot;
    if (!sr || shadowSeen.has(sr) || host.hasAttribute('data-tbt-ui')) return;
    shadowSeen.add(sr);
    if (observer) observer.observe(sr, OBS_OPTS);
    scan(sr);
  }
  function sweepShadows() {
    if (!document.body || !S.enabled) return;
    var all = document.body.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) if (all[i].shadowRoot) adoptShadow(all[i]);
  }

  function onScreen(node) {
    var el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < (window.innerHeight || 800) && (r.width > 0 || r.height > 0);
  }

  function inViewport(node) {
    var el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || !el.getBoundingClientRect) return false;
    var r = el.getBoundingClientRect();
    var h = window.innerHeight || 800;
    return r.bottom > -h * 0.5 && r.top < h * 2 && (r.width > 0 || r.height > 0);
  }

  function scheduleFlush(delay) {
    if (flushTimer || !S.enabled) return;
    flushTimer = setTimeout(function () { flushTimer = null; flush(); }, delay == null ? 80 : delay);
  }

  function retryLater(entries, core) {
    var n = (attempts.get(core) || 0) + 1;
    attempts.set(core, n);
    if (n > 12) return;                                   // about ten minutes of trying
    var delay = Math.min(30000, 1500 * Math.pow(2, n - 1));
    setTimeout(function () {
      entries.forEach(function (e) {
        if (e.kind === 'text') { if (e.node.isConnected && e.node.nodeValue === e.orig) pendingText.add(e.node); }
        else if (e.el.isConnected) pendingAttr.push({ el: e.el, attr: e.attr });
      });
      scheduleFlush(0);
    }, delay);
  }

  function flush() {
    if (!S.enabled) return;
    if (inFlight >= MAX_IN_FLIGHT) { scheduleFlush(120); return; }
    var nodes = [];
    pendingText.forEach(function (n) { nodes.push(n); });
    var attrs = pendingAttr.splice(0, pendingAttr.length);
    if (!nodes.length && !attrs.length) return;

    // What is on screen goes first, in a small batch so it comes back fast;
    // then the next two screens; then the rest of the page.
    var screen = [], near = [], rest = [];
    nodes.forEach(function (n) { (onScreen(n) ? screen : inViewport(n) ? near : rest).push(n); });
    var batchNodes = screen.length ? screen.slice(0, 80) : near.length ? near.slice(0, 150) : rest.slice(0, 200);
    batchNodes.forEach(function (n) { pendingText.delete(n); });

    var byText = new Map();
    function add(core, entry) {
      if (!byText.has(core)) byText.set(core, []);
      byText.get(core).push(entry);
    }
    batchNodes.forEach(function (node) {
      if (!node.isConnected) return;
      var rec = textRec.get(node);
      var v = node.nodeValue;
      if (!v || (rec && v === rec.applied)) return;
      var p = splitWs(v);
      if (!p.core || !TBT.hasHan(p.core)) return;
      var ko = cachedKo(p.core);
      if (ko) { applyEntry({ kind: 'text', node: node, orig: v, lead: p.lead, trail: p.trail }, p.lead + ko + p.trail); return; }
      add(p.core, { kind: 'text', node: node, orig: v, lead: p.lead, trail: p.trail });
    });
    attrs.forEach(function (it) {
      if (!it.el.isConnected) return;
      var v = it.attr === 'value' ? it.el.value : it.el.getAttribute(it.attr);
      if (!v || !TBT.hasHan(v)) return;
      var r = attrRec.get(it.el);
      if (r && r[it.attr] && r[it.attr].applied === v) return;
      var p = splitWs(v);
      add(p.core, { kind: 'attr', el: it.el, attr: it.attr, orig: v, lead: p.lead, trail: p.trail });
    });

    var texts = Array.from(byText.keys());
    if (pendingText.size || pendingAttr.length) scheduleFlush(20); // keep the pipeline full
    if (!texts.length) return;

    inFlight++; setBusy(texts.length);
    translate(texts, 'auto', 'ko').then(function (tr) {
      texts.forEach(function (t, i) {
        var ko = tr[i];
        if (!ko) { failedCount++; retryLater(byText.get(t), t); return; }  // engine skipped it
        attempts.delete(t);
        byText.get(t).forEach(function (e) { applyEntry(e, e.lead + ko + e.trail); });
      });
    }).catch(function (err) {
      lastError = String((err && err.message) || err);
      failedCount += texts.length;
      texts.forEach(function (t) { retryLater(byText.get(t), t); });
      toast('번역 서버 응답 지연: 자동으로 다시 시도합니다');
    }).then(function () {
      inFlight--; setBusy(-texts.length);
      if (pendingText.size || pendingAttr.length) scheduleFlush(0);
    });
  }

  function applyEntry(e, translated) {
    if (e.kind === 'text') {
      var node = e.node;
      if (!node.isConnected || node.nodeValue !== e.orig) return; // changed meanwhile
      var rec = { orig: e.orig, tr: translated, applied: useOriginal() ? e.orig : translated };
      textRec.set(node, rec);
      tracked.add(node);
      translatedCount++;
      if (rec.applied !== node.nodeValue) node.nodeValue = rec.applied;
    } else {
      var el = e.el, cur = e.attr === 'value' ? el.value : el.getAttribute(e.attr);
      if (cur !== e.orig) return;
      var r = attrRec.get(el) || {};
      r[e.attr] = { orig: e.orig, tr: translated, applied: useOriginal() ? e.orig : translated };
      attrRec.set(el, r); trackedEls.add(el);
      setAttrValue(el, e.attr, r[e.attr].applied);
    }
  }

  function setAttrValue(el, attr, v) {
    if (attr === 'value') { if (el.value !== v) el.value = v; }
    else if (el.getAttribute(attr) !== v) el.setAttribute(attr, v);
  }

  function applyTextMode() {
    var orig = useOriginal();
    tracked.forEach(function (node) {
      if (!node.isConnected) { tracked.delete(node); return; }
      var rec = textRec.get(node);
      if (!rec || node.nodeValue !== rec.applied) return; // page changed it, leave alone
      rec.applied = orig ? rec.orig : rec.tr;
      node.nodeValue = rec.applied;
    });
    trackedEls.forEach(function (el) {
      if (!el.isConnected) { trackedEls.delete(el); return; }
      var r = attrRec.get(el); if (!r) return;
      Object.keys(r).forEach(function (a) {
        var cur = a === 'value' ? el.value : el.getAttribute(a);
        if (cur !== r[a].applied) return;
        r[a].applied = orig ? r[a].orig : r[a].tr;
        setAttrValue(el, a, r[a].applied);
      });
    });
  }

  // ======================================================================
  // Mutation observer
  // ======================================================================
  var observer = null;
  var OBS_OPTS = {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ATTRS.concat(['src', 'srcset', 'value'])
  };
  function onMutations(list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'childList') {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n === (ui && ui.host)) continue;
          scan(n);
        }
      } else if (m.type === 'characterData') {
        considerText(m.target);
      } else if (m.type === 'attributes') {
        var t = m.target;
        if (t.tagName === 'IMG' && (m.attributeName === 'src' || m.attributeName === 'srcset')) onImageSrcChange(t);
        else considerAttrs(t);
      }
    }
    if (pendingText.size || pendingAttr.length) scheduleFlush();
    ensureUiAttached();
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, OBS_OPTS);
  }

  function rescanAll(force) {
    if (force) { attempts.clear(); }
    if (document.title && TBT.hasHan(document.title)) translateTitle();
    scan(document.body);
  }

  var titleOrig = null, titleTr = null;
  function translateTitle() {
    var t = document.title;
    if (t === titleTr) return;
    titleOrig = t;
    translate([t], 'auto', 'ko').then(function (r) {
      if (r[0] && document.title === titleOrig) { titleTr = r[0]; if (!useOriginal()) document.title = titleTr; }
    }).catch(function () { /* title is cosmetic */ });
  }

  // ======================================================================
  // Image translation (OCR -> translate -> repaint into a blob URL)
  // ======================================================================
  var imgState = new WeakMap(); // img -> { src, srcset, url, blob, status }
  var trackedImgs = new Set();
  var imagesDone = 0, imgErrors = 0, lastImageError = '';
  var imgQueue = [], imgActive = 0;
  var io = null;

  function imgUrl(img) {
    var u = img.currentSrc || img.src || '';
    return /^https?:/.test(u) ? u : '';
  }

  function isBig(img) {
    var r = img.getBoundingClientRect();
    return r.width >= Math.min(300, window.innerWidth * 0.6);
  }

  function eligible(img) {
    if (!img.isConnected || skipElement(img)) return false;
    var r = img.getBoundingClientRect();
    if (r.width < 48 || r.height < 48) return false;
    if (img.complete && img.naturalWidth && (img.naturalWidth < 80 || img.naturalHeight < 40)) return false;
    return !!imgUrl(img);
  }

  function watchImage(img) {
    if (!io && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting || S.imageMode !== 'auto' || useOriginal()) return;
          var img = en.target;
          if (isBig(img) || S.autoThumbs) queueImage(img, false);
        });
      }, { threshold: 0.2 });
    }
    if (io && !imgState.has(img)) { imgState.set(img, { status: 'seen' }); io.observe(img); }
  }

  function nearViewport(img) {
    var r = img.getBoundingClientRect(), h = window.innerHeight || 800;
    return r.bottom > -h * 0.5 && r.top < h * 1.5 && r.width > 0;
  }

  function queueImage(img, manual) {
    var st = imgState.get(img) || {};
    var url = imgUrl(img);
    if (!url || st.blob && st.url === url) return;
    if ((st.status === 'queued' || st.status === 'working' || st.status === 'none') && st.url === url) return;
    if (st.status === 'error' && st.url === url && !manual) return;
    if (!img.complete || !img.naturalWidth) {
      img.addEventListener('load', function () { queueImage(img, manual); }, { once: true });
      return;
    }
    if (!eligible(img)) return;
    st.status = 'queued'; st.url = url; st.manual = !!manual; imgState.set(img, st);
    if (imgQueue.indexOf(img) < 0) imgQueue.push(img);
    pumpImages();
  }

  // Next image: manual requests, then what is on screen from the top down, then the nearest.
  function nextImage() {
    var h = window.innerHeight || 800, best = -1, bestScore = Infinity;
    for (var i = imgQueue.length - 1; i >= 0; i--) {
      var img = imgQueue[i], st = imgState.get(img);
      if (!st || st.status !== 'queued') { imgQueue.splice(i, 1); continue; }
      if (!st.manual && (!img.isConnected || !nearViewport(img))) {
        st.status = 'seen'; imgQueue.splice(i, 1); continue; // re-queued when it becomes visible
      }
      var r = img.getBoundingClientRect();
      var score = st.manual ? -1e6 : (r.bottom > 0 && r.top < h) ? r.top : 1e5 + Math.abs(r.top - h / 2);
      if (score < bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) return null;
    return imgQueue.splice(best, 1)[0];
  }

  function pumpImages() {
    var img;
    while (imgActive < 3 && (img = nextImage())) {
      imgActive++; setBusy(1);
      (function (img) {
        translateImage(img).catch(function (err) {
          imgErrors++; lastImageError = String((err && err.message) || err);
          var st = imgState.get(img);
          if (st && (st.errors || 0) < 2) {
            setTimeout(function () {
              if (st.status !== 'error') return;
              st.status = 'seen';
              if (img.isConnected && nearViewport(img)) queueImage(img, st.manual);
            }, 8000);
          } else toast('이미지 번역 실패: ' + lastImageError, 5000);
        }).then(function () { imgActive--; setBusy(-1); pumpImages(); });
      })(img);
    }
  }

  function translateVisibleImages(manual) {
    var imgs = document.querySelectorAll('img'), h = window.innerHeight, n = 0;
    for (var i = 0; i < imgs.length; i++) {
      var r = imgs[i].getBoundingClientRect();
      if (r.bottom > 0 && r.top < h && r.width >= 48) {
        if (!imgState.has(imgs[i])) imgState.set(imgs[i], { status: 'seen' });
        if (manual || isBig(imgs[i]) || S.autoThumbs) { queueImage(imgs[i], manual); n++; }
      }
    }
    if (manual) toast(n ? '이미지 ' + n + '개 번역 중…' : '화면에 번역할 이미지가 없습니다');
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error('image decode failed')); };
      im.src = src;
    });
  }

  function fetchImageData(url) {
    return TBT.sendMessage({ type: 'fetchImage', url: url }, 30000).catch(function () {
      return fetch(url, { credentials: 'omit' }).then(function (r) {
        if (!r.ok) throw new Error('image HTTP ' + r.status);
        return r.blob();
      }).then(function (b) {
        return new Promise(function (res, rej) {
          var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b);
        });
      });
    });
  }

  // Detection resolution follows the displayed size: a 170 px thumbnail does not
  // need the 960 px pass that a full-width detail image gets.
  function detHint(img) {
    var r = img.getBoundingClientRect(), nw = img.naturalWidth || 1, nh = img.naturalHeight || 1;
    var base = nh > nw * 1.4 ? r.width : Math.max(r.width, r.height);
    return Math.round(Math.min(960, Math.max(640, base * 2.5)));
  }

  // OCR runs in the background page (in a worker there). If that is unavailable
  // in this browser, run the same on-device engine here.
  function ocrInPage(im, hint) {
    if (typeof TBTOCR === 'undefined') return Promise.reject(new Error('OCR engine unavailable'));
    var a = TBT.ext();
    return TBTOCR.init(a.runtime.getURL('')).then(function () {
      return TBTOCR.recognize(TBTOCR.pixelsFrom(im), { maxBase: hint });
    }).then(function (lines) {
      var blocks = TBT.buildBlocks(lines);
      return translate(blocks.map(function (b) { return b.text; }), 'auto', 'ko').then(function (tr) {
        return { w: im.naturalWidth, h: im.naturalHeight, blocks: blocks.map(function (b, i) {
          return { text: b.text, ko: tr[i] || '', box: b.box, vertical: b.vertical, lines: b.lines.map(function (l) { return { box: l.box }; }) };
        }) };
      });
    });
  }

  function ocrResult(url, hint, imP) {
    return imP.then(function (im) { return im.naturalWidth; }, function () { return 0; }).then(function (nw) {
      return TBT.sendMessage({ type: 'ocrImage', url: url, maxBase: hint, naturalWidth: nw }, 120000);
    }).catch(function (err) {
      if (/unavailable|no response|Receiving end|Could not establish|unknown message/i.test(String(err && err.message))) {
        return imP.then(function (im) { return ocrInPage(im, hint); });
      }
      throw err;
    });
  }

  function translateImage(img) {
    var st = imgState.get(img);
    var url = st.url, hint = detHint(img);
    st.status = 'working';
    // Download for repainting and recognition run at the same time.
    var imP = fetchImageData(url).then(loadImage);
    return Promise.all([imP, ocrResult(url, hint, imP)]).then(function (r) {
      var im = r[0], res = r[1];
      if (imgUrl(img) !== url && img.src !== url) { st.status = 'seen'; return; } // image changed meanwhile
      if (!res || !res.blocks || !res.blocks.some(function (b) { return b.ko; })) { st.status = 'none'; return; }
      // Paint at natural resolution (bounded for mobile canvas limits).
      var w = im.naturalWidth, h = im.naturalHeight;
      var k = Math.min(1, 4096 / Math.max(w, h), Math.sqrt(12e6 / (w * h)));
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
      var sx = canvas.width / res.w, sy = canvas.height / res.h;
      res.blocks.forEach(function (b) { if (b.ko) paintBlock(ctx, scaleBlock(b, sx, sy), canvas.width, canvas.height); });
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob) { st.status = 'error'; resolve(); return; }
          st.blob = URL.createObjectURL(blob);
          st.src = img.getAttribute('src');
          st.srcset = img.getAttribute('srcset');
          st.status = 'done';
          trackedImgs.add(img);
          imagesDone++;
          if (!useOriginal()) showTranslatedImage(img, st);
          resolve();
        }, 'image/jpeg', 0.93);
      });
    }).catch(function (err) { st.status = 'error'; st.errors = (st.errors || 0) + 1; throw err; });
  }

  function scaleBox(r, sx, sy) { return { x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy }; }
  function scaleBlock(b, sx, sy) {
    return { ko: b.ko, vertical: b.vertical, box: scaleBox(b.box, sx, sy),
      lines: (b.lines || []).map(function (l) { return { box: scaleBox(l.box, sx, sy) }; }) };
  }

  function showTranslatedImage(img, st) {
    st.applying = true;
    var pic = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
    if (pic) {
      Array.prototype.forEach.call(pic.querySelectorAll('source'), function (s) {
        if (s.hasAttribute('srcset')) { s.setAttribute('data-tbt-srcset', s.getAttribute('srcset')); s.removeAttribute('srcset'); }
      });
    }
    if (img.hasAttribute('srcset')) img.removeAttribute('srcset');
    img.src = st.blob;
    st.applying = false;
  }

  function showOriginalImage(img, st) {
    st.applying = true;
    var pic = img.parentElement && img.parentElement.tagName === 'PICTURE' ? img.parentElement : null;
    if (pic) {
      Array.prototype.forEach.call(pic.querySelectorAll('source[data-tbt-srcset]'), function (s) {
        s.setAttribute('srcset', s.getAttribute('data-tbt-srcset')); s.removeAttribute('data-tbt-srcset');
      });
    }
    if (st.srcset) img.setAttribute('srcset', st.srcset);
    if (st.src != null) img.setAttribute('src', st.src); else img.src = st.url;
    st.applying = false;
  }

  function onImageSrcChange(img) {
    var st = imgState.get(img);
    if (!st) { if (S.imageMode !== 'off') watchImage(img); return; }
    if (st.applying) return;
    var cur = img.getAttribute('src') || '';
    if (st.blob && cur === st.blob) return;
    if (st.blob && (cur === st.src || img.src === st.url)) {
      // The page re-rendered the same image: put the translation back.
      if (!useOriginal()) showTranslatedImage(img, st);
      return;
    }
    // A different image now: forget the old result and re-evaluate.
    if (st.blob) { URL.revokeObjectURL(st.blob); }
    imgState.set(img, { status: 'seen' });
    trackedImgs.delete(img);
    if (S.imageMode === 'auto' && !useOriginal() && img.getBoundingClientRect().bottom > 0 && (isBig(img) || S.autoThumbs)) {
      setTimeout(function () { queueImage(img, false); }, 300);
    }
  }

  function applyImageMode() {
    var orig = useOriginal();
    trackedImgs.forEach(function (img) {
      var st = imgState.get(img);
      if (!img.isConnected || !st || !st.blob) { trackedImgs.delete(img); return; }
      if (orig) showOriginalImage(img, st); else showTranslatedImage(img, st);
    });
  }

  // ---------- painting ----------
  function colorDist(a, b) {
    var dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }
  function median(arr) { arr.sort(function (x, y) { return x - y; }); return arr[arr.length >> 1] || 0; }
  function lum(c) { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function clampRect(r, W, H, pad) {
    var x0 = Math.max(0, Math.floor(r.x - pad)), y0 = Math.max(0, Math.floor(r.y - pad));
    var x1 = Math.min(W, Math.ceil(r.x + r.w + pad)), y1 = Math.min(H, Math.ceil(r.y + r.h + pad));
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }

  /** Background, text colour and stroke weight of the original text. */
  function sampleColors(ctx, box, W, H) {
    var R = clampRect(box, W, H, 3);
    if (R.w < 2 || R.h < 2) return { bg: [255, 255, 255], fg: [0, 0, 0], ink: 0.15 };
    var d = ctx.getImageData(R.x, R.y, R.w, R.h).data, w = R.w, h = R.h;
    var rs = [], gs = [], bs = [];
    function push(px, py) { var i = (py * w + px) * 4; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
    var step = Math.max(1, Math.floor((w + h) / 160));
    for (var i = 0; i < w; i += step) { push(i, 0); push(i, h - 1); }
    for (var j = 0; j < h; j += step) { push(0, j); push(w - 1, j); }
    var bg = [median(rs), median(gs), median(bs)];
    // Text colour: average of the pixels furthest from the background.
    var far = [], maxD = 0, s2 = Math.max(1, Math.floor(Math.sqrt(w * h / 6000)));
    for (var yy = 0; yy < h; yy += s2) for (var xx = 0; xx < w; xx += s2) {
      var k = (yy * w + xx) * 4, c = [d[k], d[k + 1], d[k + 2]], dist = colorDist(c, bg);
      if (dist > maxD) maxD = dist;
      far.push([dist, c]);
    }
    var fg = lum(bg) > 140 ? [20, 20, 20] : [255, 255, 255], stroke = 0;
    if (maxD > 50) {
      var acc = [0, 0, 0], n = 0;
      far.forEach(function (p) {
        if (p[0] >= maxD * 0.7) { acc[0] += p[1][0]; acc[1] += p[1][1]; acc[2] += p[1][2]; n++; }
      });
      if (n) fg = [acc[0] / n, acc[1] / n, acc[2] / n].map(Math.round);
      if (colorDist(fg, bg) < 80) fg = lum(bg) > 140 ? [20, 20, 20] : [255, 255, 255];
      // Stroke thickness: median length of horizontal ink runs (bold text has thicker strokes).
      var runs = [], lim = maxD * 0.5, rowStep = Math.max(1, Math.floor(h / 60));
      for (var ry = 0; ry < h; ry += rowStep) {
        var run = 0;
        for (var rx = 0; rx <= w; rx++) {
          var on = false;
          if (rx < w) { var q = (ry * w + rx) * 4; on = colorDist([d[q], d[q + 1], d[q + 2]], bg) >= lim; }
          if (on) run++; else if (run) { runs.push(run); run = 0; }
        }
      }
      if (runs.length) stroke = median(runs);
    }
    return { bg: bg, fg: fg, stroke: stroke };
  }

  /** How far (px) the area beside the box stays plain background, up to `room`. */
  function flatExtent(ctx, box, bg, dir, room, W, H) {
    var y0 = Math.max(0, Math.floor(box.y)), h = Math.min(H - y0, Math.ceil(box.h));
    if (h < 2 || room <= 0) return 0;
    var x0 = dir > 0 ? Math.ceil(box.x + box.w) : Math.max(0, Math.floor(box.x - room));
    var w = Math.min(W - x0, Math.ceil(room));
    if (w <= 0) return 0;
    var d = ctx.getImageData(x0, y0, w, h).data, step = Math.max(1, Math.floor(h / 24));
    for (var i = 0; i < w; i++) {
      var col = dir > 0 ? i : w - 1 - i;
      for (var y = 0; y < h; y += step) {
        var k = (y * w + col) * 4;
        if (colorDist([d[k], d[k + 1], d[k + 2]], bg) > 45) return i;
      }
    }
    return w;
  }

  /**
   * Remove text by rebuilding the area from its surroundings: a Coons patch
   * (transfinite interpolation) between the four borders, so gradients and
   * soft shadows continue smoothly instead of becoming a flat box.
   */
  function erase(ctx, r, W, H) {
    var R = clampRect(r, W, H, 2), B = 3;
    if (R.w < 2 || R.h < 2) return;
    var O = clampRect(R, W, H, B);
    var d = ctx.getImageData(O.x, O.y, O.w, O.h).data, ow = O.w;
    var ox = R.x - O.x, oy = R.y - O.y, w = R.w, h = R.h;
    function band(rowsOrCols, horizontal) {
      // median of up to B pixels outside the edge, per position along the edge
      var len = horizontal ? w : h, out = new Float32Array(len * 3);
      for (var t = 0; t < len; t++) {
        var rr = [], gg = [], bb = [];
        for (var q = 0; q < rowsOrCols.length; q++) {
          var px = horizontal ? ox + t : rowsOrCols[q], py = horizontal ? rowsOrCols[q] : oy + t;
          var i = (py * ow + px) * 4; rr.push(d[i]); gg.push(d[i + 1]); bb.push(d[i + 2]);
        }
        out[t * 3] = median(rr); out[t * 3 + 1] = median(gg); out[t * 3 + 2] = median(bb);
      }
      return out;
    }
    function outside(start, dir, limit) {
      var a = []; for (var q = 1; q <= B; q++) { var v = start + dir * q; if (v >= 0 && v < limit) a.push(v); }
      return a.length ? a : [start];
    }
    var top = band(outside(oy, -1, O.h), true), bot = band(outside(oy + h - 1, 1, O.h), true);
    var left = band(outside(ox, -1, ow), false), right = band(outside(ox + w - 1, 1, ow), false);
    var img = ctx.createImageData(w, h), o = img.data;
    var tl = [], tr = [], bl = [], br = [];
    for (var c = 0; c < 3; c++) {
      tl[c] = (top[c] + left[c]) / 2; tr[c] = (top[(w - 1) * 3 + c] + right[c]) / 2;
      bl[c] = (bot[c] + left[(h - 1) * 3 + c]) / 2; br[c] = (bot[(w - 1) * 3 + c] + right[(h - 1) * 3 + c]) / 2;
    }
    for (var y = 0; y < h; y++) {
      var v = h > 1 ? y / (h - 1) : 0;
      for (var x = 0; x < w; x++) {
        var u = w > 1 ? x / (w - 1) : 0, p = (y * w + x) * 4;
        for (c = 0; c < 3; c++) {
          var val = (1 - v) * top[x * 3 + c] + v * bot[x * 3 + c] + (1 - u) * left[y * 3 + c] + u * right[y * 3 + c]
            - ((1 - u) * (1 - v) * tl[c] + u * (1 - v) * tr[c] + (1 - u) * v * bl[c] + u * v * br[c]);
          o[p + c] = val < 0 ? 0 : val > 255 ? 255 : val;
        }
        o[p + 3] = 255;
      }
    }
    ctx.putImageData(img, R.x, R.y);
  }

  function wrapText(ctx, text, maxW) {
    var words = text.split(/(\s+)/), lines = [], cur = '';
    function pushChars(word) {
      for (var i = 0; i < word.length; i++) {
        var t = cur + word[i];
        if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = word[i]; } else cur = t;
      }
    }
    words.forEach(function (w) {
      if (!w) return;
      var t = cur + w;
      if (ctx.measureText(t).width <= maxW) { cur = t; return; }
      if (/^\s+$/.test(w)) { if (cur) lines.push(cur); cur = ''; return; }
      if (cur.trim()) { lines.push(cur.trim()); cur = ''; }
      if (ctx.measureText(w).width > maxW) pushChars(w); else cur = w;
    });
    if (cur.trim()) lines.push(cur.trim());
    return lines;
  }

  var FONT = '"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Noto Sans CJK SC","Malgun Gothic",-apple-system,sans-serif';
  var LEAD = 1.18;

  function fit(ctx, text, weight, size0, maxW, maxH) {
    for (var size = size0; size >= 9; size -= Math.max(0.5, size * 0.05)) {
      ctx.font = weight + ' ' + size.toFixed(1) + 'px ' + FONT;
      var lines = wrapText(ctx, text, maxW);
      if (lines.length * size * LEAD <= maxH * 1.08) return { size: size, lines: lines };
    }
    ctx.font = weight + ' 9px ' + FONT;
    return { size: 9, lines: wrapText(ctx, text, maxW) };
  }

  function paintBlock(ctx, block, W, H) {
    var box = block.box;
    var rects = block.lines && block.lines.length ? block.lines.map(function (l) { return l.box; }) : [box];
    var col = sampleColors(ctx, box, W, H);
    rects.forEach(function (r) { erase(ctx, r, W, H); });

    var lineH = rects.reduce(function (s, r) { return s + r.h; }, 0) / rects.length;
    // Stroke width / line height: bold Chinese >= ~0.09, regular <= ~0.075.
    var isVertical = block.vertical || box.h > box.w * 1.8;
    // (a vertical box carries relatively more detector padding across its width)
    var weight = col.stroke / (isVertical ? box.w * 0.85 : lineH) > 0.083 ? '700' : '500';
    var fill = 'rgb(' + col.fg.join(',') + ')', halo = 'rgba(' + col.bg.join(',') + ',0.85)';

    if (isVertical) { paintVertical(ctx, block.ko, box, weight, fill, halo, W, H); return; }

    var size0 = lineH * 0.9;
    var centered = Math.abs(box.x + box.w / 2 - W / 2) < W * 0.08 && box.x > W * 0.06;
    var f = fit(ctx, block.ko, weight, size0, box.w, box.h);
    if (rects.length === 1 && f.size < size0 * 0.85) {
      // A single line that would shrink: widen it into plain background beside it
      // (never over pictures or other text).
      var extra;
      if (centered) {
        var side = Math.min(box.x, W - box.x - box.w) - 4;
        extra = 2 * Math.min(flatExtent(ctx, box, col.bg, 1, side, W, H), flatExtent(ctx, box, col.bg, -1, side, W, H));
      } else {
        extra = flatExtent(ctx, box, col.bg, 1, W - box.x - box.w - 6, W, H);
      }
      var wide = box.w + Math.max(extra, Math.min(box.w * 0.12, extra + box.w * 0.12));
      if (wide > box.w + 4) {
        var f2 = fit(ctx, block.ko, weight, size0, wide, box.h);
        if (f2.size > f.size) {
          ctx.font = weight + ' ' + f2.size.toFixed(1) + 'px ' + FONT;
          var need = Math.min(wide, Math.max.apply(null, f2.lines.map(function (l) { return ctx.measureText(l).width; })) + 6);
          if (need > box.w) {
            var ex = centered ? { x: box.x + box.w / 2 - need / 2, y: box.y, w: need, h: box.h } : { x: box.x, y: box.y, w: need, h: box.h };
            erase(ctx, ex, W, H);
            box = ex;
          }
          f = f2;
        }
      }
    }
    var totalH = f.lines.length * f.size * LEAD;
    if (totalH > box.h * 1.08) {
      // Still taller than the box: extend downward over a rebuilt background.
      erase(ctx, { x: box.x, y: box.y, w: box.w, h: Math.min(totalH, H - box.y) }, W, H);
    }
    ctx.font = weight + ' ' + f.size.toFixed(1) + 'px ' + FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = centered ? 'center' : 'left';
    var x = centered ? box.x + box.w / 2 : box.x + 1;
    var y0 = box.y + Math.max(0, (box.h - totalH) / 2) + f.size * LEAD / 2;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1, f.size * 0.1);
    ctx.strokeStyle = halo;
    f.lines.forEach(function (ln, i) {
      var y = y0 + i * f.size * LEAD;
      ctx.strokeText(ln, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(ln, x, y);
    });
  }

  function paintVertical(ctx, text, box, weight, fill, halo, W, H) {
    var chars = Array.from(text.replace(/\s+/g, ''));
    if (!chars.length) return;
    var size = Math.min(box.w * 0.9, box.h / chars.length / 1.08);
    var cols = 1;
    while (size < Math.min(box.w * 0.45, 12) && cols < 3) { cols++; size = Math.min(box.w / cols * 0.9, box.h / Math.ceil(chars.length / cols) / 1.08); }
    size = Math.max(8, size);
    ctx.font = weight + ' ' + size.toFixed(1) + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(1, size * 0.1); ctx.strokeStyle = halo; ctx.fillStyle = fill;
    var perCol = Math.ceil(chars.length / cols), colW = box.w / cols;
    chars.forEach(function (ch, i) {
      var cIdx = Math.floor(i / perCol), r = i % perCol;   // columns right-to-left
      var x = box.x + box.w - colW * (cIdx + 0.5), y = box.y + (r + 0.5) * size * 1.08;
      ctx.strokeText(ch, x, y); ctx.fillText(ch, x, y);
    });
  }

  // ======================================================================
  // Korean -> Chinese: search queries and text fields
  // ======================================================================
  function checkSearchUrl() {
    if (!S.enabled || !S.searchAuto) return;
    var found = TBT.findKoreanQuery(location.href);
    if (!found) return;
    translateRemote([found.value], 'ko', 'zh-CN').then(function (r) {
      var zh = r && r[0];
      if (!zh || TBT.hasHangul(zh)) return;
      var next = TBT.replaceQuery(location.href, found, zh);
      if (next !== location.href) {
        toast('검색어 번역: ' + found.value + ' → ' + zh);
        location.replace(next);
      }
    }).catch(function (e) { toast('검색어 번역 실패: ' + e.message); });
  }

  function isTextField(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    if (el.tagName === 'TEXTAREA') return true;
    return el.tagName === 'INPUT' && /^(text|search|)$/i.test(el.getAttribute('type') || '');
  }

  function isSearchField(el) {
    if (!el || el.tagName !== 'INPUT') return false;
    var sig = [el.type, el.name, el.id, el.className, el.getAttribute('enterkeyhint'), el.getAttribute('inputmode'),
      el.getAttribute('role'), el.getAttribute('aria-label'), el.getAttribute('placeholder')].join(' ');
    if (/search|keyword|query|搜索|검색|searchbox/i.test(sig) || el.name === 'q') return true;
    var f = el.form;
    return !!(f && /search/i.test(f.getAttribute('action') || ''));
  }

  function fieldValue(el) { return el.isContentEditable ? el.innerText : el.value; }

  function setFieldValue(el, v) {
    if (el.isContentEditable) {
      el.focus();
      try { document.execCommand('selectAll', false, null); } catch (e) { /* ignore */ }
      var ok = false;
      try { ok = document.execCommand('insertText', false, v); } catch (e) { ok = false; }
      if (!ok) el.textContent = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  var resubmitting = false;

  function pressEnter(el) {
    resubmitting = true;
    try {
      if (el.form && el.tagName === 'INPUT') {
        if (el.form.requestSubmit) el.form.requestSubmit(); else el.form.submit();
      } else {
        ['keydown', 'keypress', 'keyup'].forEach(function (type) {
          var ev = new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true });
          try { Object.defineProperty(ev, 'keyCode', { get: function () { return 13; } }); Object.defineProperty(ev, 'which', { get: function () { return 13; } }); } catch (e) { /* read-only */ }
          el.dispatchEvent(ev);
        });
      }
    } finally { resubmitting = false; }
  }

  function translateFieldThenSubmit(el) {
    var v = fieldValue(el);
    toast('검색어를 중국어로 번역 중…', 2000);
    return translateRemote([v], 'ko', 'zh-CN').then(function (r) {
      var zh = r && r[0];
      if (zh) setFieldValue(el, zh);
      hideBar();
      pressEnter(el);
    }).catch(function (e) {
      toast('검색어 번역 실패: ' + e.message);
      pressEnter(el);
    });
  }

  function onKeyDown(e) {
    if (S.enabled && S.chatAuto && onChatKeyDown(e)) return;
    if (resubmitting || !S.enabled || !S.searchAuto) return;
    if (e.key !== 'Enter' && e.keyCode !== 13) return;
    var el = e.target;
    if (!isSearchField(el) || !TBT.hasHangul(fieldValue(el))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // Let the Korean IME commit the last syllable before reading the value.
    setTimeout(function () { translateFieldThenSubmit(el); }, 30);
  }

  function onSubmit(e) {
    if (onChatSubmit(e)) return;
    if (resubmitting || !S.enabled || !S.searchAuto) return;
    var form = e.target;
    var fields = form.querySelectorAll ? form.querySelectorAll('input') : [];
    for (var i = 0; i < fields.length; i++) {
      if (isSearchField(fields[i]) && TBT.hasHangul(fields[i].value)) {
        e.preventDefault(); e.stopImmediatePropagation();
        translateFieldThenSubmit(fields[i]);
        return;
      }
    }
  }

  // ---------- helper bar ----------
  var barField = null, barZh = '', barTl = 'zh-CN', barTimer = null, barSeq = 0;

  function positionBar() {
    if (!ui || !ui.bar.classList.contains('show')) return;
    var vv = window.visualViewport;
    var bottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
    var top = vv ? vv.offsetTop : 0;
    var barH = ui.bar.offsetHeight || 60;
    var rect = barField && barField.getBoundingClientRect();
    // Prefer just above the keyboard; if that covers the field, go above the field.
    var y = bottom - barH - 8;
    if (rect && rect.bottom > y && rect.top - barH - 8 > top) y = rect.top - barH - 8;
    ui.bar.style.top = Math.max(top + 4, y) + 'px';
  }

  function hideBar() { if (ui) ui.bar.classList.remove('show'); barZh = ''; }

  function showBar(el, zh, back) {
    buildUi();
    var bar = ui.bar;
    bar.querySelector('.zh').textContent = (barTl === 'en' ? 'EN ' : '中 ') + zh;
    bar.querySelector('.back').textContent = back ? '되번역: ' + back : '';
    bar.querySelector('.apply').textContent = isSearchField(el) ? '검색' : (S.chatAuto && isChatField(el)) ? '지금 바꾸기' : '바꾸기';
    bar.classList.add('show');
    positionBar();
  }

  // Translation plan for what is typed in a field: search boxes always go to
  // Chinese; other fields go to the chosen seller language (Korean or English input).
  function fieldPlan(el, v) {
    if (isChatField(el)) return TBT.chatPlan(v, S.chatTarget);
    return TBT.hasHangul(v) ? { src: 'ko', sl: 'ko', tl: 'zh-CN' } : null;
  }

  function onFieldInput(e) {
    var el = e.target;
    if (!S.enabled || !isTextField(el)) return;
    var chat = S.chatAuto && isChatField(el);
    if (!S.inputHelper && !chat) return;
    barField = el;
    clearTimeout(barTimer);
    var v = fieldValue(el), plan = v.length <= 2000 ? fieldPlan(el, v) : null;
    if (!plan) { hideBar(); return; }
    var seq = ++barSeq;
    // Translate ahead while the user types, so pressing send can swap the text instantly.
    barTimer = setTimeout(function () {
      chatTranslate(v, plan).then(function (out) {
        if (seq !== barSeq || !S.inputHelper) return;
        barZh = out; barTl = plan.tl;
        showBar(el, out, '');
        // Back-translation lets the user check the meaning before sending.
        return translate([out], plan.tl, 'ko').then(function (b) {
          if (seq === barSeq && b[0] && barZh === out) showBar(el, out, b[0]);
        });
      }).catch(function (err) {
        // For message boxes the send step reports failures; a preview error would only add noise.
        if (seq === barSeq && !chat) toast('입력 번역 실패: ' + err.message);
      });
    }, chat ? 300 : 650);
  }

  // ======================================================================
  // Seller chat: messages typed in Korean or English are sent in the
  // seller's language (Chinese by default, or English).
  // ======================================================================
  var chatMemo = new Map();          // "sl>tl|text" -> promise (with .value when settled)
  var lastChatField = null, composing = false, chatSending = false;
  var bypass = null;                 // { el, text }: send this once untranslated (after a failure)
  var held = null;                   // send button tap being held while translating

  function chatKey(text, plan) { return plan.sl + '>' + plan.tl + '|' + text; }

  function chatTranslate(text, plan) {
    var k = chatKey(text, plan);
    if (chatMemo.has(k)) return chatMemo.get(k);
    var p = translateRemote([text], plan.sl, plan.tl).then(function (r) {
      var out = r && r[0] ? String(r[0]).trim() : '';
      // An empty answer, or the input handed back unchanged, is a failed translation.
      if (!out || out === text.trim()) throw new Error('번역 결과가 비어 있음');
      p.value = out;
      return out;
    });
    p.catch(function () { chatMemo.delete(k); });
    chatMemo.set(k, p);
    if (chatMemo.size > 80) chatMemo.delete(chatMemo.keys().next().value);
    return p;
  }

  function readyTranslation(text, plan) {
    var p = chatMemo.get(chatKey(text, plan));
    return p && p.value != null ? p.value : null;
  }

  var NOT_CHAT_RE = /name|addr|address|phone|tel\b|mobile|zip|postal|email|mail|password|passwd|card|coupon|captcha|verify|地址|姓名|收货|收件|手机|电话|邮编|邮箱|密码|身份证|验证码|优惠码|이름|주소|전화|휴대폰|우편|이메일|비밀번호|카드|인증/i;

  function origAttr(el, a) {
    var r = attrRec.get(el);
    return (r && r[a] && r[a].orig) || el.getAttribute(a) || '';
  }

  // Message boxes only: not search boxes, and not address/name/phone/password fields.
  function isChatField(el) {
    if (!isTextField(el) || isSearchField(el)) return false;
    if (el.tagName === 'INPUT' && !/^(text|)$/i.test(el.getAttribute('type') || '')) return false;
    var sig = [el.name, el.id, typeof el.className === 'string' ? el.className : '', el.getAttribute('autocomplete'),
      origAttr(el, 'placeholder'), el.getAttribute('placeholder'), origAttr(el, 'aria-label')].join(' ');
    return !NOT_CHAT_RE.test(sig);
  }

  var SEND_TEXT_RE = /^(发送|發送|发\s*送|send|보내기|전송|보내다|발송|송신)$/i;
  var SEND_ATTR_RE = /(^|[^a-z])send([^a-z]|$)|sendbtn|send-?button|btn-?send|发送/i;

  function nodeLabel(el) {
    // The page text may already be translated: also look at the original Chinese.
    var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n, k = 0;
    while ((n = w.nextNode()) && k++ < 6) {
      var r = textRec.get(n);
      out.push(n.nodeValue.trim());
      if (r) out.push(r.orig.trim());
    }
    if (el.tagName === 'INPUT') { out.push(el.value || ''); out.push(origAttr(el, 'value')); }
    return out.filter(Boolean);
  }

  function isSendButton(el) {
    if (!el || el.nodeType !== 1 || el === document.body || el.hasAttribute('data-tbt-ui')) return false;
    if (isTextField(el)) return false;
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.width > 240 || r.height > 120) return false;
    var text = (el.textContent || '').trim();
    if (text.length > 12) return false;
    var labels = nodeLabel(el);
    for (var i = 0; i < labels.length; i++) if (SEND_TEXT_RE.test(labels[i])) return true;
    var attrs = [typeof el.className === 'string' ? el.className : (el.getAttribute('class') || ''), el.id,
      el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('name'), el.getAttribute('data-role')].join(' ');
    return SEND_ATTR_RE.test(attrs) && !/sender|send-?info|resend|sendcode|send-?sms|verify/i.test(attrs);
  }

  function sendButtonFrom(target) {
    var el = target && target.nodeType === 3 ? target.parentElement : target;
    for (var i = 0; el && i < 5; i++, el = el.parentElement) if (isSendButton(el)) return el;
    return null;
  }

  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }

  // The message box that belongs to a send button: the nearest one sharing an ancestor.
  function composerFor(btn) {
    var anc = btn.parentElement;
    for (var i = 0; anc && i < 6; i++, anc = anc.parentElement) {
      if (lastChatField && lastChatField.isConnected && anc.contains(lastChatField)) return lastChatField;
      var list = anc.querySelectorAll('textarea,input,[contenteditable=""],[contenteditable="true"]');
      for (var j = 0; j < list.length; j++) if (isChatField(list[j]) && visible(list[j])) return list[j];
    }
    return null;
  }

  function sendButtonNear(el) {
    var anc = el.parentElement;
    for (var i = 0; anc && i < 6; i++, anc = anc.parentElement) {
      var list = anc.querySelectorAll('button,[role=button],a,input[type=submit],input[type=button],[class*=send],[class*=Send],[id*=send],div,span');
      for (var j = 0; j < list.length && j < 400; j++) if (list[j] !== el && !list[j].contains(el) && isSendButton(list[j])) return list[j];
    }
    return null;
  }

  function outgoing(el) {
    if (!S.enabled || !S.chatAuto || !el || !isChatField(el)) return null;
    var text = fieldValue(el);
    if (!text || !text.trim() || text.length > 2000) return null;
    if (bypass && bypass.el === el && bypass.text === text) return null;
    var plan = TBT.chatPlan(text, S.chatTarget);
    return plan ? { el: el, text: text, plan: plan } : null;
  }

  function langName(tl) { return tl === 'en' ? '영어' : '중국어'; }

  function noteSent(job, out) {
    toast(langName(job.plan.tl) + '로 번역해 전송: ' + (out.length > 60 ? out.slice(0, 60) + '…' : out), 4000);
  }

  // Translation already prepared while typing: swap the text now and let the
  // page's own handler send it (nothing is blocked).
  function swapNow(job) {
    if (composing) return false;
    var out = readyTranslation(job.text, job.plan);
    if (out == null) return false;
    barSeq++; setFieldValue(job.el, out); hideBar(); noteSent(job, out);
    return true;
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // Translation not ready: hold the send, translate, put the text in, then send.
  function translateThenSend(job, send) {
    toast(langName(job.plan.tl) + '로 번역하는 중…', 2500);
    return wait(composing ? 120 : 0).then(function () {
      var text = fieldValue(job.el), plan = TBT.chatPlan(text, S.chatTarget);
      if (!plan) { send(); return; }
      return chatTranslate(text, plan).then(function (out) {
        if (fieldValue(job.el) !== text) return; // user kept typing: do not send a stale message
        barSeq++; setFieldValue(job.el, out); hideBar();
        send();
        noteSent({ plan: plan }, out);
      });
    }).catch(function (err) {
      bypass = { el: job.el, text: fieldValue(job.el) };
      toast('번역 실패(' + ((err && err.message) || err) + '): 보내지 않았습니다. 원문 그대로 보내려면 전송을 한 번 더 누르세요.', 7000);
    });
  }

  function pressButton(btn, el) {
    var before = fieldValue(el);
    chatSending = true;
    try { btn.click(); } finally { chatSending = false; }
    // Most chats clear the box after sending; if not, ask for one more tap instead of guessing.
    setTimeout(function () {
      if (el.isConnected && fieldValue(el) === before && before) toast(langName(S.chatTarget) + '로 바꿨습니다. 전송 버튼을 한 번 더 눌러 주세요.', 5000);
    }, 1200);
  }

  var SEND_EVENTS = ['pointerdown', 'touchstart', 'mousedown', 'pointerup', 'touchend', 'mouseup', 'click'];

  function onSendGesture(e) {
    if (chatSending || !S.enabled || !S.chatAuto) return;
    // Cheap exit for ordinary taps: only look further while a message box holds text.
    if (!held && !(lastChatField && lastChatField.isConnected && fieldValue(lastChatField))) return;
    var btn = sendButtonFrom(e.target);
    if (!btn) return;
    if (held && held.btn === btn) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    var el = composerFor(btn), job = outgoing(el);
    if (!job || swapNow(job)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    held = { btn: btn };
    translateThenSend(job, function () { held = null; pressButton(btn, el); })
      .then(function () { held = null; });
  }

  function onChatKeyDown(e) {
    if (chatSending || resubmitting || e.shiftKey || e.isComposing || e.keyCode === 229) return false;
    if (e.key !== 'Enter' && e.keyCode !== 13) return false;
    var el = e.target;
    // A multi-line box uses Enter for new lines unless the page says Enter sends.
    if (el.tagName !== 'INPUT' && !/send/i.test(el.getAttribute('enterkeyhint') || '')) return false;
    var job = outgoing(el);
    if (!job) return false;
    var btn = sendButtonNear(el);
    if (!btn || swapNow(job)) return false; // no send button nearby: not a chat box
    e.preventDefault(); e.stopImmediatePropagation();
    translateThenSend(job, function () { pressButton(btn, el); });
    return true;
  }

  function onChatSubmit(e) {
    if (chatSending || resubmitting || !S.enabled || !S.chatAuto) return false;
    var form = e.target, fields = form.querySelectorAll ? form.querySelectorAll('textarea,input') : [];
    for (var i = 0; i < fields.length; i++) {
      var job = outgoing(fields[i]);
      if (!job || !sendButtonNear(fields[i])) continue;
      if (swapNow(job)) return false;
      e.preventDefault(); e.stopImmediatePropagation();
      translateThenSend(job, function () {
        resubmitting = true;
        try { if (form.requestSubmit) form.requestSubmit(); else form.submit(); } finally { resubmitting = false; }
      });
      return true;
    }
    return false;
  }

  function setupChat() {
    SEND_EVENTS.forEach(function (t) { window.addEventListener(t, onSendGesture, { capture: true, passive: false }); });
    document.addEventListener('compositionstart', function () { composing = true; }, true);
    document.addEventListener('compositionend', function () { composing = false; }, true);
    document.addEventListener('focusin', function (e) { if (isChatField(e.target)) lastChatField = e.target; }, true);
  }

  function setupBar() {
    buildUi();
    var bar = ui.bar;
    // Keep focus (and the iOS keyboard) on the field while tapping the bar.
    ['mousedown', 'touchstart', 'pointerdown'].forEach(function (t) {
      bar.addEventListener(t, function (e) { if (e.target.tagName === 'BUTTON') e.preventDefault(); }, { passive: false });
    });
    bar.querySelector('.apply').addEventListener('click', function () {
      var el = barField;
      if (!el || !barZh) return;
      if (isSearchField(el)) { setFieldValue(el, barZh); hideBar(); pressEnter(el); }
      else { setFieldValue(el, barZh); hideBar(); }
    });
    bar.querySelector('.close').addEventListener('click', function () { barSeq++; hideBar(); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', positionBar);
      window.visualViewport.addEventListener('scroll', positionBar);
    }
    document.addEventListener('focusout', function () {
      setTimeout(function () {
        var a = document.activeElement;
        if (!isTextField(a)) hideBar();
      }, 250);
    }, true);
  }

  // ======================================================================
  // Settings & lifecycle
  // ======================================================================
  function applySettings() {
    if (ui) {
      ui.fab.style.display = (IS_TOP && S.fab) ? '' : 'none';
      ui.fab.classList.toggle('off', !S.enabled);
    }
    applyTextMode();
    applyImageMode();
    if (titleTr && titleOrig) document.title = useOriginal() ? titleOrig : titleTr;
    if (S.enabled) { rescanAll(false); if (S.imageMode === 'auto' && !useOriginal()) setTimeout(function () { translateVisibleImages(false); }, 400); }
    else hideBar();
  }

  function listenSettings() {
    var a = TBT.ext();
    if (!a || !a.storage || !a.storage.onChanged) return;
    a.storage.onChanged.addListener(function (changes, area) {
      if (area && area !== 'local') return;
      if (!changes.settings) return;
      var nv = changes.settings.newValue || {};
      for (var k in TBT.DEFAULTS) S[k] = Object.prototype.hasOwnProperty.call(nv, k) ? nv[k] : TBT.DEFAULTS[k];
      applySettings();
    });
  }

  function startDom() {
    if (started || !document.body) return;
    started = true;
    buildUi();
    setupBar();
    setupChat();
    setBusy(0);
    startObserver();
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('input', onFieldInput, true);
    if (S.enabled) {
      // Load the OCR models while the page text is being translated.
      if (IS_TOP && S.imageMode === 'auto') TBT.sendMessage({ type: 'ocrWarm' }, 60000).catch(function () { /* in-page fallback */ });
      rescanAll(false);
      if (S.imageMode === 'auto') setTimeout(function () { translateVisibleImages(false); }, 300);
    }
    // Single-page navigation: re-check the query and the title periodically.
    // Web components may attach their shadow root after insertion: sweep for new ones.
    var lastHref = location.href, lastTitle = document.title, ticks = 0;
    setInterval(function () {
      ticks++;
      if (location.href !== lastHref) { lastHref = location.href; if (IS_TOP) checkSearchUrl(); }
      if (document.title !== lastTitle) { lastTitle = document.title; if (S.enabled && TBT.hasHan(lastTitle)) translateTitle(); }
      if (ticks <= 30 ? ticks % 2 === 0 : ticks % 10 === 0) sweepShadows();
    }, 1000);
  }

  TBT.loadSettings().then(function (s) {
    S = s;
    listenSettings();
    if (IS_TOP) checkSearchUrl();
    if (document.body) startDom();
    else document.addEventListener('DOMContentLoaded', startDom, { once: true });
  });

  // Exposed for automated tests only.
  window.__tbtDebug = {
    state: function () { return { translatedCount: translatedCount, imagesDone: imagesDone, pending: pendingText.size, S: S }; },
    paintBlock: paintBlock, wrapText: wrapText, sampleColors: sampleColors, isSearchField: isSearchField,
    isChatField: isChatField, isSendButton: isSendButton,
    diag: function () { return TBT.sendMessage({ type: 'diag' }, 5000); }
  };
})();
