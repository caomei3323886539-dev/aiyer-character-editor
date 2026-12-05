"""Validate approved original PNG blobs in source and signed APK."""
import hashlib
import json
import struct
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[2]
folder = root / "assets/world-v1"
manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
names = manifest["files"]
assert len(names) == len(set(names)) == 25
assert set(manifest["blobs"]) == set(names)
def verify(name, data):
    assert data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", name
    w, h = struct.unpack(">II", data[16:24])
    assert w > 0 and h > 0, name
    assert hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() == manifest["blobs"][name], "Approved art changed: " + name
    if name.startswith("panel-"):
        assert min(w,h) > 2 * manifest["panelSlice"], "Invalid nine-slice: " + name
    print(f"{name}: {w} x {h}, {len(data)} bytes, approved")
for name in names:
    verify(name, (folder / name).read_bytes())
if len(sys.argv) > 1:
    with zipfile.ZipFile(sys.argv[1]) as apk:
        prefix = "assets/assets/world-v1/"
        assert json.loads(apk.read(prefix + "manifest.json")) == manifest
        for name in names:
            verify(name, apk.read(prefix + name))
print("All 25 approved world PNGs verified")
