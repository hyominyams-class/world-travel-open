"""uv run --with fonttools --with brotli python tools/content/travel_dialog_font.py [local source TTF]"""
import hashlib
import re
import sys
import urllib.request
from io import BytesIO
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

url = 'https://raw.githubusercontent.com/google/fonts/main/ofl/gowunbatang/GowunBatang-Bold.ttf'
source = Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(url).read()
assert hashlib.sha256(source).hexdigest() == 'dbfcaa646e5831e7478524924f02906f550285a5050699b4e38c9950b3ec4b94'
root=Path(__file__).resolve().parents[2]
font = TTFont(BytesIO(source), recalcTimestamp=False)
chars=set(range(32,127)) | set(range(160,256))
for directory in ['src/travel','src/i18n']:
    for path in (root/directory).rglob('*.ts*'):
        chars.update(map(ord,re.findall(r'[가-힣ㄱ-ㅎ·°℃…“”‘’–—×]',path.read_text())))
keep=subset.Subsetter()
keep.populate(unicodes=chars)
keep.subset(font)
font.flavor='woff2'
font.save(root/'public/fonts/gowun-travel/dialogue.woff2')
