"""Acceptance-only APK: verify settings and immutable game role artwork."""
from hashlib import sha256
from pathlib import Path
import sys
from zipfile import ZipFile

R1 = {
    "avatar": "3a4f6a638a0f2f3078e0950f3cd9c1a471ce917e261b8091cf9c82419b944834",
    "portrait": "9180c972208e7878bfeeb55697ae14680fd0948ad21a088872eb66452b19e591",
    "battle-portrait": "6871203b44acd6bd06d599d1c2d19b87f8bb29e3a4ae807e021cc8de5fa93cfa",
}
STAGE = b"https://ertlbibrsblzyhlijmir.supabase.co"
LIVE = b"pzpqkcaqqkkglvbatosc"
with ZipFile(sys.argv[1]) as apk:
    client = apk.read("assets/astral-account-client.js")
    index = apk.read("assets/android-landscape.html")
    assert STAGE in client and LIVE not in client
    assert b'Content-Security-Policy' in index and STAGE in index
    assert b'android-update.js' not in index
    assert '菲莉娅验收服'.encode() in index
    assert apk.read('assets/android-felicia-battle.js')
    assert apk.read('assets/astral-felicia-mechanisms.js')
    for name, expected in R1.items():
        path = f'assets/assets/character/official/CHR-900002/r1/{name}.png'
        assert sha256(apk.read(path)).hexdigest() == expected, path
    assert apk.read('assets/assets/character/official/CHR-900001/r1/battle-portrait.png')
print("Stage only, updater unlinked, Felicia's three R1 PNGs match precisely.")
