// Unit tests for src/core.js (run: node --test tests/)
const test = require('node:test');
const assert = require('node:assert/strict');
const TBT = require('../src/core.js');

test('language detection', () => {
  assert.equal(TBT.hasHan('女装连衣裙'), true);
  assert.equal(TBT.hasHan('원피스 ABC 123'), false);
  assert.equal(TBT.hasHangul('원피스'), true);
  assert.equal(TBT.hasHangul('连衣裙 dress'), false);
});

test('glossary exact matches only', () => {
  assert.equal(TBT.glossary(' 包邮 '), '무료배송');
  assert.equal(TBT.glossary('宝贝'), '상품');
  assert.equal(TBT.glossary('全场包邮哦'), null);
});

test('parseBatch handles known response shapes', () => {
  assert.deepEqual(TBT.parseBatch(['가', '나'], 2), ['가', '나']);
  assert.deepEqual(TBT.parseBatch([['가', 'zh-CN'], ['나', 'zh-CN']], 2), ['가', '나']);
  assert.deepEqual(TBT.parseBatch('가', 1), ['가']);
  assert.deepEqual(TBT.parseBatch(['가', 'zh-CN'], 1), ['가']);
  assert.deepEqual(TBT.parseBatch(['가'], 1), ['가']);
  assert.equal(TBT.parseBatch(['가'], 2), null);
  assert.equal(TBT.parseBatch({ error: 1 }, 1), null);
});

test('parseSingle joins segments', () => {
  assert.equal(TBT.parseSingle([[['안녕 ', '你好', null], ['세계', '世界', null]], null, 'zh-CN']), '안녕 세계');
  assert.equal(TBT.parseSingle('x'), null);
});

test('decodeEntities only when original had none', () => {
  assert.equal(TBT.decodeEntities('A &amp; B &#39;x&#39;', 'A和B'), "A & B 'x'");
  assert.equal(TBT.decodeEntities('A &amp; B', 'A &amp; B'), 'A &amp; B');
});

test('chunk respects item and char limits', () => {
  const c = TBT.chunk(['aaaa', 'bbbb', 'cc', 'd'], 3, 9);
  assert.deepEqual(c, [['aaaa', 'bbbb'], ['cc', 'd']]);
  assert.deepEqual(TBT.chunk(['x'.repeat(50)], 3, 9), [['x'.repeat(50)]]);
});

test('Korean search query detection and replacement', () => {
  const href = 'https://s.taobao.com/search?q=%EC%9B%90%ED%94%BC%EC%8A%A4&tab=all';
  const f = TBT.findKoreanQuery(href);
  assert.deepEqual(f, { where: 'search', key: 'q', value: '원피스' });
  const next = TBT.replaceQuery(href, f, '连衣裙');
  assert.equal(new URL(next).searchParams.get('q'), '连衣裙');
  assert.equal(new URL(next).searchParams.get('tab'), 'all');
  assert.equal(TBT.findKoreanQuery(next), null);

  const h = 'https://main.m.taobao.com/#/search?keyword=%EC%96%B4%ED%95%B4%EB%B0%98';
  const fh = TBT.findKoreanQuery(h);
  assert.equal(fh.where, 'hash');
  assert.equal(fh.value, '어해반');
  assert.match(TBT.replaceQuery(h, fh, '鱼'), /#\/search\?keyword=%E9%B1%BC$/);
  assert.equal(TBT.findKoreanQuery('https://s.taobao.com/search?q=dress'), null);
});

test('parseVision builds paragraph blocks with line boxes', () => {
  const sym = (t, x, y, br) => ({
    text: t,
    boundingBox: { vertices: [{ x, y }, { x: x + 10, y }, { x: x + 10, y: y + 12 }, { x, y: y + 12 }] },
    property: br ? { detectedBreak: { type: br } } : undefined
  });
  const resp = { responses: [{ fullTextAnnotation: { pages: [{ blocks: [{ paragraphs: [{
    words: [
      { symbols: [sym('全', 10, 10), sym('场', 20, 10), sym('包', 30, 10, 'EOL_SURE_SPACE')] },
      { symbols: [sym('邮', 10, 30), sym('哦', 20, 30, 'LINE_BREAK')] }
    ]
  }] }] }] } }] };
  const blocks = TBT.parseVision(resp);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].text, '全场包邮哦');
  assert.equal(blocks[0].lines.length, 2);
  assert.deepEqual(blocks[0].box, { x: 10, y: 10, w: 30, h: 32 });
  assert.throws(() => TBT.parseVision({ responses: [{ error: { message: 'bad key' } }] }), /bad key/);
  assert.deepEqual(TBT.parseVision({ responses: [{}] }), []);
});

