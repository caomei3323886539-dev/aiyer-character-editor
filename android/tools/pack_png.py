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
    import hashlib
    specs={"title-alankidum.png":[2480762,"209d1a302e1366cb702be70efc4dc56ec298bb832c167053ec86f4acdb44dbd7"],"title-god-valley.png":[2171025,"868bf3fb774e704ff0bb8b0c44d8d46e411def6587f917c80f7c915bbceef79e"],"title-grut.png":[2626013,"b78eff25d1dc0ed7f8246f62b820530589b7f57614ce09c062424be2d001226f"],"title-ithea.png":[2496764,"23f362038599c1ccac0fe04f040c340668b04a9d9f487654db8bb37fb5af19ad"],"title-kroste.png":[2424601,"48ed1bec6cada62f86ecfe64f0d6b1f20006ca154ba9d38c9f9b7627202065fa"],"title-sadel.png":[2488396,"2fa48dc82b70ff7cbbc496f1c8614711abc2af6f4e537fc81bb1dec69b361959"],"title-troll.png":[2404732,"7fc985bbdd416a0611554a9e860e2bb411a3eeea96b590d227895e8ba35fb0ac"]}
    for title in titles:
        assert [title.stat().st_size,hashlib.sha256(title.read_bytes()).hexdigest()]==specs[title.name], title
    for p in titles+[art/'hall_bg_day.png',root/'assets/terminal-v3/u-workspace.png']:
        if p.name == 'title-god-valley.png':
            continue  # The fixed title illustration ships verbatim.
        im=Image.open(p)
        if im.mode!='RGB' or im.info.get('icc_profile') or getattr(im,'is_animated',False):
            raise ValueError(p)
        out=p.with_suffix('.webp')
        im.save(out,'WEBP',lossless=True,method=6)
        with Image.open(out) as decoded:
            if decoded.size!=im.size or decoded.convert('RGB').tobytes()!=im.tobytes():
                raise ValueError(p)
        if p in titles:
            preview=im.copy()
            preview.thumbnail((1280,720), Image.Resampling.LANCZOS)
            preview.save(out,'WEBP',quality=90,method=6)
            with Image.open(out) as check:
                check.load()
                assert check.size==preview.size and out.stat().st_size<p.stat().st_size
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
        if not p.exists() and out.is_file():
            with TTFont(out) as compact:
                if compact.flavor != 'woff2' or not compact.getBestCmap():
                    raise ValueError(out)
                print(weight, len(compact.getBestCmap()), out.stat().st_size)
            continue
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

"""Android-only staged artwork cleanup. Keep web and repository originals."""
from pathlib import Path
from PIL import Image
import sys

def trim(root):
    shell=root/'android-landscape.html'
    html=shell.read_text()
    for name,current in [('basic','basic'),('audio','audio'),('display','display'),('operation','interaction'),('resources','data')]:
        for state in ('normal','selected'):
            new=f'assets/settings-v4/{current}-{state}.png'
            if not (root/new).is_file():
                raise FileNotFoundError(new)
            html=html.replace(f'assets/settings-v3/{name}-{state}.png',new)
    shell.write_text(html)
    files=[p for p in root.rglob('*') if p.suffix in ('.html','.js','.css','.json','.webmanifest','.svg')]
    source='\n'.join(p.read_text() for p in files)
    tabs=[n+'-'+state for n in ('basic','audio','display','operation','resources','other') for state in ('normal','selected')]
    retired={'settings':tabs+['panel','background'],'settings-v3':tabs,
        'navigation':['edit','lobby'],
        'terminal':['screen','character','combat','data','edit'],
        'interaction':['archive','edit','weapon','contract','gear','growth','world','data','curtain']}
    for folder,names in retired.items():
        base=root/'assets'/folder
        for p in base.glob('*.png'):
            if names is not None and p.stem not in names:
                continue
            path=p.relative_to(root).as_posix()
            if path in source:
                raise ValueError('Still referenced: '+path)
            p.unlink()
    for name in ['landscape/metatelon-lobby','landscape/astral-title-logo','character/hunt/skybridge-cover','character/hunt/sortie-comic','character/background','terminal-v2/u-portrait']:
        old='assets/'+name+'.png'
        new='assets/'+name+'.webp'
        p=root/old
        if old not in source:
            # Older builds shipped this editor-only backdrop. Dropping the view
            # legitimately makes it unreferenced; the player package can retire it.
            if name == 'character/background':
                p.unlink(missing_ok=True)
                continue
            raise ValueError(old)
        dest=root/new
        im=Image.open(p)
        if im.info.get('icc_profile') or getattr(im,'is_animated',False):
            continue
        im.save(dest,'WEBP',lossless=True,exact=True,method=6)
        with Image.open(dest) as decoded:
            if decoded.size!=im.size or decoded.convert('RGBA').tobytes()!=im.convert('RGBA').tobytes():
                raise ValueError(old)
        if dest.stat().st_size>=p.stat().st_size:
            dest.unlink()
            continue
        for t in files:
            s=t.read_text()
            if old in s:
                t.write_text(s.replace(old,new))
        print(old,p.stat().st_size-dest.stat().st_size)
        p.unlink()

if __name__=='__main__':
    trim(Path(sys.argv[1]))

def pack_music(root):
    import hashlib, subprocess, imageio_ffmpeg
    audio=root/'assets/audio'
    encoder=imageio_ffmpeg.get_ffmpeg_exe()
    for name,digest in {
        'Everblue.mp3':'fccadf1ecde22bb7f032c05d883664f54685751f994b37ac4b891edf6ebd645e',
        'Little_by_Little.mp3':'a20362a8ad7910353894d253b248b851d7a2533a57faafd1fc41060f316293e3'
    }.items():
        path=audio/name
        assert hashlib.sha256(path.read_bytes()).hexdigest()==digest, name
        tmp=audio/('offline-'+name)
        def samples(p):
            return len(subprocess.check_output([encoder,'-v','error','-xerror','-i',str(p),'-map','0:a:0','-ar','48000','-ac','2','-f','s16le','-']))
        subprocess.run([encoder,'-v','error','-y','-i',str(path),'-map','0:a:0','-map_metadata','-1','-ac','2','-ar','48000','-c:a','libmp3lame','-b:a','96k',str(tmp)],check=True)
        assert 0<tmp.stat().st_size<path.stat().st_size and samples(tmp)==samples(path)>0
        tmp.replace(path)

if __name__=='__main__':
    pack_music(Path(sys.argv[1]))

if __name__=='__main__':
    # The lobby now shows this PNG at full size on both the board and the profile.
    board=Path(sys.argv[1])/'assets/lobby-suntrack/slaytia.png'
    with Image.open(board) as im:
        assert im.size==(1280,640) and im.mode=='RGBA'
        im.verify()
