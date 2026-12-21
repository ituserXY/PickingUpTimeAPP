from PIL import Image, ImageDraw
import math, os

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# Background rounded square with vertical gradient
bg = Image.new('RGBA', (S, S), (0, 0, 0, 0))
bd = ImageDraw.Draw(bg)
for y in range(S):
    t = y / S
    r = int(31 + (18 - 31) * t)
    g = int(50 + (32 - 50) * t)
    b = int(44 + (29 - 44) * t)
    bd.line([(0, y), (S, y)], fill=(r, g, b, 255))
mask = Image.new('L', (S, S), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([0, 0, S - 1, S - 1], radius=228, fill=255)
img.paste(bg, (0, 0), mask)
d = ImageDraw.Draw(img)

# Soft decorative rings
for i, alpha in [(0, 34), (1, 22)]:
    off = 70 + i * 78
    d.ellipse([S - 500 - off, -off + 80, S + 160 - off, 660 - off], outline=(247, 238, 220, alpha), width=10)

# Sun
sun = Image.new('RGBA', (S, S), (0, 0, 0, 0))
sd = ImageDraw.Draw(sun)
sd.ellipse([560, 130, 850, 420], fill=(232, 122, 86, 255))
# subtle highlight
sd.ellipse([600, 160, 770, 330], fill=(245, 155, 112, 255))
img.alpha_composite(sun)

# Paper / calendar card
card = Image.new('RGBA', (S, S), (0, 0, 0, 0))
cd = ImageDraw.Draw(card)
cd.rounded_rectangle([178, 296, 706, 846], radius=92, fill=(250, 245, 234, 255))
# coral header strip inside card
cd.rounded_rectangle([178, 296, 706, 486], radius=92, fill=(226, 99, 69, 255))
cd.rectangle([178, 410, 706, 486], fill=(226, 99, 69, 255))
# rings
for x in (308, 576):
    cd.rounded_rectangle([x - 26, 244, x + 26, 366], radius=26, fill=(247, 238, 220, 255))
# lines
cd.rounded_rectangle([250, 566, 520, 600], radius=17, fill=(196, 183, 160, 255))
cd.rounded_rectangle([250, 650, 450, 684], radius=17, fill=(212, 200, 178, 255))
cd.rounded_rectangle([250, 734, 386, 768], radius=17, fill=(222, 212, 193, 255))
# check circle
cd.ellipse([516, 560, 660, 704], fill=(46, 104, 86, 255))
cd.line([(552, 632), (588, 668), (654, 594)], fill=(250, 245, 234, 255), width=26, joint='curve')
img.alpha_composite(card)

# small sparkle dots
d = ImageDraw.Draw(img)
d.ellipse([782, 520, 818, 556], fill=(240, 190, 96, 255))
d.ellipse([728, 640, 750, 662], fill=(240, 190, 96, 180))

os.makedirs('build', exist_ok=True)
img.resize((512, 512), Image.LANCZOS).save('build/icon.png')
img.save('build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
# tray icon (transparent background, simple sun + check)
tray = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
td = ImageDraw.Draw(tray)
td.ellipse([18, 18, 238, 238], fill=(31, 50, 44, 255))
td.ellipse([112, 52, 196, 136], fill=(232, 122, 86, 255))
td.rounded_rectangle([62, 122, 194, 204], radius=24, fill=(250, 245, 234, 255))
td.line([(94, 166), (120, 190), (164, 144)], fill=(46, 104, 86, 255), width=16, joint='curve')
tray.save('build/tray.png')
print('icons generated')
