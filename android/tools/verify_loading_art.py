"""Verify the immutable confirmed Loading PNGs in Git and the signed APK."""
import hashlib
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ART = {
    "u-avatar.png": (129, 107, "253bc67771f8e0b1bfb801dea59e0639b8df56aa"),
    "loading-label.png": (210, 38, "7a0d4d62fe942c059f7edb2cb8e6c8bb1fc9bf6e"),
    "progress-track.png": (228, 33, "c92d66507d003dd427af6daf5dab2a5820b4c73cb"),
    "progress-fill.png": (210, 14, "22710cb8e8ccd07b2b10404c57c2a30a2040c69a"),
}

def verify(name, data):
    w, h, expected = ART[name]
    assert data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", name
    assert struct.unpack(">II", data[16:24]) == (w, h), name
    assert data[25] == 3 and b"tRNS" in data, name
    assert hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() == expected, name

for name in ART:
    verify(name, (ROOT / "assets/loading-v1" / name).read_bytes())

if len(sys.argv) > 1:
    with zipfile.ZipFile(sys.argv[1]) as apk:
        for name in ART:
            verify(name, apk.read("assets/assets/loading-v1/" + name))
        for name in ("android-loading.js", "android-loading.css"):
            assert apk.read("assets/" + name) == (ROOT / name).read_bytes(), name

print("Approved Loading PNGs verified: 4/4")
