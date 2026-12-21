"""Android staged WebP optimizer keeps official portraits and rewrites references."""
import hashlib
import json
import os
import re
import shutil
import tempfile
import unittest
from pathlib import Path

from PIL import Image

from optimize_stage_webp import LIMIT, LOCKED_BINARY, LOCKED_TEXT, optimize

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github/workflows/android-build.yml"
RASTER_REF = re.compile(r"[A-Za-z0-9_./\u4e00-\u9fff-]+\.(?:png|jpe?g)", re.I)
QUOTED = re.compile(r"'([^']+)'")


def _quoted_tuple(block: str) -> list[str]:
    return QUOTED.findall(block)


def workflow_byte_checked_files() -> list[str]:
    text = WORKFLOW.read_text(encoding="utf-8")
    files: list[str] = []
    equality = re.search(
        r"for f in \((.*?)\):\s*\n\s*assert z\.read\('assets/'\+f\)==pathlib\.Path\(f\)\.read_bytes\(\),f",
        text,
        re.S,
    )
    digest = re.search(
        r"for path in \((.*?)\):\s*\n\s*assert hashlib\.sha256\(z\.read\('assets/'\+path\)\)\.hexdigest\(\)==hashlib\.sha256\(pathlib\.Path\(path\)\.read_bytes\(\)\)\.hexdigest\(\), path",
        text,
        re.S,
    )
    if equality is None or digest is None:
        raise AssertionError("Could not parse byte-checked file lists from android-build.yml")
    files.extend(_quoted_tuple(equality.group(1)))
    files.extend(name for name in _quoted_tuple(digest.group(1)) if "{" not in name and "." in name)
    files.extend(f"assets/terminal-atlas/{key}.png" for key in ("hunt", "story", "world"))
    files.extend(
        [
            "android-hexa-v6.js",
            "android-hexa-v6.css",
            "android-loading.js",
            "android-loading.css",
            "assets/world-v1/manifest.json",
            "assets/transition-v6/manifest.json",
            "assets/navigation/character.png",
            "assets/navigation/backpack.png",
            "assets/navigation/weapon.png",
            "assets/navigation/contract.png",
        ]
    )
    materials = json.loads((ROOT / "assets/materials/materials.json").read_text(encoding="utf-8"))
    files.extend("assets/materials/" + item["image"] for item in materials["materials"])
    for item in json.loads((ROOT / "assets/resource-center-v1/manifest.json").read_text(encoding="utf-8"))["files"]:
        files.append("assets/resource-center-v1/" + item["name"])
    for item in json.loads((ROOT / "assets/lobby-startrack-nav/manifest.json").read_text(encoding="utf-8")):
        files.append("assets/lobby-startrack-nav/" + item["file"])
    for name in json.loads((ROOT / "assets/world-v1/manifest.json").read_text(encoding="utf-8"))["files"]:
        if name != "world-library-bg.png":
            files.append("assets/world-v1/" + name)
    for name in json.loads((ROOT / "assets/settings-v4/manifest.json").read_text(encoding="utf-8"))["files"]:
        files.append("assets/settings-v4/" + name)
    for name in ("u-avatar.png", "loading-label.png", "progress-track.png", "progress-fill.png"):
        files.append("assets/loading-v1/" + name)
    for item in json.loads((ROOT / "assets/transition-v1/manifest.json").read_text(encoding="utf-8"))["files"]:
        files.append("assets/transition-v1/" + item["name"])
    for item in json.loads((ROOT / "assets/transition-v6/manifest.json").read_text(encoding="utf-8"))["files"]:
        files.append("assets/transition-v6/" + item["name"])
    return list(dict.fromkeys(files))


def stage_web_tree(dest: Path) -> None:
    # Copy the byte-locked runtime files plus the asset tree the optimizer walks.
    for rel in sorted(LOCKED_TEXT | {"android-world.css"}):
        source = ROOT / rel
        if source.is_file():
            target = dest / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target)
    shutil.copytree(ROOT / "assets", dest / "assets", dirs_exist_ok=True)


