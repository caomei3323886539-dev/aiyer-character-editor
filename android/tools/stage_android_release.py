"""Stage source resources for the exact signed Android candidate, without publishing."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from resource_history import read_previous

TOOLS = Path(__file__).resolve().parent


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def stage(repo, apk, version, code, commit, run_id, output, private_key):
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version) or code <= 0:
        raise ValueError("Invalid Android version")
    if not re.fullmatch(r"[0-9a-f]{40}", commit) or run_id <= 0:
        raise ValueError("Invalid candidate provenance")
    gradle = (repo / "android/app/build.gradle.kts").read_text(encoding="utf-8")
    if f'val astralVersion = "{version}"' not in gradle.splitlines() or f"val astralBuildCode = {code}" not in gradle.splitlines():
        raise ValueError("Built candidate does not match source version/build")
    if not private_key:
        raise ValueError("Resource signing secret missing")
    apk_hash = digest(apk)
    output.mkdir(parents=True, exist_ok=False)
    previous = repo / "resource-updates" / str(code) / "manifest.json"
    with tempfile.TemporaryDirectory() as name:
        temp = Path(name)
        pin = repo / "android/app/src/main/assets/resource-signing-public.b64"
        pub = temp / "public.der"
        pub.write_bytes(base64.b64decode(b"".join(pin.read_bytes().split()), validate=True))
        history = read_previous(previous, pub, code)
        resource_version = history[0]["resourceVersion"] + 1 if history else 1
        key = temp / "private.pem"
        fd = os.open(key, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(private_key.rstrip() + "\n")
        subprocess.run([sys.executable, str(TOOLS / "publish_resources.py"), "--source", str(repo), version,
                        str(code), str(resource_version), str(key), str(pub), str(output),
                        "--previous", str(previous)], check=True)
        key.unlink()

        # Exercise the production validation rules on a scratch destination only.
        scratch = temp / "rehearsal"
        if history:
            scratch_head = scratch / "resource-updates" / str(code)
            scratch_head.mkdir(parents=True)
            for file in (previous, previous.with_suffix(".sig")):
                shutil.copyfile(file, scratch_head / file.name)
        subprocess.run([sys.executable, str(TOOLS / "deploy_resources.py"), str(output / "resource-updates"),
                        str(scratch), str(code), str(resource_version), str(pub)], check=True)
        manifest = output / "resource-updates" / str(code) / "manifest.json"
        data = json.loads(manifest.read_bytes())
        if (data["clientVersion"], data["clientVersionCode"], data["resourceVersion"]) != (version, code, resource_version):
            raise ValueError("Staged resource version does not match candidate")
    receipt = dict(commit=commit, run=run_id, version=version, code=code, apkSha256=apk_hash,
                   resourceVersion=resource_version, manifestSha256=digest(manifest))
    (output / "receipt.json").write_text(json.dumps(receipt, sort_keys=True) + "\n", encoding="utf-8")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path)
    parser.add_argument("version")
    parser.add_argument("code", type=int)
    parser.add_argument("commit")
    parser.add_argument("run", type=int)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    stage(Path.cwd(), args.apk, args.version, args.code, args.commit, args.run, args.output,
          os.environ.pop("RESOURCE_PRIVATE_KEY", ""))


if __name__ == "__main__":
    main()
