#!/usr/bin/env python3
"""Guard Astral Archive game UI consistency after the ice/silver/gold restyle."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENTRIES = (
    "android-landscape.html",
    "astral-recruit.html",
    "astral-official-catalog.html",
)
SVG_RE = re.compile(r"<svg|\.svg|data:image/svg", re.I)
Z_RE = re.compile(r"z-index\s*:\s*(-?\d+)", re.I)
HEX_RE = re.compile(r"#([0-9a-fA-F]{3,8})\b")
RGB_RE = re.compile(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", re.I)
CSS_HREF_RE = re.compile(r"""href=["']([^"']+\.css)["']""", re.I)
JS_SRC_RE = re.compile(r"""src=["']([^"']+\.js)["']""", re.I)
CSS_URL_RE = re.compile(r"""url\(\s*['"]?([^'")]+)['"]?\s*\)""", re.I)
KEY_CSS = {
    "android-hunt-stages.css",
    "android-hunt-intel.css",
    "android-hunt-team.css",
    "android-hunt-sortie.css",
    "android-portrait-battle.css",
    "android-battle-cinematic.css",
    "android-design-tokens.css",
    "android-title-menu.css",
    "android-title-news-update.css",
    "android-settings.css",
    "android-backpack.css",
    "android-contract-box.css",
    "android-account-qa.css",
    "android-account-profile.css",
    "android-lobby-orbit.css",
    "astral-recruit.css",
}


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def first_stylesheet(html: str) -> str | None:
    match = CSS_HREF_RE.search(html)
    return match.group(1) if match else None


def collect_game_files() -> tuple[list[Path], list[Path], list[Path]]:
    html_files = [ROOT / name for name in ENTRIES]
    css: set[Path] = set()
    js: set[Path] = set()
    pending_css: list[Path] = []
    for html in html_files:
        text = read(html)
        for href in CSS_HREF_RE.findall(text):
            pending_css.append((ROOT / href).resolve())
        for src in JS_SRC_RE.findall(text):
            candidate = (ROOT / src).resolve()
            if candidate.is_file():
                js.add(candidate)
    seen_css: set[Path] = set()
    while pending_css:
        path = pending_css.pop()
        if path in seen_css or not path.is_file():
            continue
        seen_css.add(path)
        css.add(path)
        for url in CSS_URL_RE.findall(read(path)):
            if url.endswith(".css"):
                pending_css.append((path.parent / url).resolve())
    return html_files, sorted(css), sorted(js)


def parse_hex(value: str) -> tuple[int, int, int] | None:
    raw = value[1:]
    if len(raw) in (3, 4):
        raw = "".join(ch * 2 for ch in raw[:3])
    if len(raw) < 6:
        return None
    return int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16)


def is_fluorescent_cyan(rgb: tuple[int, int, int]) -> bool:
    r, g, b = rgb
    return r <= 50 and g >= 180 and b >= 180


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def main() -> int:
    errors: list[str] = []
    html_files, css_files, js_files = collect_game_files()
    game_files = html_files + css_files + js_files

    svg_hits = []
    for path in game_files:
        text = read(path)
        count = len(SVG_RE.findall(text))
        if count:
            svg_hits.append(f"{path.relative_to(ROOT)}:{count}")
    if svg_hits:
        fail(errors, "game SVG remnants: " + ", ".join(svg_hits))

    for html in html_files:
        text = read(html)
        first = first_stylesheet(text)
        if first != "android-design-tokens.css":
            fail(errors, f"{html.name} first stylesheet is {first!r}, expected android-design-tokens.css")
        if html.name == "android-landscape.html" and re.search(r"<style\b", text, re.I):
            fail(errors, "android-landscape.html regained inline <style>")

    for path in css_files:
        text = read(path)
        for match in Z_RE.finditer(text):
            value = int(match.group(1))
            if value > 2000:
                fail(errors, f"{path.relative_to(ROOT)} runaway z-index {value}")

    settings_hits = []
    for path in game_files:
        if "settings-v3" in read(path):
            settings_hits.append(str(path.relative_to(ROOT)))
    if settings_hits:
        fail(errors, "settings-v3 returned in game files: " + ", ".join(settings_hits))

    fluoro = []
    for path in css_files:
        if path.name not in KEY_CSS:
            continue
        text = read(path)
        for match in HEX_RE.finditer(text):
            rgb = parse_hex(match.group(0))
            if rgb and is_fluorescent_cyan(rgb):
                fluoro.append(f"{path.name}:{match.group(0)}")
        for match in RGB_RE.finditer(text):
            rgb = tuple(int(x) for x in match.groups())
            if is_fluorescent_cyan(rgb):
                fluoro.append(f"{path.name}:rgb{rgb}")
    if fluoro:
        fail(errors, "fluorescent cyan returned: " + ", ".join(fluoro))

    if errors:
        print("UI consistency verification failed:")
        for item in errors:
            print(" -", item)
        return 1

    print(
        "UI consistency verified:",
        f"{len(html_files)} html,",
        f"{len(css_files)} css,",
        f"{len(js_files)} js,",
        "svg=0, tokens-first, no inline landscape style, z-index<=2000, no settings-v3, no fluorescent cyan",
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
