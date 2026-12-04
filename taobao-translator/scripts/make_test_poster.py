"""Create a synthetic Taobao-style product poster with known Chinese text.

Used only by the tests (needs a CJK font: pass its path as argv[1]).
Writes tests/fixtures/poster.png and tests/fixtures/poster.json (ground truth).
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
REG, BOLD = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else sys.argv[1]

W, H = 750, 1000
im = Image.new("RGB", (W, H), (248, 240, 232))
d = ImageDraw.Draw(im)
for y in range(H):  # soft vertical gradient
    c = int(248 - y * 0.03)
    d.line([(0, y), (W, y)], fill=(c, c - 8, c - 16))
d.rectangle([0, 0, W, 120], fill=(230, 30, 40))                 # red banner
d.ellipse([430, 300, 720, 590], fill=(120, 170, 220))            # "product"
d.rectangle([60, 640, 690, 760], fill=(255, 255, 255))           # white card
d.rectangle([0, 880, W, H], fill=(40, 40, 40))                   # dark footer

texts = [
    ("全场包邮 限时特惠", BOLD, 56, (255, 255, 255), (40, 30)),
    ("新款女装连衣裙", BOLD, 64, (30, 30, 30), (40, 170)),
    ("纯棉面料 透气舒适", REG, 40, (90, 60, 40), (40, 270)),
    ("七天无理由退换", REG, 36, (200, 40, 40), (40, 340)),
    ("领券立减50元", BOLD, 48, (230, 30, 40), (90, 670)),
    ("尺码：S M L XL", REG, 30, (60, 60, 60), (40, 800)),
    ("正品保障 假一赔四", REG, 34, (255, 210, 90), (40, 915)),
]
truth = []
for text, font, size, color, (x, y) in texts:
    f = ImageFont.truetype(font, size)
    d.text((x, y), text, font=f, fill=color)
    l, t, r, b = d.textbbox((x, y), text, font=f)
    truth.append({"text": text, "box": [l, t, r - l, b - t]})

out = ROOT / "tests" / "fixtures"
out.mkdir(parents=True, exist_ok=True)
im.save(out / "poster.png")
(out / "poster.json").write_text(json.dumps(truth, ensure_ascii=False, indent=1), encoding="utf-8")
print("wrote", out / "poster.png")


# --- second fixture: tall detail page (tiling, texture, small/vertical text) ---
import random

random.seed(7)
W2, H2 = 750, 2600
im2 = Image.new("RGB", (W2, H2), (236, 228, 214))
px = im2.load()
for y in range(0, H2, 2):          # paper-like texture
    for x in range(0, W2, 2):
        n = random.randint(-10, 10)
        c = (236 + n, 228 + n, 214 + n)
        px[x, y] = c
d2 = ImageDraw.Draw(im2)
for y in range(1200, 1700):        # photo-like gradient band with a shape
    t = (y - 1200) / 500
    d2.line([(0, y), (W2, y)], fill=(int(60 + 120 * t), int(90 + 60 * t), int(140 - 40 * t)))
d2.ellipse([420, 1260, 700, 1640], fill=(230, 180, 120))
texts2 = [
    ("产品参数", BOLD, 60, (40, 40, 40), (40, 60), False),
    ("品牌：花间集", REG, 34, (60, 60, 60), (40, 170), False),
    ("面料成分：棉95% 氨纶5%", REG, 34, (60, 60, 60), (40, 225), False),
    ("适用季节：春秋", REG, 34, (60, 60, 60), (40, 280), False),
    ("温馨提示：手工测量存在1-3厘米误差", REG, 24, (120, 90, 60), (40, 360), False),
    ("机洗不褪色 不起球", BOLD, 50, (180, 30, 40), (40, 930), False),   # spans the 832..960 tile overlap
    ("精选优质面料", BOLD, 56, (255, 255, 255), (60, 1300), False),     # light text on photo band
    ("亲肤柔软", REG, 40, (255, 240, 200), (60, 1390), False),
    ("买就送运费险", BOLD, 44, (230, 30, 40), (40, 2000), False),
    ("新品上市", BOLD, 44, (40, 40, 40), (660, 1800), True),           # vertical column
]
truth2 = []
for text, font, size, color, (x, y), vertical in texts2:
    f = ImageFont.truetype(font, size)
    if vertical:
        yy = y
        for ch in text:
            d2.text((x, yy), ch, font=f, fill=color)
            yy += int(size * 1.1)
        truth2.append({"text": text, "box": [x, y, size, yy - y], "vertical": True})
    else:
        d2.text((x, y), text, font=f, fill=color)
        l, t, r, b = d2.textbbox((x, y), text, font=f)
        truth2.append({"text": text, "box": [l, t, r - l, b - t]})
im2.save(out / "detail.png")
(out / "detail.json").write_text(json.dumps(truth2, ensure_ascii=False, indent=1), encoding="utf-8")
print("wrote", out / "detail.png")
