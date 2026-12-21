"""Build compact OFL-derived fonts from pinned upstream sources."""
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/fonts"
URL = "https://github.com/CyanoHao/Resource-Han-Rounded/releases/download/v0.990/RHR-CN-0.990.7z"
FILES = {"ResourceHanRoundedCN-Regular.ttf": "rounded-regular.woff2",
         "ResourceHanRoundedCN-Bold.ttf": "rounded-bold.woff2"}
LICENSE = "OFL-License.txt"

def prepare():
    exe = shutil.which("7z") or shutil.which("7zz") or shutil.which("7za")
    if not exe:
        raise RuntimeError("Install 7-Zip before preparing bundled fonts")
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        archive = work / "release.7z"
        req = urllib.request.Request(URL, headers={"User-Agent": "AstralArchive-build"})
        with urllib.request.urlopen(req, timeout=120) as src, archive.open("wb") as dst:
            shutil.copyfileobj(src, dst)
        if archive.stat().st_size != 38463511:
            raise RuntimeError("Unexpected official archive length")
        subprocess.run([exe, "x", "-y", str(archive), "-o" + str(work / "extracted")], check=True)
        files = list((work / "extracted").rglob("*"))
        def locate(name):
            found = [p for p in files if p.is_file() and p.name.casefold() == name.casefold()]
            if len(found) != 1:
                raise RuntimeError("Expected one upstream file: " + name)
            return found[0]
        sources = {dest: locate(src) for src, dest in FILES.items()}
        # License is preserved verbatim from the pinned upstream repository tag.
        license_path = OUT / LICENSE
        if not license_path.is_file() or 'OPEN FONT LICENSE' not in license_path.read_text(encoding='utf-8-sig').upper():
            raise RuntimeError('Pinned upstream license missing or invalid')
        for dest, src in sources.items():
            if src.read_bytes()[:4] != b"\x00\x01\x00\x00":
                raise RuntimeError("Unexpected TTF header: " + src.name)
        OUT.mkdir(parents=True, exist_ok=True)
        for dest, src in sources.items():
            with TTFont(src) as font:
                original = set(font.getBestCmap())
                ranges = [(0x20, 0x024f), (0x2000, 0x206f), (0x2190, 0x22ff),
                          (0x3000, 0x30ff), (0xff00, 0xffef)]
                wanted = {cp for cp in original if any(a <= cp <= b for a,b in ranges)}
                for path in ROOT.glob("*"):
                    if path.suffix in {".js", ".css", ".html"} and path.is_file():
                        wanted.update(map(ord, path.read_text(encoding="utf-8")))
                # GB2312 covers the standard 6763 simplified Chinese characters.
                for lead in range(0xA1, 0xF8):
                    for trail in range(0xA1, 0xFF):
                        try:
                            wanted.update(map(ord, bytes((lead, trail)).decode("gb2312")))
                        except UnicodeDecodeError:
                            pass
                # Preserve literal text in tracked game data, including Japanese names.
                for name in subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode("utf-8").split("\\0"):
                    path = ROOT / name
                    if name.startswith("assets/") and path.suffix in {".json", ".txt"}:
                        wanted.update(map(ord, path.read_text(encoding="utf-8")))
                wanted &= original
                options = subset.Options()
                options.name_IDs = ["*"]
                options.name_legacy = True
                options.name_languages = ["*"]
                sub = subset.Subsetter(options=options)
                sub.populate(unicodes=wanted)
                sub.subset(font)
                weight = "Bold" if "bold" in dest else "Regular"
                for record in font["name"].names:
                    names = {1:"Astral Rounded Compact", 2:weight,
                             3:"Astral Rounded Compact "+weight,
                             4:"Astral Rounded Compact "+weight,
                             6:"AstralRoundedCompact-"+weight,
                             16:"Astral Rounded Compact",17:weight,
                             21:"Astral Rounded Compact",22:weight}
                    if record.nameID in names:
                        record.string = names[record.nameID]
                font.flavor = "woff2"
                font.recalcTimestamp = False
                font["head"].modified = font["head"].created
                font.save(OUT / dest)
            with TTFont(OUT / dest) as result:
                assert wanted <= set(result.getBestCmap()), dest
                assert result.flavor == "woff2", dest
            print(dest, (OUT / dest).stat().st_size, "bytes", len(wanted), "glyph mappings")
        for stale in ("rounded-regular.ttf", "rounded-bold.ttf"):
            (OUT / stale).unlink(missing_ok=True)
        print("Rounded fonts prepared; pinned upstream license retained")

if __name__ == "__main__":
    prepare()
