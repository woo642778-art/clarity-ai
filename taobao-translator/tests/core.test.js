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

test('mergeLines: paragraph lines merge, separate slogans do not', () => {
  const L = (text, x, y, w, h) => ({ text, box: { x, y, w, h } });
  // wrapped sentence: same size, left aligned, tight spacing
  const para = TBT.mergeLines([L('本店所有商品均为', 40, 100, 400, 30), L('正品现货当天发出', 40, 136, 380, 30)]);
  assert.equal(para.length, 1);
  assert.equal(para[0].text, '本店所有商品均为正品现货当天发出');
  // spec list lines ("label：value") and lines that end early are separate items
  const spec = TBT.mergeLines([L('品牌：花间集', 37, 174, 211, 45), L('面料成分：棉95%氨纶5%', 38, 232, 403, 39), L('适用季节：春秋', 35, 284, 248, 45)]);
  assert.equal(spec.length, 3);
  assert.equal(TBT.mergeLines([L('全场满299元', 40, 100, 200, 30), L('包邮到家送运费险', 40, 136, 380, 30)]).length, 2);
  // headline + smaller subline, or two slogans spaced apart: kept separate
  assert.equal(TBT.mergeLines([L('精选优质面料', 56, 1311, 343, 64), L('亲肤柔软', 56, 1397, 170, 51)]).length, 2);
  assert.equal(TBT.mergeLines([L('纯棉面料 透气舒适', 37, 279, 335, 45), L('七天无理由退換', 40, 347, 254, 42)]).length, 2);
  // vertical lines never merge
  assert.equal(TBT.mergeLines([{ text: '新品', box: { x: 650, y: 100, w: 60, h: 120 }, vertical: true },
    { text: '上市', box: { x: 650, y: 225, w: 60, h: 120 }, vertical: true }]).length, 2);
});

test('buildBlocks keeps only Chinese blocks', () => {
  const b = TBT.buildBlocks([{ text: '•', box: { x: 0, y: 0, w: 9, h: 9 } }, { text: 'XL', box: { x: 0, y: 50, w: 20, h: 12 } },
    { text: '包邮', box: { x: 0, y: 100, w: 40, h: 20 } }]);
  assert.deepEqual(b.map((x) => x.text), ['包邮']);
});

test('auto engine falls back to Microsoft (keyless) when Google fails', async () => {
  const seen = [];
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '');
  const token = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 600 }) + '.sig';
  global.fetch = async (url, opts) => {
    seen.push(url.split('?')[0]);
    if (url.includes('translate.googleapis.com')) return { ok: false, status: 429, text: async () => 'Too Many Requests' };
    if (url === 'https://edge.microsoft.com/translate/auth') return { ok: true, status: 200, text: async () => token };
    if (url.startsWith('https://api-edge.cognitive.microsofttranslator.com/translate')) {
      assert.equal(opts.headers.Authorization, 'Bearer ' + token);
      assert.match(url, /to=ko/); assert.doesNotMatch(url, /from=/);
      return { ok: true, status: 200, text: async () => JSON.stringify(JSON.parse(opts.body).map((x) => ({ translations: [{ text: 'MS:' + x.Text, to: 'ko' }] }))) };
    }
    throw new Error('unexpected ' + url);
  };
  assert.deepEqual(await TBT.translateTexts(['连衣裙', '女装'], 'auto', 'ko', TBT.DEFAULTS), ['MS:连衣裙', 'MS:女装']);
  // Google is now skipped for a while; the token is reused.
  seen.length = 0;
  assert.deepEqual(await TBT.translateTexts(['外套'], 'auto', 'ko', TBT.DEFAULTS), ['MS:外套']);
  assert.deepEqual(seen, ['https://api-edge.cognitive.microsofttranslator.com/translate']);
  // Korean -> Chinese maps to zh-Hans for Microsoft
  global.fetch = async (url, opts) => {
    if (url.startsWith('https://api-edge')) { assert.match(url, /to=zh-Hans&from=ko/); return { ok: true, status: 200, text: async () => JSON.stringify([{ translations: [{ text: '连衣裙' }] }]) }; }
    throw new Error('unexpected ' + url);
  };
  assert.deepEqual(await TBT.translateTexts(['원피스'], 'ko', 'zh-CN', { engine: 'microsoft' }), ['连衣裙']);
  delete global.fetch;
});
