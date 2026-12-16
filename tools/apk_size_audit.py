#!/usr/bin/env python3
"""Report actual compressed APK entry sizes without unpacking or modifying it."""
import argparse
import collections
import hashlib
import json
import pathlib
import zipfile

def audit(path):
    groups = collections.defaultdict(lambda: {"count": 0, "bytes": 0, "compressedBytes": 0})
    hashes = collections.defaultdict(list)
    rows = []
    with zipfile.ZipFile(path) as z:
        for item in z.infolist():
            if item.is_dir():
                continue
            name = item.filename
            parts = name.split("/")
            group = "/".join(parts[:3]) if name.startswith("assets/assets/") else parts[0]
            row = {"path": name, "bytes": item.file_size, "compressedBytes": item.compress_size}
            rows.append(row)
            g = groups[group]
            g["count"] += 1
            g["bytes"] += item.file_size
            g["compressedBytes"] += item.compress_size
            if name.startswith("assets/"):
                hashes[hashlib.sha256(z.read(item)).hexdigest()].append(name)
    return {"apkBytes": path.stat().st_size, "entryCount": len(rows),
            "entryCompressedBytes": sum(r["compressedBytes"] for r in rows),
            "groups": dict(sorted(groups.items(), key=lambda p: -p[1]["compressedBytes"])),
            "largestEntries": sorted(rows, key=lambda r: -r["compressedBytes"])[:100],
            "duplicateAssetGroups": [v for v in hashes.values() if len(v)>1]}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("apk", type=pathlib.Path)
    parser.add_argument("--baseline-bytes", type=int)
    args = parser.parse_args()
    result = audit(args.apk)
    if args.baseline_bytes is not None:
        result["deltaBytes"] = result["apkBytes"] - args.baseline_bytes
    print(json.dumps(result, ensure_ascii=False, indent=2))
