// End-to-end test in headless Chromium with a mocked extension runtime and
// mocked network (Google Translate / Vision / image CDN). Run: node tests/e2e.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const UNPACKED = path.join(ROOT, 'dist/unpacked');   // built by: python3 scripts/build.py --stage
const POSTER = fs.readFileSync(path.join(__dirname, 'fixtures/poster.png'));
const DETAIL = fs.readFileSync(path.join(__dirname, 'fixtures/detail.png'));
if (!fs.existsSync(path.join(UNPACKED, 'models/ppocrv5_mobile_rec.onnx'))) {
  console.error('Run "python3 scripts/build.py --stage" first (needs the OCR models).');
  process.exit(2);
}
const SHOT = process.env.SHOT_DIR || path.join(ROOT, 'dist');

const ZH_KO = {
  '女装连衣裙 - 淘宝': '여성 원피스 - 타오바오',
  '全场包邮 限时特惠': '전 품목 무료배송 기간 한정 특가', '全场包邮限时特惠': '전 품목 무료배송 기간 한정 특가',
  '新款女装连衣裙': '신상 여성 원피스', '纯棉面料 透气舒适': '순면 원단 통기성 편안함', '纯棉面料透气舒适': '순면 원단 통기성 편안함',
  '七天无理由退換': '7일 무조건 반품', '领券立减50元': '쿠폰 받고 50위안 즉시 할인', '尺码：SMLXL': '사이즈: S M L XL',
  '正品保障 假一赔四': '정품 보장 가품 시 4배 보상', '正品保障假一赔四': '정품 보장 가품 시 4배 보상',
  '产品参数': '제품 사양', '品牌：花间集': '브랜드: 화젠지', '面料成分：棉95%氨纶5%': '원단: 면 95% 스판 5%',
  '适用季节：春秋': '추천 계절: 봄·가을', '温馨提示：手工测量存在1-3厘米误差': '안내: 수작업 측정으로 1~3cm 오차가 있을 수 있습니다',
  '机洗不褪色不起球': '세탁기 OK 물빠짐·보풀 없음', '精选优质面料': '엄선한 고급 원단', '亲肤柔软': '피부에 부드러움',
  '买就送运费险': '구매 시 반품배송비 보험 증정', '新品上市': '신상출시'
};
const requested = new Set();
const KO_ZH = { '원피스': '连衣裙', '안녕하세요 재고 있나요': '你好 有货吗', '사이즈 L 있나요?': '有L码吗？', '언제 발송되나요?': '什么时候发货？' };
const ZH_BACK = { '你好 有货吗': '안녕하세요, 재고 있나요?' };
const stats = { translateCalls: 0, imageCalls: 0 };

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const ITEM_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>女装连衣裙 - 淘宝</title>
<meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:sans-serif">
<div id="t1">女装连衣裙</div><span id="t2">  包邮  </span>
<p id="mixed">月销 <b>1000+</b> 人付款</p>
<input id="search" type="search" placeholder="搜索宝贝">
<form id="f" action="https://s.taobao.com/search" method="get"><input id="q" name="q" type="search"></form>
<textarea id="msg"></textarea>
<div id="skip" class="notranslate">不要翻译</div>
<img id="big" src="https://img.alicdn.com/imgextra/poster.png" style="width:100%;display:block">
<img id="thumb" src="https://img.alicdn.com/imgextra/poster.png?thumb" style="width:120px;display:block">
<img id="detail" src="https://img.alicdn.com/imgextra/detail.png" style="width:100%;display:block">
<div id="dyn"></div>
<script>setTimeout(function(){ document.getElementById('dyn').innerHTML = '<p id="d1">七天无理由退换</p>'; }, 600);</script>
</body></html>`;

const CHAT_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>旺旺 - 淘宝</title>
<meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:sans-serif">
<div id="log"><p>亲，在的</p></div>
<div class="composer" style="display:flex"><textarea id="cm" placeholder="请输入消息"></textarea><div class="btn" id="send" style="padding:8px">发送</div></div>
<div class="line" style="display:flex"><input id="cm2" type="text" placeholder="说点什么"><span id="send2" style="padding:8px">发送</span></div>
<div class="state"><textarea id="cm3"></textarea><button id="send3" class="chat-send" aria-label="send"></button></div>
<div class="addr"><input id="addr" type="text" placeholder="收货地址"><button id="save">保存</button></div>
<script>
window.sent = [];
function push(t) { window.sent.push(t); var p = document.createElement('p'); p.className = 'mine'; p.textContent = t; document.getElementById('log').appendChild(p); }
document.getElementById('send').addEventListener('click', function () { var t = document.getElementById('cm'); if (t.value) { push(t.value); t.value = ''; } });
document.getElementById('cm2').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.value) { push(e.target.value); e.target.value = ''; } });
document.getElementById('send2').addEventListener('click', function () { var t = document.getElementById('cm2'); if (t.value) { push(t.value); t.value = ''; } });
// Framework-style box: the send handler reads component state kept from input events, not the DOM.
var state3 = '';
document.getElementById('cm3').addEventListener('input', function (e) { state3 = e.target.value; });
document.getElementById('send3').addEventListener('click', function () { if (state3) { push(state3); state3 = ''; document.getElementById('cm3').value = ''; } });
document.getElementById('save').addEventListener('click', function () { window.saved = document.getElementById('addr').value; });
</script></body></html>`;

