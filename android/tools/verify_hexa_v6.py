"""Validate the exact approved PNGs and signed APK packaging, without changing any artwork."""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "assets/transition-v6"
SPEC = {"hex-panel.png": (1280,1108,True), "hex-core.png": (1024,886,True),
        "ring-segments.png": (2048,2048,True), "side-mark.png": (768,144,True),
        "light-band.png": (1536,1536,True), "background.png": (3072,1416,False)}
manifest = json.loads((DIR / "manifest.json").read_text())
assert manifest["schema"] == 1 and isinstance(manifest["enabled"], bool)
assert len(manifest["files"]) == len(SPEC)
assert {f["name"] for f in manifest["files"]} == set(SPEC)
count = 0
for f in manifest["files"]:
    name = f["name"]
    w,h,alpha = SPEC[name]
    assert (f["width"],f["height"],f["alpha"]) == (w,h,alpha), name
    assert len(f["sha256"]) == 64 and all(c in "0123456789abcdef" for c in f["sha256"]), name
    path = DIR / name
    if not path.exists() and not manifest["enabled"]:
        continue
    data = path.read_bytes()
    assert hashlib.sha256(data).hexdigest() == f["sha256"], name
    with Image.open(io.BytesIO(data)) as im:
        assert im.format == "PNG" and im.size == (w,h), name
        im.load()
        assert im.mode == ("RGBA" if alpha else "RGB"), name
        if alpha:
            assert im.getchannel("A").getextrema() == (0,255), name
            if name != "light-band.png":
                assert all(im.getpixel(xy)[3] == 0 for xy in [(0,0),(w-1,0),(0,h-1),(w-1,h-1)]), name
            if name == "hex-core.png":
                assert im.getpixel((w//2,h//2))[3] == 255, name
            if name == "ring-segments.png":
                assert im.getpixel((w//2,h//2))[3] == 0, name
    count += 1
if manifest["enabled"]:
    assert count == len(SPEC), "Enabled V6 must contain all approved assets"
if len(sys.argv) > 1:
    with zipfile.ZipFile(sys.argv[1]) as apk:
        for name in ["manifest.json", *SPEC]:
            if (DIR/name).exists():
                assert apk.read("assets/assets/transition-v6/"+name) == (DIR/name).read_bytes(), name
        for name in ["android-hexa-v6.js","android-hexa-v6.css"]:
            assert apk.read("assets/"+name) == (ROOT/name).read_bytes(), name
print(f"V6 approved artwork: {count}/6 verified; enabled={manifest['enabled']}")
