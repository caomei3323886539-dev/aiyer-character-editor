"""Convert oversized Android staged images to high-quality WebP. Never edits source art."""
from __future__ import annotations

import hashlib
import json
import re
import sys
from collections import Counter
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

LIMIT = 300_000
QUALITY = 90
SKIP_PREFIXES = (
    # Text rewriting cannot see computed tile names. Keep the approved PNGs verbatim.
    "assets/astral-24/",
    "assets/character/official/",
    "assets/lobby-suntrack/",
    "assets/transition-v6/",
    "assets/transition-v1/",
    "assets/transition-hd/",
    "assets/loading-v1/",
    "assets/settings-v4/",
    "assets/resource-center-v1/",
    "assets/materials/",
    "assets/lobby-startrack-nav/",
    "assets/lobby-recruit-carousel/",
    "assets/stamina/supplements/",
)
SKIP_FILES = {
    "assets/landscape/title-god-valley.png",
    "assets/landscape/astral-title-logo.webp",
    "assets/landscape/metatelon-lobby.webp",
    "assets/terminal-v3/u-workspace.webp",
    "assets/story/metatelon-hall.webp",
    "assets/lobby-orbit/terrace-day.webp",
    "assets/lobby-orbit/terrace-sunset.webp",
    "assets/lobby-orbit/terrace-night.webp",
    "assets/recruitment/slaytia.webp",
    "assets/recruitment/felicia.webp",
    "assets/recruitment/regular-stars-showcase.webp",
    "assets/shared-ui/inmana-counter.png",
    "assets/shared-ui/starstone-counter.png",
    "assets/shared-ui/universal-back.png",
    "assets/suntrack-profile/home.png",
    "assets/shared-ui/hud-switch.png",
    "assets/shared-ui/hud-mail.png",
    "assets/shared-ui/hud-settings.png",
    "assets/shared-ui/dialog-panel.png",
}
TEXT_SUFFIXES = {".html", ".js", ".css", ".json", ".webmanifest", ".svg"}
LOCKED_MANIFESTS = {"assets/world-v1/manifest.json", "assets/transition-v6/manifest.json"}
# Post-APK verifiers require these staged files to stay byte-identical to Git sources.
LOCKED_TEXT = {
    "android-hexa-v6.js",
    "android-hexa-v6.css",
    "android-loading.js",
    "android-loading.css",
    "astral-materials.js",
    "android-backpack.js",
    "android-account-qa.js",
    "astral-account-client.js",
    "android-luminous.js",
    "android-character-selector.js",
    "android-lobby-topbar.js",
    "android-lobby-memorial.js",
    "android-settings.js",
    "android-official-catalog-entry.js",
    "assets/materials/materials.json",
    "android-lobby-orbit.css",
    "android-lobby-orbit.js",
    "android-recruit-entry.js",
    "android-four-chrome.js",
    "android-four-chrome.css",
}
# Byte-checked APK images must keep their Git path and bytes after staging.
LOCKED_BINARY = {
    "assets/lobby-suntrack/mail.png",
    "assets/lobby-suntrack/settings.png",
    "assets/lobby-suntrack/switch.png",
    "assets/suntrack-profile/home.png",
    "assets/contract-confirmed/meeting.png",
    "assets/contract-confirmed/paw.png",
    "assets/terminal-atlas/hunt.png",
    "assets/terminal-atlas/story.png",
    "assets/terminal-atlas/world.png",
    "assets/navigation/character.png",
    "assets/navigation/backpack.png",
    "assets/navigation/weapon.png",
    "assets/navigation/contract.png",
}
TOKEN_EDGE = r"A-Za-z0-9._-"


def skipped(rel: str) -> bool:
    if rel in SKIP_FILES or rel in LOCKED_BINARY or any(rel.startswith(prefix) for prefix in SKIP_PREFIXES):
        return True
    # World verifier keeps every approved PNG except the library background, which may stage as WebP.
    return rel.startswith("assets/world-v1/") and rel != "assets/world-v1/world-library-bg.png"


def locked_text(rel: str) -> bool:
    return rel in LOCKED_MANIFESTS or rel in LOCKED_TEXT or rel.startswith("android-account-profile.")


