"""Generate the extension icons (orange tile with two speech bubbles)."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"


def icon(size: int) -> Image.Image:
    s = 8  # supersample for smooth edges
    W = size * s
    im = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W - 1, W - 1], radius=int(W * 0.22), fill=(255, 80, 0, 255))
    # back bubble (Chinese side)
    d.rounded_rectangle([W * .14, W * .16, W * .62, W * .52], radius=int(W * .08), fill=(255, 214, 190, 255))
    d.polygon([(W * .22, W * .50), (W * .22, W * .62), (W * .34, W * .50)], fill=(255, 214, 190, 255))
    # front bubble (Korean side)
    d.rounded_rectangle([W * .38, W * .40, W * .86, W * .78], radius=int(W * .08), fill=(255, 255, 255, 255))
    d.polygon([(W * .78, W * .76), (W * .78, W * .88), (W * .66, W * .76)], fill=(255, 255, 255, 255))
    # text strokes
    for i, y in enumerate((.50, .59, .68)):
        d.rounded_rectangle([W * .46, W * y, W * (.78 - .08 * (i == 2)), W * (y + .035)], radius=int(W * .015), fill=(255, 80, 0, 255))
    return im.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for n in (32, 48, 128):
        icon(n).save(OUT / f"{n}.png", optimize=True)
    print("icons written to", OUT)
