# python gen.py <seeds> [names]   Draft pictures for the plain screens, made by ComfyUI on this computer.
import importlib.util, json, os, sys, time, urllib.parse, urllib.request
HOST="http://127.0.0.1:8188"; HERE=os.path.dirname(os.path.abspath(__file__))
U,C,V="ming_image_0.2_design_int8_convrot.safetensors","ming_image_0.2_ling_mini_2.0_w4a8.safetensors","ming_image_vae_bf16.safetensors"
SCENE=("A cinematic premium 3D render of {w} The scene is a cosy basement poker room late at night, very dark, near-black walls that fade to pure black at the edges, "
 "dark green felt, one warm lamp above, deep shadows, smooth glossy materials, rich colours, sharp focus, shallow depth of field. The subject sits in the upper half of the tall picture, "
 "and the bottom third is just dark empty felt fading to black. No people, no words, no letters, no logo, no border.")
OBJ=("RGBA, 4-channel, transparent background. A stylised premium 3D render of {w}. It looks like a hero item from a high-end mobile game: smooth glossy materials, clean simple shapes with rounded edges, "
 "rich saturated colours, deep shadows, soft key light from the top left with crisp white highlights, sharp focus. Seen from slightly above at a three-quarter angle. The whole object is visible, centred, large in the "
 "frame with a small even margin. A single isolated object group, no backdrop, no base plate, no rounded square behind it, no floor, no border, no caption.")
WIDE=("A cinematic premium 3D render of {w} The scene is a cosy basement poker room late at night, very dark, near-black walls that fade to pure black at every edge, one warm lamp above, deep shadows, "
 "smooth glossy materials, rich colours, sharp focus, shallow depth of field. A wide picture: the subject sits in the right-hand half, and the left-hand half is just dark empty room fading to black. No people, no words, no letters, no numbers, no logo, no border.")
ROOM=("A cinematic premium 3D render of a cosy basement poker room late at night, seen from the front at table height: a round poker table with dark green felt and a dark polished wood rail in the middle, one brass lamp hanging low above it, "
 "empty leather chairs around it, neat stacks of chips, dark brick walls that fade to pure black at every edge. {w} Warm, inviting, rich colours, deep shadows, sharp focus. No people, no words, no letters, no logo, no border.")
W_,T,Q=(1216,832),(832,1216),(1024,1024)
I={
"offline":(SCENE,T,"two shiny tin cans joined as a toy telephone, lying on a poker table, and the string between them has snapped in the middle, with two frayed loose ends curling on the felt, a few poker chips beside them."),
"folded":(SCENE,T,"one single playing card, the ace of spades, neatly folded into a paper aeroplane, gliding above an empty poker table and away from us, with a thin curling dotted trail of light behind it."),
"broke":(SCENE,T,"a round poker table with one snapped wooden leg, tipped right over to one side, with poker chips and playing cards sliding down the felt and off the edge in mid-air."),
"deck":(OBJ,Q,"a brand new sealed deck of playing cards in a glossy green box with a big white spade on the front, still wrapped in shiny clear cellophane, with two neat short stacks of green and white poker chips beside it"),
"search":(OBJ,Q,"a big magnifying glass with a polished gold rim and a dark green handle, held over a small patch of empty green felt, with one tiny lonely white poker chip seen huge through the lens"),
"podium":(OBJ,Q,"an empty three-step winners' podium in glossy black with gold edges, the middle step tallest, a round ball of dry brown tumbleweed made of tangled twigs sitting on the top step, cobwebs hanging between the steps, no plants, no leaves, no flowers, no people and no numbers"),
"quiet":(OBJ,Q,"an old-fashioned glossy green rotary telephone with its handset in place, silent, covered in a few grey cobwebs, with a small spider hanging from the handset"),
"top-boards":(WIDE,W_,"a big polished gold trophy cup standing on the green felt of a poker table, brimming with green and gold poker chips, a few chips spilling over its lip."),
"top-players":(WIDE,W_,"four empty high-backed leather poker chairs lined up along the far side of a green felt table, each with a small stack of poker chips and two face-down cards waiting in front of it."),
"top-nights":(WIDE,W_,"an old wooden shelf holding a long row of well-used playing card boxes in deep green, red and blue, packed like books, with one box pulled half out and a few poker chips on the shelf."),
"top-polls":(WIDE,W_,"a small brass hotel desk bell on the green felt of a poker table beside a chunky wooden perpetual calendar block with blank faces and one green poker chip leaning on it."),
"top-stats":(WIDE,W_,"five tall neat stacks of glossy green and white poker chips standing in a row on green felt, each stack taller than the one before it like a rising bar chart."),
"top-news":(WIDE,W_,"a thick rolled-up newspaper with blank blurry pages tied with a glossy green ribbon, lying on the green felt of a poker table, leaning against a short stack of green and gold poker chips."),
"top-horn":(WIDE,W_,"a big polished brass megaphone lying on the green felt of a poker table, pointing towards us at an angle, with glossy green and gold poker chips bursting out of its mouth."),
"top-hand":(WIDE,W_,"four playing cards fanned out upright on green felt: the ace of spades, ace of hearts, king of spades and king of hearts, with poker chips in front."),
"top-login":(WIDE,W_,"a heavy dark wooden basement door standing half open at the bottom of brick steps, warm golden light spilling out, and through the gap a glimpse of a green poker table with chips on it."),
"room-plain":(ROOM,W_,""),
"room-xmas":(ROOM,W_,"It is Christmas: a decorated tree with warm lights in the corner, garlands on the wall, a few wrapped presents, and snow outside a small high window."),
"room-newyear":(ROOM,W_,"It is New Year's Eve: gold and black balloons, streamers, a champagne bottle in an ice bucket on the table, confetti on the felt."),
"room-spooky":(ROOM,W_,"It is Halloween: glowing carved pumpkins on the table and floor, cobwebs, candles and a thin low mist."),
"room-summer":(ROOM,W_,"It is a summer evening: golden sunset light through a small high window, a desk fan, cold beer bottles in a bucket of ice on the table and a pair of sunglasses on the felt."),
}
def call(p,d=None):
    r=urllib.request.Request(HOST+p,data=json.dumps(d).encode() if d is not None else None,headers={"Content-Type":"application/json"})
    return urllib.request.urlopen(r,timeout=60).read()
