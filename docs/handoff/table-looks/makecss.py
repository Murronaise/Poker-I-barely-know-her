import urllib.parse
def uri(s): return "url(\"data:image/svg+xml," + urllib.parse.quote(s, safe="/:=;,'()# ").replace("#","%23").replace('"',"'") + "\")"
# Threads: half lighter, half darker, so the cloth has grain without going milky.
weave="<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='a' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.85 0.6' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1.6 0 -0.78'/></filter><filter id='b' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.6 0.9' numOctaves='3' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1.8 0 -0.8'/></filter><rect width='180' height='180' filter='url(#a)' opacity='.28'/><rect width='180' height='180' filter='url(#b)' opacity='.6'/></svg>"
spade="M0 -9C-5 -4 -8 -1 -8 3c0 3.6 4 4.6 6.4 2.4C-2 8-3 9-4.4 10h8.8C3 9 2 8 1.6 5.4 4 7.6 8 6.6 8 3 8 -1 5 -4 0 -9z"
heart="M0 9C-6 4 -9 1 -9 -3c0 -5 6.5 -6.4 9 -2C2.5 -9.4 9 -8 9 -3 9 1 6 4 0 9z"
club="M0 -9a4.4 4.4 0 0 0 -3.6 6.9A4.4 4.4 0 1 0 -1.4 4.6C-1.8 7.6 -3 9 -4.4 10h8.8C3 9 1.8 7.6 1.4 4.6A4.4 4.4 0 1 0 3.6 -2.1 4.4 4.4 0 0 0 0 -9z"
diamond="M0 -10L7.5 0 0 10 -7.5 0z"
def suits(op,col="#fff"): return f"<svg xmlns='http://www.w3.org/2000/svg' width='72' height='72'><g fill='{col}' fill-opacity='{op}'><path d='{spade}' transform='translate(18 18) scale(.62)'/><path d='{heart}' transform='translate(54 18) scale(.62)'/><path d='{diamond}' transform='translate(18 54) scale(.62)'/><path d='{club}' transform='translate(54 54) scale(.62)'/></g></svg>"
art=lambda n: uri(open(f"art/{n}.svg",encoding="utf-8").read())
#        cloth lit, cloth deep, trim (seam and hairlines), glow behind the table, what's left of the clock
L={"green":("19 104 52","5 34 18","255 255 255 / .16","22 101 52","57 255 20 / .2"),"blue":("24 70 158","6 20 54","255 255 255 / .18","24 70 158","90 160 255 / .3"),"red":("138 22 44","42 6 15","255 255 255 / .18","138 22 44","255 90 110 / .26"),"purple":("84 42 160","24 10 56","255 255 255 / .18","84 42 160","180 130 255 / .28"),"black":("46 50 60","12 13 17","226 185 92 / .75","90 74 40","226 185 92 / .22"),"pink":("170 34 104","54 9 33","255 255 255 / .2","170 34 104","255 130 190 / .27"),
"christmas":("142 20 36","46 6 13","255 255 255 / .5","142 20 36","255 235 235 / .17"),"halloween":("66 30 98","17 8 27","255 138 31 / .75","150 70 20","255 138 31 / .3"),"birthday":("26 66 132","8 20 46","255 210 63 / .7","26 66 132","120 190 255 / .26")}
pat={"black":suits(.1,"#e2b95c"),"halloween":open("art/bats.svg",encoding="utf-8").read(),"birthday":open("art/confetti.svg",encoding="utf-8").read()}
css="".join(f'html[data-look="{k}"] {{ --c: {c}; --d: {d}; --trim: {t}; --glow: {g}; --lit: {l.split(" / ")[0]}; --hi: {min(.62,float(l.split(" / ")[1])*1.75):.2f}; --suits: {uri(pat.get(k,suits(.05)))}; --tile: { {"halloween":"120px","birthday":"200px"}.get(k,"72px") }; }}\n' for k,(c,d,t,g,l) in L.items())
cloth="radial-gradient(90% 42% at 50% 0%, rgb(255 255 255 / .13), transparent 75%), radial-gradient(120% 90% at 50% 35%, transparent 45%, rgb(0 0 0 / .45)), var(--weave), var(--suits), linear-gradient(rgb(var(--c)), rgb(var(--d)))"
size="auto, auto, 180px, var(--tile), auto"; pos="0 0, 0 0, 0 0, 50% 6px, 0 0"; X="html[data-look]"
css+=f""":root {{ --weave: {uri(weave)}; }}
{X} [data-t=back] {{ background-image: radial-gradient(ellipse 90% 60% at 50% 24%, rgb(var(--glow) / .38), transparent 75%) !important; }}
{X} [data-t=page] {{ background-image: radial-gradient(circle at 50% 0%, rgb(var(--glow) / .42), rgb(14 17 23) 62%) !important; }}
{X} :is([data-t=table], [data-t=timer-cloth], [data-t=sheet], [data-t=menu], [data-t=panel], [data-t=felt], [data-t=clock]) {{ background: {cloth} !important; background-size: {size} !important; background-position: {pos} !important; }}
{X} :is([data-t=table], [data-t=timer], [data-t=sheet], [data-t=panel], [data-t=felt], [data-t=clock]) {{ border-color: #17110c !important; box-shadow: 0 0 0 1px rgb(255 255 255 / .07), inset 0 0 0 1px rgb(var(--trim)), inset 0 3px 12px rgb(0 0 0 / .6), 0 18px 50px rgb(0 0 0 / .6) !important; }}
{X} [data-t=timer-cloth] {{ z-index: -10; }}
{X} [data-t=drain] {{ background: linear-gradient(rgb(var(--lit) / var(--hi)), rgb(var(--lit) / .1)) !important; }}
{X} [data-state=low] {{ --lit: 255 196 0; --hi: .6; --ring: 0 0 0 2px rgb(255 214 60 / .85), 0 0 26px rgb(255 200 0 / .4); }}
{X} [data-state=out] {{ --lit: 255 30 50; --hi: .7; --ring: 0 0 0 2px rgb(255 88 104 / .95), 0 0 30px rgb(255 40 66 / .65); }}
{X} [data-state=out] [data-t=drain] {{ height: 100% !important; }}
{X} [data-t=face]::before {{ content: ""; position: absolute; inset: 51px 16px 78px; border-radius: 16px; background: rgb(5 7 9 / .62); box-shadow: inset 0 2px 8px rgb(0 0 0 / .7), var(--ring, 0 0 0 1px rgb(255 255 255 / .07)); z-index: -1; }}
{X} [data-t=go] {{ background: linear-gradient(rgb(57 255 20 / .24), rgb(57 255 20 / .1)), rgb(6 14 9 / .86) !important; }}
{X} [data-t=next] {{ background: linear-gradient(rgb(34 211 238 / .3), rgb(34 211 238 / .14)), rgb(5 14 18 / .86) !important; }}
{X} [data-t=clock] > .z-10::before {{ content: ""; position: absolute; inset: max(9px, 1.7vh); border-radius: max(12px, 1.6vh); background: rgb(5 7 9 / .64); box-shadow: inset 0 2px 8px rgb(0 0 0 / .7), var(--ring, 0 0 0 1px rgb(255 255 255 / .08)); z-index: -1; }}
{X} [data-t=panel] .text-white\\/60 {{ color: rgb(255 255 255 / .84) !important; }}
{X} [data-t=blinds] {{ background: rgb(5 7 9 / .66) !important; }}
{X} [data-t=head] {{ background: linear-gradient(rgb(5 7 9 / .84), rgb(5 7 9 / .72)) !important; }}
{X} [data-t=strip] {{ background: rgb(5 7 9 / .6) !important; border-color: rgb(0 0 0 / .6) !important; }}
{X} [data-t=seat] {{ background: linear-gradient(160deg, rgb(8 11 13 / .76), rgb(5 7 9 / .86)) !important; border-color: rgb(255 255 255 / .13) !important; }}
{X} [data-t=gone] {{ background: rgb(5 7 9 / .74) !important; border-color: rgb(255 255 255 / .08) !important; }}
{X} [data-t=rows] {{ display: grid; gap: 6px; }}
{X} [data-t=rows] > * {{ border-top: 0 !important; border-bottom: 0 !important; border-radius: 12px; background-color: rgb(5 7 9 / .76) !important; box-shadow: inset 0 0 0 1px rgb(255 255 255 / .08); }}
{X} [data-t=facedown] {{ flex: none !important; width: 90px; height: 39px !important; border: 0 !important; border-radius: 0 !important; background: var(--back) 60px 0 / 28px 39px no-repeat, var(--back) 40px 0 / 28px 39px no-repeat, var(--back) 20px 0 / 28px 39px no-repeat, var(--back) 0 0 / 28px 39px no-repeat !important; filter: drop-shadow(0 2px 4px rgb(0 0 0 / .6)); }}
{X} [data-t=tray] {{ background: rgb(5 7 9 / .55) !important; }}
{X} [data-t=dock] {{ background: linear-gradient(rgb(5 7 9 / .82), rgb(5 7 9 / .92)) !important; }}
{X} [data-t=menu] > * {{ position: relative; }}
{X} [data-t=menu]::before {{ content: ""; position: absolute; inset: 0; border-radius: 1rem; background: rgb(5 7 9 / .62); }}
{X}:not([data-look=christmas]) :is([data-t=snow], [data-t=light]) {{ display: none !important; }}
{X}:not([data-look=christmas], [data-look=halloween], [data-look=birthday]) [data-t=hat] {{ display: none !important; }}
{X}[data-look=halloween] [data-t=lights] {{ background: {art("garland-halloween")} 50% 0 / 416px 46px repeat-x !important; height: 46px !important; }}
{X}[data-look=birthday] [data-t=lights] {{ background: {art("bunting")} 50% 0 / 416px 42px repeat-x !important; height: 42px !important; }}
{X}[data-look=halloween] [data-t=hat] {{ background-image: {art("witchhat")} !important; }}
{X}[data-look=birthday] [data-t=hat] {{ background: {art("partyhat")} center bottom / contain no-repeat !important; }}
{X}[data-look=birthday] [data-t=hat]:not([data-star], [data-who=logo]) {{ display: none !important; }}
{X}[data-look=birthday] [data-t=seat][data-star] {{ border-color: rgb(255 210 63 / .7) !important; box-shadow: 0 0 22px rgb(255 210 63 / .22), inset 0 1px 0 rgb(255 255 255 / .1) !important; }}
{X}[data-look=christmas] [data-t=table] {{ padding-bottom: 27px; }}
{X}[data-look=christmas] [data-t=table]::after {{ content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 29px; background: {art("knit")} 50% 0 / 64px 29px repeat-x; }}
{X}[data-look=halloween] [data-t=table]::after {{ content: ""; position: absolute; inset: 103px 0 0; z-index: -1; opacity: .85; background: {art("web")} 0 0 / 118px no-repeat; }}
{X}[data-look=halloween] [data-t=table]::before {{ content: ""; position: absolute; right: 0; top: 103px; width: 118px; height: 118px; z-index: -1; opacity: .85; transform: scaleX(-1); background: {art("web")} 0 0 / 118px no-repeat; }}
"""
# Card backs: picked separately; each look has one that goes with it.
import json
BACKS=["neon","red","blue","gold","harlequin","flamingo","jumper","halloween","birthday"]
GOES={"green":"neon","blue":"red","red":"blue","purple":"harlequin","black":"gold","pink":"flamingo","christmas":"jumper","halloween":"halloween","birthday":"birthday"}
back=":root { "+" ".join(f"--b-{b}: {art('back-'+b)};" for b in BACKS)+" }\n"+"".join(f'html[data-look={k}]:not([data-back]), html[data-back={b}][data-look] {{ --back: var(--b-{b}); }}\n' for k,b in GOES.items())
back+=f"{X} [data-t=cardback] {{ background: var(--back) center / 100% 100% no-repeat !important; border: 0 !important; border-radius: 6px !important; }}\n"
open("looks.css","w",encoding="utf-8").write(css+back); json.dump({k:{"c":c,"d":d,"trim":t,"suits":uri(pat.get(k,suits(.05))),"tile":{"halloween":"120px","birthday":"200px"}.get(k,"72px"),"goes":GOES[k]} for k,(c,d,t,g,l) in L.items()},open("looks.json","w",encoding="utf-8")); print(len(css),len(back))
