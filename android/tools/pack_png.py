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
