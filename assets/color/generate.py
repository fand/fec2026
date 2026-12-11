"""Color chapter diagrams: CIE xy chromaticity (with gamut build-up), luminance scale with the SDR range, sRGB gamma.

Run: python3 assets/color/generate.py
CIE 1931 2° color matching functions use the multi-lobe Gaussian fit from
Wyman, Sloan & Shirley 2013 ("Simple Analytic Approximations to the CIE XYZ CMFs").
"""
import base64
import io
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

P = Path(__file__).parent
INK, MUTED = '#252830', '#626773'
FONT = "Hiragino Sans, 'Noto Sans JP', sans-serif"


# ---------- CIE xy chromaticity ----------

def g(x, mu, s1, s2):
    s = np.where(x < mu, s1, s2)
    return np.exp(-0.5 * ((x - mu) / s) ** 2)


def cmf(lam):
    x = 1.056 * g(lam, 599.8, 37.9, 31.0) + 0.362 * g(lam, 442.0, 16.0, 26.7) - 0.065 * g(lam, 501.1, 20.4, 26.2)
    y = 0.821 * g(lam, 568.8, 46.9, 40.5) + 0.286 * g(lam, 530.9, 16.3, 31.1)
    z = 1.217 * g(lam, 437.0, 11.8, 36.0) + 0.681 * g(lam, 459.0, 26.0, 13.8)
    return x, y, z


# The fit drifts at the spectrum ends, so use it for 440–650 nm only and close
# the locus with the tabulated CIE 1931 endpoints (380 nm and 700 nm).
lam = np.arange(440, 651, 1.0)
X, Y, Z = cmf(lam)
s = X + Y + Z
locus = np.concatenate([[[0.1741, 0.0050]], np.stack([X / s, Y / s], axis=1), [[0.7347, 0.2653]]])

GAMUTS = [
    # name, primaries (R, G, B), stroke, dash
    ('sRGB', [(0.640, 0.330), (0.300, 0.600), (0.150, 0.060)], '#000000', ''),
    ('P3', [(0.680, 0.320), (0.265, 0.690), (0.150, 0.060)], '#ffffff', ''),
    ('Rec.2020', [(0.708, 0.292), (0.170, 0.797), (0.131, 0.046)], '#000000', '14 10'),
]


def poly_area(pts):
    pts = np.asarray(pts)
    x, y = pts[:, 0], pts[:, 1]
    return 0.5 * abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))


# Plot frame
W, H = 1000, 1000
PAD_L, PAD_B, PAD_T, PAD_R = 110, 100, 30, 30
X0, X1, Y0, Y1 = 0.0, 0.8, 0.0, 0.9
SC = min((W - PAD_L - PAD_R) / (X1 - X0), (H - PAD_T - PAD_B) / (Y1 - Y0))


def px(x, y):
    return PAD_L + (x - X0) * SC, H - PAD_B - (y - Y0) * SC


def horseshoe_png():
    """Fill the spectral locus with approximate colors (max-normalized, clipped to sRGB)."""
    k = 2  # supersample for a clean edge
    w, h = W * k, H * k
    ys, xs = np.mgrid[0:h, 0:w]
    cx = (xs / k - PAD_L) / SC + X0
    cy = (H - PAD_B - ys / k) / SC + Y0
    cy = np.maximum(cy, 1e-6)
    Xv, Yv, Zv = cx / cy, np.ones_like(cx), (1 - cx - cy) / cy
    M = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]])
    rgb = np.einsum('ij,jhw->hwi', M, np.stack([Xv, Yv, Zv]))
    rgb = np.clip(rgb, 0, None)
    rgb = rgb / np.maximum(rgb.max(axis=2, keepdims=True), 1e-6)
    enc = np.where(rgb <= 0.0031308, 12.92 * rgb, 1.055 * rgb ** (1 / 2.4) - 0.055)
    img = Image.fromarray((np.clip(enc, 0, 1) * 255).astype(np.uint8), 'RGB').convert('RGBA')
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).polygon([(a * k, b * k) for a, b in (px(*p) for p in locus)], fill=255)
    img.putalpha(mask)
    img = img.resize((W, H), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, 'PNG', optimize=True)
    return base64.b64encode(buf.getvalue()).decode()


