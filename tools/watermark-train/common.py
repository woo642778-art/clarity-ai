"""Shared helpers for the Clarity watermark detector training pipeline (CPU only)."""
import hashlib, json, math
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]

def asset(path):
    lock = json.loads((ROOT / "build-lock.json").read_text())
    h = [a["sha256"] for a in lock["assets"] if a["path"] == path][0]
    p = ROOT / ".cache" / "assets" / h
    if not p.is_file():
        raise SystemExit("run python scripts/build.py once to download " + path)
    return p

def luma(a):
    return a[..., :3] @ np.array([0.299, 0.587, 0.114], dtype=np.float32)

def dil(m, r):
    for _ in range(r):
        p = np.pad(m, 1)
        m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
    return m

def ero(m, r):
    return ~dil(~m, r)

def smart_mask(rgb):
    """Python port of manualSmartMask513: overlay strokes closed into blocks, counters filled, 2 px halo."""
    L = luma(rgb.astype(np.float32) / 255)
    H, W = L.shape
    E = np.zeros_like(L, dtype=bool)
    E[1:-1, 1:-1] = (np.abs(L[1:-1, 2:] - L[1:-1, :-2]) + np.abs(L[2:, 1:-1] - L[:-2, 1:-1])) > 0.09
    k = max(2, round(min(W, H) / 90))
    C = ero(dil(E, k + 1), k)
    # fill holes not connected to the border
    from collections import deque
    seen = np.zeros_like(C)
    q = deque([(y, x) for x in range(W) for y in (0, H - 1) if not C[y, x]] + [(y, x) for y in range(H) for x in (0, W - 1) if not C[y, x]])
    for y, x in q:
        seen[y, x] = True
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            Y, X = y + dy, x + dx
            if 0 <= Y < H and 0 <= X < W and not seen[Y, X] and not C[Y, X]:
                seen[Y, X] = True
                q.append((Y, X))
    C = C | (~seen)
    return dil(C, 2)

def migan_fill(rgb, mask, context=1.5):
    """Fill mask with MI-GAN as the extension does (hole pre-filled with surrounding colours, 512x512)."""
    import onnxruntime as ort
    sess = migan_fill.sess = getattr(migan_fill, "sess", None) or ort.InferenceSession(str(asset("models/migan.onnx")), providers=["CPUExecutionProvider"])
    H, W = mask.shape
    ys, xs = np.where(mask)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    side = min(1280, max(384, math.ceil(max(x1 - x0, y1 - y0) * context)))
    sx = int(round(x0 + (x1 - x0) / 2 - side / 2)); sy = int(round(y0 + (y1 - y0) / 2 - side / 2))
    if W >= side: sx = max(0, min(W - side, sx))
    if H >= side: sy = max(0, min(H - side, sy))
    cx0, cy0, cx1, cy1 = max(0, sx), max(0, sy), min(W, sx + side), min(H, sy + side)
    crop = Image.fromarray(rgb[cy0:cy1, cx0:cx1]).resize((512, 512), Image.BILINEAR)
    m = np.asarray(Image.fromarray((mask[cy0:cy1, cx0:cx1] * 255).astype(np.uint8)).resize((512, 512), Image.BILINEAR)) > 40
    m = dil(m, 2)
    img = np.asarray(crop).astype(np.float32).transpose(2, 0, 1)
    known = (~m).astype(np.float32); acc = img * known; wt = known.copy()
    for _ in range(64):
        pa = np.pad(acc, ((0, 0), (1, 1), (1, 1))); pw = np.pad(wt, 1)
        sa = pa[:, :-2, 1:-1] + pa[:, 2:, 1:-1] + pa[:, 1:-1, :-2] + pa[:, 1:-1, 2:]
        sw = pw[:-2, 1:-1] + pw[2:, 1:-1] + pw[1:-1, :-2] + pw[1:-1, 2:]
        nv = np.where(sw > 0, sa / np.maximum(sw, 1e-6), 0)
        acc = np.where(m[None], nv, acc); wt = np.where(m, (sw > 0).astype(np.float32), wt)
    inp = np.clip(acc, 0, 255).astype(np.uint8)
    out = sess.run(None, {"image": inp[None], "mask": np.where(m, 0, 255).astype(np.uint8)[None, None]})[0][0]
    res = np.where(m[None], out, np.asarray(crop).transpose(2, 0, 1)).transpose(1, 2, 0).astype(np.uint8)
    back = np.asarray(Image.fromarray(res).resize((cx1 - cx0, cy1 - cy0), Image.BICUBIC))
    final = rgb.copy()
    region = mask[cy0:cy1, cx0:cx1]
    final[cy0:cy1, cx0:cx1][region] = back[region]
    return final
