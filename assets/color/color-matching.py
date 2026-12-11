"""Plot tabulated CIE 1931 RGB CMFs. Run with Python + matplotlib + numpy.

Data: Colour 0.4.6, Wright & Guild 1931 2 Degree RGB CMFs (5 nm).
https://github.com/colour-science/colour/blob/v0.4.6/colour/colorimetry/datasets/cmfs.py
Reference: Broadbent (2009), Calculation from the Original Experimental Data
of the CIE 1931 RGB Standard Observer Spectral Chromaticity Co-Ordinates and
Color Matching Functions. See cie-rgb-LICENSE.txt for the dataset license.
Values use the source normalization unchanged; lines connect samples.
These are CIE RGB matching coefficients, not sRGB or cone sensitivities.
"""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
import numpy as np

ROOT = Path(__file__).resolve().parent
FONT = Path("/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc")
if FONT.exists():
    font_manager.fontManager.addfont(FONT)
    plt.rcParams["font.family"] = font_manager.FontProperties(fname=FONT).get_name()
else:
    plt.rcParams["font.family"] = ["Noto Sans CJK JP", "sans-serif"]
plt.rcParams.update({
    "font.size": 19,
    "text.color": "#252830",
    "axes.labelcolor": "#252830",
    "xtick.color": "#626773",
    "ytick.color": "#626773",
    "svg.fonttype": "path",
    "svg.hashsalt": "fec2026-cie-rgb",
})

data = np.genfromtxt(ROOT / "cie-rgb-1931.csv", delimiter=",", names=True)
wl = data["wavelength_nm"]
fig, ax = plt.subplots(figsize=(16, 8.5), dpi=100)
fig.subplots_adjust(left=.105, right=.975, bottom=.20, top=.88)
ax.set_xlim(380, 780)
ax.set_ylim(-.12, .40)
ax.set_xticks(np.arange(400, 751, 50))
ax.set_yticks([-.1, 0, .1, .2, .3, .4])
ax.set_yticklabels(["−0.1", "0", "0.1", "0.2", "0.3", "0.4"])
ax.set_xlabel("波長 (nm)", labelpad=16)
ax.set_ylabel("等色に必要な原刺激の量（相対値）", labelpad=18)
ax.grid(axis="y", color="#e6e8ec", linewidth=1)
ax.set_axisbelow(True)
for side in ["top", "right"]:
    ax.spines[side].set_visible(False)
for side in ["bottom", "left"]:
    ax.spines[side].set_color("#c7cbd2")
ax.tick_params(length=0, pad=12)
ax.axhline(0, color="#707783", linewidth=1.5)

colors = {"r_bar": "#cf3e48", "g_bar": "#198653", "b_bar": "#306cce"}
for key, label in [("b_bar", "B"), ("g_bar", "G"), ("r_bar", "R")]:
    values = data[key]
    ax.plot(wl, values, color=colors[key], linewidth=3.5,
            solid_capstyle="round", solid_joinstyle="round")
    peak = np.argmax(values)
    ax.text(wl[peak], values[peak] + .018, label, ha="center",
            fontsize=25, weight="bold", color=colors[key])

ax.fill_between(wl, data["r_bar"], 0, where=data["r_bar"] < 0,
                interpolate=True, color=colors["r_bar"], alpha=.09)
fig.text(.105, .95, "CIE 1931 RGB 等色関数", fontsize=24, weight="bold")

fig.savefig(ROOT / "cie-rgb-cmf.svg", transparent=True, metadata={
    "Date": None,
    "Title": "CIE 1931 RGB 等色関数",
    "Description": "Wright & Guild 1931, 2 degree, 380–780 nm, 5 nm samples. "
                   "Original source normalization; no channel rescaling. "
                   "Negative values mean adding that primary to the test field.",
    "Source": "https://github.com/colour-science/colour/blob/v0.4.6/colour/colorimetry/datasets/cmfs.py",
})
fig.savefig(ROOT / "cie-rgb-cmf.png", facecolor="white")
plt.close(fig)
