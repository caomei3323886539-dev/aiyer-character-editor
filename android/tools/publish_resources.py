"""Prepare a signed resource release from a candidate APK; never publishes automatically."""
import argparse
import hashlib
import json
import pathlib
import subprocess
import tempfile
import zipfile
from resource_manifest import inventory, official_art_source
from resource_policy import supported, MIN_ENGINE_CODE
from resource_groups import validate_groups
from resource_modules import index, validate
from resource_history import read_previous, predecessor, difference

def read_apk_resource(archive, path):
    packaged = "assets/" + path
    names = set(archive.namelist())
    if packaged in names:
        return archive.read(packaged)
    source = official_art_source(path)
    if source != path:
        return archive.read("assets/" + source)
    raise FileNotFoundError(path)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("apk", help="APK or source repository root with --source")
    p.add_argument("--source", action="store_true")
    p.add_argument("--previous", type=pathlib.Path, help="Previous published manifest for the same client")
    p.add_argument("client_version")
    p.add_argument("client_code", type=int)
    p.add_argument("resource_version", type=int)
    p.add_argument("private_key", type=pathlib.Path)
    p.add_argument("public_key", type=pathlib.Path, help="Pinned DER public key")
    p.add_argument("output", type=pathlib.Path)
    a = p.parse_args()
    if a.client_code <= 0 or a.resource_version <= 0:
        p.error("Versions must be positive")
    if a.source:
        root = pathlib.Path(a.apk).resolve()
        files = []
        for f in sorted((root / "assets").rglob("*")):
            path = f.relative_to(root).as_posix()
            if not f.is_file() or f.is_symlink() or not f.resolve().is_relative_to(root) or not supported(path,a.client_code):
                continue
            if f.name.startswith("file_000") or f.name=="astral-nav-v021-redrawn.png" or path=="assets/audio/sfx/Astral_V7_Comparison.wav":
                continue
            if a.client_code < MIN_ENGINE_CODE and len(f.relative_to(root).parts)>3 and not path.startswith("assets/audio/"):
                continue
            data = f.read_bytes()
            files.append(dict(path=path,size=len(data),sha256=hashlib.sha256(data).hexdigest()))
        j = dict(schema=1, clientVersion=a.client_version, clientVersionCode=a.client_code, files=sorted(files, key=lambda f: f["path"]))
    else:
        j = inventory(a.apk, a.client_version, a.client_code)
    j["files"] = [f for f in j["files"] if supported(f["path"],a.client_code)]
    if not j["files"] or len(j["files"]) > 10000 or any(not 0 < f["size"] <= 100_000_000 for f in j["files"]) or sum(f["size"] for f in j["files"]) > 250_000_000:
        raise ValueError("Resource limits exceeded")
    if a.source:
        validate_groups(j["files"],a.client_code,lambda p:(root/p).read_bytes())
    else:
        with zipfile.ZipFile(a.apk) as z:
            validate_groups(j["files"], a.client_code, lambda p: read_apk_resource(z, p))
    j["resourceVersion"] = a.resource_version
    if a.client_code >= MIN_ENGINE_CODE:
        history = a.previous or pathlib.Path("resource-updates") / str(a.client_code) / "manifest.json"
        previous = read_previous(history,a.public_key,a.client_code)
        if previous and previous[0]["resourceVersion"] >= a.resource_version:
            raise ValueError("Invalid previous release")
        j["predecessor"] = predecessor(previous)
        j["modules"] = index(j["files"], previous[0]["modules"] if previous else None)
        print("Release difference:",json.dumps(difference(j["files"],previous),ensure_ascii=False))
        validate(j)
    raw = json.dumps(j, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    if len(raw) > 2_000_000:
        raise ValueError("Manifest too large")
    with tempfile.TemporaryDirectory() as tmp:
        t = pathlib.Path(tmp)
        m = t / "manifest.json"
        s = t / "manifest.sig"
        m.write_bytes(raw)
        subprocess.run(["openssl", "dgst", "-sha256", "-sign", str(a.private_key), "-out", str(s), str(m)], check=True)
        pub = t / "public.pem"
        subprocess.run(["openssl", "pkey", "-pubin", "-inform", "DER", "-in", str(a.public_key), "-out", str(pub)], check=True)
        subprocess.run(["openssl", "dgst", "-sha256", "-verify", str(pub), "-signature", str(s), str(m)], check=True)
        dest = a.output / "resource-updates" / str(a.client_code)
        dest.mkdir(parents=True, exist_ok=True)
        version = dest / str(a.resource_version)
        version.mkdir(exist_ok=False)
        def write_resource(f, data):
            if len(data) != f["size"] or hashlib.sha256(data).hexdigest() != f["sha256"]:
                raise ValueError("Resource changed during staging")
            target = version / f["path"]
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        if a.source:
            for f in j["files"]:
                write_resource(f, (root / f["path"]).read_bytes())
        else:
            with zipfile.ZipFile(a.apk) as z:
                for f in j["files"]:
                    write_resource(f, read_apk_resource(z, f["path"]))
        (dest / "manifest.json").write_bytes(raw)
        (dest / "manifest.sig").write_bytes(s.read_bytes())
    print("Signed staging directory:", dest)

if __name__ == "__main__":
    main()
