# python export.py <folder in final/> <project folder>   Saves the finished pictures as small WebP files for the app, and writes down their sizes.
import json, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); src = os.path.join(HERE, "final", sys.argv[1]); out = os.path.join(sys.argv[2], "public", "pictures"); os.makedirs(out, exist_ok=True)
BIG = 420  # Three times the size they're shown at, for the sharpest phones.
sizes, total = {}, 0
for f in sorted(os.listdir(src), key=lambda f: [int(t) if t.isdigit() else t for t in f[:-4].split("-")]):
    im = Image.open(os.path.join(src, f)).convert("RGBA"); n = f[:-4]; big = 150 if n == "chip" else BIG; k = min(1, big / max(im.size))
    im = im.convert("RGBa").resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS).convert("RGBA")
    p = os.path.join(out, n + ".webp"); im.save(p, quality=84, alpha_quality=90, method=6); sizes[n] = list(im.size); total += os.path.getsize(p)
with open(os.path.join(sys.argv[2], "src", "lib", "picture-sizes.json"), "w", encoding="utf-8", newline="\n") as j:
    j.write("{\n" + ",\n".join(f'  "{n}": [{w}, {h}]' for n, (w, h) in sizes.items()) + "\n}\n")
print(len(sizes), "pictures,", round(total / 1024), "KB in all,", round(total / 1024 / len(sizes), 1), "KB each")

# The awards go on the pictures people share to WhatsApp too. The server can't draw WebP there, so those need PNG copies.
SHARE = {"cup": 420, "belt": 420, "horseshoe": 320, "butterfly": 320, "ironman": 320, "crown": 320, "kid": 320, "bust": 320}
out = os.path.join(sys.argv[2], "src", "lib", "share-pictures"); os.makedirs(out, exist_ok=True); total = 0
for n, big in SHARE.items():
    im = Image.open(os.path.join(src, n + ".png")).convert("RGBA"); k = min(1, big / max(im.size))
    im = im.convert("RGBa").resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS).convert("RGBA")
    p = os.path.join(out, n + ".png"); im.save(p, optimize=True); total += os.path.getsize(p)
print(len(SHARE), "PNG copies for sharing,", round(total / 1024), "KB in all")
