"""Bayt: shape letters independently above, shape the complete word below."""
from pathlib import Path
import json
P=Path(__file__).parent
W,H,S=1400,780,1.3
VIEW_TOP,VIEW_HEIGHT=140,520
TOP_SCALE=.60
LOWER_BASELINE=570
colors={'b':'#ffb8b8','y':'#b8f0c5','t':'#b8cfff'}
letters={n:json.loads((P/(n+'.json')).read_text()) for n in colors}
word=json.loads((P/'word.json').read_text())
def bounds(gs):
 return min(g['x']+g['bounds'][0] for g in gs),max(g['x']+g['bounds'][0]+g['bounds'][2] for g in gs)
def outlines(gs,origin,baseline,color,scale=S):
 return ''.join(f'<path fill="{color}" transform="translate({origin+scale*g["x"]} {baseline-scale*g["y"]}) scale({scale} {-scale})" d="{g["path"]}"/>' for g in gs)
a,b=bounds(word);origin=W/2-S*(a+b)/2
s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{VIEW_HEIGHT}" viewBox="0 {VIEW_TOP} {W} {VIEW_HEIGHT}" role="img" aria-label="بيت: b, y, tの独立形と、単語全体をshapingした文脈形"><rect width="{W}" height="{H}" fill="#10151d"/>'
# Visual order is t, y, b from left to right; reading order is b, y, t.
for n in ['t','y','b']:
 gs=letters[n];a,b=bounds(gs);c=colors[n]
 target=next(g for g in word if g['index']=={'b':0,'y':1,'t':2}[n])
 tx=origin+S*(target['x']+target['bounds'][0]+target['bounds'][2]/2)
 # Keep the larger isolated letters apart; arrows still land within each glyph.
 tx+={'t':0,'y':-10,'b':10}[n]
 ty=LOWER_BASELINE-S*(target['bounds'][1]+target['bounds'][3])-22
 s+=f'<text x="{tx}" y="200" font-family="Arial,sans-serif" font-size="56" text-anchor="middle" fill="{c}">{n}</text>'
 s+=outlines(gs,tx-TOP_SCALE*(a+b)/2,300,c,TOP_SCALE)
 s+=f'<path d="M{tx},345 V{ty}" fill="none" stroke="{c}" stroke-width="3"/>'
 s+=f'<path d="M{tx-9},{ty-13} L{tx},{ty} L{tx+9},{ty-13}" fill="none" stroke="{c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
for g in word:s+=outlines([g],origin,LOWER_BASELINE,colors[{0:'b',1:'y',2:'t'}[g['index']]])
s+='</svg>'
(P/'bayt-contextual-forms.svg').write_text(s)
(P/'index.html').write_text('<!doctype html><meta charset="utf-8"><title>Bayt</title><style>body{margin:0;background:#10151d;display:grid;min-height:100vh;place-items:center}img{width:100%;max-width:1400px}</style><img src="bayt-contextual-forms.svg" alt="baytの独立形と文脈形">')