n=lambda k,**i:{"class_type":k,"inputs":i}
def graph(t,s,w,h,name):
    return {"1":n("UNETLoader",unet_name=U,weight_dtype="default"),"2":n("ModelSamplingFlux",model=["1",0],max_shift=1.15,base_shift=0.5,width=w,height=h),
    "3":n("CLIPLoader",clip_name=C,type="qwen_image",device="default"),"4":n("CLIPTextEncode",clip=["3",0],text=t),"5":n("BasicScheduler",model=["2",0],scheduler="simple",steps=12,denoise=1.0),
    "6":n("BasicGuider",model=["2",0],conditioning=["4",0]),"7":n("KSamplerSelect",sampler_name="euler"),"8":n("RandomNoise",noise_seed=s),"9":n("EmptyLatentImage",width=w,height=h,batch_size=1),
    "10":n("SamplerCustomAdvanced",noise=["8",0],guider=["6",0],sampler=["7",0],sigmas=["5",0],latent_image=["9",0]),"11":n("VAELoader",vae_name=V),"12":n("VAEDecode",samples=["10",0],vae=["11",0]),
    "13":n("SaveImage",images=["12",0],filename_prefix=name)}
for _ in range(100):
    try: call("/system_stats"); break
    except Exception: time.sleep(0.5)
else: sys.exit("not running")
names=sys.argv[2].split(",") if len(sys.argv)>2 else list(I); jobs=[]
for s in map(int,sys.argv[1].split(",")):
    for x in names:
        look,(w,h),what=I[x]; jobs.append((x,s,json.loads(call("/prompt",{"prompt":graph(look.format(w=what),s,w,h,f"empty/{x}-{s}")}))["prompt_id"]))
for x,s,j in jobs:
    while not (d:=json.loads(call("/history/"+j)).get(j)): time.sleep(0.4)
    if d["status"]["status_str"]!="success": print("FAILED",x,s,str(d["status"]["messages"][-1])[:300]); continue
    p=d["outputs"]["13"]["images"][0]; open(os.path.join(HERE,"out",f"{x}-{s}.png"),"wb").write(call("/view?"+urllib.parse.urlencode({k:p[k] for k in("filename","subfolder","type")})))
print("made",len(jobs))
from PIL import Image
ims=[(x,s) for x in names for s in map(int,sys.argv[1].split(","))]; W=300; cols=6; H=440
sheet=Image.new("RGB",(W*cols,H*(-(-len(ims)//cols))),(14,17,23))
for k,(x,s) in enumerate(ims):
    f=os.path.join(HERE,"out",f"{x}-{s}.png")
    if not os.path.exists(f): continue
    im=Image.open(f).convert("RGBA"); im.thumbnail((W-8,H-8)); sheet.paste(im,(k%cols*W+4,k//cols*H+4),im)
sheet.save(os.path.join(HERE,"sheet.jpg"),quality=88)
