"""生成 PWA 图标（192 / 512 / 512 maskable）与 Android 启动图标资源。"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "build" / "icon.png"
PUBLIC = ROOT / "public"
RES = ROOT / "android" / "app" / "src" / "main" / "res"

BG = (31, 43, 39, 255)  # #1F2B27


def rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def make_round(icon: Image.Image, size: int) -> Image.Image:
    img = icon.resize((size, size), Image.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def make_maskable(icon: Image.Image, size: int) -> Image.Image:
    """安全区约 80%，深绿底 + 居中图标，适配 Android 自适应图标裁切。"""
    canvas = Image.new("RGBA", (size, size), BG)
    inner = int(size * 0.72)
    img = icon.resize((inner, inner), Image.LANCZOS)
    canvas.paste(img, ((size - inner) // 2, (size - inner) // 2), img)
    return canvas


def main() -> None:
    icon = Image.open(SRC).convert("RGBA")

    # PWA
    icon.resize((192, 192), Image.LANCZOS).save(PUBLIC / "icon-192.png")
    icon.resize((512, 512), Image.LANCZOS).save(PUBLIC / "icon-512.png")
    make_maskable(icon, 512).save(PUBLIC / "icon-512-maskable.png")
    print("PWA icons written to", PUBLIC)

    if not RES.exists():
        print("android res dir not found, skip launcher icons")
        return

    # Android 传统图标
    legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for dpi, size in legacy.items():
        folder = RES / f"mipmap-{dpi}"
        folder.mkdir(parents=True, exist_ok=True)
        rounded = icon.resize((size, size), Image.LANCZOS)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(rounded, (0, 0), rounded_mask(size, int(size * 0.22)))
        out.save(folder / "ic_launcher.png")
        make_round(icon, size).save(folder / "ic_launcher_round.png")

    # Android 自适应图标前景（108dp 画布，中间 66dp 可见）
    fg = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
    for dpi, size in fg.items():
        folder = RES / f"mipmap-{dpi}"
        folder.mkdir(parents=True, exist_ok=True)
        canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        inner = int(size * 0.62)
        img = icon.resize((inner, inner), Image.LANCZOS)
        canvas.paste(img, ((size - inner) // 2, (size - inner) // 2), img)
        canvas.save(folder / "ic_launcher_foreground.png")

    print("Android launcher icons written to", RES)


if __name__ == "__main__":
    main()
