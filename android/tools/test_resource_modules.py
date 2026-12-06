import unittest
from resource_modules import index,validate
class Modules(unittest.TestCase):
    def test_versions(self):
        a=[dict(path="assets/audio/a.mp3",size=4,sha256="a"*64),dict(path="assets/navigation/a.png",size=5,sha256="b"*64)]
        first=index(a)
        b=[dict(a[0],sha256="c"*64),a[1]]
        second=index(b,first)
        self.assertEqual(second["audio"]["version"],2)
        self.assertEqual(second["ui"],first["ui"])
        self.assertEqual(index(list(reversed(a))),first)
        self.assertEqual(index([],second)["audio"]["version"],3)
        j=dict(clientVersionCode=120,resourceVersion=2,files=b,modules=second)
        validate(j)
        j["modules"]["audio"]["sha256"]="0"*64
        with self.assertRaises(ValueError):validate(j)
if __name__=="__main__":unittest.main()
