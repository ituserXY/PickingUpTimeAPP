"""生成官网社交分享封面图 og.png（1200 x 630）。"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "website" / "assets" / "og.png"
ICON = ROOT / "build" / "icon.png"
SHOT = ROOT / "docs" / "screenshots" / "today.png"

W, H = 1200, 630
BG = (25, 37, 33)
ACCENT = (226, 99, 69)
CREAM = (246, 241, 230)
MUTED = (164, 177, 170)
SERIF = "C:/Windows/Fonts/simsun.ttc"
SANS = "C:/Windows/Fonts/msyh.ttc"
SANS_B = "C:/Windows/Fonts/msyhbd.ttc"


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def glow(base: Image.Image, cx: int, cy: int, radius: int, color: tuple[int, int, int], alpha: int) -> None:
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    steps = 16
    for i in range(steps, 0, -1):
        r = int(radius * i / steps)
        a = int(alpha * (1 - i / steps) ** 1.6)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*color, a))
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius * 0.14))
    base.alpha_composite(overlay)


def rounded(img: Image.Image, radius: int) -> Image.Image:
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.size[0] - 1, img.size[1] - 1), radius=radius, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main() -> None:
    img = Image.new("RGBA", (W, H), (*BG, 255))
    glow(img, 1100, 40, 560, ACCENT, 130)
    glow(img, 60, 640, 520, (62, 124, 104), 120)

    d = ImageDraw.Draw(img)
    # 细装饰环
    for r, a in ((520, 22), (400, 30)):
        d.ellipse((1090 - r, 30 - r, 1090 + r, 30 + r), outline=(255, 255, 255, a), width=2)

    # 左侧品牌区
    icon = Image.open(ICON).convert("RGBA").resize((92, 92), Image.LANCZOS)
    img.alpha_composite(icon, (72, 64))
    f_brand = font(SERIF, 46)
    d.text((182, 72), "拾光", font=f_brand, fill=(*CREAM, 255))
    f_en = font(SANS, 15)
    d.text((184, 132), "S H I G U A N G", font=f_en, fill=(*MUTED, 255))

    f_title = font(SERIF, 58)
    d.text((72, 214), "把今天，", font=f_title, fill=(*CREAM, 255))
    d.text((72, 296), "过成自己想要的样子。", font=f_title, fill=(*CREAM, 255))

    f_sub = font(SANS, 24)
    d.text((76, 400), "待办清单 · 日历日程 · 长短期目标规划", font=f_sub, fill=(*MUTED, 255))

    # 标签
    f_chip = font(SANS_B, 19)
    chips = ["Windows", "Android", "网页版"]
    chip_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    cd = ImageDraw.Draw(chip_layer)
    x = 76
    for c in chips:
        tw = cd.textbbox((0, 0), c, font=f_chip)[2]
        cd.rounded_rectangle((x, 468, x + tw + 36, 512), radius=22, fill=(255, 255, 255, 26), outline=(255, 255, 255, 70), width=1)
        cd.text((x + 18, 478), c, font=f_chip, fill=(*CREAM, 255))
        x += tw + 36 + 14
    img.alpha_composite(chip_layer)
    d = ImageDraw.Draw(img)

    d.text((76, 556), "免费使用 · 无需注册 · 数据只保存在本机", font=font(SANS, 19), fill=(*MUTED, 255))

    # 右侧应用截图
    shot = Image.open(SHOT).convert("RGB")
    sw, sh = 560, 350
    shot = shot.resize((sw, sh), Image.LANCZOS)
    card = rounded(shot, 18)
    # 阴影
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((648, 168, 648 + sw, 168 + sh), radius=18, fill=(0, 0, 0, 150))
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))
    img.alpha_composite(shadow)
    # 外框
    d.rounded_rectangle((638, 148, 638 + sw + 20, 148 + sh + 20), radius=28, fill=(255, 255, 255, 26), outline=(255, 255, 255, 52), width=2)
    img.alpha_composite(card, (648, 158))

    # 悬浮小卡
    f_small = font(SANS_B, 17)
    d.rounded_rectangle((590, 452, 760, 500), radius=16, fill=(250, 247, 242, 242))
    d.ellipse((606, 466, 626, 486), fill=(*ACCENT, 255))
    d.text((636, 466), "今日进度 43%", font=f_small, fill=(31, 43, 39, 255))

    img.convert("RGB").save(OUT, quality=92)
    print("og written:", OUT, OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
