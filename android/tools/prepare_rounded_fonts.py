"""Fetch the official pinned OFL font release and stage untouched fonts for Android."""
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/fonts"
URL = "https://github.com/CyanoHao/Resource-Han-Rounded/releases/download/v0.990/RHR-CN-0.990.7z"
FILES = {"ResourceHanRoundedCN-Regular.ttf": "rounded-regular.ttf",
         "ResourceHanRoundedCN-Bold.ttf": "rounded-bold.ttf"}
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
        sources[LICENSE] = locate(LICENSE)
        for dest, src in sources.items():
            if dest.endswith(".ttf") and src.read_bytes()[:4] != b"\x00\x01\x00\x00":
                raise RuntimeError("Unexpected TTF header: " + src.name)
        if "OPEN FONT LICENSE" not in sources[LICENSE].read_text(encoding="utf-8-sig").upper():
            raise RuntimeError("Upstream font license missing")
        OUT.mkdir(parents=True, exist_ok=True)
        for dest, src in sources.items():
            shutil.copyfile(src, OUT / dest)
        print("Rounded fonts and upstream license prepared")

if __name__ == "__main__":
    prepare()
