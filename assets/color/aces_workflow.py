"""ACES-style workflow diagram (assets/color/aces-workflow.svg).

Run: python3 assets/color/aces_workflow.py
"""
from pathlib import Path

P = Path(__file__).parent

# Layout
TOP = 44          # first row top (stage labels sit above it)
ROW_H = 68        # source box height
PITCH = 80        # row to row
SRC_X, SRC_W = 18, 222
BOX_W, BOX_H = 108, 56        # input / output transform boxes
ENG_W, ENG_H = 228, 196
PREVIEW_K = 0.78  # preview drawing scale inside the engine box
# Arrow lengths (20% shorter than the first version: 39, 111, 115, 73)
A_SRC, A_IN, A_ENG, A_OUT = 31, 89, 92, 58
HEAD_GAP = 6      # gap between an arrow tip and the box it points at

SOURCES = [
    # name, sub label, color, icon (drawn at row center)
    ('iPhone', 'HLG / Apple Log', '#a6cfff',
     lambda c: f'<g class="icon" color="#a6cfff" transform="translate(47 {c - 26})"><rect width="29" height="52" rx="5"/><path d="M9 6 H20 M11 45 H18"/></g>'),
    ('Sony', 'S-Log3', '#b9d9c5',
     lambda c: f'<g class="icon" color="#b9d9c5" transform="translate(38 {c - 19})"><rect x="0" y="5" width="45" height="31" rx="4"/><path d="M9 5 14 0 H29 L34 5"/><circle cx="24" cy="20" r="10"/><path d="M5 12 H10"/></g>'),
    ('ARRI', 'LogC', '#e2bfff',
     lambda c: f'<g class="icon" color="#e2bfff" transform="translate(38 {c - 20})"><rect x="0" y="5" width="36" height="29" rx="4"/><path d="M36 12 49 6 V33 L36 27 M7 5 V0 H27 V5 M10 34 V39 H30"/><circle cx="18" cy="19" r="8"/></g>'),
]
OUTPUTS = [
    ('SDR', '#a6cfff', '#2b4668', 'blue',
     lambda x, c: f'<g class="icon" color="#a6cfff" transform="translate({x} {c - 22})"><rect width="52" height="35" rx="3" fill="#2b4668"/><path d="M26 35 V45 M14 45 H38"/></g>'),
    ('HDR', '#b9d9c5', '#29463d', 'mint',
     lambda x, c: f'<g class="icon" color="#b9d9c5" transform="translate({x} {c - 22})"><rect width="52" height="35" rx="3" fill="#29463d"/><path d="M26 35 V45 M14 45 H38 M26 7 V25 M17 16 H35 M20 10 32 22 M20 22 32 10"/></g>'),
    ('Export', '#e2bfff', '#50375f', 'lilac',
     lambda x, c: f'<g class="icon" color="#e2bfff" transform="translate({x + 5} {c - 25})"><path d="M0 0 H27 L42 15 V51 H0 Z" fill="#50375f"/><path d="M27 0 V15 H42 M21 23 V42 M13 34 21 42 29 34"/></g>'),
]

centers = [TOP + ROW_H / 2 + i * PITCH for i in range(3)]
mid = centers[1]
eng_top = mid - ENG_H / 2

# Columns, left to right
src_r = SRC_X + SRC_W
it_x = src_r + A_SRC + HEAD_GAP
it_r = it_x + BOX_W
eng_x = it_r + A_IN + 8
eng_r = eng_x + ENG_W
eng_cx = eng_x + ENG_W / 2
ot_x = eng_r + A_ENG + HEAD_GAP
ot_r = ot_x + BOX_W
dev_x = ot_r + A_OUT + 16
label_x = dev_x + 74
W = label_x + 140
H = TOP + 2 * PITCH + ROW_H + 18
port = [mid - 42, mid, mid + 42]  # where the side wires meet the engine


def bend(x0, y0, x1, y1):
    if y0 == y1:
        return f'M{x0} {y0} H{x1}'
    xm = (x0 + x1) / 2
    return f'M{x0} {y0} C{xm} {y0} {xm} {y1} {x1} {y1}'


o = []
o.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:g}" height="{H:g}" viewBox="0 0 {W:g} {H:g}" role="img" aria-labelledby="title desc">')
o.append('''  <title id="title">ACES-style color workflow in Engine</title>
  <desc id="desc">iPhone, Sony and ARRI sources are converted into a common scene-linear working space in Engine. Output transforms adapt the result for SDR, HDR and Export. The working space is ACEScg (AP1 primaries).</desc>
  <style>
    text{font-family:Inter,"Hiragino Sans","Noto Sans JP",sans-serif;font-weight:400}
    .label{font-size:25px;fill:#f7faff}
    .small{font-size:17px;fill:#becada}
    .sub{font-size:14px;fill:#becada}
    .stage{font-size:17px;fill:#94a6bd;letter-spacing:2px}
    .wire{fill:none;stroke:#94a6bd;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .icon{fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
  </style>
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#94a6bd" stroke-width="1.5"/></marker>
    <marker id="blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#a6cfff" stroke-width="1.5"/></marker>
    <marker id="mint" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#b9d9c5" stroke-width="1.5"/></marker>
    <marker id="lilac" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#e2bfff" stroke-width="1.5"/></marker>
  </defs>''')
