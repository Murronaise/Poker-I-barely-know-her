import math, random
S={"s":"M12 2C9 6 4 9 4 14a4.5 4.5 0 0 0 7 3.7c-.2 1.8-.9 3.1-2.2 4.3h6.4c-1.3-1.2-2-2.5-2.2-4.3a4.5 4.5 0 0 0 7-3.7C20 9 15 6 12 2z","h":"M12 21C7 16.5 3 13 3 8.5A4.7 4.7 0 0 1 12 6a4.7 4.7 0 0 1 9 2.5C21 13 17 16.5 12 21z","d":"M12 2l7 10-7 10L5 12z","c":"M12 2a4.4 4.4 0 0 0-3.9 6.4A4.4 4.4 0 1 0 11 16c-.2 2-.9 3.6-2.2 5h6.4c-1.3-1.4-2-3-2.2-5a4.4 4.4 0 1 0 2.9-7.6A4.4 4.4 0 0 0 12 2z"}
def suit(k,x,y,size,fill,extra=""): f=size/24; return f'<path d="{S[k]}" transform="translate({x-size/2:.2f} {y-size/2:.2f}) scale({f:.3f}){extra}" fill="{fill}"/>'
def card(defs,body,edge="#f5f0e6",pad=6,line=""): # 100 x 140, real-card proportions
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="none"><defs><clipPath id="in"><rect x="{pad}" y="{pad}" width="{100-2*pad}" height="{140-2*pad}" rx="5"/></clipPath>{defs}</defs><rect width="100" height="140" rx="9" fill="{edge}"/><g clip-path="url(#in)">{body}</g>{line}</svg>'
out={}
# 1. Neon: today's.
out["neon"]=card('<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#164a2b"/><stop offset="1" stop-color="#0a1d13"/></linearGradient><pattern id="p" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5.5" height="11" fill="#39ff14" opacity=".17"/></pattern>',
 '<rect width="100" height="140" fill="url(#g)"/><rect width="100" height="140" fill="url(#p)"/><circle cx="50" cy="70" r="19" fill="#0a1510" stroke="#39ff14" stroke-opacity=".7" stroke-width="2"/>'+suit("s",50,69.5,22,"#39ff14"),edge="#39ff14",pad=2.6,line='<rect x="7" y="7" width="86" height="126" rx="4" fill="none" stroke="#39ff14" stroke-opacity=".45" stroke-width="1.4"/>')
# 2/3. Vegas red and blue: lattice, medallion, corner fans.
def vegas(base,dark):
    tile='<pattern id="p" width="11" height="11" patternUnits="userSpaceOnUse"><path d="M0 0L11 11M11 0L0 11" stroke="#f5f0e6" stroke-width=".8" opacity=".62"/><g fill="#f5f0e6" opacity=".85"><circle r="1.25"/><circle cx="11" r="1.25"/><circle cy="11" r="1.25"/><circle cx="11" cy="11" r="1.25"/><circle cx="5.5" cy="5.5" r="1.25"/></g></pattern>'
    fans=''.join(f'<g transform="translate({x} {y}) scale({sx} {sy})"><path d="M0 0H25A25 25 0 0 1 0 25z" fill="{dark}"/><g fill="none" stroke="#f5f0e6" stroke-width="1.3"><path d="M25 0A25 25 0 0 1 0 25"/><path d="M18 0A18 18 0 0 1 0 18"/></g><circle cx="7.5" cy="7.5" r="2.8" fill="#f5f0e6"/></g>' for x,y,sx,sy in ((8.5,8.5,1,1),(91.5,8.5,-1,1),(8.5,131.5,1,-1),(91.5,131.5,-1,-1)))
    petals=''.join(f'<ellipse cx="50" cy="47" rx="5.4" ry="10" transform="rotate({a} 50 70)" fill="{dark}" stroke="#f5f0e6" stroke-width="1.2"/>' for a in range(0,360,30))
    return card(tile,f'<rect width="100" height="140" fill="{base}"/><rect width="100" height="140" fill="url(#p)"/>{fans}{petals}<circle cx="50" cy="70" r="17.5" fill="{base}" stroke="#f5f0e6" stroke-width="2"/>'+suit("s",50,69.5,22,"#f5f0e6"),line='<rect x="8.5" y="8.5" width="83" height="123" rx="3.5" fill="none" stroke="#f5f0e6" stroke-width="1.2"/>')
