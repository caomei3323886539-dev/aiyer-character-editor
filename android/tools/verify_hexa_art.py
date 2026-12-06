"""Verify 13 approved transparent PNGs and byte-identical original WebP background."""
import hashlib,json,struct,sys,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]
folder=root/"assets/transition-v1"
manifest=json.loads((folder/"manifest.json").read_text(encoding="utf-8"))
files=manifest["files"]
assert len(files)==len({f["name"] for f in files})==14
assert manifest["backgroundIncludesU"] is True
present=[f for f in files if (folder/f["name"]).is_file()]
assert len(present)==14,"Incomplete Hexa art upload"
def verify(f,data):
    if f["format"]=="WEBP":
        assert f["name"]=="background.webp" and data[:4]==b"RIFF" and data[8:16]==b"WEBPVP8X",f["name"]
        assert len(data)>=30 and int.from_bytes(data[4:8],"little")+8==len(data),f["name"]
        size=(int.from_bytes(data[24:27],"little")+1,int.from_bytes(data[27:30],"little")+1)
        assert size==(f["width"],f["height"]),f["name"]
    else:
        assert f["format"]=="PNG" and data[:8]==b"\x89PNG\r\n\x1a\n" and data[12:16]==b"IHDR",f["name"]
        assert struct.unpack(">II",data[16:24])==(f["width"],f["height"]),f["name"]
        if f["alpha"]: assert data[25]==6, f["name"]+" must be RGBA"
    assert hashlib.sha256(data).hexdigest()==f["sha256"],f["name"]+" bytes changed"
for f in present: verify(f,(folder/f["name"]).read_bytes())
if len(sys.argv)>1:
    with zipfile.ZipFile(sys.argv[1]) as apk:
        assert json.loads(apk.read("assets/assets/transition-v1/manifest.json"))==manifest
        for f in present: verify(f,apk.read("assets/assets/transition-v1/"+f["name"]))
print("Hexa staging artwork",len(present),"/14 verified")
