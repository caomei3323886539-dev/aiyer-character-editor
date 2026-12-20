"""CHR-900001 r1/r2 art is identical; APK inventory can alias the missing r2 copies."""
import hashlib
import pathlib
import tempfile
import unittest
import zipfile

from resource_manifest import alias_official_art, inventory, official_art_source

ROOT = pathlib.Path(__file__).resolve().parents[2]
R1 = ROOT / "resource-updates/231/2/assets/character/official/CHR-900001/r1"
R2 = ROOT / "resource-updates/295/2/assets/character/official/CHR-900001/r2"
NAMES = ("avatar.png", "portrait.png", "battle-portrait.png")


class OfficialArtAliasTest(unittest.TestCase):
    def test_r1_and_r2_source_art_are_byte_identical(self):
        total = 0
        for name in NAMES:
            left = (R1 / name).read_bytes()
            right = (R2 / name).read_bytes()
            self.assertEqual(left, right, name)
            total += len(left)
        self.assertEqual(total, 3520292)

    def test_inventory_aliases_missing_r2_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            apk = pathlib.Path(tmp) / "fixture.apk"
            payload = b"official-art-bytes"
            with zipfile.ZipFile(apk, "w") as archive:
                archive.writestr("assets/assets/character/official/CHR-900001/r1/portrait.png", payload)
                archive.writestr("assets/assets/landscape/test.png", b"scene")
            result = inventory(apk, "0.17.62", 301)
            paths = {row["path"]: row for row in result["files"]}
            alias = "assets/character/official/CHR-900001/r2/portrait.png"
            source = "assets/character/official/CHR-900001/r1/portrait.png"
            self.assertIn(alias, paths)
            self.assertEqual(paths[alias]["sha256"], paths[source]["sha256"])
            self.assertEqual(paths[alias]["size"], paths[source]["size"])
            self.assertEqual(official_art_source(alias), source)
            self.assertEqual(
                paths[source]["sha256"],
                hashlib.sha256(payload).hexdigest(),
            )

    def test_existing_r2_files_are_not_replaced(self):
        files = [
            dict(path="assets/character/official/CHR-900001/r1/avatar.png", size=1, sha256="a" * 64),
            dict(path="assets/character/official/CHR-900001/r2/avatar.png", size=2, sha256="b" * 64),
        ]
        aliased = alias_official_art(files, 301)
        self.assertEqual(aliased, files)


if __name__ == "__main__":
    unittest.main()
