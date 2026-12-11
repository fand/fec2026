"""Keep the shaped outlines identical in all three diagrams."""
from pathlib import Path
import json
P=Path(__file__).parent
G=json.loads((P/'glyphs.json').read_text())
W,H=1400,540
VIEW_TOP,VIEW_HEIGHT=55,430  # Shared crop keeps all three overlays aligned.
xmin=min(g['x']+g['bounds'][0] for g in G)
xmax=max(g['x']+g['bounds'][0]+g['bounds'][2] for g in G)
ymin=min(g['y']+g['bounds'][1] for g in G)
ymax=max(g['y']+g['bounds'][1]+g['bounds'][3] for g in G)
ox=(W-xmax-xmin)/2
baseline=(H+ymax+ymin)/2
word='<g fill="#f1f4f8">'+''.join(f'<path transform="translate({ox+g["x"]} {baseline-g["y"]}) scale(1 -1)" d="{g["path"]}"/>' for g in G)+'</g>'
def box(x,y,w,h,c):return f'<rect x="{ox+x}" y="{baseline-y-h}" width="{w}" height="{h}" fill="{c}" fill-opacity=".065" stroke="{c}" stroke-width="2.5"/>'
# न्द is a fused glyph. Consonant boxes annotate its visual regions.
# Vowel signs extend above their consonants: bounding rectangles overlap.
consonants=[(58,-27,134,189,'#8ed9e2'),(185,-17,82,179,'#b39be7'),(269,-17,117,179,'#e5b781')]
marks=[(-10,-7,181,236,'#ef96b7'),(318,-7,136,236,'#93cbaa')]
clusters=[(-10,-27,204,256,'#8ed9e2'),(182,-17,272,246,'#e5b781')]
def label(b, value, above=False):
 x,y,w,h,c=b
 ly=baseline-y-h-18 if above else baseline+90
 return f'<text x="{ox+x+w/2}" y="{ly}" text-anchor="middle" font-family="Arial,sans-serif" font-size="60" fill="{c}">{value}</text>'
labels=''.join(label(b,value) for b,value in zip(consonants,['h','n','d']))
labels+=''.join(label(b,value,True) for b,value in zip(marks,['i','ii']))
for name,boxes in [('01-word',[]),('02-consonants-vowel',consonants+marks),('03-grapheme-clusters',clusters)]:
 s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{VIEW_HEIGHT}" viewBox="0 {VIEW_TOP} {W} {VIEW_HEIGHT}" role="img" aria-label="हिन्दी"><rect width="{W}" height="{H}" fill="#10151d"/>'+word+''.join(box(*b) for b in boxes)+(labels if name=='02-consonants-vowel' else '')+'</svg>'
 (P/(name+'.svg')).write_text(s)
names=['01-word','02-consonants-vowel','03-grapheme-clusters']
(P/'index.html').write_text('<!doctype html><meta charset="utf-8"><title>Hindi</title><style>body{margin:0;background:#242733;padding:16px}main{display:grid;gap:16px}img{display:block;width:100%;max-width:1400px;margin:auto}</style><main>'+''.join(f'<a href="{n}.svg"><img src="{n}.svg"></a>' for n in names)+'</main>')
