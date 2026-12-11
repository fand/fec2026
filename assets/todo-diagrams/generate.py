"""Editable, self-contained SVG diagrams. Run: python3 generate.py."""
from pathlib import Path
from html import escape
import math
import base64

ROOT = Path(__file__).parent
W, H = 1400, 540
FG = BG = MUTED = LINE = ''

def text(x,y,s,size=24,color=None,anchor='start',weight=400):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{color or FG}" text-anchor="{anchor}" font-weight="{weight}">{escape(s)}</text>'

def line(x1,y1,x2,y2,color=None,width=2,dash=''):
    return f'<path d="M{x1},{y1} L{x2},{y2}" fill="none" stroke="{color or LINE}" stroke-width="{width}" stroke-dasharray="{dash}"/>'

def rect(x,y,w,h,fill,rx=12,stroke='none',opacity=1):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" opacity="{opacity}"/>'

def circle(x,y,r,fill,opacity=1):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" opacity="{opacity}"/>'

def start(dark=False, video=False, transparent=False):
    global FG,BG,MUTED,LINE
    FG,BG,MUTED,LINE = ('#f1f4f8','#10151d','#98a5b6','#33404e') if dark else ('#252830','#f4f3fa','#697081','#d2d3df')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 164 {W} {H}">'
        f'<style>text{{font-family:Inter,"Hiragino Sans","Noto Sans JP",sans-serif}}</style>'
        f'<defs><linearGradient id="land" x2="0" y2="1"><stop stop-color="{"#315b94" if video else "#366876"}"/><stop offset="1" stop-color="{"#182f53" if video else "#153644"}"/></linearGradient>'
        '<filter id="soft"><feGaussianBlur stdDeviation="6"/></filter></defs>'
        +('' if transparent else rect(0,164,W,H,BG,0)))

def finish(name,s):
    s+='</svg>'
    target = ROOT.parent if name.startswith('track-compositing') else ROOT
    (target/f'{name}.svg').write_text(s)

def landscape(x,y,w,h,graphics=False,title=False):
    s=rect(x,y,w,h,'url(#land)',0)
    s+=f'<path d="M{x},{y+h} L{x},{y+h*.65} L{x+w*.3},{y+h*.2} L{x+w*.6},{y+h*.7} L{x+w*.82},{y+h*.4} L{x+w},{y+h*.67} L{x+w},{y+h} Z" fill="#719dd5"/>'
    s+=f'<path d="M{x},{y+h} L{x+w*.45},{y+h*.55} L{x+w*.76},{y+h*.8} L{x+w},{y+h*.58} L{x+w},{y+h} Z" fill="#24456e"/>'
    if graphics:s+=rect(x+w*.08,y+h*.55,w*.84,h*.29,'#80cf9b',0,opacity=.8)
    if title:s+='<g filter="url(#text-shadow)">'+text(x+w*.12,y+h*.76,'HELLO',w*.12,'#f3ad70',weight=500)+'</g>'
    return s

def tracks(transparent=False):
    s=start(True,video=True,transparent=True).replace(
        f'width="{W}" height="{H}" viewBox="0 164 {W} {H}"',
        'width="1467" height="402" viewBox="52 213 1467 402"')
    if not transparent:s+=rect(52,213,1467,402,BG,0)
    s+='<defs><filter id="text-shadow" x="-20%" y="-40%" width="140%" height="200%"><feDropShadow dx="1" dy="2" stdDeviation="2" flood-color="#000" flood-opacity=".25"/></filter></defs>'
    s+=text(330,245,'Tracks',23,anchor='middle')+text(760,245,'Clips',23,anchor='middle')+text(1287,245,'Output',23,anchor='middle')
    s+=f'<path d="M510,440 H622 M614,432 L622,440 L614,448" fill="none" stroke="{MUTED}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    for i,(name,color,offset,width) in enumerate([('Text','#f3ad70',80,285),('Graphic','#80cf9b',32,350),('Video','#7faff0',0,400)]):
        y=337+i*74
        s+=text(64,y+28,name,22,color)+rect(165,y,330,58,'#1c2530',6)
        s+=rect(170+offset*.6,y+7,width*.7,44,color,4,opacity=.75)
    s+=line(369,320,369,560,'#fff',2)+text(369,592,'t',26,anchor='middle')+circle(369,320,5,'#fff')
    # Parallel projection: identical clip planes, separated only in height.
    # Paint bottom-to-top so transparent Text / Graphics reveal the stack.
    s+='<g transform="translate(82 0)">'
    for x,y in [(644,260),(800,344),(556.64,307.04),(712.64,391.04)]:
        s+=line(x,y,x,y+212,LINE,1,'4 6')
    for y,color,kind in [(472,'#7faff0','video'),(366,'#80cf9b','graphics'),(260,'#f3ad70','text')]:
        s+=f'<g transform="matrix(.78 .42 -.78 .42 644 {y})">'
        if kind=='video':
            s+=landscape(0,0,200,112)
        else:
            s+=rect(0,0,200,112,color,0,opacity=.055)
            if kind=='graphics':s+=rect(16,61.6,168,32.48,color,0,opacity=.8)
            else:s+='<g filter="url(#text-shadow)">'+text(24,85.12,'HELLO',30,color,weight=500)+'</g>'
        s+=f'<rect width="200" height="112" fill="none" stroke="{color}" stroke-opacity=".7" stroke-width="1.2" vector-effect="non-scaling-stroke"/>'
        s+='</g>'
    for y in [344,450,556]:
        length=math.hypot(45,450-y)
        s+=line(805,y,850-13*45/length,450-13*(450-y)/length,'#8091a5',2)
    s+=text(850,458,'＋',24,'#b6c2d0',anchor='middle')+'</g>'
    s+='<path d="M945,450 H1051 M1043,442 L1051,450 L1043,458" fill="none" stroke="#8091a5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    s+=landscape(1067,316,440,248,True,True)
    finish('track-compositing-transparent' if transparent else 'track-compositing',s)