def locked_runtime_texts(root: Path) -> list[str]:
    texts = []
    for rel in sorted(LOCKED_TEXT):
        path = root / rel
        if path.is_file():
            texts.append(path.read_text(encoding="utf-8"))
    return texts


def referenced_by_locked_text(rel: str, texts: list[str]) -> bool:
    name = Path(rel).name
    return any(contains_asset_token(text, rel) or contains_asset_token(text, name) for text in texts)


def token_pattern(name: str) -> re.Pattern[str]:
    return re.compile(r"(?<![" + TOKEN_EDGE + r"])" + re.escape(name) + r"(?![" + TOKEN_EDGE + r"])")


def replace_asset_token(text: str, old: str, new: str) -> str:
    if old not in text:
        return text
    return token_pattern(old).sub(new, text)


def contains_asset_token(text: str, name: str) -> bool:
    return token_pattern(name).search(text) is not None


def mean_error(original: Image.Image, converted: Image.Image) -> float:
    left = original.convert("RGBA")
    right = converted.convert("RGBA")
    if left.size != right.size:
        return 255.0
    diff = ImageChops.difference(left, right)
    stats = ImageStat.Stat(diff)
    return sum(stats.mean) / len(stats.mean)


def encode_webp(image: Image.Image, quality: int) -> bytes:
    out = BytesIO()
    save_kwargs = {"format": "WEBP", "quality": quality, "method": 6}
    if image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info):
        save_kwargs["exact"] = False
    image.save(out, **save_kwargs)
    return out.getvalue()


def convert_image(path: Path) -> tuple[Path, int, int] | None:
    data = path.read_bytes()
    if len(data) <= LIMIT:
        return None
    with Image.open(BytesIO(data)) as image:
        image.load()
        if getattr(image, "is_animated", False):
            return None
        source = image.convert("RGBA") if "A" in image.getbands() else image.convert("RGB")
        encoded = encode_webp(source, QUALITY)
        with Image.open(BytesIO(encoded)) as check:
            check.load()
            if check.size != source.size:
                raise ValueError(path)
            error = mean_error(source, check)
        if error > 6.5:
            encoded = encode_webp(source, 92)
            with Image.open(BytesIO(encoded)) as check:
                check.load()
                error = mean_error(source, check)
            if error > 6.5:
                print("skip high error", path, round(error, 3))
                return None
        if len(encoded) >= len(data):
            return None
        dest = path if path.suffix.lower() == ".webp" else path.with_suffix(".webp")
        dest.write_bytes(encoded)
        if dest != path:
            path.unlink()
        return dest, len(data), len(encoded)


def rewrite_references(root: Path, replacements: dict[str, str]) -> None:
    if not replacements:
        return
    for file in root.rglob("*"):
        if not file.is_file() or file.suffix.lower() not in TEXT_SUFFIXES:
            continue
        rel = file.relative_to(root).as_posix()
        if locked_text(rel):
            continue
        text = file.read_text(encoding="utf-8")
        updated = text
        for old, new in sorted(replacements.items(), key=lambda item: len(item[0]), reverse=True):
            updated = replace_asset_token(updated, old, new)
        if updated != text:
            file.write_text(updated, encoding="utf-8")


