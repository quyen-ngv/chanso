#!/usr/bin/env python3
"""Vẽ icon app 1024×1024: nền xanh chính, khiên trắng có dấu tích xanh (giống màn chào mừng)."""
import os
from PIL import Image, ImageDraw

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, "Resources/Assets.xcassets/AppIcon.appiconset/icon.png")

S = 1024
img = Image.new("RGB", (S, S), (0x0B, 0x63, 0xCE))
d = ImageDraw.Draw(img)

# Khiên: đỉnh phẳng, hai cạnh thẳng, đáy cong về một mũi.
cx, top, w, h = S / 2, 180, 560, 680
left, right = cx - w / 2, cx + w / 2
shield = [
    (left, top), (right, top),
    (right, top + h * 0.52),
    (cx, top + h),
    (left, top + h * 0.52),
]
# Bo mềm bằng cách vẽ đa giác rồi các vòng tròn ở góc trên.
d.polygon(shield, fill=(255, 255, 255))
r = 40
d.ellipse([left - 0, top - 0, left + 2 * r, top + 2 * r], fill=(255, 255, 255))
d.ellipse([right - 2 * r, top, right, top + 2 * r], fill=(255, 255, 255))

# Dấu tích xanh, nét dày, đầu tròn.
blue = (0x0B, 0x63, 0xCE)
pts = [(cx - 150, top + 330), (cx - 40, top + 440), (cx + 170, top + 215)]
d.line(pts, fill=blue, width=78, joint="curve")
for p in pts:
    d.ellipse([p[0] - 39, p[1] - 39, p[0] + 39, p[1] + 39], fill=blue)

img.save(out, "PNG")
print("Đã ghi", out)
