"""Strict allowlisted config and complete-group validation before signing/deployment."""
import json,struct,hashlib
from resource_policy import MIN_ENGINE_CODE, DATA_PATH
from resource_data import validate_data
BASE="assets/transition-v6/"
CONFIG=BASE+"manifest.json"
SPEC={"hex-panel.png":(1280,1108,True),"hex-core.png":(1024,886,True),"ring-segments.png":(2048,2048,True),"side-mark.png":(768,144,True),"light-band.png":(1536,1536,True),"background.png":(3072,1416,False)}
PATHS={BASE+n for n in SPEC}|{CONFIG}
def validate_groups(files,code,read):
    index={f["path"]:f for f in files}
    sizes={}
    for f in files:
        if sizes.setdefault(f["sha256"],f["size"])!=f["size"]:
            raise ValueError("Conflicting digest size")
    if code>=MIN_ENGINE_CODE and DATA_PATH in index:
        validate_data(read(DATA_PATH))
    group={p for p in index if p.startswith(BASE)}
    if code<MIN_ENGINE_CODE or not group:
        return
    if group!=PATHS:
        raise ValueError("Incomplete Hexa resource group")
    raw=read(CONFIG)
    if len(raw)>16384:
        raise ValueError("Configuration too large")
    j=json.loads(raw)
    if set(j)!={"schema","style","enabled","files"} or type(j["schema"]) is not int or j["schema"]!=1 or j["style"]!="Astral Hexa V6.0" or j["enabled"] is not True or not isinstance(j["files"],list) or len(j["files"])!=len(SPEC):
        raise ValueError("Invalid Hexa configuration")
    seen=set()
    for f in j["files"]:
        if set(f)!={"name","width","height","alpha","sha256"}:
            raise ValueError("Unknown configuration fields")
        n=f["name"]
        if n in seen or n not in SPEC:
            raise ValueError("Unexpected resource")
        seen.add(n)
        w,h,alpha=SPEC[n]
        if type(f["width"]) is not int or type(f["height"]) is not int or (f["width"],f["height"])!=(w,h) or f["alpha"] is not alpha or f["sha256"]!=index[BASE+n]["sha256"]:
            raise ValueError("Configuration mismatch")
        data=read(BASE+n)
        if hashlib.sha256(data).hexdigest()!=f["sha256"] or len(data)<33 or data[:8]!=b"\x89PNG\r\n\x1a\n" or data[8:16]!=b"\x00\x00\x00\rIHDR" or struct.unpack(">IIBB",data[16:26])!=(w,h,8,6 if alpha else 2):
            raise ValueError("Invalid PNG header or digest")
