#!/usr/bin/env python3
"""Read-only Felicia R1 artifact gate; never signs, uploads or publishes."""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import zipfile
from PIL import Image

ID = "CHR-900002"
ART = {"portrait": (1024, 1536), "battle-portrait": (1024, 1536), "avatar": (512, 512)}
GAME_FIELDS = {"adv", "base", "desc", "element", "exploration", "id", "inc", "name",
               "race", "rev", "role", "skills", "soulRules", "talents"}
ENGINE_PATHS = ("vendor/astral-portrait-elements.js", "mechanics/templates.json",
                "mechanics/engine.js", "mechanics/replay.js")

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def read_zip(z, path, limit=8_000_000):
    require(z.namelist().count(path) == 1, f"Missing or duplicate member: {path}")
    item = z.getinfo(path)
    require(0 < item.file_size <= limit and not item.is_dir(), f"Unsupported size: {path}")
    return z.read(item)

def rgba(raw, kind):
    with Image.open(io.BytesIO(raw)) as img:
        require((img.format, img.mode, img.size) == ("PNG", "RGBA", ART[kind]), f"Bad PNG format: {kind}")
        require(not getattr(img, "is_animated", False), f"Unexpected animation: {kind}")
        alpha = img.getchannel("A").getextrema()
        require(alpha[0] == 0 and alpha[1] >= 250, f"Missing foreground or transparency: {kind}")
        return img.tobytes()

def preflight(source, candidate_zip, engine_zip):
    require(source.stat().st_size <= 12_000_000, "Source file exceeds budget")
    src = json.loads(source.read_bytes())
    require(src["format"] == "ACD-Studio/1" and src["id"] == ID and src["rev"] == 1,
            "Not the Felicia R1 source")
    require(src["release"]["allowFallback"] is False and src["soulRules"]["schema"] == "soul-link-v1",
            "The original soul protocol was stripped")
    require((src["name"], src["element"], src["role"], src["rarity"]) == ("菲莉娅", "暗", "辅助", 5),
            "Incorrect release identity")
    require(len(src["skills"]) == len(src["talents"]) == 4, "Four skills and four talents required")
    require(all(s.get("rules") for s in src["skills"] + src["talents"]), "Structured rule is absent")
    with zipfile.ZipFile(candidate_zip) as z:
        raw = read_zip(z, "candidate.json", 200_000)
        pin = read_zip(z, "candidate.sha256", 256).decode().strip()
        require(pin == sha(raw) + "  candidate.json", "Candidate manifest digest mismatch")
        c = json.loads(raw)
        require(c["format"] == "ACD-extension-candidate/1" and c["status"] == "unsigned"
                and c["productionReady"] is False, "Unexpected signed/production state")
        require(set(c["profile"]) == GAME_FIELDS and {k: src[k] for k in GAME_FIELDS} == c["profile"],
                "Candidate gameplay differs from the approved source")
        require(all(c[k] == src[k] for k in ("fullName", "rarity", "region")), "Identity metadata mismatch")
        require(len(c["assets"]) == 3 and {m["kind"] for m in c["assets"]} == set(ART), "Wrong art set")
        art = []
        for m in c["assets"]:
            k = m["kind"]
            require(m["path"] == f"assets/{k}.png" and (m["width"], m["height"]) == ART[k]
                    and m["channels"] == 4, f"Bad asset manifest row: {k}")
            original = base64.b64decode(src["images"][k].split(",")[-1], validate=True)
            optimized = read_zip(z, m["path"])
            require(sha(original) == src["artSources"][k]["sha256"], f"Source art digest mismatch: {k}")
            require(sha(optimized) == m["sha256"], f"Candidate art digest mismatch: {k}")
            require(rgba(original, k) == rgba(optimized, k), f"Candidate art pixels changed: {k}")
            art.append({"kind": k, "size": ART[k], "bytes": len(optimized), "sha256": m["sha256"]})
    expected = c["engineSha256"]
    require(re.fullmatch("[a-f0-9]{64}", expected), "Bad engine pin")
    with zipfile.ZipFile(engine_zip) as z:
        elements, templates, engine, replay = [read_zip(z, p, 300_000) for p in ENGINE_PATHS]
        # The issuance studio fingerprints runtime(), not the ZIP or the addon wrapper.
        runtime = (elements + b";\nglobalThis.AstralMechanismTemplates=" + templates
                   + b";\n" + engine + b";\n" + replay + b";\n")
        require(sha(runtime) == expected, "Mechanism engine archive does not match the candidate pin")
        require(read_zip(z, "edge/runtime.js", 300_000) == runtime + b"\n",
                "Bundled server runtime differs from review source")
    return {"character": ID, "revision": 1, "candidateDigest": sha(raw), "engineDigest": expected,
            "matchedEngineFiles": ENGINE_PATHS, "art": art, "readyForSigning": False,
            "remaining": ["player-client-battle-integration", "trusted-production-snapshot-and-replay",
                          "owner-signed-issuance", "real-device-acceptance"]}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("--source", "--candidate", "--engine"):
        parser.add_argument(option, type=Path, required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(preflight(args.source, args.candidate, args.engine), ensure_ascii=False, indent=2))
    except (ValueError, KeyError, OSError, zipfile.BadZipFile) as exc:
        parser.exit(1, f"Felicia R1 preflight stopped: {exc}\n")
