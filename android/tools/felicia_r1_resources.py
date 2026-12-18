"""Stage the first signed 292 overlay: only the approved Felicia R1 PNGs."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path
import subprocess
import tempfile
from resource_groups import validate_groups
from resource_modules import index, validate
from resource_policy import supported

PACKAGE = "official-characters/CHR-900002/r1/package.json"
PACKAGE_SHA = "a6c848cf034b7abd1ca25447c67cd9318e22e75287ae4e490d4db73951d5af1d"
PREFIX = "assets/character/official/CHR-900002/r1/"
CODE, VERSION, CLIENT = 292, 1, "0.17.53"
KINDS = ("avatar", "battle-portrait", "portrait")

def digest(data):
    return hashlib.sha256(data).hexdigest()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("repo", type=Path)
    ap.add_argument("stage", type=Path)
    ap.add_argument("private_key", type=Path)
    ap.add_argument("public_key", type=Path)
    a = ap.parse_args()
    repo = a.repo.resolve()
    if (repo / "resource-updates" / str(CODE)).exists():
        raise ValueError("292 already has resource state; do not replace a live predecessor")
    raw = (repo / PACKAGE).read_bytes()
    if digest(raw) != PACKAGE_SHA:
        raise ValueError("Unexpected Felicia R1 source package")
    pkg = json.loads(raw)
    files = []
    seen = set()
    for src in pkg["assets"]:
        kind, path = src["kind"], src["path"]
        item = repo / path
        if (kind not in KINDS or kind in seen or path != PREFIX + kind + ".png"
                or not supported(path, CODE) or item.resolve() != item or not item.is_file()):
            raise ValueError("Invalid resource entry")
        seen.add(kind)
        data = item.read_bytes()
        if len(data) != src["bytes"] or digest(data) != src["sha256"]:
            raise ValueError("Original image mismatch: " + kind)
        files.append(dict(path=path, size=len(data), sha256=digest(data)))
    if seen != set(KINDS):
        raise ValueError("Expected exactly three Felicia images")
    files.sort(key=lambda f: f["path"])
    validate_groups(files, CODE, lambda p: (repo / p).read_bytes())
    manifest = dict(schema=1, clientVersion=CLIENT, clientVersionCode=CODE, resourceVersion=VERSION,
                    predecessor=None, modules=index(files), files=files)
    validate(manifest)
    root = a.stage / str(CODE)
    root.mkdir(parents=True, exist_ok=False)
    m, s = root / "manifest.json", root / "manifest.sig"
    m.write_text(json.dumps(manifest, ensure_ascii=False, sort_keys=True, separators=(",", ":")), encoding="utf-8")
    subprocess.run(["openssl","dgst","-sha256","-sign",str(a.private_key),"-out",str(s),str(m)],check=True)
    with tempfile.TemporaryDirectory() as t:
        pub = Path(t) / "trusted-public.pem"
        subprocess.run(["openssl","pkey","-pubin","-inform","DER","-in",str(a.public_key),"-out",str(pub)],check=True)
        subprocess.run(["openssl","dgst","-sha256","-verify",str(pub),"-signature",str(s),str(m)],check=True)
    for f in files:
        path = f["path"]
        out = root / str(VERSION) / path
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(repo / path, out)
    print("Signed first 292 overlay: exactly three Felicia R1 PNGs", digest(m.read_bytes()))

if __name__ == "__main__":
    main()
