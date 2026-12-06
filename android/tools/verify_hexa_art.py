"""Verify exact delivered transition PNGs and package identity. Staging allows zero PNGs only."""
import hashlib,json,struct,sys,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]
folder=root/"assets/transition-v1"
manifest=json.loads((folder/"manifest.json").read_text(encoding="utf-8"))
files=manifest["files"]
assert len(files)==len({f["name"] for f in files})==14
assert manifest["backgroundIncludesU"] is True
present=[f for f in files if (folder/f["name"]).is_file()]
assert len(present) in (0,14),"Incomplete Hexa art upload"
def verify(f,data):
    assert data[:8]==b"\x89PNG\r\n\x1a\n" and data[12:16]==b"IHDR",f["name"]
    assert struct.unpack(">II",data[16:24])==(f["width"],f["height"]),f["name"]
    if f["alpha"]: assert data[25]==6, f["name"]+" must be RGBA"
    assert hashlib.sha256(data).hexdigest()==f["sha256"],f["name"]+" bytes changed"
for f in present: verify(f,(folder/f["name"]).read_bytes())
if len(sys.argv)>1:
    with zipfile.ZipFile(sys.argv[1]) as apk:
        assert json.loads(apk.read("assets/assets/transition-v1/manifest.json"))==manifest
        for f in present: verify(f,apk.read("assets/assets/transition-v1/"+f["name"]))
print("Hexa staging artwork",len(present),"/14 verified")
