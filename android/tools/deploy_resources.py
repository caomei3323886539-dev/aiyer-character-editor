"""Validate and copy a signed staged release into a clean checkout."""
import argparse
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import tempfile
from resource_policy import supported, MIN_ENGINE_CODE
from resource_modules import index, validate
from resource_history import read_previous, predecessor
from resource_groups import validate_groups

def main():
    p = argparse.ArgumentParser()
    p.add_argument("staged", type=pathlib.Path)
    p.add_argument("repo", type=pathlib.Path)
    p.add_argument("code", type=int)
    p.add_argument("version", type=int)
    p.add_argument("public_key", type=pathlib.Path)
    a = p.parse_args()
    if min(a.code, a.version) <= 0:
        raise ValueError("Invalid version")
    src = a.staged / str(a.code)
    raw = (src / "manifest.json").read_bytes()
    sig = src / "manifest.sig"
    if len(raw) > 2_000_000:
        raise ValueError("Manifest too large")
    with tempfile.TemporaryDirectory() as tmp:
        pub = pathlib.Path(tmp) / "public.pem"
        subprocess.run(["openssl","pkey","-pubin","-inform","DER","-in",str(a.public_key),"-out",str(pub)],check=True)
        subprocess.run(["openssl","dgst","-sha256","-verify",str(pub),"-signature",str(sig),str(src / "manifest.json")],check=True)
    j = json.loads(raw)
    if j["schema"] != 1 or j["clientVersionCode"] != a.code or j["resourceVersion"] != a.version or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+",j["clientVersion"]):
        raise ValueError("Manifest version mismatch")
    dest = a.repo / "resource-updates" / str(a.code)
    if dest.exists():
        versions = [int(f.name) for f in dest.iterdir() if f.is_dir() and f.name.isdecimal()]
        if (dest / "manifest.json").exists():
            versions.append(int(json.loads((dest / "manifest.json").read_bytes())["resourceVersion"]))
        if a.version <= max(versions, default=0):
            raise ValueError("Resource version must increase")
    version = src / str(a.version)
    files = j["files"]
    if not 0 < len(files) <= 10000:
        raise ValueError("Invalid file count")
    seen = set()
    total = 0
    for f in files:
        path = f["path"]
        if path in seen or not supported(path,a.code):
            raise ValueError("Invalid resource path")
        seen.add(path)
        target = version / path
        if not target.resolve().is_relative_to(version.resolve()) or target.is_symlink() or not target.is_file():
            raise ValueError("Invalid resource file")
        size = target.stat().st_size
        total += size
        if not 0 < size <= 100_000_000 or total > 250_000_000 or size != f["size"] or hashlib.sha256(target.read_bytes()).hexdigest() != f["sha256"]:
            raise ValueError("Resource integrity failure")
    actual = {f.relative_to(version).as_posix() for f in version.rglob("*") if f.is_file()}
    if actual != seen:
        raise ValueError("Unexpected staged files")
    if a.code >= MIN_ENGINE_CODE:
        validate(j)
        previous = read_previous(dest / "manifest.json",a.public_key,a.code)
        if "predecessor" not in j or j["predecessor"] != predecessor(previous):
            raise ValueError("Stale or incorrect signed predecessor; rebuild staging")
        if j["modules"] != index(files, previous[0]["modules"] if previous else None):
            raise ValueError("Module version counters do not match published predecessor")
    validate_groups(files,a.code,lambda p:(version/p).read_bytes())
    out = dest / str(a.version)
    out.mkdir(parents=True, exist_ok=False)
    for path in sorted(seen):
        target = out / path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(version / path, target)
    (dest / "manifest.json").write_bytes(raw)
    shutil.copyfile(sig, dest / "manifest.sig")
    print("Validated resource release", a.code, a.version, len(seen), total)

if __name__ == "__main__":
    main()
