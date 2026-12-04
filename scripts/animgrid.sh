#!/bin/bash
# Review helper: shoot one clip at given angles and re-tile rows into a grid. animgrid.sh <clip> <angles> <scale> <cols> <out.png>
S=$(mktemp -d)
node scripts/anim.mjs $S "$1" "$2" "$3" | tail -1
python3 - <<PY
from PIL import Image
im=Image.open('$S/$1.png'); n=len('$2'.split(',')); w,h=im.size; ch=h//n; cols=$4
rows=(n+cols-1)//cols
sheet=Image.new('RGB',(w*cols,ch*rows),(24,20,37))
for i in range(n): sheet.paste(im.crop((0,i*ch,w,(i+1)*ch)),((i%cols)*w,(i//cols)*ch))
sheet.save('$5'); print(sheet.size)
PY
