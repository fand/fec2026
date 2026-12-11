"""Build a real PQ HDR / clipped SDR comparison and measured luminance histograms.

Usage: python3 assets/color/hdr/generate.py /path/to/IMAGE_010.avif
Requires numpy, Pillow, avifdec, avifenc, ImageMagick and rsvg-convert.
Source URL and license are recorded in source.json. No exposure shift is applied.
"""
import base64
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent
SRC = Path(sys.argv[1])
M1, M2 = 2610 / 16384, 2523 / 32
C1, C2, C3 = 3424 / 4096, 2413 / 128, 2392 / 128

def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL)

def srgb_encode(x):
    return np.where(x <= .0031308, 12.92*x, 1.055*np.maximum(x, 0)**(1/2.4)-.055)

def pq_decode(x):
    p = x**(1/M2)
    return 10000*(np.maximum(p-C1, 0)/(C2-C3*p))**(1/M1)

with tempfile.TemporaryDirectory() as temp:
    temp = Path(temp)
    run('avifdec', '-d', '16', '--png-compress', '1', str(SRC), str(temp/'source.png'))
    # Keep PQ sample values; no automatic ICC conversion or tone mapping here.
    run('magick', str(temp/'source.png'), '-resize', '1200x800!', '-depth', '16', '-endian', 'MSB', 'RGB:'+str(temp/'pq.rgb'))
    pq = np.fromfile(temp/'pq.rgb', dtype='>u2').reshape(800, 1200, 3)[150:650].copy()
    pq.tofile(temp/'crop.rgb')
    run('magick', '-size', '1200x500', '-depth', '16', '-endian', 'MSB', 'RGB:'+str(temp/'crop.rgb'), '-strip', str(temp/'crop.png'))
    rgb2020 = pq_decode(pq.astype(float)/65535)
    y_hdr = rgb2020 @ np.array([.2627, .678, .0593])
    run('avifenc', '-j', '4', '-s', '6', '-q', '95', '-d', '10', '-y', '444', '--cicp', '9/16/9', '--range', 'full', '--ignore-icc', '--clli', f'{int(np.ceil(y_hdr.max()))},{int(np.ceil(y_hdr.mean()))}', str(temp/'crop.png'), str(OUT/'hdr.avif'))

# Linear BT.2020 -> linear BT.709, both D65. SDR is explicitly hard-clipped,
# not a claim that a well-tone-mapped SDR photograph must lose these details.
M = np.array([[1.660491, -.587641, -.072850], [-.124550, 1.132900, -.008349], [-.018151, -.100579, 1.118730]])
rgb709 = rgb2020 @ M.T
sdr_linear = np.clip(rgb709/100, 0, 1)
sdr8 = np.round(srgb_encode(sdr_linear)*255).astype('uint8')
Image.fromarray(sdr8).save(OUT/'sdr.webp', quality=80)
# Measure SDR after its actual 8-bit quantization.
s = sdr8/255
sdr_decoded = np.where(s <= .04045, s/12.92, ((s+.055)/1.055)**2.4)
y_sdr = (sdr_decoded @ np.array([.2126, .7152, .0722]))*100

# A global Reinhard luminance shoulder is ONLY for SDR displays/static previews.
# Actual HDR-capable displays receive the native PQ AVIF above.
luma = y_hdr/100
mapped = np.maximum(rgb709/100, 0)/(1+luma)[..., None]
preview8 = np.round(srgb_encode(np.clip(mapped, 0, 1))*255).astype('uint8')
Image.fromarray(preview8).save(OUT/'hdr-preview.webp', quality=80)

