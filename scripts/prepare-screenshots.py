"""Validate native exports; composite alpha onto black for the README only."""
from pathlib import Path
import json
import zipfile
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
screens = root / 'docs' / 'screens'
manifest = json.loads((screens / 'captures.json').read_text())
raw_dir = screens / 'app-store'
for capture in manifest['captures']:
    name = capture['name']
    image = Image.open(raw_dir / f'{name}.png')
    if image.size != (576, 288) or image.mode != 'RGBA':
        raise ValueError(f'{name}: expected a native 576x288 RGBA export')
    if image.getchannel('A').getextrema()[0] == image.getchannel('A').getextrema()[1]:
        raise ValueError(f'{name}: expected visible content in the alpha channel')
    background = Image.new('RGBA', image.size, (0, 0, 0, 255))
    Image.alpha_composite(background, image).convert('RGB').save(screens / f'{name}.png')

sheet = Image.new('RGB', (576 * 3, 316 * 4), (18, 18, 18))
draw = ImageDraw.Draw(sheet)
for index, capture in enumerate(manifest['captures']):
    x, y = (index % 3) * 576, (index // 3) * 316
    draw.text((x + 8, y + 7), capture['name'], fill=(235, 235, 235))
    sheet.paste(Image.open(screens / f"{capture['name']}.png"), (x, y + 28))
sheet.save(screens / 'contact-sheet.png')

artifacts = root / 'artifacts'
artifacts.mkdir(exist_ok=True)
archive = artifacts / 'fretlens-app-store.zip'
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as bundle:
    for capture in manifest['captures']:
        path = raw_dir / f"{capture['name']}.png"
        bundle.write(path, path.name)
    bundle.write(screens / 'captures.json', 'captures.json')
print(f'Validated {len(manifest["captures"])} screenshots; upload bundle: {archive}')