test('parseOcrSpace merges adjacent lines', () => {
  const line = (t, x, y) => ({ LineText: t, Words: [{ WordText: t, Left: x, Top: y, Width: 80, Height: 20 }] });
  const resp = { ParsedResults: [{ TextOverlay: { Lines: [line('全场', 10, 10), line('包邮', 12, 34), line('满减', 10, 200)] } }] };
  const blocks = TBT.parseOcrSpace(resp);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].text, '全场包邮');
  assert.equal(blocks[1].text, '满减');
  assert.throws(() => TBT.parseOcrSpace({ IsErroredOnProcessing: true, ErrorMessage: ['quota'] }), /quota/);
});

test('translateTexts: glossary + batch endpoint + per-string fallback', async () => {
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push(url);
    const ok = (obj) => ({ ok: true, status: 200, text: async () => JSON.stringify(obj) });
    if (url.includes('translate_a/t?')) {
      const qs = new URLSearchParams(opts.body).getAll('q');
      if (qs.includes('坏')) return { ok: true, status: 200, text: async () => '<html>Sorry</html>' };
      return ok(qs.map((q) => ['KO:' + q, 'zh-CN']));
    }
    if (url.includes('translate_a/single?')) {
      const q = new URL(url).searchParams.get('q');
      return ok([[['KO1:' + q, q]], null, 'zh-CN']);
    }
    throw new Error('unexpected ' + url);
  };
  const r = await TBT.translateTexts(['包邮', '连衣裙', '女装'], 'auto', 'ko', TBT.DEFAULTS);
  assert.deepEqual(r, ['무료배송', 'KO:连衣裙', 'KO:女装']);
  const r2 = await TBT.translateTexts(['坏', '好'], 'auto', 'ko', TBT.DEFAULTS);
  assert.deepEqual(r2, ['KO1:坏', 'KO1:好']);
  // ko -> zh does not use the zh->ko glossary
  const r3 = await TBT.translateTexts(['원피스'], 'ko', 'zh-CN', TBT.DEFAULTS);
  assert.deepEqual(r3, ['KO:원피스']);
  delete global.fetch;
});

test('translateTexts with Google Cloud key uses v2 API', async () => {
  global.fetch = async (url, opts) => {
    assert.match(url, /translation\.googleapis\.com\/language\/translate\/v2\?key=KEY/);
    const body = JSON.parse(opts.body);
    assert.equal(body.target, 'ko');
    assert.equal(body.source, undefined);
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: { translations: body.q.map((q) => ({ translatedText: 'C:' + q })) } }) };
  };
  const r = await TBT.translateTexts(['连衣裙'], 'auto', 'ko', Object.assign({}, TBT.DEFAULTS, { engine: 'google-cloud', cloudKey: 'KEY' }));
  assert.deepEqual(r, ['C:连衣裙']);
  delete global.fetch;
});

test('HTTP errors surface API messages', async () => {
  global.fetch = async () => ({ ok: false, status: 403, text: async () => JSON.stringify({ error: { message: 'API key not valid' } }) });
  await assert.rejects(TBT.ocr('AAAA', Object.assign({}, TBT.DEFAULTS, { cloudKey: 'X' })), /403: API key not valid/);
  await assert.rejects(TBT.ocr('AAAA', TBT.DEFAULTS), /API 키/);
  delete global.fetch;
});
