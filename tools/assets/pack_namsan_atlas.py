"""Lossless packing of the Blender-generated atlas; no new pixels or paid APIs."""
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[2]
SOURCE=ROOT/'assets-src/blender/namsan-backdrop-v1'
OUTPUT=ROOT/'public/assets/life/namsan-backdrop-v1'
OUTPUT.mkdir(parents=True,exist_ok=True)
for name in ['forest-leaves','forest-wood']:
 path=SOURCE/(name+'.png')
 if not path.exists():path=OUTPUT/(name+'.png')
 with Image.open(path) as image:
  image.save(OUTPUT/(name+'.webp'),lossless=True,quality=100,method=6)
  print(name,image.size,(OUTPUT/(name+'.webp')).stat().st_size)