def axes():
    out = [f'<g stroke="{INK}" stroke-width="2" fill="none">']
    x0, y0 = px(X0, Y0)
    x1, _ = px(X1, Y0)
    _, y1 = px(X0, Y1)
    out.append(f'<path d="M{x0} {y1} V{y0} H{x1}"/></g>')
    out.append(f'<g font-family="{FONT}" font-size="26" fill="{MUTED}">')
    for t in np.arange(0, 0.81, 0.1):
        x, y = px(t, 0)
        out.append(f'<text x="{x}" y="{y + 38}" text-anchor="middle">{t:.1f}</text>')
    for t in np.arange(0.1, 0.91, 0.1):
        x, y = px(0, t)
        out.append(f'<text x="{x - 14}" y="{y + 9}" text-anchor="end">{t:.1f}</text>')
    out.append('</g>')
    out.append(f'<text x="{px(0.8, 0)[0]}" y="{H - 18}" text-anchor="end" font-family="{FONT}" font-size="30" fill="{INK}">x</text>')
    out.append(f'<text x="{PAD_L + 16}" y="{PAD_T + 24}" font-family="{FONT}" font-size="30" fill="{INK}">y</text>')
    return ''.join(out)


def gamut_svg(name, prim, stroke, dash):
    pts = ' '.join(f'{a:.1f},{b:.1f}' for a, b in (px(*p) for p in prim))
    d = f' stroke-dasharray="{dash}"' if dash else ''
    return f'<polygon points="{pts}" fill="none" stroke="{stroke}" stroke-width="4" stroke-linejoin="round"{d}/>'


def legend(shown):
    out = [f'<g font-family="{FONT}" font-size="30" fill="{INK}">']
    lx, ly = 640, 110
    for i, (name, prim, stroke, dash) in enumerate(shown):
        y = ly + i * 52
        d = f' stroke-dasharray="{dash}"' if dash else ''
        out.append(f'<line x1="{lx}" y1="{y}" x2="{lx + 60}" y2="{y}" stroke="{stroke}" stroke-width="5"{d}/>')
        if stroke == '#ffffff':  # white line needs an edge on the light background
            out.append(f'<line x1="{lx}" y1="{y}" x2="{lx + 60}" y2="{y}" stroke="{INK}" stroke-width="9" stroke-opacity=".35"/>'
                       f'<line x1="{lx}" y1="{y}" x2="{lx + 60}" y2="{y}" stroke="#fff" stroke-width="5"/>')
        out.append(f'<text x="{lx + 76}" y="{y + 10}">{name}</text>')
    out.append('</g>')
    return ''.join(out)


shoe = horseshoe_png()
base = (f'<image href="data:image/png;base64,{shoe}" x="0" y="0" width="{W}" height="{H}"/>'
        + f'<polygon points="{" ".join(f"{a:.1f},{b:.1f}" for a, b in (px(*p) for p in locus))}" fill="none" stroke="{INK}" stroke-width="2" stroke-opacity=".5"/>')
for n in range(len(GAMUTS) + 1):
    shown = GAMUTS[:n]
    body = axes() + base + ''.join(gamut_svg(*gm) for gm in shown) + legend(shown)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="CIE 1931 xy 色度図">{body}</svg>'
    (P / f'cie-xy-{n}.svg').write_text(svg)

for name, prim, *_ in GAMUTS:
    print(f'{name}: {poly_area(prim) / poly_area(locus) * 100:.1f}% of the xy locus area')


# ---------- Luminance range (log scale) ----------

LW, LH = 1600, 250
L_MIN, L_MAX = -4, 10  # log10 nits
LX0, LX1 = 80, LW - 60
SDR_COLOR = '#c0392b'


def lx(v):
    return LX0 + (math.log10(v) - L_MIN) / (L_MAX - L_MIN) * (LX1 - LX0)


marks = [(1e-3, '星明かり'), (1e-1, '月明かり'), (1e2, '室内'), (1e4, '晴れた空'), (1.6e9, '太陽')]
parts = [f'<g font-family="{FONT}">']
axis_y = 140
# SDR range: outline the axis segment, with a tag sitting on the top edge.
sx0, sx1, box_h = lx(0.1), lx(100), 44
parts.append(f'<rect x="{sx0}" y="{axis_y - box_h / 2}" width="{sx1 - sx0}" height="{box_h}" rx="12" '
             f'fill="{SDR_COLOR}" fill-opacity=".08" stroke="{SDR_COLOR}" stroke-width="4"/>')
tag_w, tag_h = 270, 40
tx, ty = (sx0 + sx1) / 2 - tag_w / 2, axis_y - box_h / 2 - tag_h / 2
parts.append(f'<rect x="{tx}" y="{ty}" width="{tag_w}" height="{tag_h}" rx="8" fill="{SDR_COLOR}"/>'
             f'<text x="{tx + tag_w / 2}" y="{ty + 28}" text-anchor="middle" font-size="26" font-weight="700" fill="#fff">SDR'
             f'<tspan font-weight="400" font-size="22"> 〜100 nits</tspan></text>')
