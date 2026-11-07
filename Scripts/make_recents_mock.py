#!/usr/bin/env python3
"""Vẽ ảnh giả màn "Gần đây" của ứng dụng Điện thoại (bộ lọc Cuộc gọi nhỡ) với số mẫu, 1320×2868,
rồi ghép ảnh cửa hàng "chụp màn hình cuộc gọi nhỡ → nhập vào Chanso": ảnh Gần đây bên trái, mũi tên,
màn gợi ý của Chanso bên phải. Kết quả: screenshots/store/<lang>/04b-import.png"""
import os
from PIL import Image, ImageDraw, ImageFont

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1320, 2868
F = "/System/Library/Fonts/Supplemental/Arial.ttf"
FB = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
RED = (0xFF, 0x3B, 0x30)
GRAY = (0x8E, 0x8E, 0x93)
BLUE = (0x0B, 0x63, 0xCE)

TEXT = {
    "vi": {"title": "Gần đây", "all": "Tất cả", "missed": "Cuộc gọi nhỡ", "edit": "Sửa", "today": "Hôm nay",
           "rows": [("0111 899 123 (2)", "Việt Nam", "09:12"), ("0112 123 456 (2)", "Việt Nam", "08:40"),
                    ("0111 899 456", "Việt Nam", "Hôm qua"), ("0111 123 456 (2)", "Việt Nam", "Hôm qua"),
                    ("0112 123 789", "Việt Nam", "Thứ Ba"), ("0111 899 789", "Việt Nam", "Thứ Ba"),
                    ("0113 555 777", "Việt Nam", "Thứ Hai"), ("0114 111 222", "Việt Nam", "Thứ Hai")]},
    "en": {"title": "Recents", "all": "All", "missed": "Missed", "edit": "Edit", "today": "Today",
           "rows": [("0111 899 123 (2)", "Vietnam", "9:12 AM"), ("0112 123 456 (2)", "Vietnam", "8:40 AM"),
                    ("0111 899 456", "Vietnam", "Yesterday"), ("0111 123 456 (2)", "Vietnam", "Yesterday"),
                    ("0112 123 789", "Vietnam", "Tuesday"), ("0111 899 789", "Vietnam", "Tuesday"),
                    ("0113 555 777", "Vietnam", "Monday"), ("0114 111 222", "Vietnam", "Monday")]},
}

def recents(lang):
    t = TEXT[lang]
    img = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(img)
    f = lambda size, bold=False: ImageFont.truetype(FB if bold else F, size)
    d.text((110, 90), "9:41", font=f(54, True), fill=(0, 0, 0))
    # bộ chọn Tất cả / Cuộc gọi nhỡ
    d.rounded_rectangle([420, 180, 900, 290], radius=40, fill=(0xEE, 0xEE, 0xF0))
    d.rounded_rectangle([664, 190, 890, 280], radius=36, fill=(255, 255, 255))
    d.text((470, 206), t["all"], font=f(46), fill=(0, 0, 0))
    d.text((700, 206), t["missed"], font=f(46, True), fill=(0, 0, 0))
    d.text((1120, 206), t["edit"], font=f(46), fill=(0x1E, 0x90, 0xFF))
    d.text((80, 360), t["title"], font=f(104, True), fill=(0, 0, 0))
    d.text((80, 520), t["today"], font=f(44), fill=GRAY)
    y = 600
    for number, sub, when in t["rows"]:
        d.ellipse([80, y + 30, 100, y + 50], fill=RED)
        d.text((140, y), number, font=f(58), fill=RED)
        d.text((140, y + 80), sub, font=f(42), fill=GRAY)
        ww = d.textlength(when, font=f(44))
        d.text((1150 - ww, y + 20), when, font=f(44), fill=GRAY)
        d.ellipse([1180, y + 10, 1240, y + 70], outline=(0x1E, 0x90, 0xFF), width=4)
        d.text((1202, y + 18), "i", font=f(44), fill=(0x1E, 0x90, 0xFF))
        y += 180
        d.line([140, y - 20, 1240, y - 20], fill=(0xE5, 0xE5, 0xEA), width=3)
    # thanh tab của ứng dụng Điện thoại
    d.rectangle([0, 2640, W, H], fill=(0xF9, 0xF9, 0xF9))
    d.line([0, 2640, W, 2640], fill=(0xD1, 0xD1, 0xD6), width=3)
    labels = {"vi": ["Mục ưa thích", "Gần đây", "Danh bạ", "Bàn phím", "Thư thoại"],
              "en": ["Favorites", "Recents", "Contacts", "Keypad", "Voicemail"]}[lang]
    for i, lab in enumerate(labels):
        x = 132 + i * 264
        col = (0x1E, 0x90, 0xFF) if i == 1 else GRAY
        d.ellipse([x - 36, 2680, x + 36, 2752], fill=col)
        lw = d.textlength(lab, font=f(34))
        d.text((x - lw / 2, 2770), lab, font=f(34), fill=col)
    return img

def rounded(img, radius):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
    out = Image.new("RGBA", img.size); out.paste(img, (0, 0), mask); return out

CAP = {"vi": "Chụp màn hình Cuộc gọi nhỡ,\nChanso tự tìm số làm phiền",
       "en": "Screenshot your missed calls,\nChanso finds the spam"}

for lang in ["vi", "en"]:
    rec = recents(lang)
    rec.save(os.path.join(root, f"screenshots/raw/{lang}/00-recents-mock.png"))
    canvas = Image.new("RGB", (W, H), BLUE)
    d = ImageDraw.Draw(canvas)
    font = ImageFont.truetype(FB, 84)
    y = 150
    for line in CAP[lang].split("\n"):
        w = d.textlength(line, font=font); d.text(((W - w) / 2, y), line, font=font, fill=(255, 255, 255)); y += 104
    sug = Image.open(os.path.join(root, f"screenshots/raw/{lang}/05-suggestions.png")).convert("RGB")
    scale = 0.5
    sw, sh = int(W * scale), int(H * scale)
    left = rounded(rec.resize((sw, sh), Image.LANCZOS), 70)
    right = rounded(sug.resize((sw, sh), Image.LANCZOS), 70)
    top = 460
    # Mũi tên nằm trong khoảng trống dưới ảnh Gần đây, không đè lên ảnh nào.
    ax, ay = 150, top + sh + 170
    d.line([(ax, ay), (ax + 300, ay)], fill=(255, 255, 255), width=28)
    d.polygon([(ax + 300, ay - 70), (ax + 420, ay), (ax + 300, ay + 70)], fill=(255, 255, 255))
    canvas.paste(left, (40, top), left)
    canvas.paste(right, (W - sw - 40, top + 520), right)
    canvas.save(os.path.join(root, f"screenshots/store/{lang}/04b-import.png"), "PNG")
    print(lang, "ok")
