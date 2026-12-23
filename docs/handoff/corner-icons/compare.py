# python compare.py <out.png> <columns e.g. glossy-1,glossy-2,photo-1> <names e.g. safe,lamp>
# Each picture trimmed to its own edges and laid on the colour of the tile it's for. Also says how see-through each one is.
import os, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
TINT = {"safe": (34, 211, 238), "lamp": (96, 165, 250), "shades": (167, 139, 250), "summit": (251, 146, 60), "moth": (148, 163, 184), "pizza": (244, 114, 182),
        "hourglass": (96, 165, 250), "sleeve": (57, 255, 20), "house": (34, 211, 238), "gremlin": (251, 146, 60), "heap": (34, 211, 238), "aces": (57, 255, 20), "notes": (34, 211, 238), "printer": (250, 204, 21), "pit": (248, 113, 113),
        "chair": (96, 165, 250), "jolt": (192, 132, 252), "flag": (250, 204, 21), "belt": (250, 204, 21), "slots": (250, 204, 21), "hedge": (57, 255, 20), "loaf": (251, 146, 60),
        "heater": (251, 146, 60), "patch": (192, 132, 252), "lazarus": (148, 163, 184), "iced": (96, 165, 250), "ladder": (148, 163, 184)}
W, H, G, TOP = 400, 320, 14, 46


def card(name):
    t = TINT.get(name, (148, 163, 184)); im = Image.new("RGB", (W, H)); px = im.load()
    for y in range(H):
        for x in range(W):
            k = 0.16 - 0.11 * (x / W + y / H) / 2
            px[x, y] = tuple(int(b * (1 - k) + c * k) for b, c in zip((14, 17, 23), t))
    return im


def main():
    out, cols, names = sys.argv[1], sys.argv[2].split(","), sys.argv[3].split(",")
    font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 24)
    sheet = Image.new("RGB", (G + len(cols) * (W + G), TOP + len(names) * (H + G)), (14, 17, 23)); d = ImageDraw.Draw(sheet)
    for c, col in enumerate(cols): d.text((G + c * (W + G) + 6, 10), col, font=font, fill=(200, 210, 220))
    for r, name in enumerate(names):
        base = card(name)
        for c, col in enumerate(cols):
            look, seed = col.rsplit("-", 1); path = os.path.join(HERE, "out", look, f"{name}-{seed}.png"); at = (G + c * (W + G), TOP + r * (H + G)); tile = base.copy()
            if os.path.exists(path):
                im = Image.open(path); note = im.mode
                im = im.convert("RGBA"); a = im.getchannel("A"); clear = a.histogram()[0] / (im.size[0] * im.size[1]); box = a.point(lambda v: 255 if v > 12 else 0).getbbox() or (0, 0) + im.size
                im = im.crop(box); k = min((W - 24) / im.size[0], (H - 24) / im.size[1]); im = im.resize((max(1, int(im.size[0] * k)), max(1, int(im.size[1] * k))), Image.LANCZOS)
                tile.paste(im, ((W - im.size[0]) // 2, (H - im.size[1]) // 2), im); print(f"{name} {col}: {note}, {clear:.0%} see-through")
            else: print(name, col, "missing")
            sheet.paste(tile, at)
    sheet.save(out); print(sheet.size)


main()
