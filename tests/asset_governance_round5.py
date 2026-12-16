import hashlib
import importlib.util
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("governance", ROOT / "tools/asset_governance.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class AuditTests(unittest.TestCase):
    def test_duplicate_reference_and_missing_candidate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            data = b"fixture"
            names = ["assets/old.png", "assets/new.png", "resource-updates/old.png"]
            for name in names:
                p = root / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(data)
            (root / "index.html").write_text('<img src="assets/old.png">')
            sha = hashlib.sha1(b"blob 7\0" + data).hexdigest()
            config = root / "config.json"
            config.write_text(json.dumps({"protectedPrefixes":["resource-updates/"],"candidates":[{"path":"assets/old.png","gitBlob":sha},{"path":"resource-updates/old.png","gitBlob":sha},{"path":"missing.png","gitBlob":sha}]}))
            with patch.object(mod,"ROOT",root), patch.object(mod,"CONFIG",config), patch.object(mod,"tracked",return_value=names+["index.html"]):
                result = mod.audit()
            self.assertEqual(result["pngCount"],3)
            self.assertEqual(result["duplicateExtraBytes"],14)
            self.assertTrue(result["candidates"][0]["baselineMatch"])
            self.assertIn("index.html",result["candidates"][0]["possibleReferences"])
            self.assertTrue(result["candidates"][1]["protected"])
            self.assertEqual(result["candidates"][2]["status"],"missing-review")
            self.assertFalse(result["automaticDeletion"])

if __name__ == "__main__":
    unittest.main()
