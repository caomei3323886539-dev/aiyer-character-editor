"""Prepare a signed resource release from a candidate APK; never publishes automatically."""
import argparse
import hashlib
import json
import pathlib
import subprocess
import tempfile
import zipfile
from resource_manifest import inventory, MEDIA

def main():
    p = argparse.ArgumentParser()
    p.add_argument("apk", help="APK or source repository root with --source")
    p.add_argument("--source", action="store_true")
    p.add_argument("client_version")
    p.add_argument("client_code", type=int)
    p.add_argument("resource_version", type=int)
    p.add_argument("private_key", type=pathlib.Path)
    p.add_argument("public_key", type=pathlib.Path, help="Pinned DER public key")
    p.add_argument("output", type=pathlib.Path)
    a = p.parse_args()
    if a.client_code <= 0 or a.resource_version <= 0:
        p.error("Versions must be positive")
    image_ext = (".png", ".jpg", ".jpeg", ".webp")
    audio_ext = (".mp3", ".ogg", ".wav", ".m4a")
    def supported(path):
        suffix = pathlib.Path(path).suffix.lower()
        return suffix in image_ext or (a.client_code >= 90 and path.startswith("assets/audio/") and suffix in audio_ext)
    if a.source:
        root = pathlib.Path(a.apk).resolve()
        files = []
        for folder in ("landscape", "interaction", "terminal", "audio"):
            for f in sorted((root / "assets" / folder).rglob("*") if folder == "audio" else (root / "assets" / folder).glob("*")):
                path = f.relative_to(root).as_posix()
                if not f.is_file() or f.is_symlink() or not f.resolve().is_relative_to(root) or not MEDIA.fullmatch(path):
                    continue
                if not supported(path) or path == "assets/audio/sfx/Astral_V7_Comparison.wav":
                    continue
                if f.name.startswith("file_000") or f.name == "astral-nav-v021-redrawn.png":
                    continue
                data = f.read_bytes()
                files.append(dict(path=path, size=len(data), sha256=hashlib.sha256(data).hexdigest()))
        j = dict(schema=1, clientVersion=a.client_version, clientVersionCode=a.client_code, files=sorted(files, key=lambda f: f["path"]))
    else:
        j = inventory(a.apk, a.client_version, a.client_code)
    j["files"] = [f for f in j["files"] if supported(f["path"])]
    if not j["files"] or len(j["files"]) > 10000 or any(not 0 < f["size"] <= 100_000_000 for f in j["files"]) or sum(f["size"] for f in j["files"]) > 250_000_000:
        raise ValueError("Resource limits exceeded")
    j["resourceVersion"] = a.resource_version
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
                    write_resource(f, z.read("assets/" + f["path"]))
        (dest / "manifest.json").write_bytes(raw)
        (dest / "manifest.sig").write_bytes(s.read_bytes())
    print("Signed staging directory:", dest)

if __name__ == "__main__":
    main()