o.append(f'  <text class="stage" x="{SRC_X}" y="30">INPUT</text>')
o.append(f'  <text class="stage" x="{eng_cx:g}" y="30" text-anchor="middle">WORKING SPACE</text>')
o.append(f'  <text class="stage" x="{dev_x:g}" y="30">OUTPUT</text>')

# Inputs: source -> input transform -> engine
o.append('  <g class="wire" marker-end="url(#arrow)">')
for c, p in zip(centers, port):
    o.append(f'    <path d="M{src_r} {c:g} H{src_r + A_SRC}"/>')
    o.append(f'    <path d="{bend(it_r, c, eng_x - 8, p)}"/>')
o.append('  </g>')
o.append('  <g fill="#222e3e" stroke="#94a6bd" stroke-width="1.2">')
for c in centers:
    o.append(f'    <rect x="{SRC_X}" y="{c - ROW_H / 2:g}" width="{SRC_W}" height="{ROW_H}" rx="8"/>')
    o.append(f'    <rect x="{it_x}" y="{c - BOX_H / 2:g}" width="{BOX_W}" height="{BOX_H}" rx="6"/>')
o.append('  </g>')
for c, (name, sub, color, icon) in zip(centers, SOURCES):
    o.append('  ' + icon(c))
    o.append(f'  <text class="label" x="104" y="{c - 2:g}">{name}</text>')
    o.append(f'  <text class="sub" x="104" y="{c + 22:g}">{sub}</text>')
o.append('  <g class="small" text-anchor="middle">')
for c in centers:
    o.append(f'    <text x="{it_x + BOX_W / 2:g}" y="{c - 5:g}">Input<tspan x="{it_x + BOX_W / 2:g}" dy="21">transform</tspan></text>')
o.append('  </g>')

# Engine: title, a scaled preview drawing, then the working-space labels.
ex, ey = eng_x, eng_top
k = PREVIEW_K
# The preview is drawn in its original 0-based coordinates (bbox x 54..222, y 61..155).
px0, py0 = eng_cx - (54 + 168 / 2) * k, ey + 44 - 61 * k
o.append(f'''  <rect x="{ex:g}" y="{ey:g}" width="{ENG_W}" height="{ENG_H}" rx="10" fill="#29384b" stroke="#a6cfff" stroke-width="1.5"/>
  <text x="{eng_cx:g}" y="{ey + 34:g}" text-anchor="middle" font-size="26" fill="#f7faff">Engine</text>
  <g transform="translate({px0:g} {py0:g}) scale({k})">
    <rect x="54" y="61" width="168" height="94" rx="4" fill="#182536" stroke="#60738c"/>
    <rect x="62" y="69" width="152" height="50" rx="2" fill="#2b4668"/>
    <path d="M62 119 102 79 136 109 166 89 214 119" fill="#a6cfff" fill-opacity=".65"/>
    <circle cx="192" cy="82" r="6" fill="#e2bfff"/>
    <path d="M62 126 H214 M62 138 H214" stroke="#60738c" stroke-width="1"/>
    <rect x="70" y="124" width="62" height="7" rx="2" fill="#a6cfff"/>
    <rect x="107" y="136" width="89" height="7" rx="2" fill="#b9d9c5"/>
    <path d="M147 122 V148" stroke="#f7faff" stroke-width="1.5"/>
  </g>
  <text x="{eng_cx:g}" y="{ey + 148:g}" text-anchor="middle" font-size="20" fill="#a6cfff">Scene-linear</text>
  <text class="small" x="{eng_cx:g}" y="{ey + 174:g}" text-anchor="middle">ACEScg (AP1)</text>''')

# Outputs: engine -> output transform -> device
o.append('  <g class="wire">')
for c, p, (_, color, _, marker, _) in zip(centers, port, OUTPUTS):
    o.append(f'    <path d="{bend(eng_r, p, ot_x - HEAD_GAP, c)}" stroke="{color}" marker-end="url(#{marker})"/>')
    o.append(f'    <path d="M{ot_r} {c:g} H{ot_r + A_OUT}" stroke="{color}" marker-end="url(#{marker})"/>')
o.append('  </g>')
for c, (_, color, fill, _, _) in zip(centers, OUTPUTS):
    o.append(f'  <rect x="{ot_x}" y="{c - BOX_H / 2:g}" width="{BOX_W}" height="{BOX_H}" rx="6" fill="{fill}" stroke="{color}"/>')
o.append('  <g font-size="17" text-anchor="middle">')
for c, (_, color, _, _, _) in zip(centers, OUTPUTS):
    o.append(f'    <text x="{ot_x + BOX_W / 2:g}" y="{c - 5:g}" fill="{color}">Output<tspan x="{ot_x + BOX_W / 2:g}" dy="21">transform</tspan></text>')
o.append('  </g>')
for c, (name, _, _, _, icon) in zip(centers, OUTPUTS):
    o.append('  ' + icon(dev_x, c))
    o.append(f'  <text class="label" x="{label_x:g}" y="{c + 9:g}">{name}</text>')
o.append('</svg>')

(P / 'aces-workflow.svg').write_text('\n'.join(o) + '\n')
print(f'{W:g} x {H:g}')
