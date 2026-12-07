"""Resource Engine V1 policy; preserve existing clients' publishing scope."""
import re
MIN_ENGINE_CODE = 131
GROUPS = {
  "art": [
    "landscape"
  ],
  "ui": [
    "astral-crystal",
    "contract-box-v1",
    "data-management-v1",
    "terminal-idle",
    "resource-center-v1",
    "weapon-roster-v1",
    "backpack-v1",
    "character-roster-v1",
    "character",
    "character-selector-v1",
    "currency",
    "icons",
    "lobby-topbar",
    "mailbox-v1",
    "navigation",
    "progress",
    "settings",
    "settings-v3",
    "settings-v4",
    "terminal",
    "terminal-v2",
    "terminal-v3"
  ],
  "motion": [
    "interaction",
    "loading-v1",
    "transition-v1",
    "transition-v6",
    "transition-hd"
  ],
  "element": [
    "elements",
    "skill-icons"
  ],
  "world": [
    "world-v1"
  ],
  "audio": [
    "audio"
  ]
}
LEGACY = frozenset(["landscape","audio","interaction","terminal"])
DIRECTORIES = frozenset(x for values in GROUPS.values() for x in values)
IMAGE = frozenset(("png","jpg","jpeg","webp"))
AUDIO = frozenset(("mp3","ogg","wav","m4a"))
DATA_PATH = "assets/astral-race-talents.json"
ELEMENT_PATHS = frozenset("assets/elements/"+n+".webp" for n in ("火","水","风","雷","冰","草","地","光","暗","空数"))
ROOT_IMAGES = frozenset(("1.webp","2.webp","3.webp","4.webp"))
def supported(path, code):
    if code>=MIN_ENGINE_CODE and path in ELEMENT_PATHS|{DATA_PATH}:
        return True
    if not isinstance(path,str) or not re.fullmatch(r"assets/[A-Za-z0-9_./-]+",path):
        return False
    parts=path.split("/")
    if any(x in ("",".","..") for x in parts):
        return False
    if len(parts)==2:
        return code>=MIN_ENGINE_CODE and parts[1] in ROOT_IMAGES
    folder=parts[1]
    if folder not in (DIRECTORIES if code>=MIN_ENGINE_CODE else LEGACY):
        return False
    name=parts[-1]
    if "." not in name:
        return False
    ext=name.rsplit(".",1)[-1].lower()
    if code>=MIN_ENGINE_CODE and (name.startswith("file_000") or name=="astral-nav-v021-redrawn.png" or path=="assets/audio/sfx/Astral_V7_Comparison.wav" or path.startswith(("assets/interaction/data-flow-v3/","assets/interaction/data-flow-v4/"))):
        return False
    if code>=MIN_ENGINE_CODE and path=="assets/transition-v6/manifest.json":
        return True
    return ext in IMAGE or (code>=90 and folder=="audio" and ext in AUDIO)
