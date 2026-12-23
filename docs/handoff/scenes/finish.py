# Crops, fades and shrinks what make.py drew, then puts it in public/pictures with its size. Run it here, after make.py.
import numpy as np, os
from PIL import Image
def soft(n,a,b): # 0 at edge -> 1 after a (start) / b (end) fractions
    t=np.linspace(0,1,n); r=np.ones(n)
    if a: r*=np.clip(t/a,0,1)
    if b: r*=np.clip((1-t)/b,0,1)
    return r*r*(3-2*r)
def scene(src,dst,box,w,l,t,r,b,q=72):
    im=Image.open(f"out/{src}.png").convert("RGB")
    if box: im=im.crop(box)
    im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS); a=np.asarray(im).astype(float)
    lum=np.clip((a.max(2)-6)/34,0,1); lum=lum*lum*(3-2*lum)
    al=lum*soft(im.height,t,b)[:,None]*soft(im.width,l,r)[None]
    Image.fromarray(np.dstack([a,al*255]).astype("uint8"),"RGBA").save(f"final/{dst}.webp",quality=q,alpha_quality=25,method=6)
import json, re, shutil
os.makedirs("final",exist_ok=True)
top=dict(w=560,l=.38,t=.22,r=0,b=.3,q=70)
scene("top-players-1","top-players",(400,300,1216,740),**top)
scene("top-nights-2","top-nights",(470,170,1216,620),**{**top,"l":.45})
scene("top-polls-1","top-polls",(470,240,1216,660),**top)
scene("top-stats-1","top-stats",(480,300,1216,740),**{**top,"l":.42})
for k,s,q in(("offline","offline-2",54),("missing","folded-2",56),("broken","broke-2",34)): scene(s,"scene-"+k,(0,80 if k=="broken" else 0,832,1080 if k=="broken" else 1000),720,.04,0,.04,.25,q)
scene("top-login-2","door",(560,30,1110,640),480,.2,.2,.12,.3,68)
for k in("plain","xmas","newyear","spooky","summer"): scene(f"room-{k}-2","room-"+k,(100,60,1116,800),680,.1,.08,.1,.12,50)
for k,s in(("deck","deck-1"),("search","search-3"),("podium","podium-2"),("phone","quiet-3")):
    im=Image.open(f"out/{s}.png").convert("RGBA"); im=im.crop(im.getchannel("A").point(lambda v:255*(v>24)).getbbox()); im.thumbnail((264,232)); im.save(f"final/{k}.webp",quality=80,method=6)
P="../../../"; J=P+"src/lib/picture-sizes.json"; raw=open(J,"rb").read().decode(); nl="\r\n" if "\r\n" in raw else "\n"; d=json.loads(raw); import shutil
for f in sorted(os.listdir("final")):
    n=f[:-5]; d[n]=list(Image.open("final/"+f).size); shutil.copy("final/"+f,P+"public/pictures/"+f); print(n,d[n],round(os.path.getsize("final/"+f)/1024),end="KB; ")
out="{\n"+",\n".join(f'  "{k}": [{v[0]}, {v[1]}]' for k,v in sorted(d.items(),key=lambda t:[int(x) if x.isdigit() else x for x in re.split(r"(\d+)",t[0])]))+"\n}"+("\n" if raw.endswith("\n") else "")
open(J,"wb").write(out.replace("\n",nl).encode())
