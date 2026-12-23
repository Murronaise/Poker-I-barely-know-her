# python parts.py seats|stamps|chip|moth [numbers]   Puts the separately made parts together, for the pictures that show a real number.
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(HERE, "final", "neon"); os.makedirs(out, exist_ok=True)
sys.argv, what, nums = [sys.argv[0], "neon"], sys.argv[1], [int(n) for n in sys.argv[2:]]
from finish import neon, TONE

def part(name, seed, size=None):
    im = Image.open(os.path.join(HERE, "out", "neon", f"{name}-{seed}.png")).convert("RGBA"); a = im.getchannel("A").point(lambda v: max(0, min(255, round((v - 20) * 255 / 215)))); im.putalpha(a); im = im.crop(a.getbbox())
    return im if size is None else im.resize(size if isinstance(size, tuple) else (round(im.size[0] * size / im.size[1]), size), Image.LANCZOS)

def drop(sheet, im, x, y):  # x is the middle, y is the foot
    sheet.alpha_composite(im, (round(x - im.size[0] / 2), round(y - im.size[1])))

def shade(im, k): return Image.merge("RGBA", (*ImageEnhance.Brightness(im.convert("RGB")).enhance(k).split(), im.getchannel("A")))

def save(sheet, name, tone, big=560):
    sheet = sheet.crop(sheet.getchannel("A").getbbox()); k = min(1, big / max(sheet.size)); sheet = sheet.convert("RGBa").resize((round(sheet.size[0] * k), round(sheet.size[1] * k)), Image.LANCZOS).convert("RGBA")
    neon(sheet, tone).save(os.path.join(out, name + ".png"), optimize=True); print(name, end=" ")

if what == "seats":  # Half the seats at the back facing us, half at the front with their backs to us, all turned towards the middle.
    table = part("table", 2); table = table.resize((860, round(860 * table.size[1] / table.size[0])), Image.LANCZOS)
    for n in nums or range(2, 11):
        s = Image.new("RGBA", (1200, 1100), (0, 0, 0, 0)); cx, cy, rx, ry = 600, 560, 372, 150; back, front = (n + 1) // 2, n // 2; tall = 330 if n < 9 else 290
        def ring(count, start): return [(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in (start + math.pi * (0.09 + 0.82 * (i + 0.5) / count) for i in range(count))]
        for x, y in sorted(ring(back, math.pi), key=lambda p: p[1]):
            c = shade(part("seatfront", 2, round(tall * (0.8 + 0.15 * (y - cy + ry) / ry))), 0.94); drop(s, c if x < cx + 1 else c.transpose(Image.FLIP_LEFT_RIGHT), x, y + 74)
        s.alpha_composite(table, (cx - 430, cy - round(table.size[1] * 0.44)))
        for x, y in sorted(ring(front, 0), key=lambda p: p[1]):
            c = part("seatback", 2, round(tall * (0.98 + 0.12 * (y - cy) / ry))); drop(s, c if x > cx - 1 else c.transpose(Image.FLIP_LEFT_RIGHT), x, y + 196)
        save(s, f"seats-{n}", TONE["seat"])
def solid(im):  # Only the thing itself, without the soft shadow round its foot.
    im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: max(0, min(255, round((v - 214) * 255 / 41))))); return im.crop(im.getbbox())

