# Crop a native buffer dump around the hero (screen anchor W/2, 0.57H) and upscale. Usage: crop.py in out [w h scale dx dy]
import sys
from PIL import Image
im = Image.open(sys.argv[1]); W, H = im.size
w, h, k = (int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (128, 80, 6)
dx, dy = (int(sys.argv[6]), int(sys.argv[7])) if len(sys.argv) > 7 else (0, 0)
cx, cy = W // 2 + dx, int(H * 0.57) - 14 + dy
im.crop((cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)).resize((w * k, h * k), Image.NEAREST).save(sys.argv[2])
