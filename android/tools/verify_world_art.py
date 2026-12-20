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
assert len(names) == len(set(names)) == 24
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
    from PIL import Image
    import io
    with zipfile.ZipFile(sys.argv[1]) as apk:
        prefix = "assets/assets/world-v1/"
        packed = set(apk.namelist())
        assert json.loads(apk.read(prefix + "manifest.json")) == manifest
        css = apk.read("assets/android-world.css")
        for name in names:
            png_name = prefix + name
            webp_name = prefix + name[:-4] + ".webp"
            if name == "world-library-bg.png" and webp_name in packed and png_name not in packed:
                data = apk.read(webp_name)
                assert data[:4] == b"RIFF" and data[8:12] == b"WEBP", name
                with Image.open(io.BytesIO((folder / name).read_bytes())) as source, Image.open(io.BytesIO(data)) as converted:
                    assert converted.size == source.size, name
                    converted.load()
                assert b"assets/world-v1/world-library-bg.webp" in css
                assert b"world-library-bg.png" not in css
                print(f"{name}: staged WebP {len(data)} bytes, source PNG still approved")
                continue
            verify(name, apk.read(png_name))
print("All 24 approved world PNGs verified")