def matching():
    s=start()
    s+=text(205,224,'試験光',26,anchor='middle')+text(1160,224,'3原色の光',26,anchor='middle')
    s+=circle(205,390,57,'#e8b34c')+text(205,487,'色を比較する基準',21,MUTED,anchor='middle')
    s+=f'<path d="M265,371 L537,324 L537,456 L265,409 Z" fill="#e8b34c" opacity=".15"/>'
    # Split-field schematic: identical perceived colors, not spectral identity.
    s+=circle(670,390,147,'#292c36')+circle(670,390,126,'#e8b34c')
    s+=line(670,264,670,516,BG,2,'5 6')
    s+=text(601,398,'試験光',19,'#443619',anchor='middle')+text(737,398,'混合光',19,'#443619',anchor='middle')
    s+=text(670,581,'左右の見えが一致するまで調整',26,anchor='middle')
    for y,c,label,pos in [(286,'#e15868','R',.72),(390,'#38aa7a','G',.52),(494,'#537ee1','B',.16)]:
        s+=f'<path d="M1090,{y-18} L804,358 L804,422 L1090,{y+18} Z" fill="{c}" opacity=".10"/>'
        s+=circle(1113,y,29,c)+text(1113,y+8,label,23,'#fff',anchor='middle',weight=500)
        s+=line(1165,y,1313,y,LINE,5)+line(1165,y,1165+148*pos,y,c,5)+circle(1165+148*pos,y,9,c)
    s+=text(1210,572,'各光の強度を変える',21,MUTED,anchor='middle')
    finish('color-matching',s)

def clip_rendering(transparent=False):
    s=start(True,video=True,transparent=transparent)
    s=s.replace('width="1400" height="540" viewBox="0 164 1400 540"',
                'width="1296" height="312" viewBox="64 238 1296 312"',1)
    beach=base64.b64encode((ROOT/'beach-source.png').read_bytes()).decode('ascii')
    s+=f'<defs><image id="clip-beach" width="280" height="157.5" preserveAspectRatio="xMidYMid slice" href="data:image/png;base64,{beach}"/></defs>'
    processed=base64.b64encode((ROOT/'beach-effect.png').read_bytes()).decode('ascii')
    s+=f'<defs><image id="clip-beach-effect" width="336" height="240" href="data:image/png;base64,{processed}"/></defs>'
    def photo(x,y,w,h):
        return f'<g transform="translate({x} {y}) scale({w/280} {h/157.5})"><use href="#clip-beach"/></g>'
    for x,label in [(232,'Asset'),(700,'Transform'),(1168,'Effect')]:
        s+=text(x,274,label,26,anchor='middle')
    for x in [458,926]:
        s+=f'<path d="M{x-19},410 H{x+19} M{x+11},402 L{x+19},410 L{x+11},418" fill="none" stroke="{MUTED}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    s+=photo(92,331,280,157.5)
    for x,effect in [(532,False),(1000,True)]:
        # Both stages share the exact frame and transformed clip geometry.
        s+=rect(x,290,336,240,'#141c27',4,'#526174')
        for offset in range(48,336,48):s+=line(x+offset,290,x+offset,530,'#243142',1)
        for offset in range(48,240,48):s+=line(x,290+offset,x+336,290+offset,'#243142',1)
        if effect:
            s+=f'<use href="#clip-beach-effect" x="{x}" y="290"/>'
            continue
        if not effect:
            s+=line(x+168,402,x+168,418,'#98a5b6',1)+line(x+160,410,x+176,410,'#98a5b6',1)
            s+=line(x+168,410,x+200,422,'#f3ad70',1.5,'3 4')
        s+=f'<g transform="translate({x+200} 422) rotate(-24)">'
        s+=photo(-112,-63,224,126)
        if not effect:
            s+=rect(-112,-63,224,126,'none',0,'#f3ad70')
            for hx,hy in [(-112,-63),(112,-63),(112,63),(-112,63)]:
                s+=rect(hx-3.5,hy-3.5,7,7,'#f3ad70',0)
            s+=line(0,-63,0,-83,'#f3ad70',1.5)+circle(0,-87,4,'#f3ad70')
        s+='</g>'
    finish('clip-rendering-transparent' if transparent else 'clip-rendering',s)

