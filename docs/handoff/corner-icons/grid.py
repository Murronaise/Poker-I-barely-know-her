# python grid.py out.png columns name=look-seed,look-seed ...   A small montage for choosing.
import sys, os
from PIL import Image, ImageDraw, ImageFont
W, H = 236, 190; cols = int(sys.argv[2]); f = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 15); cells = []
for a in sys.argv[3:]:
    n, picks = a.split("=")
    for pk in picks.split(","):
        look, seed = pk.rsplit("-", 1); p = f"out/{look}/{n}-{seed}.png"; c = Image.new("RGB", (W, H), (24, 30, 38)); d = ImageDraw.Draw(c)
        if os.path.exists(p):
            im = Image.open(p).convert("RGBA"); al = im.getchannel("A"); solid = al.histogram()[255] / (im.size[0] * im.size[1]); al = al.point(lambda v: max(0, min(255, round((v - 20) * 255 / 215)))); im.putalpha(al); im = im.crop(al.getbbox())
            k = min((W - 8) / im.size[0], (H - 26) / im.size[1]); im = im.resize((int(im.size[0] * k), int(im.size[1] * k)), Image.LANCZOS); c.paste(im, ((W - im.size[0]) // 2, 22 + (H - 24 - im.size[1]) // 2), im)
            if solid > 0.93: d.text((90, 90), "SOLID", font=f, fill=(255, 80, 80))
        d.text((6, 3), f"{n} {pk}", font=f, fill=(150, 220, 160)); cells.append(c)
rows = -(-len(cells) // cols); s = Image.new("RGB", (cols * (W + 6) + 6, rows * (H + 6) + 6), (10, 12, 16))
for i, c in enumerate(cells): s.paste(c, (6 + i % cols * (W + 6), 6 + i // cols * (H + 6)))
s.save(sys.argv[1]); print(s.size)
