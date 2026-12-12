"""Build Before/After comparison sheets from QA stills.

python scripts/qa_sheet.py renders/qa_refine_before renders/qa_refine_after renders/qa_compare [--w 960]
Each row: BEFORE | AFTER for the same shot filename. Also prints simple luminance stats
(mean, p1, p99, % clipped) so exposure/crush/clipping changes are measured, not eyeballed.
"""
import sys, os
from PIL import Image, ImageDraw, ImageStat

before, after, out = sys.argv[1], sys.argv[2], sys.argv[3]
w = int(sys.argv[sys.argv.index('--w') + 1]) if '--w' in sys.argv else 960
os.makedirs(out, exist_ok=True)


def stats(img):
    g = img.convert('L')
    h = g.histogram(); n = sum(h)
    acc, p1, p99 = 0, None, None
    for i, c in enumerate(h):
        acc += c
        if p1 is None and acc >= n * 0.01: p1 = i
        if p99 is None and acc >= n * 0.99: p99 = i
    clip = sum(h[250:]) / n * 100
    crush = sum(h[:4]) / n * 100
    return f"mean {ImageStat.Stat(g).mean[0]:.0f} p1 {p1} p99 {p99} clip {clip:.2f}% crush {crush:.2f}%"


for scene in sorted(os.listdir(before)):
    bdir, adir = os.path.join(before, scene), os.path.join(after, scene)
    if not os.path.isdir(bdir): continue
    rows = []
    for f in sorted(os.listdir(bdir)):
        a = os.path.join(adir, f)
        if not os.path.exists(a): continue
        bi, ai = Image.open(os.path.join(bdir, f)).convert('RGB'), Image.open(a).convert('RGB')
        print(f"{f}\n  before: {stats(bi)}\n  after:  {stats(ai)}")
        h = int(w * bi.height / bi.width)
        row = Image.new('RGB', (w * 2 + 8, h), (20, 20, 20))
        row.paste(bi.resize((w, h), Image.LANCZOS), (0, 0))
        row.paste(ai.resize((w, h), Image.LANCZOS), (w + 8, 0))
        d = ImageDraw.Draw(row)
        d.text((10, 8), 'BEFORE  ' + f, fill=(255, 255, 0)); d.text((w + 18, 8), 'AFTER', fill=(0, 255, 0))
        rows.append(row)
    if not rows: continue
    sheet = Image.new('RGB', (rows[0].width, sum(r.height + 8 for r in rows)), (20, 20, 20))
    y = 0
    for r in rows:
        sheet.paste(r, (0, y)); y += r.height + 8
    sheet.save(os.path.join(out, f'{scene}_before_after.jpg'), quality=88)
