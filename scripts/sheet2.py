# Contact sheet: python3 scripts/sheet2.py out.png cols scale img1 img2 ...  (labels = file stems)
import sys
from PIL import Image, ImageDraw
out, cols, scale = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = [(p, Image.open(p).convert('RGB')) for p in sys.argv[4:]]
w, h = ims[0][1].size
w, h = w * scale, h * scale
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w, rows * (h + 12)), (17, 14, 28))
d = ImageDraw.Draw(sheet)
for i, (p, im) in enumerate(ims):
    x, y = (i % cols) * w, (i // cols) * (h + 12)
    sheet.paste(im.resize((w, h), Image.NEAREST), (x, y + 12))
    d.text((x + 3, y), p.split('/')[-1].rsplit('.', 1)[0], fill=(254, 174, 52))
sheet.save(out)
