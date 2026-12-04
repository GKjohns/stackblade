#!/bin/bash
# Review helper: shoot several clips of one character and stack the sheets into one PNG.
# Usage: PORT=3191 scripts/review.sh <who> <clips,comma> <angles> <scale> <out.png>
T=$(mktemp -d)
WHO=$1 node scripts/anim.mjs "$T" "$2" "$3" "$4" | tail -1
python3 - "$T" "$2" "$5" <<'PY'
import sys
from PIL import Image
t, names, out = sys.argv[1], sys.argv[2].split(','), sys.argv[3]
ims = [Image.open(f'{t}/{n}.png') for n in names]
W = max(i.width for i in ims); H = sum(i.height for i in ims)
sheet = Image.new('RGB', (W, H), (24, 20, 37)); y = 0
for i in ims:
    sheet.paste(i, (0, y)); y += i.height
sheet.save(out); print(out, sheet.size)
PY
