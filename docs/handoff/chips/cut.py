# Turns one ComfyUI stack into eight separate chips, in each of the app's colours. One sheet per colour, chips side by side.
import numpy as np, os
from PIL import Image
def mc(p,yx,**_):
    y,x=yx; y=np.clip(y,0,p.shape[0]-1.001); x=np.clip(x,0,p.shape[1]-1.001); i,j=y.astype(int),x.astype(int); u,v=y-i,x-j
    return p[i,j]*(1-u)*(1-v)+p[i+1,j]*u*(1-v)+p[i,j+1]*(1-u)*v+p[i+1,j+1]*u*v
SS=3; W,T,B=160*SS,24*SS,13*SS; H=2*B+T; os.makedirs("final",exist_ok=True)
a=np.asarray(Image.open("out/stack-1.png").convert("RGB")).astype(float); f=np.asarray(Image.open("out/one-1.png").convert("RGBA")).astype(float)
seams=[463,499,535,570,605,641,678,716,753,790,826,862,898,936,973,1010]; pick=[0,2,3,5,7,9,11,13]
X=(np.arange(W)+.5)/W*2-1; C=np.sqrt(1-X**2)
def samp(img,y,x): return np.dstack([mc(img[...,k],[y,x],order=1,mode="nearest") for k in range(3)])
def strip(i):
    s,e=seams[i],seams[i+1]; v=(np.arange(T)+.5)/T; b=26+(s-300)*.03
    y=(s+1.5+(e-s-2)*v)[:,None]-b*(1-C)[None]; x=np.repeat((317+X*184)[None],T,0)
    return samp(a,y,x)
al=f[...,3]; yy=np.where((al>128).sum(1)>8)[0]; xx=np.where((al>128).sum(0)>8)[0]; fx,fr=(xx[0]+xx[-1])/2,(xx[-1]-xx[0])/2; ft=yy[0]
mid=np.where(al[:,int(xx[0]+4)]>128)[0]; fb=mid.mean()-ft-(mid[-1]-mid[0])*0.35; print("face",fx,fr,ft,"axis",round(fb),"left edge rows",mid[0]-ft,mid[-1]-ft)
def white(p): mx,mn=p.max(-1),p.min(-1); return np.clip((0.42-(mx-mn)/(mx+1))/.2,0,1)*np.clip((mx-70)/50,0,1)
def paint(p,col,ref):
    w=white(p)[...,None]; sh=np.clip(p.max(-1)/ref,0,1.5)[...,None]; c=np.array(col,float)
    body=np.where(sh<1,c*sh,c+(255-c)*(sh-1)*.55); g=np.clip(p.mean(-1,keepdims=True)*1.1,0,250); return body*(1-w)+g*w
def chip(i,col):
    e=strip(i); wm=white(e)[int(T*.3):int(T*.75)].mean(0); edge=paint(e,col,112)
    v=(np.arange(T)+.5)/T; edge=edge*(1.16-.34*v)[:,None,None]; edge[:max(2,int(T*.07))]=edge[:max(2,int(T*.07))]*.4+255*.42; edge[int(T*.92):]*=.35
    out=np.zeros((H,W,4)); Y=np.arange(H)[:,None]+.5; F=(Y-B)/B; r=np.sqrt(F**2+X[None]**2)
    face=samp(f,ft+fb+np.clip(F,-1,1)*fb*.985,np.repeat((fx+X*fr*.985)[None],H,0)); fc=paint(face,col,112)
    ring=np.clip((r-.70)/.03,0,1); th=X[None]/np.maximum(r,1e-6); m=np.interp(th,X,wm); plain=np.array(col,float)*1.02
    rc=plain*(1-m[...,None])+np.array([238,240,238.])*m[...,None]; fc=fc*(1-ring[...,None])+rc*ring[...,None]
    fc=np.where((abs(r-.70)<.025)[...,None],fc*.72,fc); fc=np.clip(fc*(1.12-.12*F[...,None]),0,255); fm=r<=1
    out[...,:3][fm]=fc[fm]; out[...,3][fm]=255
    t=(Y-B-B*C[None]); em=(t>=0)&(t<T); iy=np.clip(t.astype(int),0,T-1); ix=np.repeat(np.arange(W)[None],H,0); out[...,:3][em]=edge[iy,ix][em]; out[...,3][em]=255
    side=1-.5*np.clip((np.abs(X)-.55)/.45,0,1)**2; gl=.16*np.exp(-((X+.38)/.16)**2); rgb=out[...,:3]*side[None,:,None]; rgb=rgb+(255-rgb)*gl[None,:,None]*em[...,None]; out[...,:3]=np.clip(rgb,0,255)
    im=Image.fromarray(out.astype("uint8"),"RGBA").convert("RGBa").resize((W//SS,H//SS),Image.LANCZOS).convert("RGBA"); return im
COL={"green":(30,178,84),"red":(222,52,52),"cyan":(20,160,186),"neon":(52,226,30),"gold":(236,186,20),"amber":(240,128,24),"grey":(112,126,148)}
MORE={"blue":(40,128,226),"purple":(158,92,232)}
MIX=("green","red","cyan","neon","gold","blue","purple","grey") # one of each, for chips that fly about on their own
def sheet(name,chips):
    s=Image.new("RGBA",(160*8,H//SS))
    for k,c in enumerate(chips): s.paste(c,(160*k,0))
    f=f"final/chips-{name}.webp"; s.save(f,quality=84,alpha_quality=60,method=6); print(name,round(os.path.getsize(f)/1024),"KB",end="; ")
for n,c in COL.items(): sheet(n,[chip(i,c) for i in pick])
sheet("mix",[chip(3,{**COL,**MORE}[n]) for n in MIX])
