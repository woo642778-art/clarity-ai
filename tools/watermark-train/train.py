#!/usr/bin/env python3
"""Train the watermark heatmap detector and export ONNX.
python train.py --pages pages.json --stamps 'stamps/*.npz' --out wm-detector.onnx [--steps 2500]
pages.json: [{"path": "page.png", "watermarks": [[x, y, w, h], ...]}, ...]  (real pages; boxes are excluded
from backgrounds and used for evaluation). The model maps a 256x256 RGB window (0..1) to a 16x16 logit map."""
import argparse, glob, json, random, time
import numpy as np, torch, torch.nn as nn
from PIL import Image
from synth import Backgrounds, Stamps, sample

class Net(nn.Module):
    def __init__(self):
        super().__init__()
        def blk(i, o, s=1, d=1):
            return nn.Sequential(nn.Conv2d(i, o, 3, s, d, dilation=d, bias=False), nn.BatchNorm2d(o), nn.ReLU(inplace=True))
        self.f = nn.Sequential(blk(3, 16, 2), blk(16, 24, 2), blk(24, 32, 2), blk(32, 48, 2), blk(48, 48, 1, 2), blk(48, 64, 1, 4), blk(64, 64, 1, 8), nn.Conv2d(64, 1, 1))
    def forward(self, x):
        return self.f(x)

def batch(bgs, stamps, n):
    xs, ys = [], []
    for _ in range(n):
        w, y, _ = sample(bgs, stamps)
        xs.append(w.transpose(2, 0, 1)); ys.append(y)
    return torch.tensor(np.stack(xs), dtype=torch.float32) / 255, torch.tensor(np.stack(ys))[:, None]

def evaluate(model, pages):
    """Real pages: scan 256 windows over the page resized to width 256*k and report max logit inside/outside boxes."""
    model.eval(); res = []
    with torch.no_grad():
        for p in pages:
            im = Image.open(p["path"]).convert("RGB")
            for target_w in (256, 384, 512):
                s = target_w / im.width; r = np.asarray(im.resize((target_w, max(256, int(im.height * s))), Image.BILINEAR), np.float32) / 255
                H, W = r.shape[:2]; heat = np.full((H // 16, W // 16), -20.0)
                for y in range(0, max(1, H - 255), 128):
                    for x in range(0, max(1, W - 255), 128):
                        o = model(torch.tensor(r[y:y + 256, x:x + 256].transpose(2, 0, 1))[None])[0, 0].numpy()
                        heat[y // 16:y // 16 + 16, x // 16:x // 16 + 16] = np.maximum(heat[y // 16:y // 16 + 16, x // 16:x // 16 + 16], o)
                inside = np.zeros_like(heat, bool)
                for bx, by, bw, bh in p.get("watermarks", []):
                    inside[int(by * s) // 16:int((by + bh) * s) // 16 + 1, int(bx * s) // 16:int((bx + bw) * s) // 16 + 1] = True
                res.append({"page": p["path"].split("/")[-1], "w": target_w, "max_in": float(heat[inside].max()) if inside.any() else None, "max_out": float(heat[~inside].max())})
    model.train(); return res

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", required=True); ap.add_argument("--stamps", default="stamps/*.npz")
    ap.add_argument("--out", default="wm-detector.onnx"); ap.add_argument("--steps", type=int, default=2500); ap.add_argument("--bs", type=int, default=24)
    a = ap.parse_args()
    random.seed(1); np.random.seed(1); torch.manual_seed(1); torch.set_num_threads(4)
    pages = json.load(open(a.pages))
    bgs = Backgrounds(pages); stamps = Stamps(sorted(glob.glob(a.stamps)))
    model = Net(); opt = torch.optim.AdamW(model.parameters(), 2e-3, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=a.steps)
    lossf = nn.BCEWithLogitsLoss(pos_weight=torch.tensor(3.0))
    print("params", sum(p.numel() for p in model.parameters()), flush=True)
    t0 = time.time()
    for step in range(1, a.steps + 1):
        x, y = batch(bgs, stamps, a.bs)
        loss = lossf(model(x), y)
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        if step % 100 == 0:
            print(f"step {step} loss {loss.item():.4f} {time.time() - t0:.0f}s", flush=True)
        if step % 500 == 0 or step == a.steps:
            torch.save(model.state_dict(), a.out.replace(".onnx", ".pt"))
    print(json.dumps(evaluate(model, pages), indent=1), flush=True)
    model.eval()
    torch.onnx.export(model, torch.zeros(1, 3, 256, 256), a.out, input_names=["image"], output_names=["heat"], opset_version=17, dynamic_axes=None)
    print("exported", a.out)
