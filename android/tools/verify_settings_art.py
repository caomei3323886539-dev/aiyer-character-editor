"""Verify all 31 approved settings PNGs and byte identity in APK."""
import hashlib, json, struct, sys, zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]
folder=root/"assets/settings-v4"
m=json.loads((folder/"manifest.json").read_text(encoding="utf-8"))
names=m["files"]
assert len(names)==len(set(names))==31
assert set(m["blobs"])==set(names)
def verify(n,b):
    assert b[:8]==b"\x89PNG\r\n\x1a\n" and b[12:16]==b"IHDR",n
    w,h=struct.unpack(">II",b[16:24])
    assert w>0 and h>0,n
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==m["blobs"][n],"Approved settings art changed: "+n
    if n=="slider-thumb.png": assert w==h,n
    if n=="panel-frame.png": assert min(w,h)>2*m["panelSlice"],n
    print(n,w,h)
for n in names: verify(n,(folder/n).read_bytes())
if len(sys.argv)>1:
    with zipfile.ZipFile(sys.argv[1]) as z:
        assert json.loads(z.read("assets/assets/settings-v4/manifest.json"))==m
        for n in names: verify(n,z.read("assets/assets/settings-v4/"+n))
print("31/31 approved settings PNGs verified")
