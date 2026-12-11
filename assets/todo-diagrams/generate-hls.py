"""HLS concept diagram. Run with Python 3; SVG has a transparent background.

Structure: https://www.rfc-editor.org/rfc/rfc8216.html#section-2
Four-second segments and the two variants are illustrative.
Segments inside a playlist box represent referenced media files, not embedded data.
Audio, initialization segments, and playlist tags are omitted.
"""
from html import escape
from pathlib import Path

parts = ['''<svg xmlns="http://www.w3.org/2000/svg" width="1342" height="277" viewBox="28 96 1342 277" role="img" aria-labelledby="title desc">
<title id="title">HLS playlists and segments</title>
<desc id="desc">A master playlist references 480p SDR and 1080p HDR media playlists. Each box groups a playlist with its referenced segment files. Four-second intervals are illustrative.</desc>
<style>text{font-family:Inter,"Hiragino Sans","Noto Sans JP",sans-serif}</style>
<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1 8 5 1 9" fill="none" stroke="#b8c5d6" stroke-width="1.5"/></marker></defs>''']


def text(x, y, label, size=24, color="#f7faff", anchor="start", weight=400):
    parts.append(f'<text x="{x}" y="{y}" font-size="{size}" fill="{color}" text-anchor="{anchor}" font-weight="{weight}">{escape(label)}</text>')


def rect(x, y, w, h, fill, stroke="none", radius=8):
    parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}"/>')


def path(d, color="#b8c5d6", arrow=False, dash=False):
    parts.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="2"' + (' marker-end="url(#arrow)"' if arrow else '') + (' stroke-dasharray="4 7"' if dash else '') + '/>')



# The horizontal axis is shared by all variants.
for x, label in [(744, "0s"), (922, "4s"), (1100, "8s"), (1278, "12s")]:
    text(x, 119, label, 19, "#becada", "middle")

rect(40, 206, 284, 84, "#29384b", "#94a6bd")
text(182, 257, "master.m3u8", 28, anchor="middle", weight=500)
path("M324 248 H361")
path("M361 188 V308")

variants = [
    (135, "480p · SDR", "480p.m3u8", "#a6cfff", "#2b4668"),
    (255, "1080p · HDR", "1080p-hdr.m3u8", "#e2bfff", "#50375f"),
]
for y, label, filename, color, fill in variants:
    cy = y + 53
    path(f"M361 {cy} H396", arrow=True)
    rect(408, y, 950, 106, "#222e3e", color)
    text(438, cy - 5, label, 27, color, weight=500)
    text(438, cy + 28, filename, 21, "#e0e8f3")
    path(f"M712 {y + 12} V{y + 94}", "#60738c")
    for i, x in enumerate([752, 930, 1108]):
        sy = y + 12
        rect(x, sy, 162, 82, fill, color)
        # Repeated film-strip perforations identify these as media chunks.
        for dx in range(12, 152, 20):
            rect(x + dx, sy + 8, 7, 4, color, radius=1)
            rect(x + dx, sy + 70, 7, 4, color, radius=1)
        text(x + 81, sy + 49, f"seg {i + 1:02}", 25, color, "middle", 500)
    text(1320, cy + 8, "…", 30, "#becada", "middle")

parts.append("</svg>")
Path(__file__).with_name("hls.svg").write_text("\n".join(parts) + "\n")