def referenced_rasters(stage: Path, rel: str) -> list[tuple[str, list[Path]]]:
    text = (stage / rel).read_text(encoding="utf-8")
    prefixes = re.findall(r"assets/[A-Za-z0-9_./-]+/", text)
    found = []
    for ref in dict.fromkeys(RASTER_REF.findall(text)):
        candidates = [stage / ref, stage / "assets" / ref, stage / Path(rel).parent / ref]
        name = Path(ref).name
        for prefix in prefixes:
            candidates.append(stage / prefix / name)
            candidates.append(stage / prefix / ref)
        found.append((ref, candidates))
    return found


class OptimizeStageWebpTest(unittest.TestCase):
    def test_raster_skin_and_fixed_title_preserve_paths_and_original_bytes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            files = sorted((ROOT / "assets/astral-24").glob("*.png"))
            self.assertTrue(files)
            files.append(ROOT / "assets/landscape/title-god-valley.png")
            for source in files:
                staged = root / source.relative_to(ROOT)
                staged.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, staged)
            self.assertEqual(optimize(root), [])
            for source in files:
                self.assertEqual((root / source.relative_to(ROOT)).read_bytes(), source.read_bytes())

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

    def test_refuses_to_edit_repository_source_tree(self):
        with self.assertRaises(ValueError):
            optimize(Path(__file__).resolve().parents[2])

    def test_locked_four_chrome_keeps_stamina_png_reference(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            css = ROOT.joinpath("android-four-chrome.css").read_bytes()
            (root / "android-four-chrome.css").write_bytes(css)
            stamina = root / "assets/stamina"
            stamina.mkdir(parents=True)
            png = stamina / "astral-stamina.png"
            png.write_bytes(ROOT.joinpath("assets/stamina/astral-stamina.png").read_bytes())
            self.assertGreater(png.stat().st_size, LIMIT)
            report = optimize(root)
            self.assertFalse(any(row["path"].endswith("astral-stamina.png") for row in report))
            self.assertTrue(png.is_file())
            self.assertFalse((stamina / "astral-stamina.webp").exists())
            self.assertEqual((root / "android-four-chrome.css").read_bytes(), css)
            self.assertIn("assets/stamina/astral-stamina.png", (root / "android-four-chrome.css").read_text(encoding="utf-8"))

    def test_byte_checked_workflow_files_stay_identical_and_keep_raster_refs(self):
        checked = workflow_byte_checked_files()
        self.assertIn("android-four-chrome.css", checked)
        self.assertIn("android-four-chrome.js", checked)
        self.assertIn("android-hexa-v6.js", checked)
        self.assertIn("android-loading.css", checked)
        for rel in LOCKED_TEXT:
            self.assertIn(rel, checked)
        for rel in LOCKED_BINARY:
            self.assertIn(rel, checked)
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            stage_web_tree(stage)
            before = {rel: (stage / rel).read_bytes() for rel in checked if (stage / rel).is_file()}
            missing = [rel for rel in checked if rel not in before]
            self.assertEqual(missing, [])
            existing_refs = {}
            for rel in LOCKED_TEXT:
                existing_refs[rel] = []
                for ref, candidates in referenced_rasters(stage, rel):
                    present = [path for path in candidates if path.is_file()]
                    if present:
                        existing_refs[rel].append((ref, present))
            optimize(stage)
            for rel, data in before.items():
                self.assertEqual((stage / rel).read_bytes(), data, rel)
            broken = []
            for rel, refs in existing_refs.items():
                for ref, present in refs:
                    if not any(path.is_file() for path in present):
                        broken.append(f"{rel} -> {ref}")
            self.assertEqual(broken, [])
            self.assertTrue((stage / "assets/stamina/astral-stamina.png").is_file())
            self.assertIn(
                "assets/stamina/astral-stamina.png",
                (stage / "android-four-chrome.css").read_text(encoding="utf-8"),
            )
            sun = json.loads((stage / "assets/suntrack-systems/manifest.json").read_text(encoding="utf-8"))
            for entry in sun["files"]:
                packed = stage / "assets/suntrack-systems" / entry["name"]
                self.assertTrue(packed.is_file(), entry["name"])
                self.assertEqual(hashlib.sha256(packed.read_bytes()).hexdigest(), entry["sha256"], entry["name"])


if __name__ == "__main__":
    unittest.main()
