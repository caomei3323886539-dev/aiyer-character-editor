"""Android staged WebP optimizer keeps official portraits and rewrites references."""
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

    def test_refuses_to_edit_repository_source_tree(self):
        with self.assertRaises(ValueError):
            optimize(Path(__file__).resolve().parents[2])


if __name__ == "__main__":
    unittest.main()
