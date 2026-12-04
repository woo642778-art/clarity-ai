// Unit tests for the DB post-processing in src/ocr.js (no model needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const OCR = require('../src/ocr.js');

function probMap(W, H, rects) {
  const p = new Float32Array(W * H);
  for (const [x, y, w, h, v] of rects) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p[j * W + i] = v;
  return p;
}

test('dbBoxes finds separated text kernels and unclips them', () => {
  const W = 64, H = 32;
  const prob = probMap(W, H, [[4, 4, 20, 6, 0.9], [30, 20, 25, 5, 0.95], [50, 2, 3, 3, 0.4]]);
  const boxes = OCR._dbBoxes(prob, W, H, W, H);
  assert.equal(boxes.length, 2, 'low-probability blob dropped');
  const b = boxes[0];
  assert.ok(b.x < 4 && b.y < 4 && b.x + b.w > 24 && b.y + b.h > 10, 'kernel expanded outward');
  assert.ok(b.score > 0.85);
});

test('dbBoxes ignores the padded area and tiny specks', () => {
  const W = 64, H = 32;
  const prob = probMap(W, H, [[40, 4, 20, 6, 0.9], [2, 20, 2, 2, 0.9]]);
  assert.equal(OCR._dbBoxes(prob, W, H, 32, H).length, 0, 'component outside the real image width is skipped; 2px speck too small');
});

test('detection scale keeps phone-sized work bounded', () => {
  assert.equal(OCR._detScale(750, 1000), 0.96);       // poster: long side to 960
  assert.equal(OCR._detScale(750, 3000), 1);          // tall detail page: tiled at native width
  assert.equal(OCR._detScale(1920, 1080), 0.5);
  assert.equal(OCR._detScale(300, 300), 2);           // small thumbnail upscaled for small text
});
