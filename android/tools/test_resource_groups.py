import unittest,json,hashlib,struct
from resource_groups import validate_groups,BASE,CONFIG,SPEC
from resource_policy import supported
class Groups(unittest.TestCase):
    def fixture(self):
        data={}; records=[]
        for n,(w,h,alpha) in SPEC.items():
            payload=b"\x89PNG\r\n\x1a\n"+b"\x00\x00\x00\rIHDR"+struct.pack(">IIBBBBB",w,h,8,6 if alpha else 2,0,0,0)+b"test"
            data[BASE+n]=payload
            records.append(dict(name=n,width=w,height=h,alpha=alpha,sha256=hashlib.sha256(payload).hexdigest()))
        data[CONFIG]=json.dumps(dict(schema=1,style="Astral Hexa V6.0",enabled=True,files=records)).encode()
        entries=[dict(path=p,size=len(v),sha256=hashlib.sha256(v).hexdigest()) for p,v in data.items()]
        return data,entries
    def test_group(self):
        d,e=self.fixture();validate_groups(e,114,d.__getitem__)
        with self.assertRaises(ValueError):validate_groups(e[:-1],114,d.__getitem__)
    def test_tamper(self):
        d,e=self.fixture();j=json.loads(d[CONFIG]);j["files"][0]["sha256"]="0"*64;d[CONFIG]=json.dumps(j).encode()
        with self.assertRaises(ValueError):validate_groups(e,114,d.__getitem__)
    def test_allowlist(self):
        self.assertTrue(supported(CONFIG,114))
        self.assertFalse(supported(CONFIG,113))
        self.assertFalse(supported("assets/transition-v6/other.json",114))
    def test_real_art(self):
        from pathlib import Path
        root=Path(__file__).resolve().parents[2]
        paths=[CONFIG]+[BASE+n for n in SPEC]
        data={p:(root/p).read_bytes() for p in paths}
        entries=[dict(path=p,size=len(v),sha256=hashlib.sha256(v).hexdigest()) for p,v in data.items()]
        validate_groups(entries,114,data.__getitem__)
if __name__=="__main__":unittest.main()
