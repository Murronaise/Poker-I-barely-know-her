# python finish.py <folder> name=look-seed[+room to leave on the right, in %][! if it runs off the right-hand edge, _ if it runs off the bottom] ...   Cleans the edges, trims, shrinks and saves pictures ready for a tile.
import os, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(HERE, "final", sys.argv[1]); os.makedirs(out, exist_ok=True)
TONE = {"bomb": (251, 146, 60), "league": (167, 139, 250), "safe": (34, 211, 238), "meter": (34, 211, 238), "lamp": (96, 165, 250), "shades": (167, 139, 250), "summit": (251, 146, 60), "moth": (148, 163, 184), "pizza": (244, 114, 182), "hourglass": (96, 165, 250), "sleeve": (57, 255, 20),
        "house": (34, 211, 238), "gremlin": (251, 146, 60), "heap": (34, 211, 238), "aces": (57, 255, 20), "notes": (34, 211, 238), "printer": (250, 204, 21), "pit": (248, 113, 113), "chair": (96, 165, 250), "jolt": (192, 132, 252),
        "flag": (250, 204, 21), "belt": (250, 204, 21), "slots": (250, 204, 21), "hedge": (57, 255, 20), "loaf": (251, 146, 60), "heater": (251, 146, 60), "patch": (192, 132, 252), "lazarus": (148, 163, 184), "iced": (96, 165, 250),
        "ladder": (148, 163, 184), "table": (167, 139, 250), "seat": (167, 139, 250), "tray": (96, 165, 250), "stack": (96, 165, 250), "card": (96, 165, 250),
        # The badges and yearly awards.
        "duel": (250, 204, 21), "rabbit": (251, 146, 60), "highfive": (192, 132, 252), "bubbly": (34, 211, 238), "skate": (34, 211, 238), "balloons": (96, 165, 250), "cake": (34, 211, 238), "pint": (250, 204, 21), "centurion": (251, 146, 60), "piggy": (57, 255, 20), "cactus": (192, 132, 252), "burger": (251, 146, 60), "shirt": (250, 204, 21), "fryer": (192, 132, 252), "fishtank": (248, 113, 113), "boots": (192, 132, 252), "beetroot": (248, 113, 113), "ton": (250, 204, 21), "level": (34, 211, 238), "scales": (34, 211, 238), "whale": (96, 165, 250), "broom": (57, 255, 20), "cup": (250, 204, 21), "horseshoe": (34, 211, 238), "butterfly": (57, 255, 20), "ironman": (96, 165, 250), "crown": (251, 146, 60), "kid": (192, 132, 252), "bust": (248, 113, 113)}


def neon(im, tone, rim=0.95, glow=0.42, tint=0.16):
    """Light every picture the same way: a neon edge on the right and top in the tile's own colour, a hint of it in the shadows, and a soft glow behind."""
    w, h = im.size; pad = round(max(w, h) * 0.05); big = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0)); big.paste(im, (pad, pad)); im = big; w, h = im.size
    a = np.asarray(im).astype(float) / 255; rgb, al = a[..., :3], a[..., 3]; t = np.array(tone) / 255; m = Image.fromarray((al * 255).astype("uint8")); u = max(w, h) / 560
    def edge(dx, dy, r): return np.clip(al - np.asarray(Image.fromarray(np.roll(np.roll(np.asarray(m), round(dx * u), 1), round(dy * u), 0)).filter(ImageFilter.GaussianBlur(r * u))).astype(float) / 255, 0, 1)
    lum = rgb @ np.array([0.3, 0.59, 0.11]); rgb = rgb * (1 - tint * (1 - lum[..., None])) + t * tint * (1 - lum[..., None]) * 0.45
    light = np.clip(edge(-9, 5, 5) * 1.15 + edge(-3, 2, 1.5) * 0.9, 0, 1) * al * rim; rgb = 1 - (1 - np.clip(rgb, 0, 1)) * (1 - light[..., None] * (t * 0.85 + 0.15))
    halo = np.asarray(m.filter(ImageFilter.GaussianBlur(15 * u))).astype(float) / 255 * glow; oa = al + halo * (1 - al); out = (rgb * al[..., None] + t * (halo * (1 - al))[..., None]) / np.maximum(oa, 1e-6)[..., None]
    return Image.fromarray((np.clip(np.dstack([out, oa]), 0, 1) * 255).round().astype("uint8"), "RGBA")


for pair in sys.argv[2:]:
    name, pick = pair.split("="); off, low = "!" in pick, "_" in pick; pick, _, room = pick.rstrip("!_").partition("+"); look, seed = pick.rsplit("-", 1); im = Image.open(os.path.join(HERE, "out", look, f"{name}-{seed}.png")).convert("RGBA")
    r, g, b, a = im.split(); a = a.point(lambda v: max(0, min(255, round((v - 20) * 255 / 215)))); im = Image.merge("RGBA", (r, g, b, a)).crop(a.getbbox())
    if room: wide = Image.new("RGBA", (round(im.size[0] * (1 + int(room) / 100)), im.size[1]), (0, 0, 0, 0)); wide.paste(im, (0, 0)); im = wide
    k = min(1, 560 / max(im.size)); im = im.convert("RGBa").resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS).convert("RGBA")
    if sys.argv[1].startswith("neon"): im = neon(im, TONE[name])
    if low: im = im.crop((0, 0, im.size[0], round(im.size[1] * 0.935)))
    if off: im = im.crop((0, 0, round(im.size[0] * 0.93), im.size[1]))
    p = os.path.join(out, name + ".png"); im.save(p, optimize=True); print(name, im.size, round(os.path.getsize(p) / 1024), "KB")
