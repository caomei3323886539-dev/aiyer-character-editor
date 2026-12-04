import json
import re
import subprocess
import sys
from pathlib import Path
from datetime import datetime

def validate(raw):
    if len(raw) > 262144:
        raise ValueError("configuration too large")
    def unique(pairs):
        out = {}
        for k, v in pairs:
            if k in out:
                raise ValueError("duplicate key")
            out[k] = v
        return out
    data = json.loads(raw, object_pairs_hook=unique)
    if set(data) != {"schema", "configVersion", "notices"} or type(data["schema"]) is not int or data["schema"] != 1:
        raise ValueError("invalid schema")
    version = data["configVersion"]
    if type(version) is not int or not 1 <= version <= 2147483647:
        raise ValueError("invalid version")
    notices = data["notices"]
    if not isinstance(notices, list) or len(notices) > 100:
        raise ValueError("invalid notices")
    seen = set()
    limits = {"id":64,"category":16,"date":10,"title":120,"summary":300,"content":4000}
    for n in notices:
        if not isinstance(n, dict) or set(n) != set(limits):
            raise ValueError("invalid notice fields")
        for k, limit in limits.items():
            if not isinstance(n[k], str) or not 1 <= len(n[k]) <= limit or not n[k].strip():
                raise ValueError("invalid field: "+k)
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", n["id"]) or n["id"] in seen:
            raise ValueError("invalid notice id")
        seen.add(n["id"])
        if n["category"] not in ("更新公告","开发动态","问题通知"):
            raise ValueError("invalid category")
        if not re.fullmatch(r"[0-9]{4}\.[0-9]{2}\.[0-9]{2}", n["date"]):
            raise ValueError("invalid date")
        datetime.strptime(n["date"], "%Y.%m.%d")
    return version

def verify(raw_path, sig_path, public):
    subprocess.run(["openssl","dgst","-sha256","-verify",str(public),"-keyform","DER","-signature",str(sig_path),str(raw_path)],check=True)

def main():
    source, key, public, output = map(Path, sys.argv[1:])
    raw = source.read_bytes()
    version = validate(raw)
    output.mkdir(parents=True, exist_ok=True)
    config = output / "notices.json"
    sig = output / "notices.sig"
    config.write_bytes(raw)
    subprocess.run(["openssl","dgst","-sha256","-sign",str(key),"-out",str(sig),str(config)],check=True)
    verify(config,sig,public)
    print(f"Validated and signed C{version:04d}")

if __name__ == "__main__":
    main()
