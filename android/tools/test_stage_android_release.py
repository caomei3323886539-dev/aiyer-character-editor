import base64
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from stage_android_release import digest, stage


class StageReleaseTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as folder:
            key = Path(folder) / "key"
            subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt",
                            "rsa_keygen_bits:2048", "-out", str(key)], check=True, stderr=subprocess.DEVNULL)
            cls.key = key.read_text()
            cls.public = subprocess.check_output(["openssl", "pkey", "-in", str(key), "-pubout", "-outform", "DER"])

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.repo = self.root / "source"
        target = self.repo / "android/app/src/main/assets"
        target.mkdir(parents=True)
        (target / "resource-signing-public.b64").write_bytes(base64.b64encode(self.public))
        (self.repo / "android/app/build.gradle.kts").write_text('val astralVersion = "0.10.0"\nval astralBuildCode = 70\n')
        asset = self.repo / "assets/landscape/test.png"
        asset.parent.mkdir(parents=True)
        asset.write_bytes(b"fixture image bytes")
        self.apk = self.root / "app-release.apk"
        self.apk.write_bytes(b"exact APK bytes")
        self.out = self.root / "out"

    def call_stage(self, **changes):
        args = dict(repo=self.repo, apk=self.apk, version="0.10.0", code=70, commit="a"*40,
                    run_id=17, output=self.out, private_key=self.key)
        return stage(**(args | changes))

    def test_real_signing_and_isolated_verification(self):
        receipt = self.call_stage()
        manifest = self.out / "resource-updates/70/manifest.json"
        self.assertEqual(receipt["apkSha256"], digest(self.apk))
        self.assertEqual(receipt["manifestSha256"], digest(manifest))
        self.assertEqual(receipt["resourceVersion"], 1)
        self.assertEqual(json.loads((self.out / "receipt.json").read_text()), receipt)
        self.assertFalse((self.repo / "resource-updates").exists())

    def test_mismatched_apk_version_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "does not match"):
            self.call_stage(code=71)
        self.assertFalse(self.out.exists())

    def test_missing_signing_material_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "secret missing"):
            self.call_stage(private_key="")
        self.assertFalse(self.out.exists())

    def test_bad_signature_history_does_not_issue_receipt(self):
        heads = self.repo / "resource-updates/70"
        heads.mkdir(parents=True)
        (heads / "manifest.json").write_text("{}")
        (heads / "manifest.sig").write_bytes(b"not valid")
        with self.assertRaises(subprocess.CalledProcessError):
            self.call_stage()
        self.assertFalse((self.out / "receipt.json").exists())


if __name__ == "__main__":
    unittest.main()
