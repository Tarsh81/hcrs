import glob, sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
fs = sorted(glob.glob(src + '/*.png')); print(fs)
ims = [Image.open(f).convert('RGB') for f in fs]
tw = 480; rows = []
for i in range(0, len(ims), 4):
    r = ims[i:i+4]; h = min(320, max(int(x.height * tw / x.width) for x in r))
    row = Image.new('RGB', (tw * 4, h), 'white')
    for k, x in enumerate(r): row.paste(x.resize((tw, int(x.height * tw / x.width))).crop((0, 0, tw, h)), (k * tw, 0))
    rows.append(row)
S = Image.new('RGB', (tw * 4, sum(r.height for r in rows)), 'white'); y = 0
for r in rows: S.paste(r, (0, y)); y += r.height
S.save(out)
