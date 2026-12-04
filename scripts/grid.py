# Tile PNGs into a grid for review. Usage: grid.py out.png cols scale in1.png in2.png ...
import sys
from PIL import Image
out, cols, scale = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
ims = [Image.open(p).convert('RGB') for p in sys.argv[4:]]
w = max(i.width for i in ims); h = max(i.height for i in ims)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (w * cols + (cols - 1) * 2, h * rows + (rows - 1) * 2), (24, 20, 37))
for k, im in enumerate(ims):
    sheet.paste(im, ((k % cols) * (w + 2), (k // cols) * (h + 2)))
if scale != 1:
    sheet = sheet.resize((int(sheet.width * scale), int(sheet.height * scale)), Image.NEAREST)
sheet.save(out); print(out, sheet.size)