parts.append(f'<line x1="{LX0}" y1="{axis_y}" x2="{LX1}" y2="{axis_y}" stroke="{INK}" stroke-width="2"/>')
for e in range(L_MIN, L_MAX + 1):
    x = lx(10.0 ** e)
    parts.append(f'<line x1="{x}" y1="{axis_y - 8}" x2="{x}" y2="{axis_y + 8}" stroke="{INK}" stroke-width="2"/>')
    if e % 2 == 0:
        sup = str(e).translate(str.maketrans('-0123456789', '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'))
        parts.append(f'<text x="{x}" y="{axis_y + 56}" text-anchor="middle" font-size="24" fill="{MUTED}">10{sup}</text>')
for v, name in marks:
    x = lx(v)
    parts.append(f'<circle cx="{x}" cy="{axis_y}" r="9" fill="{INK}"/>'
                 f'<text x="{x}" y="{axis_y - 58}" text-anchor="middle" font-size="28" fill="{INK}">{name}</text>')
parts.append(f'<text x="{LX1}" y="{axis_y + 96}" text-anchor="end" font-size="22" fill="{MUTED}">輝度 (nits = cd/m²、対数) ※値は目安</text>')
parts.append('</g>')
(P / 'luminance-range.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{LW}" height="{LH}" viewBox="0 0 {LW} {LH}" role="img" aria-label="現実の輝度とSDRの範囲">{"".join(parts)}</svg>')


# ---------- sRGB gamma (encode) ----------

GW, GH = 1000, 820
GX0, GY0, GS = 150, 720, 620  # origin and plot size


def srgb_encode(v):
    return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


def gp(u, v):
    return GX0 + u * GS, GY0 - v * GS


curve = ' '.join(f'{a:.1f},{b:.1f}' for a, b in (gp(u, srgb_encode(u)) for u in np.linspace(0, 1, 400)))
dark = 0.2
code = round(srgb_encode(dark) * 255)
xd, yd = gp(dark, srgb_encode(dark))
parts = [f'<g font-family="{FONT}">']
parts.append(f'<rect x="{GX0}" y="{yd}" width="{xd - GX0}" height="{GY0 - yd}" fill="#2f6fd6" fill-opacity=".14"/>')
parts.append(f'<path d="M{GX0} {GY0 - GS} V{GY0} H{GX0 + GS}" stroke="{INK}" stroke-width="2" fill="none"/>')
parts.append(f'<line x1="{GX0}" y1="{GY0}" x2="{GX0 + GS}" y2="{GY0 - GS}" stroke="{MUTED}" stroke-width="3" stroke-dasharray="10 8"/>')
parts.append(f'<polyline points="{curve}" fill="none" stroke="#c0392b" stroke-width="6"/>')
parts.append(f'<path d="M{xd} {GY0} V{yd} H{GX0}" stroke="#2f6fd6" stroke-width="2.5" stroke-dasharray="6 6" fill="none"/>')
parts.append(f'<text x="{GX0 - 14}" y="{yd + 9}" text-anchor="end" font-size="26" fill="#2f6fd6">{code}</text>')
parts.append(f'<text x="{xd}" y="{GY0 + 38}" text-anchor="middle" font-size="26" fill="#2f6fd6">20%</text>')
parts.append(f'<text x="{GX0 - 14}" y="{GY0 - GS + 9}" text-anchor="end" font-size="26" fill="{MUTED}">255</text>')
parts.append(f'<text x="{GX0 - 14}" y="{GY0 + 9}" text-anchor="end" font-size="26" fill="{MUTED}">0</text>')
parts.append(f'<text x="{GX0 + GS}" y="{GY0 + 38}" text-anchor="middle" font-size="26" fill="{MUTED}">100%</text>')
parts.append(f'<text x="{GX0 + GS / 2}" y="{GY0 + 86}" text-anchor="middle" font-size="30" fill="{INK}">光の量 (リニア)</text>')
parts.append(f'<text transform="translate({GX0 - 90} {GY0 - GS / 2}) rotate(-90)" text-anchor="middle" font-size="30" fill="{INK}">記録する値 (8bit)</text>')
parts.append(f'<text x="{gp(0.42, 0.9)[0]}" y="{gp(0.42, 0.9)[1]}" font-size="30" fill="#c0392b">sRGB</text>')
parts.append(f'<text x="{gp(0.62, 0.5)[0]}" y="{gp(0.62, 0.5)[1]}" font-size="26" fill="{MUTED}">ガンマなし</text>')
parts.append(f'<text x="{gp(0.24, 0.3)[0]}" y="{gp(0.24, 0.3)[1]}" font-size="26" fill="#2f6fd6">暗い20%に、値の約半分</text>')
parts.append('</g>')
(P / 'srgb-gamma.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" width="{GW}" height="{GH}" viewBox="0 0 {GW} {GH}" role="img" aria-label="sRGBのガンマカーブ">{"".join(parts)}</svg>')
print(f'sRGB encode(0.2) = {srgb_encode(dark):.3f} -> code {code}')
