"""Build small website font subsets (serif + sans) from the full Noto CJK variable fonts.

Sources: Google Fonts repo (OFL) NotoSerifSC[wght].ttf / NotoSansSC[wght].ttf, placed in
.tmp/fonts-src/ by the build notes below. We subset them to only the characters that
appear on the marketing site (plus ASCII + common punctuation), keeping the variable
weight axis, so the site ships two compact woff2 files instead of 100+ chunks.

Download sources (one-off, ~42 MB):
  curl -L -o .tmp/fonts-src/NotoSerifSC.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf"
  curl -L -o .tmp/fonts-src/NotoSansSC.ttf  "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf"

Usage: python scripts/make_site_fonts.py
"""
from __future__ import annotations

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / ".tmp" / "fonts-src"
OUT_DIR = ROOT / "website" / "fonts"
TEXT_SOURCES = [ROOT / "website" / "index.html", ROOT / "website" / "main.js"]

EXTRA_CHARS = (
    "".join(chr(c) for c in range(0x20, 0x7F))
    + "，。、；：？！“”‘’（）《》【】—…·～￥×÷≥≤→←↑↓°№©®™•"
    + "0123456789"
    + "拾光把今天过成自己想要的样子"
)


def collect_text() -> str:
    chars: set[str] = set(EXTRA_CHARS)
    for path in TEXT_SOURCES:
        if path.exists():
            chars.update(path.read_text(encoding="utf-8"))
    chars = {c for c in chars if c >= " " and c not in "\x7f"}
    return "".join(sorted(chars))


def build(src_name: str, out_name: str, text: str) -> None:
    src = SRC_DIR / src_name
    if not src.exists():
        raise SystemExit(f"missing source font: {src} (see module docstring for download commands)")
    font = TTFont(str(src))

    options = Options()
    options.layout_features = ["*"]
    options.hinting = False
    options.desubroutinize = True
    options.drop_tables += ["DSIG"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    # keep variable axes (fvar / gvar / HVAR / MVAR / avar / STAT)
    subsetter = Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / out_name
    font.flavor = "woff2"
    font.save(str(out_path))
    size = out_path.stat().st_size
    print(f"{src_name} -> {out_path.relative_to(ROOT)}  {size/1024:.1f} KB  ({len(text)} chars requested)")


def main() -> None:
    text = collect_text()
    print(f"unique characters: {len(text)}")
    build("NotoSerifSC.ttf", "serif-subset.woff2", text)
    build("NotoSansSC.ttf", "sans-subset.woff2", text)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001
        print("font subset build failed:", exc, file=sys.stderr)
        raise
