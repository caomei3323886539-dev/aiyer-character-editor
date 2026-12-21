"""Decide and verify automatic production publication after exact-commit preflight."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

PUBLICATION_MESSAGES = {
    "Publish signed resources",
    "Publish approved Android OTA",
    "Publish approved Android v0.14.6 OTA",
    "Publish signed announcement configuration",
}
BOT_ACTORS = {"github-actions[bot]", "github-actions"}
SHA256 = re.compile(r"[0-9a-f]{64}")
COMMIT = re.compile(r"[0-9a-f]{40}")
VERSION = re.compile(r"[0-9]+\.[0-9]+\.[0-9]+")
RECEIPT_KEYS = {
    "commit",
    "run",
    "version",
    "code",
    "apkSha256",
    "resourceVersion",
    "manifestSha256",
}


def digest(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def payload_files(manifest: dict) -> list[dict]:
    files = manifest["files"]
    if not isinstance(files, list) or not files:
        raise ValueError("Manifest files missing")
    rows = []
    for item in files:
        path, size, sha = item["path"], item["size"], item["sha256"]
        if not isinstance(path, str) or type(size) is not int or not SHA256.fullmatch(sha):
            raise ValueError("Invalid payload file entry")
        rows.append({"path": path, "size": size, "sha256": sha})
    rows.sort(key=lambda row: row["path"])
    if len({row["path"] for row in rows}) != len(rows):
        raise ValueError("Duplicate payload path")
    return rows


def load_manifest(path: Path) -> dict:
    data = json.loads(path.read_bytes())
    if not isinstance(data, dict):
        raise ValueError("Manifest must be an object")
    payload_files(data)
    return data


def resources_unchanged(live_manifest: Path | None, staged_manifest: Path) -> bool:
    staged = load_manifest(staged_manifest)
    if live_manifest is None or not live_manifest.is_file():
        return False
    live = load_manifest(live_manifest)
    return payload_files(live) == payload_files(staged)


def publication_commit(message: str, actor: str = "") -> bool:
    text = (message or "").strip().splitlines()[0] if message else ""
    if text in PUBLICATION_MESSAGES:
        return True
    return actor in BOT_ACTORS and text.startswith("Publish ")


def should_run_automatic_publish(
    *,
    conclusion: str,
    branch: str,
    event_name: str,
    head_sha: str,
    commit_message: str,
    actor: str,
    repository: str,
    head_repository: str,
) -> tuple[bool, str]:
    if event_name != "workflow_run":
        return False, "Automatic publication only follows workflow_run"
    if conclusion != "success":
        return False, "Preflight did not succeed"
    if branch != "main":
        return False, "Automatic publication is main-only"
    if repository != head_repository:
        return False, "Fork preflight cannot publish production"
    if not COMMIT.fullmatch(head_sha or ""):
        return False, "Invalid candidate commit"
    if publication_commit(commit_message, actor):
        return False, "Publication commit must not retrigger production"
    return True, "publish"


def load_receipt(path: Path) -> dict:
    receipt = json.loads(path.read_bytes())
    if set(receipt) != RECEIPT_KEYS:
        raise ValueError("Receipt fields mismatch")
    if not COMMIT.fullmatch(receipt["commit"]):
        raise ValueError("Invalid receipt commit")
    if type(receipt["run"]) is not int or receipt["run"] <= 0:
        raise ValueError("Invalid receipt run")
    if not VERSION.fullmatch(receipt["version"]):
        raise ValueError("Invalid receipt version")
    if type(receipt["code"]) is not int or receipt["code"] <= 0:
        raise ValueError("Invalid receipt code")
    if type(receipt["resourceVersion"]) is not int or receipt["resourceVersion"] <= 0:
        raise ValueError("Invalid receipt resource version")
    if not SHA256.fullmatch(receipt["apkSha256"]) or not SHA256.fullmatch(receipt["manifestSha256"]):
        raise ValueError("Invalid receipt digest")
    return receipt


def verify_receipt(
    receipt: dict,
    *,
    commit: str,
    run_id: int,
    version: str,
    code: int,
    apk: Path,
    manifest: Path,
) -> None:
    if receipt["commit"] != commit:
        raise ValueError("Receipt commit does not match candidate")
    if receipt["run"] != run_id:
        raise ValueError("Receipt run does not match Android APK run")
    if receipt["version"] != version or receipt["code"] != code:
        raise ValueError("Receipt version does not match candidate")
    if digest(apk) != receipt["apkSha256"]:
        raise ValueError("APK digest does not match receipt")
    if digest(manifest) != receipt["manifestSha256"]:
        raise ValueError("Manifest digest does not match receipt")
    data = load_manifest(manifest)
    if (data["clientVersion"], data["clientVersionCode"], data["resourceVersion"]) != (
        version,
        code,
        receipt["resourceVersion"],
    ):
        raise ValueError("Staged manifest does not match receipt")


def verify_signature(manifest: Path, signature: Path, public_key: Path) -> None:
    if not manifest.is_file() or not signature.is_file() or signature.stat().st_size <= 0:
        raise ValueError("Signed manifest is incomplete")
    with tempfile.TemporaryDirectory() as folder:
        pem = Path(folder) / "public.pem"
        subprocess.run(
            ["openssl", "pkey", "-pubin", "-inform", "DER", "-in", str(public_key), "-out", str(pem)],
            check=True,
        )
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-verify", str(pem), "-signature", str(signature), str(manifest)],
            check=True,
        )


def verify_live_resources(repo: Path, code: int, public_key: Path, expected_files: list[dict] | None = None) -> dict:
    head = repo / "resource-updates" / str(code)
    manifest = head / "manifest.json"
    signature = head / "manifest.sig"
    verify_signature(manifest, signature, public_key)
    data = load_manifest(manifest)
    if data.get("clientVersionCode") != code:
        raise ValueError("Live manifest client code mismatch")
    if expected_files is not None and payload_files(data) != expected_files:
        raise ValueError("Live resource payload does not match staged candidate")
    return data


def resource_decision(live_manifest: Path | None, staged_manifest: Path, live_signature: Path | None, public_key: Path) -> str:
    staged = load_manifest(staged_manifest)
    if live_manifest is None or not live_manifest.is_file():
        return "publish"
    if live_signature is None:
        raise ValueError("Live signature missing")
    verify_signature(live_manifest, live_signature, public_key)
    if resources_unchanged(live_manifest, staged_manifest):
        return "skip"
    live = load_manifest(live_manifest)
    if staged["resourceVersion"] <= live["resourceVersion"]:
        raise ValueError("Staged resource version must increase")
    if staged.get("clientVersionCode") != live.get("clientVersionCode"):
        raise ValueError("Staged client code mismatch")
    return "publish"


def ota_payload(version: str, code: int, apk: Path, repository: str, notes: str) -> dict:
    if not VERSION.fullmatch(version) or code <= 0:
        raise ValueError("Invalid OTA version")
    return dict(
        versionName=version,
        versionCode=code,
        size=apk.stat().st_size,
        sha256=digest(apk),
        url=f"https://github.com/{repository}/releases/download/android-v{version}/AstralArchive.apk",
        notes=notes,
    )


def same_ota(left: dict | None, version: str, code: int, sha256: str) -> bool:
    if not left:
        return False
    return (
        left.get("versionName") == version
        and left.get("versionCode") == code
        and left.get("sha256") == sha256
    )


def ota_decision(
    *,
    version: str,
    code: int,
    sha256: str,
    release_exists: bool,
    release_update: dict | None,
    repo_update: dict | None,
    latest_code: int | None,
) -> str:
    if release_exists:
        if release_update and not same_ota(release_update, version, code, sha256):
            raise ValueError("Existing GitHub Release does not match candidate APK")
        if repo_update and same_ota(repo_update, version, code, sha256):
            return "skip"
        if repo_update and not same_ota(repo_update, version, code, sha256):
            if repo_update.get("versionName") == version:
                raise ValueError("Repository OTA metadata conflicts with published release")
        return "repair-metadata" if not same_ota(repo_update, version, code, sha256) else "skip"
    if repo_update and same_ota(repo_update, version, code, sha256):
        return "publish-release"
    if latest_code is not None and code <= latest_code:
        raise ValueError("OTA versionCode must increase")
    return "publish"


def main_accepts_candidate(candidate: str, main_sha: str, commits_after: list[tuple[str, str]]) -> None:
    if not COMMIT.fullmatch(candidate) or not COMMIT.fullmatch(main_sha):
        raise ValueError("Invalid candidate or main commit")
    if main_sha == candidate:
        return
    if not commits_after:
        raise ValueError("Main advanced without publication commits")
    for message, actor in commits_after:
        if not publication_commit(message, actor):
            raise ValueError("Main advanced past the validated candidate")


def gradle_identity(text: str) -> tuple[str, int]:
    version = re.search(r'^val astralVersion = "([0-9]+\.[0-9]+\.[0-9]+)"$', text, re.M)
    code = re.search(r"^val astralBuildCode = ([1-9][0-9]*)$", text, re.M)
    if not version or not code:
        raise ValueError("Unable to read Android version from Gradle")
    return version.group(1), int(code.group(1))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    run = sub.add_parser("should-run")
    run.add_argument("--conclusion", required=True)
    run.add_argument("--branch", required=True)
    run.add_argument("--event-name", required=True)
    run.add_argument("--head-sha", required=True)
    run.add_argument("--commit-message", default="")
    run.add_argument("--actor", default="")
    run.add_argument("--repository", required=True)
    run.add_argument("--head-repository", required=True)

    receipt = sub.add_parser("verify-receipt")
    receipt.add_argument("receipt", type=Path)
    receipt.add_argument("--commit", required=True)
    receipt.add_argument("--run", type=int, required=True)
    receipt.add_argument("--version", required=True)
    receipt.add_argument("--code", type=int, required=True)
    receipt.add_argument("--apk", type=Path, required=True)
    receipt.add_argument("--manifest", type=Path, required=True)
    receipt.add_argument("--signature", type=Path, required=True)
    receipt.add_argument("--public-key", type=Path, required=True)

    resources = sub.add_parser("resource-decision")
    resources.add_argument("--live-manifest", type=Path)
    resources.add_argument("--live-signature", type=Path)
    resources.add_argument("--staged-manifest", type=Path, required=True)
    resources.add_argument("--public-key", type=Path, required=True)

    live = sub.add_parser("verify-live")
    live.add_argument("--repo", type=Path, required=True)
    live.add_argument("--code", type=int, required=True)
    live.add_argument("--public-key", type=Path, required=True)
    live.add_argument("--staged-manifest", type=Path, required=True)

    ota = sub.add_parser("ota-decision")
    ota.add_argument("--version", required=True)
    ota.add_argument("--code", type=int, required=True)
    ota.add_argument("--sha256", required=True)
    ota.add_argument("--release-exists", choices=("true", "false"), required=True)
    ota.add_argument("--release-update", type=Path)
    ota.add_argument("--repo-update", type=Path)
    ota.add_argument("--latest-code", type=int)

    write = sub.add_parser("write-update")
    write.add_argument("--apk", type=Path, required=True)
    write.add_argument("--version", required=True)
    write.add_argument("--code", type=int, required=True)
    write.add_argument("--repository", required=True)
    write.add_argument("--notes", required=True)
    write.add_argument("--output", type=Path, required=True)

    gradle = sub.add_parser("gradle-identity")
    gradle.add_argument("gradle", type=Path)

    main_state = sub.add_parser("main-accepts-candidate")
    main_state.add_argument("--candidate", required=True)
    main_state.add_argument("--main-sha", required=True)
    main_state.add_argument("--log", type=Path, required=True)

    args = parser.parse_args()
    if args.command == "should-run":
        ok, reason = should_run_automatic_publish(
            conclusion=args.conclusion,
            branch=args.branch,
            event_name=args.event_name,
            head_sha=args.head_sha,
            commit_message=args.commit_message,
            actor=args.actor,
            repository=args.repository,
            head_repository=args.head_repository,
        )
        print(reason)
        raise SystemExit(0 if ok else 2)
    if args.command == "verify-receipt":
        loaded = load_receipt(args.receipt)
        verify_signature(args.manifest, args.signature, args.public_key)
        verify_receipt(
            loaded,
            commit=args.commit,
            run_id=args.run,
            version=args.version,
            code=args.code,
            apk=args.apk,
            manifest=args.manifest,
        )
        print(json.dumps(loaded, sort_keys=True))
        return
    if args.command == "resource-decision":
        print(
            resource_decision(
                args.live_manifest,
                args.staged_manifest,
                args.live_signature,
                args.public_key,
            )
        )
        return
    if args.command == "verify-live":
        expected = payload_files(load_manifest(args.staged_manifest))
        verify_live_resources(args.repo, args.code, args.public_key, expected)
        print("live-resources-verified")
        return
    if args.command == "ota-decision":
        release_update = json.loads(args.release_update.read_bytes()) if args.release_update else None
        repo_update = json.loads(args.repo_update.read_bytes()) if args.repo_update and args.repo_update.is_file() else None
        print(
            ota_decision(
                version=args.version,
                code=args.code,
                sha256=args.sha256,
                release_exists=args.release_exists == "true",
                release_update=release_update,
                repo_update=repo_update,
                latest_code=args.latest_code,
            )
        )
        return
    if args.command == "write-update":
        payload = ota_payload(args.version, args.code, args.apk, args.repository, args.notes)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        print(payload["sha256"])
        return
    if args.command == "gradle-identity":
        version, code = gradle_identity(args.gradle.read_text(encoding="utf-8"))
        print(f"{version} {code}")
        return
    commits = []
    if args.log.is_file():
        for line in args.log.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            actor, message = line.split("\t", 1)
            commits.append((message, actor))
    main_accepts_candidate(args.candidate, args.main_sha, commits)
    print("main-accepts-candidate")


if __name__ == "__main__":
    main()
