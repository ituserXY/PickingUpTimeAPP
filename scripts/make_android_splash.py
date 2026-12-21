"""生成 Android 启动图（深绿底 + 品牌标识），覆盖 Capacitor 默认模板的 splash.png。"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
ICON = ROOT / "build" / "icon.png"

BG = (31, 43, 39)
ACCENT = (226, 99, 69)
CREAM = (246, 241, 230)
MUTED = (152, 165, 158)

FONT_SERIF = "C:/Windows/Fonts/simsun.ttc"
FONT_SANS = "C:/Windows/Fonts/msyh.ttc"

SPLASHES = {
    "drawable/splash.png": (480, 320),
    "drawable-port-mdpi/splash.png": (320, 480),
    "drawable-port-hdpi/splash.png": (480, 800),
    "drawable-port-xhdpi/splash.png": (720, 1280),
    "drawable-port-xxhdpi/splash.png": (960, 1600),
    "drawable-port-xxxhdpi/splash.png": (1280, 1920),
    "drawable-land-mdpi/splash.png": (480, 320),
    "drawable-land-hdpi/splash.png": (800, 480),
    "drawable-land-xhdpi/splash.png": (1280, 720),
    "drawable-land-xxhdpi/splash.png": (1600, 960),
    "drawable-land-xxxhdpi/splash.png": (1920, 1280),
}


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def draw_glow(base: Image.Image, cx: int, cy: int, radius: int, color: tuple[int, int, int], alpha: int) -> None:
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    steps = 14
    for i in range(steps, 0, -1):
        r = int(radius * i / steps)
        a = int(alpha * (1 - i / steps) ** 1.6)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(*color, a))
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius * 0.16))
    base.alpha_composite(overlay)


def make_splash(w: int, h: int) -> Image.Image:
    img = Image.new("RGBA", (w, h), (*BG, 255))
    m = min(w, h)
    # 右上角暖色光晕 + 左下角绿色光晕，呼应应用主视觉
    draw_glow(img, int(w * 0.86), int(h * 0.14), int(m * 0.85), ACCENT, 110)
    draw_glow(img, int(w * 0.08), int(h * 0.95), int(m * 0.8), (62, 124, 104), 90)

    # 底部细装饰环
    ring = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rr = int(m * 0.62)
    rd.ellipse((int(w * 0.86) - rr, int(h * 0.14) - rr, int(w * 0.86) + rr, int(h * 0.14) + rr), outline=(255, 255, 255, 26), width=max(1, m // 320))
    rr2 = int(m * 0.84)
    rd.ellipse((int(w * 0.86) - rr2, int(h * 0.14) - rr2, int(w * 0.86) + rr2, int(h * 0.14) + rr2), outline=(255, 255, 255, 16), width=max(1, m // 320))
    img.alpha_composite(ring)

    # 品牌图标
    icon = Image.open(ICON).convert("RGBA")
    icon_size = int(m * 0.27)
    icon = icon.resize((icon_size, icon_size), Image.LANCZOS)
    ix = (w - icon_size) // 2
    iy = int(h * 0.5 - m * 0.27)
    img.alpha_composite(icon, (ix, iy))

    draw = ImageDraw.Draw(img)
    # 品牌名
    name_size = int(m * 0.13)
    f_name = load_font(FONT_SERIF, name_size)
    name = "拾 光"
    bbox = draw.textbbox((0, 0), name, font=f_name)
    tw = bbox[2] - bbox[0]
    ty = iy + icon_size + int(m * 0.075)
    draw.text(((w - tw) // 2 - bbox[0], ty), name, font=f_name, fill=(*CREAM, 255))

    # 英文副标（手动字距）
    sub_size = max(9, int(m * 0.028))
    f_sub = load_font(FONT_SANS, sub_size)
    sub = "S H I G U A N G"
    sb = draw.textbbox((0, 0), sub, font=f_sub)
    sw = sb[2] - sb[0]
    sy = ty + name_size + int(m * 0.035)
    draw.text(((w - sw) // 2 - sb[0], sy), sub, font=f_sub, fill=(*MUTED, 255))

    # 标语
    tag_size = max(10, int(m * 0.033))
    f_tag = load_font(FONT_SANS, tag_size)
    tag = "把今天，过成自己想要的样子"
    tb = draw.textbbox((0, 0), tag, font=f_tag)
    tag_w = tb[2] - tb[0]
    draw.text(((w - tag_w) // 2 - tb[0], sy + sub_size + int(m * 0.05)), tag, font=f_tag, fill=(196, 209, 202, 255))

    return img.convert("RGB")


def main() -> None:
    for rel, (w, h) in SPLASHES.items():
        out = RES / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        make_splash(w, h).save(out)
    print("Android splash images written to", RES)


if __name__ == "__main__":
    main()