bins = np.geomspace(.1, 4000, 121)
counts = [np.histogram(np.clip(y, .1, 4000), bins)[0] for y in [y_sdr, y_hdr]]
peak = max(np.max(np.log1p(c)) for c in counts)
# Common axes for both charts: log luminance and log pixel count.
def histogram(count, color, label):
    w,h=640,98; left,right,top,bottom=20,620,8,63
    xp=lambda v: left+(np.log10(v)-np.log10(.1))/np.log10(40000)*(right-left)
    xs=(np.arange(120)+.5)/120*(right-left)+left
    ys=bottom-np.log1p(count)/peak*(bottom-top)
    points=' '.join(f'{x:.2f},{y:.2f}' for x,y in zip(xs,ys))
    ticks=''.join(f'<path d="M{xp(v):.2f} 8 V63" stroke="#465261" stroke-width=".6"/><text x="{xp(v):.2f}" y="81" text-anchor="middle">{v:g}</text>' for v in [1,10,100,1000,4000])
    white_label = f'<text x="{xp(100)+7:.2f}" y="18" fill="#e4b987">SDR white</text>' if label == "SDR" else ""
    unit_label = '<text x="20" y="81">(nits)</text>' if label == "SDR" else ""
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="640" height="98" viewBox="0 0 640 98" class="hist" role="img" aria-label="{label} luminance histogram: common logarithmic luminance and count axes">
<style>.hist text{{font:12px Inter,sans-serif;fill:#becada}}</style>
<path d="M{xp(100):.2f} 8 H620 V63 H{xp(100):.2f}Z" fill="#a6cfff" opacity=".035"/>
{ticks}<polygon points="20,63 {points} 620,63" fill="{color}" fill-opacity=".4"/>
<polyline points="{points}" fill="none" stroke="{color}" stroke-width="1.6"/>
<path d="M20 63 H620" stroke="#94a6bd"/>
<path d="M{xp(100):.2f} 8 V63" stroke="#e4b987" stroke-dasharray="3 3"/>
{white_label}
{unit_label}</svg>'''

histograms=[]
for name,c,color in zip(['sdr','hdr'],counts,['#e8ba93','#a6cfff']):
    svg=histogram(c,color,name.upper()); (OUT/f'{name}-histogram.svg').write_text(svg); histograms.append(svg)

# Portable static SVG: HDR is tone-mapped here; provenance is in source.json.
# Embed lossless PNG bytes: rsvg-convert may not decode WebP.
def data(pixels):
    buf = io.BytesIO(); Image.fromarray(pixels).save(buf, 'PNG', optimize=True)
    return base64.b64encode(buf.getvalue()).decode()
svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="426" viewBox="0 0 1320 426" role="img" aria-label="SDR hard clipping and HDR tone-mapped preview comparison"><rect width="1320" height="426" fill="#10151d"/><style>text{font-family:Inter,sans-serif;fill:#f7faff}</style>']
for x,label,pixels,hist in zip([10,680],['SDR','HDR'],[sdr8,preview8],histograms):
    svg.append(f'<text x="{x}" y="33" font-size="28">{label}</text>')
    svg.append(f'<image x="{x}" y="51" width="630" height="262.5" href="data:image/png;base64,{data(pixels)}"/>')
    svg.append(f'<g transform="translate({x-5} 325)">'+hist+'</g>')
svg.append('</svg>')
(OUT/'comparison.svg').write_text(''.join(svg))
run('rsvg-convert', '-w', '1980', '-o', str(OUT/'comparison-preview.png'), str(OUT/'comparison.svg'))
source={
 'author':'aaron-rust', 'license':'CC0-1.0',
 'repository':'https://github.com/aaron-rust/hdr-sample-images',
 'source_url':'https://media.githubusercontent.com/media/aaron-rust/hdr-sample-images/main/image_gallery_hdr_sdr_raw_png_avif_jpeg/02_AVIF/HDR_LIGHTROOM_BT.2020_PQ_10BIT_QUALITY-100_LOSSY_GRID/IMAGE_010.avif',
 'source_sha256':hashlib.sha256(SRC.read_bytes()).hexdigest(),
 'source_encoding':'10-bit BT.2020 / ST2084 PQ / BT.2020 non-constant luminance (CICP 9/16/9)',
 'processing':'PQ-preserving resize to 1200x800; crop rows 150:650; no exposure shift. SDR: linear BT.709 clip at 100 nits then sRGB 8-bit. HDR: PQ 10-bit AVIF. Static/SDR preview: global Reinhard luminance shoulder.',
 'histogram':'120 log-spaced luminance bins 0.1–4000 nits; common log1p pixel-count scale. HDR measured from PQ samples before lossy AVIF re-encode; SDR measured after 8-bit quantization.',
 'max_luminance_nits':float(y_hdr.max()),
 'hdr_pixels_above_100_nits':float(np.mean(y_hdr>100)),
 'sdr_white_pixels':float(np.mean(np.all(sdr8==255,axis=2))),
}
(OUT/'source.json').write_text(json.dumps(source,indent=2)+'\n')
print(json.dumps({k:source[k] for k in ['max_luminance_nits','hdr_pixels_above_100_nits','sdr_white_pixels']},indent=2))
