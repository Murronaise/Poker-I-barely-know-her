# python small.py <project folder>   Makes public/pictures/small: the copies shown on tiles and badges. Run it after export.py.
# Tiles show them at most 118 wide on a phone, so 320 is plenty and about a third lighter than the full 420.
import os, sys
from PIL import Image
src = os.path.join(sys.argv[1], "public", "pictures"); out = os.path.join(src, "small"); os.makedirs(out, exist_ok=True)
SMALL = 320; FULL_ONLY = ("scene-", "room-", "top-", "chips-", "chip.", "door."); before = after = 0
for f in sorted(os.listdir(src)):
    if not f.endswith(".webp") or f.startswith(FULL_ONLY): continue
    im = Image.open(os.path.join(src, f)).convert("RGBA"); k = min(1, SMALL / max(im.size))
    im.convert("RGBa").resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS).convert("RGBA").save(os.path.join(out, f), quality=82, alpha_quality=85, method=6)
    before += os.path.getsize(os.path.join(src, f)); after += os.path.getsize(os.path.join(out, f))
print(len(os.listdir(out)), "small copies:", round(before / 1024), "KB down to", round(after / 1024), "KB")