const SEARCH_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>搜索</title></head><body><div id="r">搜索结果</div></body></html>`;

function mockRuntime(settings) {
  // Runs in the page before any extension script.
  const store = { settings };
  const changed = [], msgListeners = [];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  window.chrome = window.chrome || {};
  window.chrome.runtime = {
    lastError: undefined,
    getURL: (p) => 'https://ext.test/' + p,
    onMessage: { addListener: (fn) => msgListeners.push(fn) },
    sendMessage: (msg, cb) => {
      let done = false;
      const respond = (r) => { if (!done) { done = true; setTimeout(() => cb && cb(clone(r)), 0); } };
      msgListeners.forEach((fn) => fn(clone(msg), {}, respond));
    }
  };
  window.chrome.storage = {
    local: {
      get: (keys, cb) => { const o = {}; [].concat(keys).forEach((k) => { if (k in store) o[k] = clone(store[k]); }); setTimeout(() => cb(o), 0); },
      set: (obj, cb) => {
        const ch = {};
        Object.keys(obj).forEach((k) => { ch[k] = { oldValue: store[k], newValue: clone(obj[k]) }; store[k] = clone(obj[k]); });
        setTimeout(() => { cb && cb(); changed.forEach((fn) => fn(ch, 'local')); }, 0);
      }
    },
    onChanged: { addListener: (fn) => changed.push(fn) }
  };
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const settings = { enabled: true, showOriginal: false, engine: 'auto', imageMode: 'auto',
    autoThumbs: true, searchAuto: true, inputHelper: true, fab: true };
  await context.addInitScript(mockRuntime, settings);
  // Extension scripts share one global scope (like a content-script world), so
  // inject them as a single init script.
  // Same script lists as manifest.json (background + content share this page here).
  const scripts = ['src/core.js', 'ort/ort.wasm.min.js', 'src/ocr.js', 'src/background.js', 'src/content.js'];
  await context.addInitScript({ content: scripts.map((f) => fs.readFileSync(path.join(UNPACKED, f), 'utf8')).join('\n;\n') });
  // Extension files (WASM runtime, models) served from a stand-in extension origin.
  await context.route('https://ext.test/**', (r) => {
    const rel = decodeURIComponent(new URL(r.request().url()).pathname.slice(1));
    const file = path.join(UNPACKED, rel);
    if (!file.startsWith(UNPACKED) || !fs.existsSync(file)) return r.fulfill({ status: 404, body: 'nf', headers: CORS });
    const type = rel.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(rel) ? 'text/javascript' : 'application/octet-stream';
    r.fulfill({ contentType: type, body: fs.readFileSync(file), headers: CORS });
  });

  await context.route('https://item.taobao.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: ITEM_HTML }));
  await context.route('https://s.taobao.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: SEARCH_HTML }));
  await context.route('https://h5.m.taobao.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: CHAT_HTML }));
  // Microsoft fallback unavailable in this test: failures must surface, not hang.
  await context.route('https://edge.microsoft.com/**', (r) => r.fulfill({ status: 503, body: 'unavailable', headers: CORS }));
  await context.route('https://img.alicdn.com/**', (r) => {
    stats.imageCalls++;
    r.fulfill({ contentType: 'image/png', body: r.request().url().includes('detail') ? DETAIL : POSTER, headers: CORS });
  });
  await context.route('https://translate.googleapis.com/**', (r) => {
    stats.translateCalls++;
    const u = new URL(r.request().url());
    const tl = u.searchParams.get('tl');
    const qs = new URLSearchParams(r.request().postData() || '').getAll('q');
    if (qs.some((q) => q.includes('실패'))) return r.fulfill({ status: 429, body: 'Too Many Requests', headers: CORS });
    const out = qs.map((q) => {
      requested.add(q);
      if (tl === 'ko') return [ZH_BACK[q] || ZH_KO[q] || '[KO]' + q, 'zh-CN'];
      if (tl === 'en') return '[EN]' + q;
      return KO_ZH[q] || '[ZH]' + q;
    });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(out), headers: CORS });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const results = [];
  const check = async (name, fn) => {
    try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ': ' + e.message]); }
  };
  const text = (sel) => page.$eval(sel, (el) => el.textContent);

  await page.goto('https://item.taobao.com/item.htm?id=1');

  await check('static text translated', async () => {
    await page.waitForFunction(() => document.getElementById('t1').textContent === '[KO]女装连衣裙', null, { timeout: 5000 });
  });
  await check('glossary + whitespace preserved', async () => assert.equal(await text('#t2'), '  무료배송  '));
  await check('mixed inline text nodes', async () => {
    assert.equal(await text('#mixed'), '월 판매 1000+ 명 결제'); // glossary terms, inline <b> kept
  });
  await check('placeholder attribute translated', async () => {
    assert.equal(await page.getAttribute('#search', 'placeholder'), '[KO]搜索宝贝');
  });
  await check('page opt-out markers (.notranslate) are translated too', async () => assert.equal(await text('#skip'), '[KO]不要翻译'));
  await check('title translated', async () => {
    await page.waitForFunction(() => document.title === '여성 원피스 - 타오바오', null, { timeout: 3000 });
  });
  await check('dynamically added content translated', async () => {
    await page.waitForFunction(() => { const d = document.getElementById('d1'); return d && d.textContent === '7일 무조건 반품'; }, null, { timeout: 5000 });
  });
  await check('page text update re-translated', async () => {
    await page.$eval('#t1', (el) => { el.firstChild.nodeValue = '男装外套'; });
    // 15 s: in this harness OCR shares the page thread; in the extension it runs in the background page.
    await page.waitForFunction(() => document.getElementById('t1').textContent === '[KO]男装外套', null, { timeout: 15000 });
  });
  await check('on-device OCR: product image translated without any API key', async () => {
    await page.waitForFunction(() => document.getElementById('big').src.startsWith('blob:'), null, { timeout: 60000 });
    for (const zh of ['新款女装连衣裙', '领券立减50元', '正品保障 假一赔四', '七天无理由退換']) {
      assert.ok(requested.has(zh), 'OCR text sent for translation: ' + zh + ' / got: ' + [...requested].join(','));
    }
    const diff = await page.$eval('#big', (img) => new Promise((res) => {
      const a = new Image(); a.crossOrigin = 'anonymous'; a.src = 'https://img.alicdn.com/imgextra/poster.png';
      a.onload = () => {
        const W = img.naturalWidth, H = img.naturalHeight, c1 = document.createElement('canvas'), c2 = document.createElement('canvas');
        c1.width = c2.width = W; c1.height = c2.height = H;
        const x1 = c1.getContext('2d'), x2 = c2.getContext('2d'); x1.drawImage(img, 0, 0); x2.drawImage(a, 0, 0);
        const region = (x, y, w, h) => { const p = x1.getImageData(x, y, w, h).data, q = x2.getImageData(x, y, w, h).data; let s = 0;
          for (let i = 0; i < p.length; i += 4) s += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
          return s / (p.length / 4) / 3; };
        res({ W, H, text: region(40, 189, 448, 64), photo: region(520, 380, 120, 120), card: region(70, 744, 600, 14) });  // card below the (widened) coupon text
      };
    }));
    assert.equal(diff.W, 750); assert.equal(diff.H, 1000);
    assert.ok(diff.text > 8, 'text area repainted (mean diff ' + diff.text.toFixed(1) + ')');
    assert.ok(diff.photo < 3, 'product area untouched (mean diff ' + diff.photo.toFixed(1) + ')');
    assert.ok(diff.card < 3, 'empty card area untouched (mean diff ' + diff.card.toFixed(1) + ')');
  });
  await check('thumbnail and tall detail image translated automatically', async () => {
    await page.waitForFunction(() => document.getElementById('thumb').src.startsWith('blob:'), null, { timeout: 60000 });
    await page.$eval('#detail', (e) => e.scrollIntoView());
    await page.waitForFunction(() => document.getElementById('detail').src.startsWith('blob:'), null, { timeout: 90000 });
    for (const zh of ['机洗不褪色不起球', '温馨提示：手工测量存在1-3厘米误差', '新品上市', '精选优质面料', '品牌：花间集', '适用季节：春秋']) {
      assert.ok(requested.has(zh), 'detail OCR text sent for translation: ' + zh);
    }
    assert.ok(![...requested].includes('•'), 'non-Chinese OCR noise is not translated');
  });
  await page.$eval('#big', (e) => e.scrollIntoView());
  await page.screenshot({ path: path.join(SHOT, 'e2e-image.png') });
  await page.$eval('#big', (img) => { const c = document.createElement('a'); c.id = 'dl'; c.href = img.src; document.body.appendChild(c); });
  fs.writeFileSync(path.join(SHOT, 'e2e-poster-translated.jpg'), Buffer.from(await page.evaluate(async () => {
    const b = await (await fetch(document.getElementById('big').src)).arrayBuffer(); return Array.from(new Uint8Array(b)); })));
  fs.writeFileSync(path.join(SHOT, 'e2e-detail-translated.jpg'), Buffer.from(await page.evaluate(async () => {
    const b = await (await fetch(document.getElementById('detail').src)).arrayBuffer(); return Array.from(new Uint8Array(b)); })));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(SHOT, 'e2e-item.png') });

  await check('show original toggles text and image back', async () => {
    await page.evaluate(() => new Promise((r) => chrome.storage.local.get(['settings'], (o) => {
      o.settings.showOriginal = true; chrome.storage.local.set({ settings: o.settings }, r);
    })));
    await page.waitForFunction(() => document.getElementById('t1').textContent === '男装外套', null, { timeout: 3000 });
    assert.equal(await page.getAttribute('#big', 'src'), 'https://img.alicdn.com/imgextra/poster.png');
    assert.equal(await page.getAttribute('#search', 'placeholder'), '搜索宝贝');
    await page.evaluate(() => new Promise((r) => chrome.storage.local.get(['settings'], (o) => {
      o.settings.showOriginal = false; chrome.storage.local.set({ settings: o.settings }, r);
    })));
    await page.waitForFunction(() => document.getElementById('t1').textContent === '[KO]男装外套', null, { timeout: 3000 });
    await page.waitForFunction(() => document.getElementById('big').src.startsWith('blob:'), null, { timeout: 3000 });
  });

  await check('chat helper bar: Korean -> Chinese with back-translation', async () => {
    await page.click('#msg');
    await page.keyboard.type('안녕하세요 재고 있나요');
    const bar = page.locator('div[data-tbt-ui] .bar');
    await bar.locator('.zh').filter({ hasText: '你好 有货吗' }).waitFor({ timeout: 4000 });
    await bar.locator('.back').filter({ hasText: '안녕하세요, 재고 있나요?' }).waitFor({ timeout: 4000 });
    await page.screenshot({ path: path.join(SHOT, 'e2e-chat-bar.png') });
    await bar.locator('.apply').click();
    assert.equal(await page.$eval('#msg', (e) => e.value), '你好 有货吗');
  });

  await check('search Enter: Korean query submitted in Chinese', async () => {
    await page.fill('#q', '원피스');
    await Promise.all([page.waitForURL(/s\.taobao\.com\/search/, { timeout: 6000 }), page.press('#q', 'Enter')]);
    assert.equal(new URL(page.url()).searchParams.get('q'), '连衣裙');
  });

  await check('search URL with Korean query is rewritten', async () => {
    await page.goto('https://s.taobao.com/search?q=' + encodeURIComponent('원피스') + '&tab=mall');
    await page.waitForURL((u) => u.searchParams.get('q') === '连衣裙', { timeout: 6000 });
    assert.equal(new URL(page.url()).searchParams.get('tab'), 'mall');
  });

  // ---------------- seller chat: send in the seller's language ----------------
  const sent = () => page.evaluate(() => window.sent.slice());
  const setSettings = (patch) => page.evaluate((p) => new Promise((res) => chrome.storage.local.get(['settings'], (o) =>
    chrome.storage.local.set({ settings: Object.assign({}, o.settings, p) }, res))), patch);

  await check('chat: Korean typed, send tapped after a pause -> Chinese sent once', async () => {
    await page.goto('https://h5.m.taobao.com/ww/chat.htm');
    await page.waitForFunction(() => document.querySelector('#log p').textContent !== '亲，在的', null, { timeout: 5000 });
    await page.click('#cm');
    await page.keyboard.type('사이즈 L 있나요?');
    await page.waitForTimeout(1200);                         // translated ahead while typing
    await page.tap('#send');
    await page.waitForFunction(() => window.sent.length === 1, null, { timeout: 4000 });
    await page.waitForTimeout(500);
    assert.deepEqual(await sent(), ['有L码吗？']);
    assert.equal(await page.$eval('#cm', (e) => e.value), '');
  });

  await check('chat: send tapped immediately -> held, translated, sent once', async () => {
    await page.fill('#cm', '언제 발송되나요?');
    await page.tap('#send');
    await page.waitForFunction(() => window.sent.length === 2, null, { timeout: 5000 });
    await page.waitForTimeout(800);
    assert.deepEqual((await sent()).slice(1), ['什么时候发货？']);
  });

  await check('chat: English typed -> Chinese sent', async () => {
    await page.fill('#cm', 'Do you ship to Korea?');
    await page.click('#send');
    await page.waitForFunction(() => window.sent.length === 3, null, { timeout: 5000 });
    assert.equal((await sent())[2], '[ZH]Do you ship to Korea?');
  });

  await check('chat: Enter in a single-line message box sends Chinese', async () => {
    await page.click('#cm2');
    await page.keyboard.type('배송비 얼마예요');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.sent.length === 4, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    assert.deepEqual((await sent()).slice(3), ['[ZH]배송비 얼마예요']);
  });

  await check('chat: seller language English -> Korean becomes English, English unchanged', async () => {
    await setSettings({ chatTarget: 'en' });
    await page.waitForTimeout(200);
    await page.fill('#cm', '감사합니다');
    await page.click('#send');
    await page.waitForFunction(() => window.sent.length === 5, null, { timeout: 5000 });
    await page.fill('#cm', 'Thank you so much');
    await page.click('#send');
    await page.waitForFunction(() => window.sent.length === 6, null, { timeout: 5000 });
    assert.deepEqual((await sent()).slice(4), ['[EN]감사합니다', 'Thank you so much']);
    await setSettings({ chatTarget: 'zh-CN' });
  });

  await check('chat: icon-only send button, state-driven box -> Chinese sent', async () => {
    await page.click('#cm3');
    await page.keyboard.type('안녕하세요 재고 있나요');
    await page.waitForTimeout(1000);
    await page.tap('#send3');
    await page.waitForFunction(() => window.sent.length === 7, null, { timeout: 5000 });
    assert.equal((await sent())[6], '你好 有货吗');
  });

  await check('chat: address field is never rewritten', async () => {
    await page.click('#addr');
    await page.keyboard.type('서울시 강남구');
    await page.waitForTimeout(900);
    await page.click('#save');
    assert.equal(await page.evaluate(() => window.saved), '서울시 강남구');
  });

  await check('chat: translation failure blocks the send, second tap sends as typed', async () => {
    await page.fill('#cm', '실패 테스트');
    await page.tap('#send');
    await page.waitForTimeout(2500);
    assert.equal((await sent()).length, 7, 'nothing sent while translation failed');
    assert.equal(await page.$eval('#cm', (e) => e.value), '실패 테스트');
    const toastText = await page.evaluate(() => document.querySelector('div[data-tbt-ui]').shadowRoot.querySelector('.toast').textContent);
    assert.match(toastText, /보내지 않았습니다/);
    assert.equal(await page.getAttribute('#cm', 'placeholder'), '[KO]请输入消息');
    await page.tap('#send');
    await page.waitForFunction(() => window.sent.length === 8, null, { timeout: 3000 });
    assert.equal((await sent())[7], '실패 테스트');
    await page.screenshot({ path: path.join(SHOT, 'e2e-chat-send.png') });
  });

  await check('countdown-style churn is throttled', async () => {
    await page.goto('https://item.taobao.com/item.htm?id=2');
    await page.waitForFunction(() => document.getElementById('t1').textContent.startsWith('[KO]'), null, { timeout: 5000 });
    for (let i = 0; i < 10; i++) {
      await page.$eval('#t1', (el, i) => { el.firstChild.nodeValue = '剩余 0' + i + ' 秒'; }, i);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(500);
    const used = [...requested].filter((q) => q.startsWith('剩余')).length;
    assert.ok(used <= 5, 'translation requests for 10 rapid rewrites: ' + used);
  });

  await check('floating button menu works', async () => {
    await page.locator('div[data-tbt-ui] .fab').click();
    const menu = page.locator('div[data-tbt-ui] .menu');
    await menu.locator('button', { hasText: '원문(중국어) 보기' }).click();
    await page.waitForFunction(() => !document.getElementById('t2').textContent.includes('무료배송'), null, { timeout: 3000 });
    await page.locator('div[data-tbt-ui] .fab').click();
    await menu.locator('button', { hasText: '번역 보기' }).click();
    await page.waitForFunction(() => document.getElementById('t2').textContent.includes('무료배송'), null, { timeout: 3000 });
  });

  await check('settings popup renders and saves', async () => {
    const pop = await context.newPage();
    const perr = [];
    pop.on('pageerror', (e) => perr.push(e.message));
    await pop.goto('file://' + path.join(ROOT, 'popup/popup.html'));
    const ver = 'v' + JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).version;
    await pop.waitForFunction((v) => document.getElementById('ver').textContent === v, ver, { timeout: 3000 });
    assert.equal(await pop.$eval('#imageMode', (e) => e.value), 'auto');
    assert.equal(await pop.locator('input[type=password], input[type=text]').count(), 0, 'no API key fields');
    await pop.selectOption('#engine', 'microsoft');
    await pop.selectOption('#imageMode', 'manual');
    const saved = await pop.evaluate(() => new Promise((r) => chrome.storage.local.get(['settings'], (o) => r(o.settings))));
    assert.equal(saved.engine, 'microsoft'); assert.equal(saved.imageMode, 'manual');
    assert.equal(await pop.isDisabled('#autoThumbs'), true);
    await pop.screenshot({ path: path.join(SHOT, 'e2e-popup.png'), fullPage: true });
    assert.deepEqual(perr, []);
    await pop.close();
  });

  await check('no page errors', async () => assert.deepEqual(errors, []));

  await browser.close();
  results.forEach((r) => console.log(r[0] + '  ' + r[1]));
  console.log('network:', JSON.stringify(stats));
  const failed = results.filter((r) => r[0] === 'FAIL').length;
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED (' + results.length + ')');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
