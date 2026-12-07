import hashlib,json,struct,unittest
from pathlib import Path
from resource_policy import supported,MIN_ENGINE_CODE
ROOT=Path(__file__).resolve().parents[2]
DIR=ROOT/"assets/resource-center-v1"
class ResourceCenterArt(unittest.TestCase):
    def test_uploaded_art(self):
        j=json.loads((DIR/"manifest.json").read_text())
        self.assertEqual(j["schema"],1)
        expected={"panel-main.png":(1024,640),"header-strip.png":(1024,128),"module-card.png":(512,320)}
        expected.update({f"icon-{x}.png":(256,256) for x in ("art","ui","motion","audio","element","world","config","data","back","close")})
        expected.update({f"button-{x}.png":(512,128) for x in ("primary","secondary","danger","apply")})
        expected.update({f"progress-{x}.png":(1024,64) for x in ("track","fill")})
        expected.update({f"state-{x}.png":(256,256) for x in ("downloading","complete","error","active","waiting","recovering")})
        self.assertEqual(set(expected),{f.name for f in DIR.glob("*.png")})
        self.assertEqual(len(j["files"]),25)
        self.assertEqual(set(expected),{f["name"] for f in j["files"]})
        for f in j["files"]:
            raw=(DIR/f["name"]).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(),f["sha256"])
            self.assertEqual(len(raw),f["size"])
            self.assertEqual(raw[:16],b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
            self.assertEqual(struct.unpack(">IIBB",raw[16:26]),(*expected[f["name"]],8,6))
            self.assertTrue(supported("assets/resource-center-v1/"+f["name"],MIN_ENGINE_CODE))
        self.assertFalse(supported("assets/resource-center-v1/manifest.json",MIN_ENGINE_CODE))
if __name__=="__main__":unittest.main()
