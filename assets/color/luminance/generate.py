"""Photo luminance scale. Run with Python, Matplotlib and NumPy.

Photos/prompts and numeric assumptions: photos.json.
The grayscale strip is a visual guide, not calibrated display output.
"""
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.colors import LinearSegmentedColormap
import numpy as np

ROOT = Path(__file__).resolve().parent
font = Path('/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc')
if font.exists():
    font_manager.fontManager.addfont(font)
    plt.rcParams['font.family'] = font_manager.FontProperties(fname=font).get_name()
else:
    plt.rcParams['font.family'] = ['Noto Sans CJK JP', 'sans-serif']
plt.rcParams.update({'font.size': 20, 'text.color': '#252830',
                     'svg.fonttype': 'path', 'svg.hashsalt': 'fec2026-luminance'})

W, H = 1800, 400
AXIS_LEFT, AXIS_RIGHT = 60, 1740
fig = plt.figure(figsize=(W / 100, H / 100), dpi=100)
canvas = fig.add_axes([0, 0, 1, 1])
canvas.set(xlim=(0, W), ylim=(H, 0))
canvas.axis('off')

def txt(x, y, label, **kwargs):
    canvas.text(x, y, label, ha='center', va='center', **kwargs)

def x_at(exponent):
    return AXIS_LEFT + (exponent + 5) / 15 * (AXIS_RIGHT - AXIS_LEFT)

samples = [
    ('night-sky', '月のない夜空', -4),
    ('moonlit-ground', '月明かりの地面', -2),
    ('indoor-paper', '室内の白い紙', 2),
    ('bright-cloud', '日なたの白い雲', 4),
    ('sun', '太陽の表面', 9),
]
for image_id, label, exponent in samples:
    center = x_at(exponent)
    photo = fig.add_axes([(center - 90)/W, (H - 140)/H, 180/W, 120/H])
    photo.imshow(plt.imread(ROOT / f'{image_id}.png'))
    photo.axis('off')
    txt(center, 175, label, fontsize=20)
    canvas.plot([center, center], [201, 240],
                color='#626773', linewidth=1.2)

cmap = LinearSegmentedColormap.from_list('dark-to-light', ['#11151d', '#fafafa'])
canvas.imshow(np.linspace(0, 1, 1200)[None, :], cmap=cmap,
              extent=[AXIS_LEFT, AXIS_RIGHT, 278, 254], aspect='auto')
canvas.add_patch(plt.Rectangle((AXIS_LEFT, 254), AXIS_RIGHT - AXIS_LEFT, 24, fill=False,
                              edgecolor='#c7cbd2', linewidth=.7))
for exponent in range(-5, 11):
    x = x_at(exponent)
    canvas.plot([x, x], [278, 290], color='#a1a7b0', linewidth=1)
    if exponent in [-4, -2, 0, 2, 4, 6, 8, 10]:
        txt(x, 318, rf'$10^{{{exponent}}}$', fontsize=23)

# sRGB reference display black/white: 0.2–80 cd/m², including veiling glare.
# https://registry.color.org/rgb-registry/srgb
srgb_left, srgb_right = x_at(np.log10(.2)), x_at(np.log10(80))
canvas.add_patch(plt.Rectangle((srgb_left, 248), srgb_right - srgb_left, 36,
                              fill=False, edgecolor='#c0392b', linewidth=2, zorder=5))
txt((srgb_left + srgb_right) / 2, 230, 'sRGBの範囲',
    fontsize=19, color='#c0392b')
txt(900, 375, '輝度 (cd/m² = nit)  ·  対数目盛', fontsize=22)

fig.savefig(ROOT / 'luminance-photos.svg', transparent=True, metadata={
    'Date': None, 'Title': '身近なものの輝度',
    'Description': 'Illustrative luminance orders of magnitude, cd/m². '
                   'Generated photographs, not photometric measurements. See photos.json.',
})
fig.savefig(ROOT / 'luminance-photos.png', facecolor='white')
plt.close(fig)
