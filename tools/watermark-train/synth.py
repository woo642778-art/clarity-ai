"""On-the-fly synthetic training windows for the watermark heatmap detector.
Positives: real stamps (extract_stamp.py deltas) and rendered site-style text stamps (gray fill, optional outline,
random fonts, sizes, line counts, opacity), composited over backgrounds at random scale/position/opacity.
Negatives that look similar: opaque speech-bubble text, bold coloured sound effects, UI-like labels.
Backgrounds: real page crops with known watermark boxes blanked out, plus procedural cel-shaded art."""
import glob, json, random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import io

FONTS_KO = [f for f in ["/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"] if Path(f).exists()]
FONTS_LAT = [f for f in ["/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"] if Path(f).exists()]
KO_WORDS = ["가장 빠른 웹툰제공사이트", "웹툰왕국뉴토끼", "무료웹툰", "최신웹툰 매일 업데이트", "블랙툰", "툰코", "마나토끼", "북토끼", "웹툰사이트 주소", "고화질 무료 보기"]
LAT_WORDS = ["NEWTOKI{n}.COM", "BLACKTOON{n}.COM", "TOONKOR{n}.COM", "MANATOKI{n}.NET", "WWW.TOON{n}.COM", "BOOKTOKI{n}.COM"]

class Backgrounds:
    def __init__(self, pages):
        self.pages = []
        for p in pages:
            im = np.asarray(Image.open(p["path"]).convert("RGB")).copy()
            for x, y, w, h in p.get("watermarks", []):
                im[y:y + h, x:x + w] = 0  # marked as unusable
            self.pages.append(im)
    def real(self, S):
        for _ in range(20):
            im = random.choice(self.pages)
            s = random.uniform(0.35, 1.2)
            cw = int(S / s)
            if cw >= min(im.shape[:2]):
                continue
            y = random.randint(0, im.shape[0] - cw); x = random.randint(0, im.shape[1] - cw)
            c = im[y:y + cw, x:x + cw]
            if (c.sum(2) == 0).mean() > 0.01:
                continue
            return np.asarray(Image.fromarray(c).resize((S, S), Image.BILINEAR))
        return self.proc(S)
    def proc(self, S):
        im = Image.new("RGB", (S, S), tuple(random.randint(60, 250) for _ in range(3)))
        g = ImageDraw.Draw(im)
        if random.random() < 0.3:
            for x in range(0, S, random.randint(4, 14)):
                v = random.randint(30, 200); g.line([(x, 0), (x, S)], fill=(v, v, v), width=random.randint(1, 5))
        for _ in range(random.randint(3, 14)):
            r = random.randint(15, S // 2); x, y = random.randint(-r, S), random.randint(-r, S)
            col = tuple(random.randint(20, 245) for _ in range(3))
            g.ellipse([x, y, x + r * random.uniform(.6, 1.8), y + r], fill=col, outline=(15, 15, 15), width=random.randint(1, 4))
        for _ in range(random.randint(5, 40)):
            pts = [(random.randint(0, S), random.randint(0, S)) for _ in range(3)]
            g.line(pts, fill=(random.randint(0, 50),) * 3, width=random.randint(1, 3))
        im = im.filter(ImageFilter.GaussianBlur(random.uniform(0, 1.5)))
        return np.asarray(im)
    def sample(self, S):
        return self.real(S) if (self.pages and random.random() < 0.6) else self.proc(S)

def render_text_stamp(width):
    lines = random.choice([1, 2, 3, 3])
    texts = []
    for i in range(lines):
        if random.random() < 0.6:
            texts.append(random.choice(KO_WORDS) + (str(random.randint(100, 999)) if random.random() < 0.4 else ""))
        else:
            texts.append(random.choice(LAT_WORDS).format(n=random.randint(100, 999)))
    fs = 40
    img = Image.new("L", (1200, 80 * lines + 40), 0); out = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(img); do = ImageDraw.Draw(out)
    y = 10
    for t in texts:
        f = ImageFont.truetype(random.choice(FONTS_KO if any("가" <= ch <= "힣" for ch in t) else (FONTS_LAT or FONTS_KO)), fs)
        sw = random.choice([0, 0, 2, 3])
        do.text((20, y), t, font=f, fill=255, stroke_width=sw + 2, stroke_fill=255)
        d.text((20, y), t, font=f, fill=255)
        y += fs + 14
    bb = out.getbbox()
    if not bb:
        return None
    fill = np.asarray(img.crop(bb), np.float32) / 255; ring = np.clip(np.asarray(out.crop(bb), np.float32) / 255 - fill, 0, 1)
    k = width / fill.shape[1]
    sz = (max(8, int(fill.shape[1] * k)), max(6, int(fill.shape[0] * k)))
    fill = np.asarray(Image.fromarray((fill * 255).astype(np.uint8)).resize(sz, Image.BILINEAR), np.float32) / 255
    ring = np.asarray(Image.fromarray((ring * 255).astype(np.uint8)).resize(sz, Image.BILINEAR), np.float32) / 255
    g1 = random.randint(140, 235); g2 = random.randint(40, 120) if random.random() < 0.6 else random.randint(200, 255)
    color = np.zeros(fill.shape + (3,), np.float32); alpha = np.maximum(fill, ring * (random.random() < 0.7))
    color[:] = g1; color[ring > fill] = g2
    return color, alpha

class Stamps:
    def __init__(self, files):
        self.real = []
        for f in files:
            z = np.load(f)
            self.real.append((z["delta"].astype(np.float32), z["mask"].astype(np.float32)))
    def place(self, bg, S):
        """Returns composited window and the stamp bbox (x0, y0, x1, y1) in window pixels."""
        out = bg.astype(np.float32)
        w = int(S * random.uniform(0.18, 0.95))
        opacity = random.uniform(0.25, 1.0)
        if self.real and random.random() < 0.5:
            delta, mask = random.choice(self.real)
            k = w / delta.shape[1]; sz = (max(8, int(delta.shape[1] * k)), max(8, int(delta.shape[0] * k)))
            dl = np.stack([np.asarray(Image.fromarray(delta[..., c]).resize(sz, Image.BILINEAR)) for c in range(3)], -1)
            mk = np.asarray(Image.fromarray(mask).resize(sz, Image.BILINEAR))
            h, w = mk.shape
            x = random.randint(-w // 4, S - 3 * w // 4); y = random.randint(-h // 4, S - 3 * h // 4)
            X0, Y0, X1, Y1 = max(0, x), max(0, y), min(S, x + w), min(S, y + h)
            if X1 - X0 < 8 or Y1 - Y0 < 8:
                return out.astype(np.uint8), None
            out[Y0:Y1, X0:X1] += dl[Y0 - y:Y1 - y, X0 - x:X1 - x] * opacity * random.uniform(0.6, 1.3)
            sub = mk[Y0 - y:Y1 - y, X0 - x:X1 - x] > 0.3
        else:
            st = render_text_stamp(w)
            if st is None:
                return out.astype(np.uint8), None
            color, alpha = st; h, w = alpha.shape
            x = random.randint(-w // 4, S - 3 * w // 4); y = random.randint(-h // 4, S - 3 * h // 4)
            X0, Y0, X1, Y1 = max(0, x), max(0, y), min(S, x + w), min(S, y + h)
            if X1 - X0 < 8 or Y1 - Y0 < 6:
                return out.astype(np.uint8), None
            a = alpha[Y0 - y:Y1 - y, X0 - x:X1 - x, None] * random.uniform(0.15, 0.65)
            out[Y0:Y1, X0:X1] = out[Y0:Y1, X0:X1] * (1 - a) + color[Y0 - y:Y1 - y, X0 - x:X1 - x] * a
            sub = alpha[Y0 - y:Y1 - y, X0 - x:X1 - x] > 0.3
        ys, xs = np.where(sub)
        if len(ys) < 20:
            return np.clip(out, 0, 255).astype(np.uint8), None
        return np.clip(out, 0, 255).astype(np.uint8), (X0 + xs.min(), Y0 + ys.min(), X0 + xs.max() + 1, Y0 + ys.max() + 1)

def distractor(win):
    """Opaque dialogue text in a bubble or a bold coloured SFX: must stay negative."""
    im = Image.fromarray(win); g = ImageDraw.Draw(im); S = win.shape[0]
    f = ImageFont.truetype(random.choice(FONTS_KO or FONTS_LAT), random.randint(14, 34))
    t = random.choice(["치료를 받은 이들의", "영향력이 큰 만큼", "요하네스를 향한", "뭐라고?!", "쾅!!", "그럴 리가 없어", "잠깐만"])
    x, y = random.randint(0, S // 2), random.randint(0, S - 40)
    if random.random() < 0.6:
        g.ellipse([x - 20, y - 15, x + 200, y + 70], fill=(255, 255, 255), outline=(10, 10, 10), width=2)
        g.text((x, y), t, font=f, fill=(15, 15, 15))
    else:
        g.text((x, y), t, font=f, fill=tuple(random.randint(0, 255) for _ in range(3)), stroke_width=random.randint(0, 3), stroke_fill=(255, 255, 255))
    return np.asarray(im)

def degrade(win):
    im = Image.fromarray(win)
    if random.random() < 0.5:
        im = im.filter(ImageFilter.GaussianBlur(random.uniform(0, 1.2)))
    if random.random() < 0.7:
        b = io.BytesIO(); im.save(b, "JPEG", quality=random.randint(30, 92)); im = Image.open(b).convert("RGB")
    return np.asarray(im)

def sample(bgs, stamps, S=256, cell=16):
    win = bgs.sample(S)
    if random.random() < 0.35:
        win = distractor(win)
    box = None
    if random.random() < 0.6:
        win, box = stamps.place(win, S)
    win = degrade(win)
    G = S // cell; y = np.zeros((G, G), np.float32)
    if box:
        x0, y0, x1, y1 = box
        for j in range(G):
            for i in range(G):
                cx, cy = (i + 0.5) * cell, (j + 0.5) * cell
                if x0 <= cx <= x1 and y0 <= cy <= y1:
                    y[j, i] = 1
    return win, y, box
