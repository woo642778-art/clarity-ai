#!/usr/bin/env python3
"""Overlay detector heatmaps on pages: python viz.py wm-detector.onnx out.png page1.png [page2.png ...]"""
import sys
import numpy as np, onnxruntime as ort
from PIL import Image

def heat(sess, im, target_w):
    s = target_w / im.width
    r = np.asarray(im.resize((target_w, max(256, int(im.height * s))), Image.BILINEAR), np.float32) / 255
    H, W = r.shape[:2]; h = np.full((H // 16 + 1, W // 16 + 1), -20.0, np.float32)
    for y in list(range(0, max(1, H - 255), 128)) + [max(0, H - 256)]:
        for x in list(range(0, max(1, W - 255), 128)) + [max(0, W - 256)]:
            o = sess.run(None, {"image": r[y:y + 256, x:x + 256].transpose(2, 0, 1)[None]})[0][0, 0]
            h[y // 16:y // 16 + 16, x // 16:x // 16 + 16] = np.maximum(h[y // 16:y // 16 + 16, x // 16:x // 16 + 16], o)
    return h, s

sess = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
tiles = []
for p in sys.argv[3:]:
    im = Image.open(p).convert("RGB")
    hs = [heat(sess, im, w)[0] for w in (256, 384)]
    prob = 1 / (1 + np.exp(-np.maximum(np.asarray(Image.fromarray(hs[0]).resize((im.width // 4, im.height // 4))), np.asarray(Image.fromarray(hs[1]).resize((im.width // 4, im.height // 4))))))
    small = np.asarray(im.resize((im.width // 4, im.height // 4)), np.float32)
    over = small * 0.6 + np.stack([prob * 255, np.zeros_like(prob), np.zeros_like(prob)], -1) * 0.4
    tiles.append(Image.fromarray(np.clip(over, 0, 255).astype(np.uint8)))
    print(p.split('/')[-1], 'max prob', round(float(prob.max()), 3))
W = sum(t.width for t in tiles); H = max(t.height for t in tiles)
out = Image.new("RGB", (W, H)); x = 0
for t in tiles:
    out.paste(t, (x, 0)); x += t.width
out.save(sys.argv[2])
