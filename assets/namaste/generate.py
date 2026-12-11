"""Keep the shaped outlines identical in all three diagrams."""
from pathlib import Path
import json
P=Path(__file__).parent
G=json.loads((P/'glyphs.json').read_text())
W,H=1400,540
xmin=min(g['x']+g['bounds'][0] for g in G)
xmax=max(g['x']+g['bounds'][0]+g['bounds'][2] for g in G)
ymin=min(g['y']+g['bounds'][1] for g in G)
ymax=max(g['y']+g['bounds'][1]+g['bounds'][3] for g in G)
ox=(W-xmax-xmin)/2
baseline=(H+ymax+ymin)/2
word='<g fill="#f1f4f8">'+''.join(f'<path transform="translate({ox+g["x"]} {baseline-g["y"]}) scale(1 -1)" d="{g["path"]}"/>' for g in G)+'</g>'
def box(x,y,w,h,c):return f'<rect x="{ox+x}" y="{baseline-y-h}" width="{w}" height="{h}" fill="{c}" fill-opacity=".065" stroke="{c}" stroke-width="2.5"/>'
# The conjunct स्त is one fused glyph in this font. Its consonant regions are
# annotated visually; these are NOT codepoint caret rectangles or glyph bounds.
consonants=[(-8,-10,130,174,'#8ed9e2'),(124,-10,138,174,'#b39be7'),(264,-10,119,174,'#e5b781'),(385,-10,119,174,'#93cbaa')]
marks=[(389,146,90,80,'#ef96b7')]
clusters=[(-8,-10,130,174,'#8ed9e2'),(124,-10,138,174,'#b39be7'),(264,-10,240,236,'#e5b781')]
for name,boxes in [('01-word',[]),('02-consonants-vowel',consonants+marks),('03-grapheme-clusters',clusters)]:
 s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="नमस्ते"><rect width="{W}" height="{H}" fill="#10151d"/>'+word+''.join(box(*b) for b in boxes)+'</svg>'
 (P/(name+'.svg')).write_text(s)
names=['01-word','02-consonants-vowel','03-grapheme-clusters']
(P/'index.html').write_text('<!doctype html><meta charset="utf-8"><title>Namaste</title><style>body{margin:0;background:#242733;padding:16px}main{display:grid;gap:16px}img{display:block;width:100%;max-width:1400px;margin:auto}</style><main>'+''.join(f'<a href="{n}.svg"><img src="{n}.svg"></a>' for n in names)+'</main>')
