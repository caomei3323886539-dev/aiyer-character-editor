"""Build deterministic resource inventory from the exact packaged APK."""
import argparse
import hashlib
import json
import pathlib
import re
import zipfile

MEDIA = re.compile(r"assets/(?:landscape|audio|interaction|terminal)/[A-Za-z0-9_./-]+\.(?:png|jpg|jpeg|webp|mp3|ogg|wav|m4a)$", re.I)

def inventory(apk, version, code):
    files = []
    with zipfile.ZipFile(apk) as z:
        for entry in sorted(z.infolist(), key=lambda e: e.filename):
            if entry.is_dir() or not entry.filename.startswith("assets/"):
                continue
            path = entry.filename[len("assets/"):]
            if not MEDIA.fullmatch(path) or any(p in ("", ".", "..") for p in path.split("/")):
                continue
            data = z.read(entry)
            files.append(dict(path=path, size=len(data), sha256=hashlib.sha256(data).hexdigest()))
    if not files:
        raise ValueError("No packaged resources found")
    return dict(schema=1, clientVersion=version, clientVersionCode=code, resourceVersion=1, files=files)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("apk")
    p.add_argument("version")
    p.add_argument("code", type=int)
    p.add_argument("output")
    args = p.parse_args()
    result = inventory(args.apk, args.version, args.code)
    pathlib.Path(args.output).write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, separators=(",", ":")), encoding="utf-8")
    print(f"Indexed {len(result['files'])} resources, {sum(f['size'] for f in result['files'])} bytes")
