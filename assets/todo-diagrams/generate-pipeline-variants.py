"""Four layout studies; publish the selected first variant as video-pipeline.svg."""
from html import escape
from pathlib import Path
import subprocess

ROOT = Path(__file__).parent / "pipeline-variants"
ROOT.mkdir(exist_ok=True)
BG, FG, MUTED = "#10151d", "#f7faff", "#becada"
COLORS = ["#a6cfff", "#b9d9c5", "#e2bfff"]
FILLS = ["#2b4668", "#29463d", "#50375f"]


class Diagram:
    def __init__(self):
        self.p = ['<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="400" viewBox="0 0 1400 400"><style>text{font-family:Inter,"Hiragino Sans","Noto Sans JP",sans-serif}</style><defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1 8 5 1 9" fill="none" stroke="#b8c5d6" stroke-width="1.5"/></marker></defs>']
        self.rect(0, 0, 1400, 400, BG, r=0)

    def rect(self, x, y, w, h, fill, stroke="none", r=7):
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}"/>')

    def text(self, x, y, s, size=25, color=FG, anchor="middle"):
        self.p.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" text-anchor="{anchor}">{escape(s)}</text>')

    def line(self, d, arrow=False, color="#b8c5d6", dash=False):
        self.p.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="2"' + (' marker-end="url(#arrow)"' if arrow else '') + (' stroke-dasharray="5 6"' if dash else '') + '/>')

    def chunk(self, x, y, i, w=142, h=30):
        self.rect(x, y, w, h, FILLS[i], COLORS[i], 4)
        self.text(x + 23, y + h / 2 + 6, f"{i+1:02}", 18, COLORS[i])
        for j, width in enumerate([13, 21, 9]):
            self.rect(x + 46 + j * 27, y + h / 2 - 4, width, 8, COLORS[i], r=1)

    def segment(self, x, y):
        self.rect(x, y, 194, 166, "#222e3e", "#94a6bd")
        for dx in range(12, 185, 20):
            for dy in [10, 152]:
                self.rect(x+dx, y+dy, 7, 4, "#94a6bd", r=1)
        for i in range(3):
            self.chunk(x+26, y+28+i*35, i)

    def chunks(self, x, y, gap=52):
        for i in range(3):
            self.chunk(x, y+i*gap, i)

    def frame(self, x, y, w=172, h=102):
        self.rect(x, y, w, h, "#29384b", "#94a6bd", 5)
        self.rect(x+7, y+7, w-14, h-14, "#2b4668", r=2)
        self.p.append(f'<circle cx="{x+w-34}" cy="{y+28}" r="10" fill="#e2bfff"/>')
        self.p.append(f'<path d="M{x+7} {y+h-25} L{x+w*.3} {y+35} L{x+w*.57} {y+h-30} L{x+w*.74} {y+53} L{x+w-7} {y+h-15} V{y+h-7} H{x+7}Z" fill="#a6cfff"/>')

    def frames(self, x, y):
        for dx, dy in [(20, -20), (10, -10), (0, 0)]:
            self.frame(x+dx, y+dy)

    def gpu(self, x, y):
        for dx in range(18, 115, 24):
            self.line(f"M{x+dx} {y-12} V{y} M{x+dx} {y+112} V{y+124}", color="#94a6bd")
        for dy in range(20, 100, 24):
            self.line(f"M{x-12} {y+dy} H{x} M{x+128} {y+dy} H{x+140}", color="#94a6bd")
        self.rect(x, y, 128, 112, "#29384b", "#94a6bd")
        for row in range(3):
            for col in range(4):
                self.rect(x+14+col*26, y+16+row*28, 20, 20, "#2b4668", "#a6cfff", 3)

    def save(self, name):
        svg = ROOT / f"{name}.svg"
        svg.write_text("\n".join(self.p) + "</svg>\n")
        subprocess.run(["rsvg-convert", str(svg), "-o", str(svg.with_suffix(".png"))], check=True)


# 1: data are objects, operations live on arrows.
d = Diagram()
d.p[0] = d.p[0].replace('width="1400" height="400" viewBox="0 0 1400 400"', 'width="1322" height="225" viewBox="34 76 1322 225"')
for x, s in [(147, "HLS segment"), (487, "Encoded chunks"), (940, "VideoFrame"), (1264, "GPU")]:
    d.text(x, 105, s)
