# python make.py <seeds> [names]   The stack and the single chip the graph chips are cut from. Seed 1 of each was picked: python make.py 1. Then run cut.py, made by ComfyUI on this computer.
import importlib.util, json, os, sys, time, urllib.parse, urllib.request
HOST="http://127.0.0.1:8188"; HERE=os.path.dirname(os.path.abspath(__file__))
U,C,V="ming_image_0.2_design_int8_convrot.safetensors","ming_image_0.2_ling_mini_2.0_w4a8.safetensors","ming_image_vae_bf16.safetensors"
L=("RGBA, 4-channel, transparent background. A photorealistic premium 3D render of {w}. Rich clay casino poker chips with crisp edges, fine satin texture and a soft sheen, small bevels catching the light, deep dark gaps between chips, soft key light from the upper left, "
 "sharp focus. Photographed with a very long telephoto lens so there is no perspective distortion, perfectly straight and vertical. A single isolated object, no backdrop, no floor, no shadow on the ground, no border, no words, no letters, no numbers.")
T,FLAT=(640,1408),(1024,768)
C_="emerald green with broad white edge stripes"
I={
"stack":(L,T,f"one tall, perfectly neat, dead straight stack of exactly fourteen identical {C_} poker chips, seen from the front and only very slightly above so the top of the stack is a thin flat oval, each chip turned a little so the white stripes sit in different places"),
"one":(L,FLAT,f"one single thick {C_} poker chip lying flat, seen from the front and only slightly above, so its top is a wide thin oval with a white spade in the middle and its striped edge faces us"),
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
        look,(w,h),what=I[x]; jobs.append((x,s,json.loads(call("/prompt",{"prompt":graph(look.format(w=what),s,w,h,f"chips/{x}-{s}")}))["prompt_id"]))
for x,s,j in jobs:
    while not (d:=json.loads(call("/history/"+j)).get(j)): time.sleep(0.4)
    if d["status"]["status_str"]!="success": print("FAILED",x,s,str(d["status"]["messages"][-1])[:300]); continue
    p=d["outputs"]["13"]["images"][0]; open(os.path.join(HERE,"out",f"{x}-{s}.png"),"wb").write(call("/view?"+urllib.parse.urlencode({k:p[k] for k in("filename","subfolder","type")})))
print("made",len(jobs))
from PIL import Image
ims=[(x,s) for x in names for s in map(int,sys.argv[1].split(","))]; W=300; cols=9; H=640
sheet=Image.new("RGB",(W*cols,H*(-(-len(ims)//cols))),(14,17,23))
for k,(x,s) in enumerate(ims):
    f=os.path.join(HERE,"out",f"{x}-{s}.png")
    if not os.path.exists(f): continue
    im=Image.open(f).convert("RGBA"); im.thumbnail((W-8,H-8)); sheet.paste(im,(k%cols*W+4,k//cols*H+4),im)
sheet.save(os.path.join(HERE,"sheet.jpg"),quality=88)
