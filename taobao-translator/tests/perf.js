// Speed / coverage benchmark on a Taobao-like search result page.
// Real OCR engine, mocked network with latency and rate limiting.
// Run: node tests/perf.js [--broken-batch] [--seconds=N]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const UNPACKED = path.join(ROOT, 'dist/unpacked');
const POSTER = fs.readFileSync(path.join(__dirname, 'fixtures/poster.png'));
const BROKEN_BATCH = process.argv.includes('--broken-batch');
const SECONDS = +((process.argv.find((a) => a.startsWith('--seconds=')) || '=25').split('=')[1]);
const LATENCY = 350;          // ms per translation request
const RATE = 8;               // Google: max requests per second before 429
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const WORDS = ['新款', '女装', '连衣裙', '夏季', '纯棉', '宽松', '显瘦', '百搭', '韩版', '气质', '复古', '休闲', '短袖', 'T恤', '外套', '长裙'];
function title(i) { let s = ''; for (let k = 0; k < 7; k++) s += WORDS[(i * 7 + k * 3) % WORDS.length]; return s + i; }

function listHtml() {
  let cards = '';
  for (let i = 0; i < 60; i++) {
    cards += `<div class="card" style="display:inline-block;width:180px;vertical-align:top;margin:4px">
<img class="thumb" src="https://img.alicdn.com/bao/uploaded/i${i}.png" style="width:170px;height:227px;display:block">
<div class="title">${title(i)}</div><span class="price">¥${99 + i}</span> <span class="sales">月销 ${1000 + i}+</span>
<div class="shop">${WORDS[i % 16]}旗舰店</div><span class="tag notranslate">包邮</span><span class="tag2" translate="no">退货宝</span></div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>连衣裙 - 淘宝搜索</title>
<meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:sans-serif">
<div id="top">综合 销量 价格 筛选</div>
<my-banner id="sh"></my-banner>
<iframe id="fr" style="width:300px;height:60px;border:0"></iframe>
<div id="list">${cards}</div>
<script>
customElements.define('my-banner', class extends HTMLElement { connectedCallback() {
  const r = this.attachShadow({ mode: 'open' }); r.innerHTML = '<b>限时秒杀 今日特价</b>'; } });
document.getElementById('fr').contentDocument.body.innerHTML = '<p id="ifp">店铺客服在线</p>';
// React-style re-render: the framework writes the original text back into the same nodes.
const titles = Array.from(document.querySelectorAll('.title')).slice(0, 8).map(e => [e.firstChild, e.firstChild.nodeValue]);
setInterval(() => titles.forEach(([n, v]) => { n.nodeValue = v; }), 700);
</script></body></html>`;
}

function mockRuntime(settings) {
  const store = { settings };
  const changed = [], msgListeners = [];
  const clone = (o) => JSON.parse(JSON.stringify(o));
  window.chrome = window.chrome || {};
  window.chrome.runtime = {
    getURL: (p) => 'https://ext.test/' + p,
    onMessage: { addListener: (fn) => msgListeners.push(fn) },
    sendMessage: (msg, cb) => { let done = false; msgListeners.forEach((fn) => fn(clone(msg), {}, (r) => { if (!done) { done = true; setTimeout(() => cb && cb(clone(r)), 0); } })); }
  };
  window.chrome.storage = {
    local: {
      get: (keys, cb) => { const o = {}; [].concat(keys).forEach((k) => { if (k in store) o[k] = clone(store[k]); }); setTimeout(() => cb(o), 0); },
      set: (obj, cb) => { Object.keys(obj).forEach((k) => { store[k] = clone(obj[k]); }); setTimeout(() => cb && cb(), 0); }
    },
    onChanged: { addListener: (fn) => changed.push(fn) }
  };
}

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const settings = { enabled: true, showOriginal: false, engine: 'auto', imageMode: 'auto', autoThumbs: true, searchAuto: true, inputHelper: true, fab: true };
  await context.addInitScript(mockRuntime, settings);
  const scripts = JSON.parse(fs.readFileSync(path.join(UNPACKED, 'manifest.json'), 'utf8')).background.scripts
    .concat(['src/content.js']).filter((v, i, a) => a.indexOf(v) === i);
  await context.addInitScript({ content: scripts.map((f) => fs.readFileSync(path.join(UNPACKED, f), 'utf8')).join('\n;\n') });
  await context.route('https://ext.test/**', (r) => {
    const rel = decodeURIComponent(new URL(r.request().url()).pathname.slice(1));
    const file = path.join(UNPACKED, rel);
    if (!fs.existsSync(file)) return r.fulfill({ status: 404, body: 'nf', headers: CORS });
    r.fulfill({ contentType: rel.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(rel) ? 'text/javascript' : 'application/octet-stream', body: fs.readFileSync(file), headers: CORS });
  });
  await context.route('https://s.taobao.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: listHtml() }));
  await context.route('https://img.alicdn.com/**', (r) => setTimeout(() => r.fulfill({ contentType: 'image/png', body: POSTER, headers: CORS }), 150));

  const net = { google: 0, google429: 0, ms: 0, strings: 0 };
  const recent = [];
  const tr = (q) => q.replace(/[\u3400-\u9fff]/g, '가');
  await context.route('https://translate.googleapis.com/**', (r) => {
    net.google++;
    const now = Date.now(); recent.push(now); while (recent.length && now - recent[0] > 1000) recent.shift();
    setTimeout(() => {
      if (recent.length > RATE) { net.google429++; return r.fulfill({ status: 429, body: 'Too Many Requests', headers: CORS }); }
      const u = new URL(r.request().url());
      if (u.pathname.endsWith('/t')) {
        if (BROKEN_BATCH) return r.fulfill({ contentType: 'text/html', body: '<html>Sorry</html>', headers: CORS });
        const qs = new URLSearchParams(r.request().postData() || '').getAll('q'); net.strings += qs.length;
        return r.fulfill({ contentType: 'application/json', body: JSON.stringify(qs.map((q) => [tr(q), 'zh-CN'])), headers: CORS });
      }
      const q = u.searchParams.get('q') || new URLSearchParams(r.request().postData() || '').get('q') || '';
      net.strings += q.split('\n').length;
      const segs = q.split(/(?<=\n)/).map((s) => [s.endsWith('\n') ? tr(s.slice(0, -1)) + '\n' : tr(s), s]);
      r.fulfill({ contentType: 'application/json', body: JSON.stringify([segs, null, 'zh-CN']), headers: CORS });
    }, LATENCY);
  });
  await context.route('https://edge.microsoft.com/**', (r) => {
    const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    r.fulfill({ contentType: 'text/plain', body: b({ a: 1 }) + '.' + b({ exp: Math.floor(Date.now() / 1000) + 600 }) + '.s', headers: CORS });
  });
  await context.route('https://api-edge.cognitive.microsofttranslator.com/**', (r) => {
    net.ms++;
    setTimeout(() => {
      const body = JSON.parse(r.request().postData()); net.strings += body.length;
      r.fulfill({ contentType: 'application/json', body: JSON.stringify(body.map((x) => ({ translations: [{ text: tr(x.Text) }] }))), headers: CORS });
    }, LATENCY);
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const t0 = Date.now();
  await page.goto('https://s.taobao.com/search?q=dress', { waitUntil: 'commit' });

  // Count untranslated Chinese text nodes: in the first screen, on the whole page,
  // and in places that need special handling (shadow DOM, iframe, opt-out markers).
  const probe = () => page.evaluate(() => {
    const han = /[一-鿿]/, H = innerHeight;
    let vis = 0, all = 0;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentElement; if (!p || p.closest('script,style,[data-tbt-ui]') || !han.test(n.nodeValue)) continue;
      all++; const r = p.getBoundingClientRect(); if (r.bottom > 0 && r.top < H) vis++;
    }
    const sh = document.getElementById('sh'), fr = document.getElementById('fr');
    const special = {
      shadow: !!(sh && sh.shadowRoot && han.test(sh.shadowRoot.textContent)),
      iframe: !!(fr && fr.contentDocument && han.test(fr.contentDocument.body.textContent)),
      optOut: Array.from(document.querySelectorAll('.tag,.tag2')).filter((e) => han.test(e.textContent)).length,
      rerendered: Array.from(document.querySelectorAll('.title')).slice(0, 8).filter((e) => han.test(e.textContent)).length
    };
    const thumbs = Array.from(document.querySelectorAll('img.thumb'));
    const visThumbs = thumbs.filter((i) => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < H; });
    return { vis, all, special, thumbsDone: thumbs.filter((i) => i.src.startsWith('blob:')).length, visThumbs: visThumbs.length,
      visThumbsDone: visThumbs.filter((i) => i.src.startsWith('blob:')).length };
  }).catch(() => null);

  const marks = {}, timeline = [];
  let last = null, firstVis = 0;
  for (let t = 0; t < SECONDS * 10; t++) {
    await page.waitForTimeout(100);
    const s = await probe(); if (!s) continue; last = s;
    const el = (Date.now() - t0) / 1000;
    if (s.vis > firstVis && el < 3) firstVis = s.vis;
    if (marks.firstScreen90 == null && firstVis && s.vis <= firstVis * 0.1) marks.firstScreen90 = el;
    if (t % 10 === 9) timeline.push(Math.round(el) + 's vis=' + s.vis + ' all=' + s.all + ' thumbs=' + s.thumbsDone);
    if (marks.firstScreenText == null && s.vis === 0) marks.firstScreenText = el;
    if (marks.allText == null && s.all === 0) marks.allText = el;
    if (marks.firstThumb == null && s.thumbsDone > 0) marks.firstThumb = el;
    if (marks.visibleThumbs == null && s.visThumbs && s.visThumbsDone === s.visThumbs) marks.visibleThumbs = el;
    if (t === 100) await page.evaluate(() => window.scrollTo(0, 3000)); // user scrolls after 10 s
  }
  const diag = await page.evaluate(() => window.__tbtDebug.diag()).catch((e) => String(e));
  console.log(JSON.stringify({ scenario: BROKEN_BATCH ? 'google batch endpoint broken' : 'normal', firstVis, marks, final: last, net, diag, errors, timeline }, null, 1));
  await browser.close();
})();