if what == "stamps":  # A chip pressed onto one ring of the loyalty card for every night, full at ten.
    card = part("card", 2); k = 2; card = card.resize((card.size[0] * k, card.size[1] * k), Image.LANCZOS); px = np.asarray(card).astype(int); W, H = card.size
    pale = (px[..., 0] > 165) & (px[..., 1] > 160) & (px[..., 2] > 175) & (px[..., 3] > 200); yy, xx = np.mgrid[0:H, 0:W]
    rings = []  # The ten pale rings: found by flooding outwards from each patch of pale pixels in the lower part of the card.
    left = pale & (yy > H * 0.3) & (yy < H * 0.88)
    while left.sum() > 400:
        y, x = np.argwhere(left)[len(np.argwhere(left)) // 2 if not rings else 0]; near = left & (abs(xx - x) < W * 0.075) & (abs(yy - y) < W * 0.15)
        for _ in range(6): cx, cy = xx[near].mean(), yy[near].mean(); near = left & ((xx - cx) ** 2 + (yy - cy) ** 2 < (W * 0.068) ** 2)
        if near.sum() > 1500: rings.append((cx, cy, math.sqrt(near.sum() / math.pi)))
        left &= ~((xx - cx) ** 2 + (yy - cy) ** 2 < (W * 0.075) ** 2)
    assert len(rings) == 10, len(rings)
    rows = sorted(rings, key=lambda r: r[1] + 0.12 * r[0]); rings = sorted(rows[:5]) + sorted(rows[5:]); r = sum(q[2] for q in rings) / 10
    # The suits along the top came out odd shapes: paint them out with the card's own colour, then draw real ones.
    a = np.asarray(card).astype(float).copy(); slope = (rings[4][1] - rings[0][1]) / (rings[4][0] - rings[0][0]); mid = rings[0][1] - r * 3.35
    for x in range(round(W * 0.05), round(W * 0.96)):
        c = mid + slope * (x - rings[0][0]); y1, y2 = round(c - r * 1.15), round(c + r * 1.15); t = np.linspace(0, 1, y2 - y1)[:, None]; a[y1:y2, x, :3] = a[y1 - 3, x, :3] * (1 - t) + a[y2 + 3, x, :3] * t
    base = Image.fromarray(a.astype("uint8"), "RGBA"); f = ImageFont.truetype("C:/Windows/Fonts/seguisym.ttf", round(r * 2.1)); turn = math.degrees(math.atan(-slope)); d = ImageDraw.Draw(base)
    for i, suit in enumerate("\u2660\u2665\u2663\u2666\u2660"):
        x = rings[i][0]; g = Image.new("RGBA", (round(r * 4),) * 2, (0, 0, 0, 0)); ImageDraw.Draw(g).text((r * 2, r * 2), suit, font=f, fill=(255, 255, 255, 235), anchor="mm"); g = g.rotate(turn, Image.BICUBIC); base.alpha_composite(g, (round(x - r * 2), round(mid + slope * (x - rings[0][0]) - r * 2)))
    for x, y, _ in rings:  # Empty rings are dark hollows, so a stamp stands out.
        d.ellipse((x - r * 1.12, y - r * 1.12, x + r * 1.12, y + r * 1.12), fill=(9, 13, 52, 255), outline=(126, 148, 245, 255), width=round(r * 0.13))
    chip = solid(part("chipface", 2)); chip = chip.resize((round(r * 2.75), round(r * 2.75)), Image.LANCZOS); dark = Image.new("RGBA", chip.size, (0, 0, 10, 0)); dark.putalpha(chip.getchannel("A").point(lambda v: v * 6 // 10))
    for n in nums or range(0, 11):
        s = Image.new("RGBA", (W + 80, H + 80), (0, 0, 0, 0)); s.alpha_composite(base, (40, 40))
        for i, (x, y, _) in enumerate(rings[:n]):
            c = chip.rotate([4, -9, 12, -3, 8, -12, 6, -5, 10, -7][i], Image.BICUBIC); at = (round(x + 40 - chip.size[0] / 2), round(y + 40 - chip.size[1] / 2)); sh = dark.rotate(0).filter(ImageFilter.GaussianBlur(r * 0.14)); s.alpha_composite(sh, (at[0] + round(r * 0.1), at[1] + round(r * 0.2))); s.alpha_composite(c, at)
        save(s, f"stamps-{n}", TONE["card"])

if what == "moth":  # The wallet came with paper in it. An empty one is the joke, so the paper becomes dark lining.
    im = part("moth", 2); a = np.asarray(im).astype(float).copy(); H, W = a.shape[:2]; k = W / 412; m = Image.new("L", (W, H), 0); d = ImageDraw.Draw(m)
    for poly in (((26, 205), (178, 158), (182, 176), (28, 226)), ((229, 158), (386, 206), (386, 228), (229, 178))): d.polygon([(x * k, y * k) for x, y in poly], fill=255)
    rgb = a[..., :3]; dull = (rgb.max(-1) - rgb.min(-1) < 70) & (rgb.max(-1) > 105) & (np.asarray(m) > 0)
    soft = np.asarray(Image.fromarray((dull * 255).astype("uint8")).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2))).astype(float)[..., None] / 255
    a[..., :3] = rgb * (1 - soft) + np.array([46, 24, 14]) * (0.75 + 0.5 * np.linspace(0, 1, W)[None, :, None]) * soft
    save(Image.fromarray(a.astype("uint8"), "RGBA"), "moth", TONE["moth"])

if what == "chip":  # Its shadow is nearly solid, so go by colour too: the chip itself is blue or white, never black.
    im = solid(part("chip", nums[0])); a = np.asarray(im).copy(); keep = Image.fromarray(((a[..., :3].max(-1) > 58) * 255).astype("uint8")).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    im.putalpha(Image.fromarray(np.minimum(a[..., 3], np.asarray(keep)))); save(im.crop(im.getchannel("A").point(lambda v: 255 * (v > 90)).getbbox()), "chip", TONE["stack"], 260)
print()
