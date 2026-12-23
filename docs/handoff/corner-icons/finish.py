# python finish.py <folder> name=look-seed[+room to leave on the right, in %] ...   Cleans the edges, trims, shrinks and saves pictures ready for a tile.
import os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); out = os.path.join(HERE, "final", sys.argv[1]); os.makedirs(out, exist_ok=True)
for pair in sys.argv[2:]:
    name, pick = pair.split("="); pick, _, room = pick.partition("+"); look, seed = pick.rsplit("-", 1); im = Image.open(os.path.join(HERE, "out", look, f"{name}-{seed}.png")).convert("RGBA")
    r, g, b, a = im.split(); a = a.point(lambda v: max(0, min(255, round((v - 20) * 255 / 215)))); im = Image.merge("RGBA", (r, g, b, a)).crop(a.getbbox())
    if room: wide = Image.new("RGBA", (round(im.size[0] * (1 + int(room) / 100)), im.size[1]), (0, 0, 0, 0)); wide.paste(im, (0, 0)); im = wide
    k = min(1, 560 / max(im.size)); im = im.convert("RGBa").resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS).convert("RGBA")
    p = os.path.join(out, name + ".png"); im.save(p, optimize=True); print(name, im.size, round(os.path.getsize(p) / 1024), "KB")
