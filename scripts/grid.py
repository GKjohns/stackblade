# Tile PNGs into a labelled grid for review.
# Usage: grid.py out.png cols [scale] [--crop x,y,w,h] [--scale k] [--no-label] in1.png in2.png ...
# (a bare number after cols is the scale, the form scripts from the enemy pass use)
import sys
from PIL import Image, ImageDraw
args = sys.argv[1:]
out, cols = args[0], int(args[1]); ins = []; crop = None; scale = 1.0; label = True
i = 2
if i < len(args) and args[i].replace('.', '', 1).isdigit(): scale = float(args[i]); i += 1
while i < len(args):
    if args[i] == '--crop': crop = tuple(int(v) for v in args[i+1].split(',')); i += 2
    elif args[i] == '--scale': scale = float(args[i+1]); i += 2
    elif args[i] == '--no-label': label = False; i += 1
    else: ins.append(args[i]); i += 1
ims = []
for p in ins:
    im = Image.open(p).convert('RGB')
    if crop: im = im.crop((crop[0], crop[1], crop[0]+crop[2], crop[1]+crop[3]))
    if scale != 1: im = im.resize((int(im.width*scale), int(im.height*scale)), Image.NEAREST)
    if label: ImageDraw.Draw(im).text((4, 2), p.split('/')[-1].replace('.png', ''), fill=(255, 255, 255))
    ims.append(im)
w = max(im.width for im in ims); h = max(im.height for im in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * w + (cols - 1) * 2, rows * h + (rows - 1) * 2), (24, 20, 37))
for k, im in enumerate(ims):
    sheet.paste(im, ((k % cols) * (w + 2), (k // cols) * (h + 2)))
sheet.save(out); print(out, sheet.size)
