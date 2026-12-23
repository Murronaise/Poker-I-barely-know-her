# The special nights' decorations.
import math, random, runpy
S={"s":"M12 2C9 6 4 9 4 14a4.5 4.5 0 0 0 7 3.7c-.2 1.8-.9 3.1-2.2 4.3h6.4c-1.3-1.2-2-2.5-2.2-4.3a4.5 4.5 0 0 0 7-3.7C20 9 15 6 12 2z","h":"M12 21C7 16.5 3 13 3 8.5A4.7 4.7 0 0 1 12 6a4.7 4.7 0 0 1 9 2.5C21 13 17 16.5 12 21z","d":"M12 2l7 10-7 10L5 12z","c":"M12 2a4.4 4.4 0 0 0-3.9 6.4A4.4 4.4 0 1 0 11 16c-.2 2-.9 3.6-2.2 5h6.4c-1.3-1.4-2-3-2.2-5a4.4 4.4 0 1 0 2.9-7.6A4.4 4.4 0 0 0 12 2z"}
w=lambda n,s: open(f"art/{n}.svg","w",encoding="utf-8").write(s)
# Cobweb for a corner.
rays=[math.radians(a) for a in (7,20,34,48,62,75,84)]; L=[92,88,78,74,78,86,92]
web=''.join(f'<path d="M0 0L{l*math.cos(a):.1f} {l*math.sin(a):.1f}"/>' for a,l in zip(rays,L))
for q in (.2,.38,.57,.77,.96):
    pts=[(l*q*math.cos(a),l*q*math.sin(a)) for a,l in zip(rays,L)]; d=f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]): d+=f"Q{(x0+x1)/2*.86:.1f} {(y0+y1)/2*.86:.1f} {x1:.1f} {y1:.1f}"
    web+=f'<path d="{d}"/>'
w("web",f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 94 94"><g fill="none" stroke="#fff" stroke-width="1" stroke-opacity=".55">{web}</g></svg>')
spider='<path d="M30 0V34" stroke="#fff" stroke-opacity=".5"/><g stroke="#0c0710" stroke-width="2" fill="none" stroke-linecap="round"><path d="M25 40c-6-3-9-3-12 2M25 43c-6 0-9 2-10 7M26 46c-4 3-6 6-5 11M35 40c6-3 9-3 12 2M35 43c6 0 9 2 10 7M34 46c4 3 6 6 5 11"/></g><ellipse cx="30" cy="45" rx="7" ry="8.5" fill="#0c0710"/><circle cx="30" cy="36" r="4.4" fill="#0c0710"/><circle cx="28.4" cy="35.4" r="1" fill="#ff8a1f"/><circle cx="31.6" cy="35.4" r="1" fill="#ff8a1f"/>'
w("spider",f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60">{spider}</svg>')
# Bunting: a string of pennants with the suits on.
cols=["#39ff14","#ff5c8a","#22d3ee","#ffd23f","#b58cff","#ff8a3d"]; n=12; W=416; step=W/n; b=[]
dip=lambda x: 5+7*math.sin(math.pi*((x%(W/2))/(W/2)))
for i in range(n):
    x0,x1=i*step+3,(i+1)*step-3; m=(x0+x1)/2; k="shdc"[i%4]; dark="#0d1a33"
    b.append(f'<path d="M{x0:.1f} {dip(x0):.1f}L{x1:.1f} {dip(x1):.1f}L{m:.1f} {dip(m)+27:.1f}z" fill="{cols[i%6]}"/><path d="{S[k]}" transform="translate({m-5.4:.1f} {dip(m)+2.6:.1f}) scale(.45)" fill="{dark}"/>')
line="M0 5"+"".join(f"L{x} {dip(x):.1f}" for x in range(4,W+1,4))
w("bunting",f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 42" width="{W}" height="42"><path d="{line}" fill="none" stroke="#f5f0e6" stroke-width="1.6"/>{"".join(b)}</svg>')
random.seed(5); con=''.join((f'<rect x="{x:.0f}" y="{y:.0f}" width="6" height="2.6" rx=".8" transform="rotate({a:.0f} {x:.0f} {y:.0f})" fill="{cols[i%6]}"/>' if i%3 else f'<circle cx="{x:.0f}" cy="{y:.0f}" r="1.7" fill="{cols[i%6]}"/>') for i,(x,y,a) in enumerate((random.uniform(4,196),random.uniform(4,196),random.uniform(0,180)) for _ in range(46)))
w("confetti",f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><g opacity=".6">{con}</g></svg>')
w("bats",'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><g fill="#ff8a1f" fill-opacity=".17">'+''.join(f'<path d="M0 0c-3-4-8-5-13-3 3 1 4 3 4 6 3-2 5-1 7 1l2 3 2-3c2-2 4-3 7-1 0-3 1-5 4-6-5-2-10-1-13 3z" transform="translate({x} {y}) rotate({r}) scale({q})"/>' for x,y,r,q in ((26,22,-12,1),(84,42,10,.8),(38,76,8,.75),(96,100,-8,1)))+'</g></svg>')
# Party hat and witch's hat, sized like December's.
w("partyhat",'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 60"><path d="M32 6L52 54H12z" fill="#7c3aed"/><path d="M26.2 20l11.7 0 4.2 10-20 0z" fill="#ffd23f"/><path d="M17.8 40l28.4 0 4 9.6-36.4 0z" fill="#22d3ee"/><path d="M10 52q22 9 44 0l1.4 4q-23.400 9-46.800 0z" fill="#ff5c8a"/><circle cx="32" cy="7" r="6" fill="#ff5c8a"/><circle cx="30" cy="5" r="1.800" fill="#fff" opacity=".8"/></svg>')
w("witchhat",'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 56"><g stroke="#8b5fc0" stroke-width="1.3"><ellipse cx="32" cy="46" rx="30" ry="7" fill="#2b1840"/><path d="M14 45C22 34 24 16 40 3c-1 7 1 9 7 11-5 1-7 3-6 8 1 9 4 16 9 23q-18 7-36 0z" fill="#3a2256"/></g><path d="M15.5 43q16.5 7 33.5 0l-2.8-6.6q-14 5.4-27 0z" fill="#ff8a1f"/><rect x="27" y="37.5" width="9" height="8" rx="1.5" fill="none" stroke="#ffe9a8" stroke-width="2"/></svg>')
w("pumpkin",'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 36"><path d="M19 7c0-3 1-5 4-6l1 2c-2 1-2 2-2 4z" fill="#5a8f2e"/><ellipse cx="20" cy="21" rx="18" ry="14" fill="#f07a13"/><ellipse cx="20" cy="21" rx="11" ry="14" fill="#ff9430"/><ellipse cx="20" cy="21" rx="4.500" ry="14" fill="#ffab54"/><path d="M11 15l6 4-7 1.500zM29 15l-6 4 7 1.500z" fill="#2a1005"/><path d="M8 23c3 2 5 2 7 2l1.500 2.500L18 25h4l1.500 2.500L25 25c2 0 4 0 7-2-2 6-7 8-12 8S10 29 8 23z" fill="#2a1005"/></svg>')
print("drawn")
