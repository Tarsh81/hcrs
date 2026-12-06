# Builds composite figures for the report from the screenshots.
# Usage: python composites.py   (run from deliverables/tools)
import json, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'work'))
SH = os.path.join(ROOT, 'shots_jpg')
OUT = os.path.join(SH, 'extra')
os.makedirs(OUT, exist_ok=True)
BG = (255, 255, 255)


def font(size, bold=False):
    for f in (['segoeuib.ttf', 'arialbd.ttf'] if bold else ['segoeui.ttf', 'arial.ttf']):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def fit_w(im, w):
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = Image.new('RGB', im.size, BG)
    out.paste(im, (0, 0), m)
    return out


def save(im, name):
    p = os.path.join(OUT, name)
    im.convert('RGB').save(p, quality=88, optimize=True)
    return p, list(im.size)


made = {}

# 1. live site in a plain browser frame with its real address
shot = Image.open(os.path.join(ROOT, 'live', 'landing.png')).convert('RGB')
shot = fit_w(shot, 1800)
bar = 70
frame = Image.new('RGB', (shot.width, shot.height + bar), (232, 234, 237))
d = ImageDraw.Draw(frame)
for i, c in enumerate([(255, 95, 87), (255, 189, 46), (40, 200, 64)]):
    d.ellipse([24 + i * 30, 26, 42 + i * 30, 44], fill=c)
d.rounded_rectangle([140, 14, shot.width - 40, bar - 14], 21, fill=(255, 255, 255))
d.text((168, bar // 2), 'https://hcrs-tau.vercel.app', font=font(26), fill=(60, 64, 67), anchor='lm')
frame.paste(shot, (0, bar))
k, v = save(frame, 'live.jpg'); made[k] = v

# 2. light and dark theme side by side
gap = 40
a = Image.open(os.path.join(SH, 'light', 'overview.jpg')).convert('RGB')
b = Image.open(os.path.join(SH, 'dark', 'overview.jpg')).convert('RGB')
w = 1100
a, b = rounded(fit_w(a, w), 18), rounded(fit_w(b, w), 18)
im = Image.new('RGB', (w * 2 + gap, a.height), BG)
im.paste(a, (0, 0)); im.paste(b, (w + gap, 0))
k, v = save(im, 'themes.jpg'); made[k] = v

# 3. three phone screens
names = [('light', 'mobile.jpg'), ('dark', 'mobile.jpg'), ('dark', 'mobile-alerts.jpg')]
w = 700
phones = [rounded(fit_w(Image.open(os.path.join(SH, t, n)).convert('RGB'), w), 60) for t, n in names]
gap = 70
im = Image.new('RGB', (w * 3 + gap * 2, phones[0].height), BG)
for i, p in enumerate(phones):
    im.paste(p, (i * (w + gap), 0))
k, v = save(im, 'mobile3.jpg'); made[k] = v

sizes_p = os.path.join(SH, 'sizes.json')
sizes = json.load(open(sizes_p))
sizes.update(made)
json.dump(sizes, open(sizes_p, 'w'))
for k, v in made.items():
    print(os.path.basename(k), v)
