#!/usr/bin/env python3
"""Read-only PNG inventory and conservative retirement audit."""
import collections
import hashlib
import json
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
CONFIG = ROOT / "tools/asset-governance-round5.json"

def tracked():
    return subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode("utf-8").strip("\0").split("\0")

def audit():
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    paths = tracked()
    groups = collections.defaultdict(list)
    images = {}
    sources = {}
    unreadable = []
    suffixes = {".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".html", ".css", ".json", ".webmanifest", ".kt", ".kts", ".java", ".xml", ".svg", ".py", ".yml", ".yaml", ".md", ".sh", ".ps1", ".toml", ".txt"}
    for name in paths:
        file = ROOT / name
        if name.lower().endswith(".png"):
            data = file.read_bytes()
            digest = hashlib.sha256(data).hexdigest()
            images[name] = {"bytes": len(data), "sha256": digest,
                            "gitBlob": hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()}
            groups[digest].append(name)
        elif file.suffix.lower() in suffixes and name not in {"tools/asset-governance-round5.json", "tools/asset_governance.py"}:
            try:
                sources[name] = file.read_text(encoding="utf-8")
            except (OSError, UnicodeError):
                unreadable.append(name)
    rows = []
    for entry in cfg["candidates"]:
        name = entry["path"]
        if name not in images:
            rows.append({"path": name, "status": "missing-review"})
            continue
        item = images[name]
        parent = str(pathlib.PurePosixPath(name).parent)
        basename = pathlib.PurePosixPath(name).name
        # Broad matching intentionally includes directory-based dynamic loaders,
        # build exclusions, tests, historical manifests and documentation.
        needles = {name, basename, parent}
        refs = sorted(source for source, content in sources.items()
                      if any(needle in content for needle in needles))
        aliases = sorted(x for x in groups[item["sha256"]] if x != name)
        rows.append({"path": name, **item, "baselineMatch": item["gitBlob"] == entry["gitBlob"],
                     "protected": any(name.startswith(p) for p in cfg["protectedPrefixes"]),
                     "aliases": aliases, "possibleReferences": refs,
                     "status": "manual-review-required"})
    duplicate_groups = [v for v in groups.values() if len(v) > 1]
    return {"pngCount": len(images), "pngBytes": sum(x["bytes"] for x in images.values()),
            "duplicateGroups": len(duplicate_groups),
            "duplicateExtraBytes": sum((len(v)-1)*images[v[0]]["bytes"] for v in duplicate_groups),
            "candidateBytes": sum(x.get("bytes", 0) for x in rows),
            "unreadableSources": unreadable, "candidates": rows,
            "automaticDeletion": False,
            "limitations": "Static substring scan is not proof of non-use. Verify dynamic URLs, runtime downloads, signed manifests, Web caches and application tests before retirement."}

if __name__ == "__main__":
    print(json.dumps(audit(), ensure_ascii=False, indent=2))