out["red"]=vegas("#b4142f","#8c0d22"); out["blue"]=vegas("#1b47a6","#113077")
# 4. Gold deco: fans on black.
def deco():
    r=14; t=r*1.72; fan=lambda x,y: f'<g transform="translate({x} {y:.2f})"><circle r="8.2" fill="#101014"/>'+''.join(f'<path d="M{-q} 0A{q} {q} 0 0 1 {q} 0" fill="none" stroke="#e2b95c" stroke-width="{w}"/>' for q,w in ((7.4,1.25),(5,.8),(2.6,.8)))+'</g>'
    tile=fan(7,2)+fan(0,2+t/2)+fan(14,2+t/2)+fan(7,2+t)
    return card(f'<pattern id="p" width="{r}" height="{t}" patternUnits="userSpaceOnUse" x="1" y="4">{tile}</pattern>','<rect width="100" height="140" fill="#101014"/><rect x="8.6" y="8.6" width="82.8" height="122.8" rx="3" fill="url(#p)" stroke="#e2b95c" stroke-width="1.1"/><path d="M50 38L73 70 50 102 27 70z" fill="#101014" stroke="#e2b95c" stroke-width="2.2"/><path d="M50 46L67.5 70 50 94 32.5 70z" fill="none" stroke="#e2b95c" stroke-width="1"/>'+suit("s",50,69.5,24,"#f0cd7a"),edge="#e2b95c",pad=2.4)
out["gold"]=deco()
# 5. Harlequin.
def harl():
    b=[]; w,h=14.67,21.33
    for r in range(-1,8):
        for c in range(-1,8):
            for (dx,dy,col) in ((0,0,"#6d3ad0"),(w/2,h/2,"#2b1264")):
                x=6+c*w+dx+w/2; y=6+r*h+dy+h/2; b.append(f'<path d="M{x:.2f} {y-h/2:.2f}l{w/2:.2f} {h/2:.2f} {-w/2:.2f} {h/2:.2f} {-w/2:.2f} {-h/2:.2f}z" fill="{col}"/>')
    lines=''.join(f'<path d="M{6+k*w:.2f} {6-0:.2f}l88 128M{6+k*w:.2f} 6l-88 128"/>' for k in range(-7,14))
    dots=''.join(f'<circle cx="{6+c*w:.2f}" cy="{6+r*h+h/2-h/2:.2f}" r="1.5"/>' for r in range(0,8) for c in range(0,8))
    return card("",'<rect width="100" height="140" fill="#2b1264"/>'+''.join(b)+f'<g stroke="#22d3ee" stroke-opacity=".6" stroke-width=".8" fill="none">{lines}</g><g fill="#c9f6ff">{dots}</g>'+'<path d="M50 41l19.5 29L50 99 30.5 70z" fill="#170a38" stroke="#22d3ee" stroke-width="2"/>'+suit("d",50,70,24,"#22d3ee"),edge="#efeafc")
out["harlequin"]=harl()
# 6. Flamingo feathers.
def feathers():
    b=[]; r=9.2; cols=["#f56aa8","#e23d86","#c21f6b","#f994c0"]; random.seed(4)
    for row in range(19,-2,-1):
        for i in range(-1,7):
            x=6+i*2*r+(r if row%2 else 0); y=row*r*.86
            b.append(f'<path d="M{x-r:.1f} {y:.1f}A{r} {r} 0 0 0 {x+r:.1f} {y:.1f}V{y-r:.1f}H{x-r:.1f}z" fill="{cols[(row+i)%3]}" stroke="#fde6f0" stroke-width=".9"/><path d="M{x:.1f} {y-1:.1f}v{r-2.4:.1f}" stroke="#fde6f0" stroke-opacity=".65" stroke-width=".7"/>')
    return card("",'<rect width="100" height="140" fill="#c21f6b"/>'+''.join(b)+'<circle cx="50" cy="70" r="18" fill="#7d0f42" stroke="#fde6f0" stroke-width="2.2"/>'+suit("h",50,70.5,24,"#ff9cc8"),edge="#fdf3f7")
