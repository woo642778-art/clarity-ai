// End-to-end test in headless Chromium with a mocked extension runtime and
// mocked network (Google Translate / Vision / image CDN). Run: node tests/e2e.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const IMG = fs.readFileSync(path.join(__dirname, 'fixture-image.png'));
const SHOT = process.env.SHOT_DIR || path.join(ROOT, 'dist');

const ZH_KO = { '女装连衣裙 - 淘宝': '여성 원피스 - 타오바오' };
const KO_ZH = { '원피스': '连衣裙', '안녕하세요 재고 있나요': '你好 有货吗' };
const ZH_BACK = { '你好 有货吗': '안녕하세요, 재고 있나요?' };
const stats = { translateCalls: 0, visionCalls: 0, imageCalls: 0 };

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const ITEM_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>女装连衣裙 - 淘宝</title>
<meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:sans-serif">
<div id="t1">女装连衣裙</div><span id="t2">  包邮  </span>
<p id="mixed">月销 <b>1000+</b> 人付款</p>
<input id="search" type="search" placeholder="搜索宝贝">
<form id="f" action="https://s.taobao.com/search" method="get"><input id="q" name="q" type="search"></form>
<textarea id="msg"></textarea>
<div id="skip" class="notranslate">不要翻译</div>
<img id="big" src="https://img.alicdn.com/imgextra/test.png" style="width:100%;display:block">
<div id="dyn"></div>
<script>setTimeout(function(){ document.getElementById('dyn').innerHTML = '<p id="d1">七天无理由退换</p>'; }, 600);</script>
</body></html>`;

const SEARCH_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>搜索</title></head><body><div id="r">搜索结果</div></body></html>`;

