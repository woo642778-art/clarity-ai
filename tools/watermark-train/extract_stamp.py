#!/usr/bin/env python3
"""Extract a watermark stamp from a real page: python extract_stamp.py page.png x y w h out.npz
The box should loosely surround one watermark. MI-GAN rebuilds the background; the stamp is stored as the
per-pixel difference (image - background) inside the overlay mask, which the synthesiser re-applies with
random opacity, scale and position. Several stamps of the same design improve the detector."""
import sys
import numpy as np
from PIL import Image
from common import smart_mask, migan_fill

page, x, y, w, h, out = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]
rgb = np.asarray(Image.open(page).convert("RGB"))
m = np.zeros(rgb.shape[:2], bool)
m[y:y + h, x:x + w] = smart_mask(rgb[y:y + h, x:x + w])
clean = migan_fill(rgb, m)
pad = 4
y0, y1, x0, x1 = max(0, y - pad), min(rgb.shape[0], y + h + pad), max(0, x - pad), min(rgb.shape[1], x + w + pad)
delta = (rgb[y0:y1, x0:x1].astype(np.float32) - clean[y0:y1, x0:x1].astype(np.float32)) * m[y0:y1, x0:x1, None]
np.savez_compressed(out, delta=delta.astype(np.float16), mask=m[y0:y1, x0:x1], source=page)
prev = np.concatenate([rgb[y0:y1, x0:x1], clean[y0:y1, x0:x1], np.clip(128 + delta, 0, 255).astype(np.uint8)], 1)
Image.fromarray(prev).save(out.replace(".npz", "_preview.png"))
print("stamp", out, delta.shape, "mask share", round(float(m[y0:y1, x0:x1].mean()), 3))
