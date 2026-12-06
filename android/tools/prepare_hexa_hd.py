"""Create derived raster copies from immutable approved Hexa art; verify APK bytes."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets/transition-v1"
OUT = ROOT / "assets/transition-hd"
MANIFEST = json.loads((SRC / "manifest.json").read_text())
FILES = [f for f in MANIFEST["files"] if f["name"] == "background.webp" or f["name"].startswith(("hex-", "star-"))]

def dimensions(f):
    if f["name"] == "background.webp":
        return (3072, 1416)
    if f["name"].startswith("hex-"):
        return (1280, 1280)
    return (384, 384)

def generate():
    OUT.mkdir(parents=True, exist_ok=True)
    for f in FILES:
        name = f["name"]
        data = (SRC / name).read_bytes()
        assert hashlib.sha256(data).hexdigest() == f["sha256"], name
        with Image.open(io.BytesIO(data)) as original:
            if name == "background.webp":
                image = original.convert("RGB").resize(dimensions(f), Image.Resampling.LANCZOS)
                image = image.filter(ImageFilter.UnsharpMask(radius=1.3, percent=70, threshold=4))
                image.save(OUT / name, format="WEBP", lossless=True, method=4)
            else:
                image = original.convert("RGBA").resize(dimensions(f), Image.Resampling.LANCZOS)
                if name.startswith("hex-"):
                    # Keep existing artwork and alpha shading, modest edge-only enhancement.
                    alpha = image.getchannel("A").filter(ImageFilter.UnsharpMask(radius=1.3, percent=65, threshold=3))
                    image.putalpha(alpha)
                image.save(OUT / name, format="PNG", optimize=True)
        print(name, dimensions(f), (OUT / name).stat().st_size)

def verify(apk):
    with zipfile.ZipFile(apk) as z:
        for f in FILES:
            name = f["name"]
            data = z.read("assets/assets/transition-hd/" + name)
            assert data == (OUT / name).read_bytes(), name
            with Image.open(io.BytesIO(data)) as image:
                assert image.size == dimensions(f), name
                assert image.mode == ("RGB" if name == "background.webp" else "RGBA"), name
                image.verify()
        for name in ("character", "backpack", "weapon", "contract"):
            path = "assets/navigation/" + name + ".png"
            assert z.read("assets/" + path) == (ROOT / path).read_bytes(), path
    print("Derived Hexa raster assets and four system badge PNGs verified in APK")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--verify-apk")
    args = p.parse_args()
    if args.verify_apk:
        verify(args.verify_apk)
    else:
        generate()
