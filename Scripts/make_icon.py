#!/usr/bin/env python3
"""Xuất icon app từ Resources/icon-source.svg (lấy nguyên biểu tượng ở màn Chào mừng trên canvas).
Dùng Quick Look của macOS để rasterize, rồi bỏ kênh alpha vì App Store không nhận icon có alpha."""
import os, shutil, subprocess, tempfile
from PIL import Image

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
svg = os.path.join(root, "Resources/icon-source.svg")
out = os.path.join(root, "Resources/Assets.xcassets/AppIcon.appiconset/icon.png")

tmp = tempfile.mkdtemp()
subprocess.run(["qlmanage", "-t", "-s", "1024", "-o", tmp, svg], check=True, capture_output=True)
png = os.path.join(tmp, "icon-source.svg.png")

img = Image.open(png).convert("RGBA")
flat = Image.new("RGB", img.size, (0x0B, 0x63, 0xCE))
flat.paste(img, mask=img.split()[3])
flat = flat.resize((1024, 1024), Image.LANCZOS)
flat.save(out, "PNG")
shutil.rmtree(tmp, ignore_errors=True)
print("Đã ghi", out)