d.segment(50, 119)
d.chunks(416, 135)
d.frames(844, 166)
d.gpu(1200, 156)
d.line("M264 210 H392", True)
d.text(328, 177, "demux", 24)
d.text(328, 256, "取り出す", 20, MUTED)
d.line("M582 210 H818", True)
d.text(700, 163, "decode", 26, "#e2bfff")
d.text(700, 190, "WebCodecs", 19, MUTED)
d.text(700, 256, "圧縮データ → 画像", 20, MUTED)
d.line("M1058 210 H1172", True)
d.save("01-arrows")
# Transparent production SVG; PNG previews retain their dark background.
production = ROOT.parent.parent / "video-pipeline.svg"
production.write_text("\n".join([d.p[0], *d.p[2:]]) + "</svg>\n")
(ROOT.parent / "video-pipeline.png").write_bytes((ROOT / "01-arrows.png").read_bytes())

# 2: the two processes are visibly open tunnels, not data boxes.
d = Diagram()
d.text(125, 73, "HLS segment")
d.segment(28, 121)
d.text(490, 73, "Encoded chunks")
d.chunks(420, 137)
d.text(974, 73, "VideoFrame")
d.frames(880, 168)
d.text(1280, 73, "GPU")
d.gpu(1216, 158)
for x, w, title, sub in [(258, 116, "demux", "取り出す"), (620, 202, "decode", "WebCodecs")]:
    d.rect(x, 143, w, 128, "#191f2b", r=0)
    d.line(f"M{x} 279 V135 H{x+w} V279", color="#e2bfff")
    d.line(f"M{x+12} 271 V147 H{x+w-12} V271", color="#60738c")
    d.line(f"M{x-20} 211 H{x+w+20}", True)
    d.text(x+w/2, 112, title, 25, "#e2bfff")
    d.text(x+w/2, 319, sub, 21, MUTED)
d.line("M1092 211 H1187", True)
d.save("02-tunnels")

# 3: two-row comparison; grouped arrows avoid implying 1:1 decoder output.
d = Diagram()
d.text(75, 74, "圧縮データ", 23, MUTED, "start")
d.text(75, 292, "デコード後", 23, MUTED, "start")
d.segment(290, 30)
d.text(387, 224, "HLS segment", 22)
d.line("M510 113 H700", True)
d.text(605, 85, "demux", 24)
for i in range(3):
    d.chunk(750+i*164, 97, i)
d.text(985, 74, "Encoded chunks", 24)
d.line("M744 154 H1230", color="#60738c")
d.line("M985 154 V245", True)
d.text(1008, 198, "decode", 24, "#e2bfff", "start")
d.text(1008, 225, "WebCodecs", 19, MUTED, "start")
for i in range(3):
    d.frame(750+i*164, 270, 142, 86)
d.text(704, 319, "VideoFrame", 22, FG, "end")
d.line("M1232 313 H1270", True)
# GPU in this compact variant is a small output icon, scaled as a group.
d.p.append('<g transform="translate(1286 277) scale(.65)">')
d.gpu(0, 0)
d.p.append('</g>')
d.text(1328, 252, "GPU", 22)
d.save("03-comparison")

# 4: open the container and spread out the same numbered payloads.
d = Diagram()
d.text(145, 73, "HLS segment")
d.segment(48, 125)
d.text(355, 109, "demux", 26)
d.text(355, 324, "チャンクを取り出す", 21, MUTED)
for i in range(3):
    sy = 168+i*35
    ey = 138+i*70
    d.line(f"M216 {sy} L470 {ey}", True, COLORS[i])
    d.chunk(490, ey-15, i)
d.text(561, 73, "Encoded chunks")
d.line("M646 138 H668 V278 H646", color="#60738c")
d.line("M668 208 H880", True)
d.text(775, 166, "decode", 26, "#e2bfff")
d.text(775, 193, "WebCodecs", 19, MUTED)
d.text(985, 73, "VideoFrame")
d.frames(890, 163)
d.text(985, 324, "画像として扱える", 21, MUTED)
d.line("M1102 208 H1180", True)
d.gpu(1208, 152)
d.text(1272, 73, "GPU")
d.save("04-exploded")
