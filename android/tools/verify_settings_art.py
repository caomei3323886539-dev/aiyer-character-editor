"""Verify the complete settings-v4 upload and its APK packaging.
Until the user uploads the first set, the old settings art is a supported fallback.
A partial upload fails the build; all 31 files must be uploaded together.
"""
import json, struct, sys, zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[2]
folder=root/"assets/settings-v4"
m=json.loads((folder/"manifest.json").read_text(encoding="utf-8"))
names=m["files"]
assert len(names)==len(set(names))==31
present=[n for n in names if (folder/n).is_file()]
assert len(present) in (0,31), "Settings PNG upload incomplete"
def verify(n,b):
    assert b[:8]==b"\x89PNG\r\n\x1a\n" and b[12:16]==b"IHDR", n
    w,h=struct.unpack(">II",b[16:24])
    assert w>0 and h>0,n
    if n=="slider-thumb.png": assert w==h,n
    if n=="panel-frame.png": assert min(w,h)>2*m["panelSlice"],n
    print(n,w,h)
for n in present: verify(n,(folder/n).read_bytes())
if len(sys.argv)>1:
    with zipfile.ZipFile(sys.argv[1]) as z:
        assert json.loads(z.read("assets/assets/settings-v4/manifest.json"))==m
        for n in present:
            data=z.read("assets/assets/settings-v4/"+n)
            verify(n,data)
            assert data==(folder/n).read_bytes(),n
print("Settings original art verified:",len(present),"/31; old art fallback if zero")
