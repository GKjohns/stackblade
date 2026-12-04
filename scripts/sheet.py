# Tile several PNGs side by side (or crop one) for review. Usage: sheet.py out.png in1.png [in2.png ...] [--crop x,y,w,h] [--scale k]
import sys
from PIL import Image
args = sys.argv[1:]
out = args[0]; ins = []; crop = None; scale = 1.0
i = 1
while i < len(args):
    if args[i] == '--crop': crop = tuple(int(v) for v in args[i+1].split(',')); i += 2
    elif args[i] == '--scale': scale = float(args[i+1]); i += 2
    else: ins.append(args[i]); i += 1
ims = [Image.open(p).convert('RGB') for p in ins]
if crop: ims = [im.crop((crop[0], crop[1], crop[0]+crop[2], crop[1]+crop[3])) for im in ims]
W = sum(im.width for im in ims); H = max(im.height for im in ims)
sheet = Image.new('RGB', (W, H), (24, 20, 37))
x = 0
for im in ims:
    sheet.paste(im, (x, 0)); x += im.width
if scale != 1: sheet = sheet.resize((int(W*scale), int(H*scale)), Image.NEAREST)
sheet.save(out); print(out, sheet.size)
