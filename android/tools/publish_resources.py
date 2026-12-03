"""Prepare a signed resource release from a candidate APK; never publishes automatically."""
import argparse
import json
import pathlib
import subprocess
import tempfile
import zipfile
from resource_manifest import inventory

def main():
    p = argparse.ArgumentParser()
    p.add_argument("apk")
    p.add_argument("client_version")
    p.add_argument("client_code", type=int)
    p.add_argument("resource_version", type=int)
    p.add_argument("private_key", type=pathlib.Path)
    p.add_argument("public_key", type=pathlib.Path, help="Pinned DER public key")
    p.add_argument("output", type=pathlib.Path)
    a = p.parse_args()
    if a.client_code <= 0 or a.resource_version <= 0:
        p.error("Versions must be positive")
    j = inventory(a.apk, a.client_version, a.client_code)
    # Images only until Android audio range serving is implemented.
    j["files"] = [f for f in j["files"] if pathlib.Path(f["path"]).suffix.lower() in (".png", ".jpg", ".jpeg", ".webp")]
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
        with zipfile.ZipFile(a.apk) as z:
            for f in j["files"]:
                target = version / f["path"]
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(z.read("assets/" + f["path"]))
        (dest / "manifest.json").write_bytes(raw)
        (dest / "manifest.sig").write_bytes(s.read_bytes())
    print("Signed staging directory:", dest)

if __name__ == "__main__":
    main()
