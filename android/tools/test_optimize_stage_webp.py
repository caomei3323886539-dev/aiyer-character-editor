"""Android staged WebP optimizer keeps official portraits and rewrites references."""
import hashlib
import json
import os
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from optimize_stage_webp import LIMIT, optimize


class OptimizeStageWebpTest(unittest.TestCase):
    def test_converts_large_scene_and_rewrites_css(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            scene = root / "assets/landscape"
            scene.mkdir(parents=True)
            png = scene / "hall-scene.png"
            png.write_bytes(Path(__file__).resolve().parents[2].joinpath("assets/landscape/hall_bg_day.png").read_bytes())
            self.assertGreater(png.stat().st_size, LIMIT)
            (root / "android-world.css").write_text(
                "body{background:url('assets/landscape/hall-scene.png')}",
                encoding="utf-8",
            )
            official = root / "assets/character/official/CHR-900001/r1"
            official.mkdir(parents=True)
            portrait = official / "portrait.png"
            portrait.write_bytes(Path(__file__).resolve().parents[2].joinpath("resource-updates/231/2/assets/character/official/CHR-900001/r1/portrait.png").read_bytes())
            before = portrait.read_bytes()
            report = optimize(root)
            self.assertTrue(any(row["path"].endswith("hall-scene.png") for row in report))
            self.assertTrue((scene / "hall-scene.webp").is_file())
            self.assertFalse(png.exists())
            self.assertIn("hall-scene.webp", (root / "android-world.css").read_text(encoding="utf-8"))
            self.assertEqual(portrait.read_bytes(), before)

    def test_does_not_rewrite_longer_filenames_or_locked_hexa_runtime(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            glass = root / "assets/detail-glass"
            glass.mkdir(parents=True)
            panel = glass / "panel.png"
            panel.write_bytes(Path(__file__).resolve().parents[2].joinpath("assets/detail-glass/panel.png").read_bytes())
            self.assertGreater(panel.stat().st_size, LIMIT)
            hexa = Path(__file__).resolve().parents[2].joinpath("android-hexa-v6.js").read_text(encoding="utf-8")
            (root / "android-hexa-v6.js").write_text(hexa, encoding="utf-8")
            (root / "android-hexa-v6.css").write_text("locked-css", encoding="utf-8")
            (root / "android-loading.js").write_text("locked-loading", encoding="utf-8")
            (root / "android-loading.css").write_text("locked-loading-css", encoding="utf-8")
            (root / "character-glass.css").write_text(
                "div{background:url(assets/detail-glass/panel.png)}",
                encoding="utf-8",
            )
            (root / "other.js").write_text("const art='hex-panel.png'; const panel='panel.png';", encoding="utf-8")
            (glass / "manifest.json").write_text(
                json.dumps({"files": [{"name": "panel.png", "sha256": "0" * 64}]}),
                encoding="utf-8",
            )
            report = optimize(root)
            self.assertTrue(any(row["path"].endswith("detail-glass/panel.png") for row in report))
            self.assertTrue((glass / "panel.webp").is_file())
            self.assertEqual((root / "android-hexa-v6.js").read_text(encoding="utf-8"), hexa)
            self.assertIn("hex-panel.png", (root / "android-hexa-v6.js").read_text(encoding="utf-8"))
            self.assertNotIn("hex-panel.webp", (root / "android-hexa-v6.js").read_text(encoding="utf-8"))
            self.assertIn("assets/detail-glass/panel.webp", (root / "character-glass.css").read_text(encoding="utf-8"))
            other = (root / "other.js").read_text(encoding="utf-8")
            self.assertIn("hex-panel.png", other)
            self.assertIn("panel.webp", other)
            self.assertEqual((root / "android-loading.js").read_text(encoding="utf-8"), "locked-loading")
            manifest = json.loads((glass / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["files"][0]["name"], "panel.webp")
            self.assertEqual(
                manifest["files"][0]["sha256"],
                hashlib.sha256((glass / "panel.webp").read_bytes()).hexdigest(),
            )

    def test_refuses_to_edit_repository_source_tree(self):
        with self.assertRaises(ValueError):
            optimize(Path(__file__).resolve().parents[2])


if __name__ == "__main__":
    unittest.main()