def gamma():
    s=start()
    x0,y0,pw,ph=145,595,710,370
    for v in [0,.25,.5,.75,1]:
        x,y=x0+pw*v,y0-ph*v
        s+=line(x,y0,x,y0-ph)+line(x0,y,x0+pw,y)
        s+=text(x,y0+35,f'{v:g}',18,MUTED,anchor='middle')+text(x0-18,y+6,f'{v:g}',18,MUTED,anchor='end')
    s+=text(x0,199,'相対的な光の強さ（線形）',22)+text(x0+pw/2,659,'保存された sRGB 値',22,anchor='middle')
    s+=line(x0,y0,x0+pw,y0-ph,'#9699a8',2,'8 8')
    def decode(x):return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
    pts=' '.join(f'{x0+pw*i/400:.2f},{y0-ph*decode(i/400):.2f}' for i in range(401))
    s+=f'<polyline points="{pts}" fill="none" stroke="#7155cd" stroke-width="5"/>'
    yy=y0-ph*decode(.5)
    s+=line(x0+pw*.5,y0,x0+pw*.5,yy,'#7155cd',2,'4 5')+line(x0,yy,x0+pw*.5,yy,'#7155cd',2,'4 5')+circle(x0+pw*.5,yy,7,'#7155cd')
    s+=text(x0+pw*.5+19,yy-15,'0.5 → 約 0.214',22,'#7155cd',weight=500)
    s+=line(950,265,1010,265,'#7155cd',5)+text(1030,273,'sRGB の復号曲線',24)
    s+=line(950,321,1010,321,'#9699a8',2,'8 8')+text(1030,329,'線形の場合',24)
    s+=text(950,415,'近似：L ≈ V²·²',28)+text(950,461,'厳密には、暗部は直線、',22,MUTED)+text(950,495,'それ以外は指数 2.4 の曲線。',22,MUTED)
    s+=text(950,579,'V：sRGB 値 / L：線形光量',20,MUTED)
    finish('gamma-curve',s)

def dof():
    s=start(True)
    s+=text(160,208,'被写体の点',22,MUTED)+text(620,208,'レンズ',22,MUTED,anchor='middle')+text(1040,208,'センサー',22,MUTED,anchor='middle')+text(1240,208,'写る形',22,MUTED,anchor='middle')
    for y,obj,focus,color,label in [(328,180,1040,'#87dce1','ピントが合う距離'),(552,320,1379,'#c7a3ef','より近い距離')]:
        s+=line(115,y,1110,y,LINE,1,'5 7')
        s+=f'<path d="M620,{y-88} Q651,{y} 620,{y+88} Q589,{y} 620,{y-88}" fill="#9bdbe9" fill-opacity=".09" stroke="#79aebf" stroke-width="2"/>'
        s+=line(1040,y-88,1040,y+88,'#c7ced9',3)
        end=65*(1-(1040-620)/(focus-620))
        for sign in [-1,0,1]:
            s+=f'<path d="M{obj},{y} L620,{y+65*sign} L1040,{y+end*sign}" fill="none" stroke="{color}" stroke-width="2" opacity=".85"/>'
        s+=f'<path d="M{obj},{y} L620,{y-65} L1040,{y-end} L1040,{y+end} L620,{y+65} Z" fill="{color}" opacity=".07"/>'
        s+=circle(obj,y,7,color)+text(obj,y+112,label,23,color,anchor='middle')
        s+=circle(1240,y,5 if focus==1040 else 34,color,.95 if focus==1040 else .6)
        if focus!=1040:
            s+=line(1053,y-end,1053,y+end,color,5)+text(1240,y+68,'錯乱円',22,color,anchor='middle')
        else:s+=circle(1040,y,5,color)+text(1240,y+68,'小さな点',22,color,anchor='middle')
    finish('depth-of-field',s)

tracks(); tracks(transparent=True); matching(); gamma(); dof(); clip_rendering(); clip_rendering(transparent=True)
names=['track-compositing','clip-rendering','color-matching','gamma-curve','depth-of-field']
html='<!doctype html><meta charset="utf-8"><title>TODO diagrams</title><style>body{margin:0;padding:24px;background:#242733;font:16px sans-serif;color:#eee}main{display:grid;grid-template-columns:1fr 1fr;gap:24px}img{display:block;width:100%;border-radius:6px}a{color:inherit;text-decoration:none}p{margin:10px 0 0}</style><main>'
for n in names:
    src = f'../{n}.svg' if n == 'track-compositing' else f'{n}.svg'
    html+=f'<a href="{src}"><img src="{src}"><p>{n}</p></a>'
(ROOT/'index.html').write_text(html+'</main>')
