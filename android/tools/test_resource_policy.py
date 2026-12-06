import unittest
import tempfile
import zipfile
from pathlib import Path
from resource_policy import supported, DIRECTORIES, MIN_ENGINE_CODE
from resource_manifest import inventory
class PolicyTest(unittest.TestCase):
    def test_all_directories(self):
        for folder in DIRECTORIES:
            self.assertTrue(supported(f"assets/{folder}/nested/test.png",118),folder)
        self.assertFalse(supported("assets/character-selector-v1/search-icon.png",117))
        self.assertTrue(supported("assets/landscape/test.png",70))
        self.assertFalse(supported("assets/audio/test.mp3",70))
        self.assertTrue(supported("assets/audio/test.mp3",90))
        self.assertTrue(supported("assets/1.webp",118))
        for code in (112,117):
            self.assertFalse(supported("assets/mailbox-v1/mail-read.png",code))
        self.assertTrue(supported("assets/mailbox-v1/mail-read.png",118))
    def test_rejections(self):
        for path in ("assets/../test.png","assets/navigation/../test.png","assets/navigation//test.png","assets/navigation/%2e%2e/test.png","assets/navigation/test.js","assets/navigation/test.svg","assets/transition-v6/other.json","assets/fonts/test.ttf","assets/user/test.png","assets/navigation/png","assets/interaction/data-flow-v3/test.png","assets/landscape/file_000x.png","assets/navigation/test.mp3"):
            self.assertFalse(supported(path,118),path)
    def test_inventory(self):
        with tempfile.TemporaryDirectory() as t:
            apk=Path(t)/"test.apk"
            with zipfile.ZipFile(apk,"w") as z:
                for path in ("assets/landscape/test.png","assets/navigation/test.png","assets/transition-v6/test.png","assets/navigation/test.js"):
                    z.writestr("assets/"+path,b"fixture")
            old=inventory(apk,"0.17.5",117)
            new=inventory(apk,"0.17.6",118)
            self.assertEqual(len(old["files"]),1)
            self.assertEqual(len(new["files"]),3)
if __name__=="__main__":
    unittest.main()
