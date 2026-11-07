#!/usr/bin/env python3
"""Ghép ảnh chụp thô (screenshots/raw/<lang>/NN-route.png, 1320×2868) thành ảnh cửa hàng App Store:
nền xanh chính, tiêu đề 2 dòng phía trên, ảnh màn hình bo góc phía dưới. Kết quả: screenshots/store/<lang>/."""
import os, glob
from PIL import Image, ImageDraw, ImageFont

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1320, 2868
BLUE = (0x0B, 0x63, 0xCE)
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"

CAPTIONS = {
    "vi": {
        "welcome": "Chặn tới 10 triệu số làm phiền,\nai cũng dùng được",
        "home": "Một màn hình,\nthấy ngay đang được bảo vệ",
        "addBlock": "Một chữ x chặn cả dãy,\ntối đa 10 triệu số",
        "scan": "Chụp màn hình cuộc gọi,\napp tự tìm số làm phiền",
        "suggestions": "Gợi ý số gọi lặp lại,\nbạn chỉ cần duyệt",
        "loading": "Nạp thẳng vào\ndanh sách chặn của iPhone",
        "done": "Xong, các số đó\nkhông đổ chuông nữa",
        "list": "Danh sách rõ ràng,\nbỏ chặn một chạm",
        "community": "Dùng chung danh sách\ncủa cộng đồng",
        "communityDetail": "Xem rõ từng dãy số\ntrước khi tải về",
        "settings": "Tiếng Việt, tiếng Anh,\nhơn 230 quốc gia",
        "paywall": "10 triệu số, dùng thử 3 ngày,\nmua một lần 130.000₫",
    },
    "en": {
        "welcome": "Block up to 10 million\nnuisance numbers",
        "home": "One screen shows\nyou're protected",
        "addBlock": "One x blocks a whole range,\nup to 10 million numbers",
        "scan": "Screenshot your calls,\nthe app finds the spam",
        "suggestions": "Repeat callers suggested,\nyou just approve",
        "loading": "Loaded straight into\niPhone's block list",
        "done": "Done, those numbers\nnever ring again",
        "list": "A clear list,\nunblock with one tap",
        "community": "Share block lists\nwith the community",
        "communityDetail": "See every pattern\nbefore you download",
        "settings": "Vietnamese, English,\n230+ countries",
        "paywall": "10 million numbers, 3-day trial,\none-time purchase",
    },
}

def rounded(img, radius):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, img.width - 1, img.height - 1], radius=radius, fill=255)
    out = Image.new("RGBA", img.size)
    out.paste(img, (0, 0), mask)
    return out

font = ImageFont.truetype(FONT, 84)
for lang, captions in CAPTIONS.items():
    out_dir = os.path.join(root, "screenshots/store", lang)
    os.makedirs(out_dir, exist_ok=True)
    for path in sorted(glob.glob(os.path.join(root, "screenshots/raw", lang, "*.png"))):
        name = os.path.basename(path)
        route = name.split("-", 1)[1].rsplit(".", 1)[0]
        caption = captions.get(route)
        if caption is None:
            continue
        canvas = Image.new("RGB", (W, H), BLUE)
        d = ImageDraw.Draw(canvas)
        y = 150
        for line in caption.split("\n"):
            w = d.textlength(line, font=font)
            d.text(((W - w) / 2, y), line, font=font, fill=(255, 255, 255))
            y += 104
        shot = Image.open(path).convert("RGB")
        scale = 0.86
        sw, sh = int(W * scale), int(H * scale)
        shot = shot.resize((sw, sh), Image.LANCZOS)
        shot = rounded(shot, 110)
        # Viền trắng mỏng để tách khỏi nền.
        frame = Image.new("RGBA", (sw + 16, sh + 16), (255, 255, 255, 60))
        frame = rounded(frame, 118)
        x = (W - sw) // 2
        top = 420
        canvas.paste(frame, (x - 8, top - 8), frame)
        canvas.paste(shot, (x, top), shot)
        canvas.save(os.path.join(out_dir, name), "PNG")
    print(lang, len(os.listdir(out_dir)), "ảnh")
