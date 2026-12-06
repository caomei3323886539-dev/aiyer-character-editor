"""Deterministic module fingerprints and monotonic per-client release counters."""
import hashlib
from resource_policy import GROUPS, MIN_ENGINE_CODE
MODULES=("art","ui","motion","audio","element","world","config","data")
PREFIX=dict(zip(MODULES,"AUMB EWCD".replace(" ","")))
def category(path):
    if path.endswith(".json"):
        return "config" if path=="assets/transition-v6/manifest.json" else "data"
    parts=path.split("/")
    if len(parts)==2:return "element"
    return next(k for k,v in GROUPS.items() if parts[1] in v)
def fingerprints(files):
    result={}
    for module in MODULES:
        rows=sorted((f for f in files if category(f["path"])==module),key=lambda f:f["path"])
        raw="".join(f'{f["path"]}\t{f["size"]}\t{f["sha256"]}\n' for f in rows).encode("ascii")
        result[module]=dict(sha256=hashlib.sha256(raw).hexdigest(),count=len(rows),size=sum(f["size"] for f in rows))
    return result
def index(files,previous=None):
    old=previous or {}
    return {k:dict(v,version=(old[k]["version"]+(old[k]["sha256"]!=v["sha256"]) if k in old else 1)) for k,v in fingerprints(files).items()}
def validate(manifest):
    if manifest["clientVersionCode"]<MIN_ENGINE_CODE:return
    modules=manifest["modules"]
    expected=fingerprints(manifest["files"])
    if set(modules)!=set(expected):raise ValueError("Missing or unknown module")
    for k,v in expected.items():
        m=modules[k]
        if set(m)!=set(v)|{"version"} or any(m[x]!=v[x] for x in v) or type(m["version"]) is not int or not 1<=m["version"]<=manifest["resourceVersion"]:
            raise ValueError("Invalid module index: "+k)
