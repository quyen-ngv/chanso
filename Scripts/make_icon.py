#!/usr/bin/env python3
"""Vẽ icon app 1024×1024: nền xanh chính, khiên vẽ nét viền trắng, dấu tích trắng ở giữa.
Vẽ ở 4096 rồi thu nhỏ để nét mịn."""
import math, os
from PIL import Image, ImageDraw

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, "Resources/Assets.xcassets/AppIcon.appiconset/icon.png")

K = 4            # hệ số vẽ lớn
S = 1024 * K
BLUE = (0x0B, 0x63, 0xCE)
WHITE = (255, 255, 255)

img = Image.new("RGB", (S, S), BLUE)
d = ImageDraw.Draw(img)

def P(x, y): return (x * K, y * K)

def bezier(p0, p1, p2, n=40):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1])
            for t in (i / n for i in range(n + 1))]

def arc(cx, cy, r, a0, a1, n=24):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

# Hình khiên (toạ độ 1024): đỉnh phẳng bo góc, hai cạnh hơi cong ra ngoài rồi thu về mũi dưới bo tròn.
cx, top, bottom = 512, 236, 800
half = 212          # nửa chiều rộng
rc = 46             # bo góc trên
path = []
path += arc(cx - half + rc, top + rc, rc, 180, 270)          # góc trên trái
path += arc(cx + half - rc, top + rc, rc, 270, 360)          # góc trên phải
tip_r = 64
tip_cy = bottom - tip_r
ex, ey = tip_r * math.cos(math.radians(30)), tip_r * math.sin(math.radians(30))
path += bezier((cx + half, top + rc), (cx + half + 8, 600), (cx + ex, tip_cy + ey))  # cạnh phải cong về mũi
path += arc(cx, tip_cy, tip_r, 30, 150)                       # mũi dưới bo tròn
path += bezier((cx - ex, tip_cy + ey), (cx - half - 8, 600), (cx - half, top + rc))  # cạnh trái
path.append(path[0])

pts = [P(x, y) for x, y in path]
stroke = 54
d.line(pts, fill=WHITE, width=stroke * K, joint="curve")
for x, y in pts[:: max(1, len(pts) // 60)]:
    r = stroke * K / 2
    d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)

# Dấu tích.
tick = [P(412, 500), P(486, 574), P(624, 418)]
tw = 54
d.line(tick, fill=WHITE, width=tw * K, joint="curve")
for x, y in tick:
    r = tw * K / 2
    d.ellipse([x - r, y - r, x + r, y + r], fill=WHITE)

img = img.resize((1024, 1024), Image.LANCZOS)
img.save(out, "PNG")
print("Đã ghi", out)
