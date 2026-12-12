"""Losslessly repack only plain RGB(A) PNGs in the generated Android copy."""
from pathlib import Path
from io import BytesIO
from concurrent.futures import ProcessPoolExecutor
import sys
from PIL import Image

def optimize(p):
    data = p.read_bytes()
    # Preserve all color profiles, ancillary chunks, animation, and non-8-bit art.
    pos = 8
    while pos < len(data):
        if data[pos+4:pos+8] not in (b'IHDR', b'IDAT', b'IEND'):
            return 0
        pos += int.from_bytes(data[pos:pos+4], 'big') + 12
    if data[24:26] not in (b'\x08\x02', b'\x08\x06'):
        return 0
    im = Image.open(BytesIO(data))
    out = BytesIO()
    im.save(out, 'PNG', optimize=True)
    saved = len(data) - out.tell()
    if saved <= 0:
        return 0
    result = Image.open(BytesIO(out.getvalue()))
    if (im.size, im.mode, im.tobytes()) != (result.size, result.mode, result.tobytes()):
        raise ValueError(str(p))
    print(p, saved)
    p.write_bytes(out.getvalue())
    return saved

if __name__ == '__main__':
    paths = [p for folder in ('interaction','terminal-v2','terminal','lobby-suntrack','astral-crystal/gear','character','navigation','terminal-idle','icons') for p in sorted((Path(sys.argv[1]) / 'assets' / folder).glob('*.png')) if p.name != 'icon-1024-truecolor.png']
    if not paths:
        raise RuntimeError('Missing staged art')
    with ProcessPoolExecutor(3) as pool:
        print('Verified PNG savings in bytes:', sum(pool.map(optimize, paths)))

"""Optimize only the generated Android web tree. Source artwork remains intact."""
import re
def pack(root):
    art = root/'assets/landscape'
    texts = [p for p in root.rglob('*') if p.suffix in ('.html','.css','.js','.json','.webmanifest')]
    legacy = root/'landscape.html'
    if legacy.exists() and not any(re.search(r'(?<![-\w])landscape\.html', p.read_text()) for p in texts if p != legacy):
        legacy.unlink()
        texts.remove(legacy)
    source = '\n'.join(p.read_text() for p in texts)
    for name in ['hall_bg_sunset','hall_bg_night','a_highly_detailed_anime_style_fantasy_celestial_b']:
        if name not in source and all((root/f'assets/lobby-orbit/terrace-{phase}.webp').exists() for phase in ('day','sunset','night')):
            (art/(name+'.png')).unlink(missing_ok=True)
    titles = sorted(art.glob('title-*.png'))
    launch = root/'android-launch.js'
    pattern = "'assets/landscape/'+n+'.png'"
    if len(titles)!=7 or pattern not in launch.read_text():
        raise ValueError('Check title carousel mapping')
    savings=0
    for p in titles+[art/'hall_bg_day.png',root/'assets/terminal-v3/u-workspace.png']:
        im=Image.open(p)
        if im.mode!='RGB' or im.info.get('icc_profile') or getattr(im,'is_animated',False):
            raise ValueError(p)
        out=p.with_suffix('.webp')
        im.save(out,'WEBP',lossless=True,method=6)
        with Image.open(out) as decoded:
            if decoded.size!=im.size or decoded.convert('RGB').tobytes()!=im.tobytes():
                raise ValueError(p)
        savings+=p.stat().st_size-out.stat().st_size
        for t in texts:
            src=t.read_text()
            if p.name in src:
                t.write_text(src.replace(p.name,out.name))
        p.unlink()
    launch.write_text(launch.read_text().replace(pattern,"'assets/landscape/'+n+'.webp'"))
    print('WebP bytes saved',savings)

def fonts(root):
    from fontTools.ttLib import TTFont
    for weight in ('regular','bold'):
        p=root/f'assets/fonts/rounded-{weight}.ttf'
        out=p.with_suffix('.woff2')
        original=TTFont(p,recalcTimestamp=False)
        original.flavor='woff2'
        original.save(out)
        src=TTFont(p)
        dst=TTFont(out)
        if (src.getBestCmap()!=dst.getBestCmap() or src.getGlyphOrder()!=dst.getGlyphOrder()
                or src['hmtx'].metrics!=dst['hmtx'].metrics):
            raise ValueError(p)
        print(weight,len(src.getBestCmap()),out.stat().st_size)
        p.unlink()
    for t in (root/'android-fonts.css',root/'android-landscape.html'):
        t.write_text(re.sub(r'rounded-(regular|bold)\.ttf',r'rounded-\1.woff2',t.read_text()).replace('font/ttf','font/woff2').replace('format("truetype")','format("woff2")'))

if __name__=='__main__':
    pack(Path(sys.argv[1]))
    fonts(Path(sys.argv[1]))