def refresh_json_hashes(root: Path, converted: dict[str, Path]) -> None:
    for manifest in root.rglob("*.json"):
        rel = manifest.relative_to(root).as_posix()
        if locked_text(rel):
            continue
        try:
            data = json.loads(manifest.read_text(encoding="utf-8"))
        except (OSError, UnicodeError, json.JSONDecodeError):
            continue
        changed = False

        def walk(node):
            nonlocal changed
            if isinstance(node, dict):
                name = node.get("name") or node.get("file") or node.get("image")
                if isinstance(name, str):
                    candidate = None
                    for old, new in converted.items():
                        new_rel = new.relative_to(root).as_posix()
                        aliases = {Path(old).name, new.name, old, new_rel}
                        if name in aliases or name.endswith("/" + Path(old).name) or name.endswith("/" + new.name):
                            candidate = new
                            break
                    if candidate is not None:
                        digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
                        size = candidate.stat().st_size
                        if "sha256" in node and node["sha256"] != digest:
                            node["sha256"] = digest
                            changed = True
                        if "size" in node and isinstance(node["size"], int) and node["size"] != size:
                            node["size"] = size
                            changed = True
                        if "bytes" in node and isinstance(node["bytes"], int) and node["bytes"] != size:
                            node["bytes"] = size
                            changed = True
                        new_name = candidate.name if name == Path(name).name else name.replace(Path(name).name, candidate.name)
                        key = "name" if "name" in node else "file" if "file" in node else "image"
                        if node.get(key) != new_name and Path(str(node.get(key))).name == Path(name).name:
                            node[key] = new_name
                            changed = True
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for item in node:
                    if isinstance(item, str):
                        continue
                    walk(item)

        walk(data)
        if isinstance(data, dict) and isinstance(data.get("files"), list):
            files = []
            for item in data["files"]:
                if isinstance(item, str):
                    mapped = converted.get((manifest.parent / item).relative_to(root).as_posix())
                    files.append(mapped.name if mapped is not None else item)
                    if mapped is not None and mapped.name != item:
                        changed = True
                else:
                    files.append(item)
            data["files"] = files
        if changed:
            manifest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def optimize(root: Path) -> list[dict]:
    if root.resolve() == Path(__file__).resolve().parents[2]:
        raise ValueError("Refusing to edit source art")
    report = []
    replacements = {}
    converted_paths = {}
    locked_texts = locked_runtime_texts(root)
    images = [
        path
        for path in sorted(root.rglob("*"))
        if path.is_file() and path.suffix.lower() in {".png", ".webp", ".jpg", ".jpeg"}
    ]
    for path in images:
        rel = path.relative_to(root).as_posix()
        if skipped(rel) or referenced_by_locked_text(rel, locked_texts) or path.stat().st_size <= LIMIT:
            continue
        result = convert_image(path)
        if not result:
            continue
        dest, before, after = result
        new_rel = dest.relative_to(root).as_posix()
        replacements[rel] = new_rel
        converted_paths[rel] = dest
        report.append({"path": rel, "output": new_rel, "before": before, "after": after, "saved": before - after})
        print(f"{rel} -> {new_rel}: {before} -> {after} ({before - after} saved)")
    remaining_names = Counter(
        path.name
        for path in root.rglob("*")
        if path.is_file() and path.suffix.lower() in {".png", ".webp", ".jpg", ".jpeg"}
    )
    basenames = {}
    for old, new in replacements.items():
        basenames.setdefault(Path(old).name, set()).add(Path(new).name)
    for old_name, new_names in basenames.items():
        if len(new_names) == 1 and old_name != next(iter(new_names)) and remaining_names[old_name] == 0:
            replacements[old_name] = next(iter(new_names))
    rewrite_references(root, replacements)
    refresh_json_hashes(root, converted_paths)
    leftover = []
    for old, new in replacements.items():
        if old == new:
            continue
        for file in root.rglob("*"):
            if file.suffix.lower() not in TEXT_SUFFIXES or not file.is_file():
                continue
            rel = file.relative_to(root).as_posix()
            if rel in LOCKED_MANIFESTS or rel.startswith("android-account-profile."):
                continue
            if rel in LOCKED_TEXT:
                if contains_asset_token(file.read_text(encoding="utf-8"), old):
                    leftover.append(f"{rel} is byte-locked and still references {old}")
                continue
            if contains_asset_token(file.read_text(encoding="utf-8"), old):
                leftover.append(f"{rel} still references {old}")
    converted_dirs = {str(Path(old).parent) for old, new in replacements.items() if "/" in old and old != new}
    for file in root.rglob("*"):
        if file.suffix.lower() not in {".js", ".css", ".html"} or not file.is_file():
            continue
        rel = file.relative_to(root).as_posix()
        if locked_text(rel):
            continue
        text = file.read_text(encoding="utf-8")
        for folder in converted_dirs:
            if folder + "/'+ " in text or folder + '/"+' in text or folder + "/'+" in text:
                if "+'.png'" in text or '+".png"' in text:
                    leftover.append(f"{rel} still builds .png paths under {folder}")
    if leftover:
        raise ValueError("Unrewritten asset references: " + "; ".join(leftover[:12]))
    saved = sum(row["saved"] for row in report)
    print("WebP stage conversions:", len(report), "saved", saved)
    return report


if __name__ == "__main__":
    optimize(Path(sys.argv[1]))