out["flamingo"]=feathers()
# Halloween: a spade carved like a pumpkin, cobweb behind.
def spooky():
    web=[]; n=14
    for a in range(n): t=2*math.pi*a/n; web.append(f'<path d="M50 70L{50+110*math.cos(t):.1f} {70+110*math.sin(t):.1f}"/>')
    for q in (24,35,47,60,74,89):
        pts=[(50+q*math.cos(2*math.pi*a/n),70+q*math.sin(2*math.pi*a/n)) for a in range(n+1)]; d=f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
        for (x0,y0),(x1,y1) in zip(pts,pts[1:]): mx,my=(x0+x1)/2,(y0+y1)/2; d+=f"Q{50+(mx-50)*.86:.1f} {70+(my-70)*.86:.1f} {x1:.1f} {y1:.1f}"
        web.append(f'<path d="{d}"/>')
    bat="M0 0c-3-4-8-5-13-3 3 1 4 3 4 6 3-2 5-1 7 1l2 3 2-3c2-2 4-3 7-1 0-3 1-5 4-6-5-2-10-1-13 3z"
    bats=''.join(f'<path d="{bat}" transform="translate({x} {y}) scale({s}) rotate({r})" fill="#130a1c"/>' for x,y,s,r in ((25,25,.95,-10),(76,20,.75,12),(74,117,.95,170),(24,121,.75,192)))
    big=f'<g transform="translate(17 34) scale(2.75)"><path d="{S["s"]}" fill="#130a1c" stroke="#ffd9a8" stroke-width=".55"/><g fill="#ffb84d"><path d="M8.2 9.6l3 2.3-3.4.9z"/><path d="M15.8 9.6l-3 2.3 3.4.9z"/><path d="M11.4 13.4h1.2l-.6-1.1z"/><path d="M6.6 14.2c1.4.7 2.2.8 3 .7l.5.9.8-.8h2.2l.8.8.5-.9c.8.1 1.6 0 3-.7-.8 2.3-2.4 3.2-3.6 3l-.6-.8-.6.6h-1.2l-.6-.6-.6.8c-1.2.2-2.8-.7-3.6-3z"/></g></g>'
    return card('<radialGradient id="g" cx=".5" cy=".5" r=".8"><stop stop-color="#ff9a2e"/><stop offset="1" stop-color="#d2500a"/></radialGradient>','<rect width="100" height="140" fill="url(#g)"/><g fill="none" stroke="#7a2a05" stroke-width="1" opacity=".75">'+''.join(web)+'</g>'+bats+big,edge="#fbe6cd",pad=5)
out["halloween"]=spooky()
# Birthday: balloons in the four suits, confetti.
def party():
    random.seed(11); cols=["#39ff14","#22d3ee","#ff5c8a","#ffd23f","#b58cff","#ffffff"]; con=[]
    for i in range(80):
        x,y,a=random.uniform(4,96),random.uniform(4,136),random.uniform(0,180); c=cols[i%6]
        con.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="4.4" height="1.9" rx=".6" fill="{c}" transform="rotate({a:.0f} {x:.1f} {y:.1f})"/>' if i%3 else f'<circle cx="{x:.1f}" cy="{y:.1f}" r="1.3" fill="{c}"/>')
    strings='<g fill="none" stroke="#f5f0e6" stroke-width="1.1" stroke-opacity=".9"><path d="M30 63C32 84 44 88 50 104"/><path d="M70 63C68 84 56 88 50 104"/><path d="M50 52C52 76 48 86 50 104"/></g><path d="M45.5 103h9l-1.6 4 1.6 4.4h-9l1.6-4.4z" fill="#ffd23f"/>'
    ball=lambda k,x,y,s,c: f'<g>{suit(k,x,y,s,"#0b1730")}{suit(k,x,y,s-4,c)}<ellipse cx="{x-s*.13:.1f}" cy="{y-s*.12:.1f}" rx="{s*.055:.1f}" ry="{s*.1:.1f}" fill="#fff" opacity=".7" transform="rotate(25 {x} {y})"/></g>'
    return card('<radialGradient id="g" cx=".5" cy=".4" r=".9"><stop stop-color="#24509c"/><stop offset="1" stop-color="#0d1e48"/></radialGradient>','<rect width="100" height="140" fill="url(#g)"/>'+''.join(con)+strings+ball("h",29,50,34,"#ff5c8a")+ball("d",71,50,36,"#ffd23f")+ball("s",50,36,38,"#39ff14"),edge="#f5f0e6")
out["birthday"]=party()
for k,v in out.items(): open(f"art/back-{k}.svg","w",encoding="utf-8").write(v); print(k,len(v))
