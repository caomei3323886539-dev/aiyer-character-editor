"""Check that W0001 R1 artwork is byte-identical in source and in the built APK."""
import hashlib
import struct
import sys
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
ART = 'assets/official-weapons/W0001/r1/artwork.png'
DIGEST = '27ef54352211d57001177d4a94d2bcab3163402b672bcea4dc9e4a759e3ba519'

def check(art, catalog):
    assert hashlib.sha256(art).hexdigest() == DIGEST, 'W0001 approved artwork bytes changed'
    assert art.startswith(b'\x89PNG\r\n\x1a\n') and art[12:16] == b'IHDR'
    assert struct.unpack('>IIBB', art[16:26]) == (1536, 1024, 8, 6)
    assert f"artwork:'{ART}'" in catalog, 'W0001 catalog no longer references approved art'

if len(sys.argv) == 2:
    with ZipFile(sys.argv[1]) as archive:
        check(archive.read('assets/' + ART), archive.read('assets/astral-weapon-growth.js').decode())
else:
    check((ROOT / ART).read_bytes(), (ROOT / 'astral-weapon-growth.js').read_text())
print('W0001 R1 artwork verified')
