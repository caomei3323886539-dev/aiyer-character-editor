"""Build deterministic resource inventory from the exact packaged APK."""
import argparse
import hashlib
import json
import pathlib
import re
import zipfile

from resource_policy import supported

def inventory(apk, version, code):
    files = []
    with zipfile.ZipFile(apk) as z:
        for entry in sorted(z.infolist(), key=lambda e: e.filename):
            if entry.is_dir() or not entry.filename.startswith("assets/"):
                continue
            path = entry.filename[len("assets/"):]
            if not supported(path, code):
                continue
            data = z.read(entry)
            files.append(dict(path=path, size=len(data), sha256=hashlib.sha256(data).hexdigest()))
    files = alias_official_art(files, code)
    if not files:
        raise ValueError("No packaged resources found")
    return dict(schema=1, clientVersion=version, clientVersionCode=code, resourceVersion=1, files=files)

R1_ART = "assets/character/official/CHR-900001/r1/"
R2_ART = "assets/character/official/CHR-900001/r2/"
OFFICIAL_ART_NAMES = ("avatar.png", "portrait.png", "battle-portrait.png")

def official_art_source(path):
    if path.startswith(R2_ART) and path[len(R2_ART):] in OFFICIAL_ART_NAMES:
        return R1_ART + path[len(R2_ART):]
    return path

def alias_official_art(files, code):
    index = {f["path"]: f for f in files}
    extra = []
    for name in OFFICIAL_ART_NAMES:
        source = index.get(R1_ART + name)
        alias = R2_ART + name
        if source and alias not in index and supported(alias, code):
            extra.append(dict(path=alias, size=source["size"], sha256=source["sha256"]))
    if not extra:
        return files
    return sorted(files + extra, key=lambda f: f["path"])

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