function mockRuntime(settings) {
  // Runs in the page before any extension script.
  const store = { settings };
  const changed = [], msgListeners = [];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  window.chrome = window.chrome || {};
  window.chrome.runtime = {
    lastError: undefined,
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
  const settings = { enabled: true, showOriginal: false, engine: 'google-free', cloudKey: 'TESTKEY', imageMode: 'auto',
    autoThumbs: false, ocrEngine: 'google-vision', ocrSpaceKey: '', searchAuto: true, inputHelper: true, fab: true };
  await context.addInitScript(mockRuntime, settings);
  // Extension scripts share one global scope (like a content-script world), so
  // inject them as a single init script.
  await context.addInitScript({ content: ['src/core.js', 'src/background.js', 'src/content.js'].map(read).join('\n;\n') });

  await context.route('https://item.taobao.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: ITEM_HTML }));
  await context.route('https://s.taobao.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: SEARCH_HTML }));
  await context.route('https://img.alicdn.com/**', (r) => { stats.imageCalls++; r.fulfill({ contentType: 'image/png', body: IMG, headers: CORS }); });
  await context.route('https://translate.googleapis.com/**', (r) => {
    stats.translateCalls++;
    const u = new URL(r.request().url());
    const tl = u.searchParams.get('tl');
    const qs = new URLSearchParams(r.request().postData() || '').getAll('q');
    const out = qs.map((q) => {
      if (tl === 'ko') return [ZH_BACK[q] || ZH_KO[q] || '[KO]' + q, 'zh-CN'];
      return KO_ZH[q] || '[ZH]' + q;
    });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(out), headers: CORS });
  });
  await context.route('https://vision.googleapis.com/**', (r) => {
    stats.visionCalls++;
    const req = JSON.parse(r.request().postData());
    assert.ok(req.requests[0].image.content.length > 100, 'image sent as base64');
    const sym = (t, x, br) => ({ text: t, boundingBox: { vertices: [{ x, y: 24 }, { x: x + 36, y: 24 }, { x: x + 36, y: 56 }, { x, y: 56 }] },
      property: br ? { detectedBreak: { type: br } } : undefined });
    const body = { responses: [{ fullTextAnnotation: { pages: [{ blocks: [{ paragraphs: [{ words: [{ symbols: [
      sym('全', 22), sym('场', 60), sym('包', 98), sym('邮', 136, 'LINE_BREAK')] }] }] }] }] } }] };
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: CORS });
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
  await check('.notranslate respected', async () => assert.equal(await text('#skip'), '不要翻译'));
  await check('title translated', async () => {
    await page.waitForFunction(() => document.title === '여성 원피스 - 타오바오', null, { timeout: 3000 });
  });
  await check('dynamically added content translated', async () => {
    await page.waitForFunction(() => { const d = document.getElementById('d1'); return d && d.textContent === '7일 무조건 반품'; }, null, { timeout: 5000 });
  });
  await check('page text update re-translated', async () => {
    await page.$eval('#t1', (el) => { el.firstChild.nodeValue = '男装外套'; });
    await page.waitForFunction(() => document.getElementById('t1').textContent === '[KO]男装外套', null, { timeout: 3000 });
  });
  await check('image OCR translated into blob image', async () => {
    await page.waitForFunction(() => document.getElementById('big').src.startsWith('blob:'), null, { timeout: 8000 });
    const px = await page.$eval('#big', (img) => new Promise((res) => {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      // Count saturated red stroke pixels that remain inside the old text box.
      const d = x.getImageData(20, 20, 160, 40).data; let red = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 60 && d[i + 2] < 60) red++;
      const below = x.getImageData(200, 250, 1, 1).data; // untouched blue area
      res({ red, w: c.width, h: c.height, below: Array.from(below).slice(0, 3) });
    }));
    assert.equal(px.w, 400); assert.equal(px.h, 300);
    // The fixture has ~3000 red glyph pixels there; the repaint keeps the text colour
    // (red) for the new Korean text, so only a small fraction may remain.
    assert.ok(px.red < 800, 'original glyphs erased, red pixels now=' + px.red);
    [30, 120, 200].forEach((v, i) => assert.ok(Math.abs(px.below[i] - v) <= 4, 'untouched area kept (JPEG tolerance): ' + px.below));
  });
  await page.screenshot({ path: path.join(SHOT, 'e2e-item.png') });

  await check('show original toggles text and image back', async () => {
    await page.evaluate(() => new Promise((r) => chrome.storage.local.get(['settings'], (o) => {
      o.settings.showOriginal = true; chrome.storage.local.set({ settings: o.settings }, r);
    })));
    await page.waitForFunction(() => document.getElementById('t1').textContent === '男装外套', null, { timeout: 3000 });
    assert.equal(await page.getAttribute('#big', 'src'), 'https://img.alicdn.com/imgextra/test.png');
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

  await check('countdown-style churn is throttled', async () => {
    await page.goto('https://item.taobao.com/item.htm?id=2');
    await page.waitForFunction(() => document.getElementById('t1').textContent.startsWith('[KO]'), null, { timeout: 5000 });
    const before = stats.translateCalls;
    for (let i = 0; i < 10; i++) {
      await page.$eval('#t1', (el, i) => { el.firstChild.nodeValue = '剩余 0' + i + ' 秒'; }, i);
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(500);
    const used = stats.translateCalls - before;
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
    await pop.waitForFunction(() => document.getElementById('ver').textContent === 'v1.0.0', null, { timeout: 3000 });
    assert.equal(await pop.$eval('#imageMode', (e) => e.value), 'auto');
    assert.equal(await pop.isVisible('#ocrSpaceKeyRow'), false);
    await pop.selectOption('#ocrEngine', 'ocrspace');
    assert.equal(await pop.isVisible('#ocrSpaceKeyRow'), true);
    await pop.fill('#ocrSpaceKey', 'K123');
    await pop.press('#ocrSpaceKey', 'Tab');
    const saved = await pop.evaluate(() => new Promise((r) => chrome.storage.local.get(['settings'], (o) => r(o.settings))));
    assert.equal(saved.ocrEngine, 'ocrspace'); assert.equal(saved.ocrSpaceKey, 'K123');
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
