"""Decide and verify automatic production publication after exact-commit preflight."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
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
HISTORICAL_STRUCTURED_CODE_BASELINE = 303
RECEIPT_KEYS = {
    "commit",
    "run",
    "version",
    "code",
    "apkSha256",
    "resourceVersion",
    "manifestSha256",
}
NOTES_KEYS = {"version", "code", "notes"}
REQUIRED_CANDIDATE_RUNS = ("Unified release preflight", "Android APK")
REQUIRED_CANDIDATE_PATHS = {
    "Unified release preflight": ".github/workflows/unified-release-preflight.yml",
    "Android APK": ".github/workflows/android-build.yml",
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


def load_json(path: Path) -> dict:
    data = json.loads(path.read_bytes())
    if not isinstance(data, dict):
        raise ValueError(f"{path} must contain a JSON object")
    return data


def json_field(path: Path, key: str):
    data = load_json(path)
    if key not in data:
        raise ValueError(f"{path} is missing {key}")
    value = data[key]
    if isinstance(value, (dict, list)):
        raise ValueError(f"{path} field {key} is not a scalar")
    return value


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
    validate_android_identity(receipt["version"], receipt["code"])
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


def run_captured(command: list[str]) -> subprocess.CompletedProcess:
    """Run a helper process without leaking its stdout into caller command output."""
    completed = subprocess.run(command, check=False, capture_output=True, text=True)
    if completed.returncode != 0:
        detail = "".join(part for part in (completed.stderr, completed.stdout) if part)
        if detail:
            sys.stderr.write(detail if detail.endswith("\n") else detail + "\n")
        raise subprocess.CalledProcessError(
            completed.returncode,
            command,
            output=completed.stdout,
            stderr=completed.stderr,
        )
    return completed


def verify_signature(manifest: Path, signature: Path, public_key: Path) -> None:
    if not manifest.is_file() or not signature.is_file() or signature.stat().st_size <= 0:
        raise ValueError("Signed manifest is incomplete")
    with tempfile.TemporaryDirectory() as folder:
        pem = Path(folder) / "public.pem"
        run_captured(
            ["openssl", "pkey", "-pubin", "-inform", "DER", "-in", str(public_key), "-out", str(pem)],
        )
        run_captured(
            ["openssl", "dgst", "-sha256", "-verify", str(pem), "-signature", str(signature), str(manifest)],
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
    validate_android_identity(version, code)
    if not isinstance(notes, str) or not notes.strip() or len(notes) > 4000:
        raise ValueError("OTA notes must be 1-4000 characters")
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


LIVE_OTA_KEYS = ("versionName", "versionCode", "sha256", "size", "url")


def live_ota_snapshot(payload: dict | None) -> dict | None:
    if not isinstance(payload, dict):
        return None
    snapshot = {}
    for key in LIVE_OTA_KEYS:
        if key in payload:
            snapshot[key] = payload[key]
    version_name = snapshot.get("versionName")
    version_code = snapshot.get("versionCode")
    digest_value = snapshot.get("sha256")
    if not isinstance(version_name, str) or not VERSION.fullmatch(version_name):
        return None
    if type(version_code) is not int or version_code <= 0:
        return None
    if not isinstance(digest_value, str) or not SHA256.fullmatch(digest_value):
        return None
    if "size" in snapshot and (type(snapshot["size"]) is not int or snapshot["size"] <= 0):
        return None
    if "url" in snapshot and (not isinstance(snapshot["url"], str) or not snapshot["url"].strip()):
        return None
    return snapshot


def published_ota_url(version: str) -> str:
    return f"/releases/download/android-v{version}/AstralArchive.apk"


def claims_ota_identity(payload: dict | None, version: str, code: int) -> bool:
    if not isinstance(payload, dict):
        return False
    return payload.get("versionName") == version and payload.get("versionCode") == code


def already_published_ota(
    *,
    version: str,
    code: int,
    release_exists: bool,
    release_update: dict | None,
    repo_update: dict | None,
) -> str | None:
    """Return the live sha256 when this version is already fully published."""
    if not release_exists or not release_update or not repo_update:
        return None
    if not claims_ota_identity(release_update, version, code) or not claims_ota_identity(
        repo_update, version, code
    ):
        return None
    release_snapshot = live_ota_snapshot(release_update)
    repo_snapshot = live_ota_snapshot(repo_update)
    if (
        release_snapshot is None
        or repo_snapshot is None
        or set(release_snapshot) != set(LIVE_OTA_KEYS)
        or set(repo_snapshot) != set(LIVE_OTA_KEYS)
    ):
        return None
    if release_snapshot != repo_snapshot:
        raise ValueError("Published GitHub Release and repository OTA metadata are inconsistent")
    url = release_snapshot["url"]
    if not url.endswith(published_ota_url(version)):
        raise ValueError("Published OTA download URL is invalid")
    return release_snapshot["sha256"]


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
    if latest_code is not None and code < latest_code:
        raise ValueError("OTA versionCode must increase")
    live_sha256 = already_published_ota(
        version=version,
        code=code,
        release_exists=release_exists,
        release_update=release_update,
        repo_update=repo_update,
    )
    if live_sha256 is not None:
        if live_sha256 != sha256:
            sys.stderr.write(
                "已发布版本与本次重打候选 APK 哈希不同，按不可变发布原则幂等跳过\n"
            )
        return "skip"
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


def parse_android_version_name(version: str) -> tuple[int, int, int]:
    if not isinstance(version, str) or not VERSION.fullmatch(version):
        raise ValueError("Invalid Android versionName")
    major, minor, patch = (int(part) for part in version.split("."))
    return major, minor, patch


def structured_version_code_bounds(version: str) -> tuple[int, int]:
    major, minor, patch = parse_android_version_name(version)
    if minor > 99 or patch > 99:
        raise ValueError(
            f"Android versionName {version} is outside structured encoding limits: "
            "minor and patch must be 0-99"
        )
    base = major * 1_000_000 + minor * 10_000 + patch * 100
    return base, base + 99


def validate_android_identity(version: str, code: int) -> None:
    parse_android_version_name(version)
    if type(code) is not int or code <= 0:
        raise ValueError("Invalid Android versionCode")
    if code <= HISTORICAL_STRUCTURED_CODE_BASELINE:
        return
    low, high = structured_version_code_bounds(version)
    if not (low <= code <= high):
        raise ValueError(
            f"Android versionCode {code} does not match structured encoding for {version} "
            f"(expected {low}..{high})"
        )


def gradle_identity(text: str) -> tuple[str, int]:
    version = re.search(r'^val astralVersion = "([0-9]+\.[0-9]+\.[0-9]+)"$', text, re.M)
    code = re.search(r"^val astralBuildCode = ([1-9][0-9]*)$", text, re.M)
    if not version or not code:
        raise ValueError("Unable to read Android version from Gradle")
    identity = version.group(1), int(code.group(1))
    validate_android_identity(*identity)
    return identity


def load_release_notes(path: Path) -> dict:
    notes = load_json(path)
    if set(notes) != NOTES_KEYS:
        raise ValueError("Release notes fields mismatch")
    if not VERSION.fullmatch(str(notes["version"])):
        raise ValueError("Invalid release notes version")
    if type(notes["code"]) is not int or notes["code"] <= 0:
        raise ValueError("Invalid release notes code")
    validate_android_identity(str(notes["version"]), notes["code"])
    if not isinstance(notes["notes"], str) or not notes["notes"].strip() or len(notes["notes"]) > 4000:
        raise ValueError("Release notes must be 1-4000 characters")
    return notes


def release_notes_for_gradle(gradle: Path, notes_path: Path) -> dict:
    version, code = gradle_identity(gradle.read_text(encoding="utf-8"))
    notes = load_release_notes(notes_path)
    if notes["version"] != version or notes["code"] != code:
        raise ValueError(
            "Release notes "
            f"{notes['version']} ({notes['code']}) do not match Gradle {version} ({code}); "
            "refusing to publish stale notes"
        )
    return notes


def latest_named_runs(runs: list[dict]) -> dict[str, dict]:
    latest: dict[str, dict] = {}
    for run in sorted(runs, key=lambda item: item["id"], reverse=True):
        latest.setdefault(run["name"], run)
    return latest


def candidate_artifacts(version: str) -> set[str]:
    return {
        f"AstralArchive-Android-v{version}-signed",
        "independent-signed-resource-staging",
        "android-release-receipt",
    }


def select_candidate_run(runs: list[dict], artifacts: list[dict], sha: str, version: str, code: int) -> dict:
    if not COMMIT.fullmatch(sha):
        raise ValueError("Invalid candidate commit")
    latest = latest_named_runs(runs)
    selected = {}
    for name in REQUIRED_CANDIDATE_RUNS:
        run = latest.get(name)
        if not run or run.get("status") != "completed" or run.get("conclusion") != "success":
            raise ValueError(f"{name} is missing or unsuccessful")
        if run.get("head_sha") != sha or run.get("head_branch") != "main":
            raise ValueError(f"{name} is not the exact main candidate")
        path = str(run.get("path") or "").split("@")[0]
        if path != REQUIRED_CANDIDATE_PATHS[name]:
            raise ValueError(f"{name} workflow path mismatch")
        selected[name] = run
    present = {
        item["name"]
        for item in artifacts
        if not item.get("expired") and item.get("size_in_bytes", 0) > 0
    }
    needed = candidate_artifacts(version)
    if not needed <= present:
        raise ValueError("Exact Android build is missing signed artifacts or receipt")
    return {
        "sha": sha,
        "version": version,
        "code": code,
        "run": selected["Android APK"]["id"],
    }


def github_api(repository: str, path: str) -> dict:
    completed = run_captured(["gh", "api", f"repos/{repository}/{path}"])
    return json.loads(completed.stdout)


def assert_update_match(live: dict, candidate: dict) -> None:
    for key in ("versionName", "versionCode", "sha256"):
        if live.get(key) != candidate.get(key):
            raise ValueError(f"OTA {key} mismatch: live={live.get(key)!r} candidate={candidate.get(key)!r}")


def _check(condition: bool, ok: str, bad: str, lines: list[str], errors: list[str]) -> None:
    if condition:
        lines.append(f"- OK: {ok}")
    else:
        lines.append(f"- FAIL: {bad}")
        errors.append(bad)


def post_publish_verify(
    *,
    gradle: Path,
    repo: Path,
    notes_path: Path,
    public_key: Path | None,
    repo_update: Path | None,
    release_update: Path | None,
    latest_update: Path | None,
    release_apk: Path | None,
    latest_apk: Path | None,
    skipped: bool = False,
) -> tuple[bool, str]:
    lines = ["# Post-publish verification", ""]
    if skipped:
        lines.append("Automatic publication was skipped by the gate; post-publish verification is not required.")
        return True, "\n".join(lines) + "\n"

    errors: list[str] = []
    version, code = gradle_identity(gradle.read_text(encoding="utf-8"))
    lines.append(f"Gradle identity: `{version}` (`{code}`)")
    lines.append("")

    try:
        notes = release_notes_for_gradle(gradle, notes_path)
        _check(True, f"Release notes match Gradle {version} ({code})", "", lines, errors)
    except ValueError as exc:
        notes = None
        _check(False, "", str(exc), lines, errors)

    manifest_path = repo / "resource-updates" / str(code) / "manifest.json"
    signature_path = repo / "resource-updates" / str(code) / "manifest.sig"
    manifest = None
    if not manifest_path.is_file() or not signature_path.is_file() or signature_path.stat().st_size <= 0:
        _check(False, "", f"Missing signed resources at resource-updates/{code}/", lines, errors)
    else:
        try:
            if public_key is not None:
                verify_signature(manifest_path, signature_path, public_key)
            manifest = load_manifest(manifest_path)
            _check(
                manifest.get("clientVersion") == version and manifest.get("clientVersionCode") == code,
                f"resource-updates/{code}/manifest.json matches {version} ({code})",
                (
                    "Live resource manifest identity mismatch: "
                    f"{manifest.get('clientVersion')} ({manifest.get('clientVersionCode')})"
                ),
                lines,
                errors,
            )
        except (ValueError, subprocess.CalledProcessError, json.JSONDecodeError) as exc:
            _check(False, "", f"Live resource manifest failed verification: {exc}", lines, errors)

    def load_optional(path: Path | None, label: str) -> dict | None:
        if path is None or not path.is_file():
            _check(False, "", f"Missing {label}", lines, errors)
            return None
        try:
            return load_json(path)
        except (ValueError, json.JSONDecodeError) as exc:
            _check(False, "", f"Invalid {label}: {exc}", lines, errors)
            return None

    repo_ota = load_optional(repo_update, "main ota/update.json")
    release_ota = load_optional(release_update, f"GitHub Release android-v{version} update.json")
    latest_ota = load_optional(latest_update, "GitHub releases/latest update.json")

    expected_url = None
    if repo_ota:
        expected_url = repo_ota.get("url")
        _check(
            repo_ota.get("versionName") == version and repo_ota.get("versionCode") == code,
            f"main ota/update.json matches {version} ({code})",
            f"main ota/update.json is {repo_ota.get('versionName')} ({repo_ota.get('versionCode')})",
            lines,
            errors,
        )
        if notes is not None:
            _check(
                repo_ota.get("notes") == notes["notes"],
                "main ota/update.json notes match android/release-notes.json",
                "main ota/update.json notes do not match android/release-notes.json",
                lines,
                errors,
            )

    identities = [("Gradle", {"versionName": version, "versionCode": code})]
    if manifest:
        identities.append(
            (
                "resource manifest",
                {"versionName": manifest.get("clientVersion"), "versionCode": manifest.get("clientVersionCode")},
            )
        )
    for label, payload in (
        ("main ota/update.json", repo_ota),
        ("release update.json", release_ota),
        ("latest update.json", latest_ota),
    ):
        if payload:
            identities.append((label, payload))
            _check(
                payload.get("versionName") == version and payload.get("versionCode") == code,
                f"{label} matches {version} ({code})",
                f"{label} is {payload.get('versionName')} ({payload.get('versionCode')})",
                lines,
                errors,
            )

    hashes = []
    for label, payload in (
        ("main ota/update.json", repo_ota),
        ("release update.json", release_ota),
        ("latest update.json", latest_ota),
    ):
        if payload:
            hashes.append((label, payload.get("sha256"), payload.get("size"), payload.get("url")))
    if hashes:
        first = hashes[0][1:]
        for label, sha, size, url in hashes[1:]:
            _check(
                (sha, size, url) == first,
                f"{label} hash/size/url match main OTA metadata",
                f"{label} hash/size/url differ from main OTA metadata",
                lines,
                errors,
            )

    for label, apk in (("release APK", release_apk), ("latest APK", latest_apk)):
        if apk is None or not apk.is_file():
            _check(False, "", f"Missing {label}", lines, errors)
            continue
        apk_sha = digest(apk)
        apk_size = apk.stat().st_size
        target = repo_ota or release_ota or latest_ota
        if target:
            _check(
                target.get("sha256") == apk_sha and target.get("size") == apk_size,
                f"{label} matches OTA sha256/size",
                f"{label} sha256/size do not match OTA metadata",
                lines,
                errors,
            )

    if expected_url and version:
        _check(
            expected_url.endswith(f"/releases/download/android-v{version}/AstralArchive.apk"),
            "OTA download URL matches the versioned GitHub Release",
            f"OTA download URL is unexpected: {expected_url}",
            lines,
            errors,
        )

    lines.append("")
    if errors:
        lines.append("## Result")
        lines.append("Post-publish verification failed closed.")
        for item in errors:
            lines.append(f"- {item}")
        return False, "\n".join(lines) + "\n"
    lines.append("## Result")
    lines.append(f"Gradle, signed resources, main OTA metadata, and the public Release all match {version} ({code}).")
    return True, "\n".join(lines) + "\n"


def write_github_output(path: Path, values: dict[str, str]) -> None:
    with path.open("a", encoding="utf-8") as handle:
        for key, value in values.items():
            handle.write(f"{key}={value}\n")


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
    write.add_argument("--notes")
    write.add_argument("--notes-file", type=Path)
    write.add_argument("--output", type=Path, required=True)

    gradle = sub.add_parser("gradle-identity")
    gradle.add_argument("gradle", type=Path)

    identity = sub.add_parser("validate-identity")
    identity.add_argument("--version", required=True)
    identity.add_argument("--code", type=int, required=True)

    main_state = sub.add_parser("main-accepts-candidate")
    main_state.add_argument("--candidate", required=True)
    main_state.add_argument("--main-sha", required=True)
    main_state.add_argument("--log", type=Path, required=True)

    field = sub.add_parser("json-field")
    field.add_argument("path", type=Path)
    field.add_argument("key")

    notes = sub.add_parser("release-notes")
    notes.add_argument("--gradle", type=Path, required=True)
    notes.add_argument("--notes-file", type=Path, required=True)
    notes.add_argument("--output", type=Path)

    match = sub.add_parser("assert-update-match")
    match.add_argument("--live", type=Path, required=True)
    match.add_argument("--candidate", type=Path, required=True)

    gate = sub.add_parser("gate-candidate")
    gate.add_argument("--sha", required=True)
    gate.add_argument("--repository", required=True)
    gate.add_argument("--gradle", type=Path, required=True)
    gate.add_argument("--github-output", type=Path)
    gate.add_argument("--runs-json", type=Path)
    gate.add_argument("--artifacts-json", type=Path)

    verify = sub.add_parser("post-publish-verify")
    verify.add_argument("--gradle", type=Path, required=True)
    verify.add_argument("--repo", type=Path, required=True)
    verify.add_argument("--notes-file", type=Path, required=True)
    verify.add_argument("--public-key", type=Path)
    verify.add_argument("--repo-update", type=Path)
    verify.add_argument("--release-update", type=Path)
    verify.add_argument("--latest-update", type=Path)
    verify.add_argument("--release-apk", type=Path)
    verify.add_argument("--latest-apk", type=Path)
    verify.add_argument("--summary", type=Path)
    verify.add_argument("--skipped", action="store_true")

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
        notes_text = args.notes
        if args.notes_file:
            notes_text = args.notes_file.read_text(encoding="utf-8")
        if notes_text is None:
            raise SystemExit("write-update requires --notes or --notes-file")
        payload = ota_payload(args.version, args.code, args.apk, args.repository, notes_text)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        print(payload["sha256"])
        return
    if args.command == "gradle-identity":
        version, code = gradle_identity(args.gradle.read_text(encoding="utf-8"))
        print(f"{version} {code}")
        return
    if args.command == "validate-identity":
        validate_android_identity(args.version, args.code)
        print(f"{args.version} {args.code}")
        return
    if args.command == "json-field":
        print(json_field(args.path, args.key))
        return
    if args.command == "release-notes":
        loaded = release_notes_for_gradle(args.gradle, args.notes_file)
        if args.output:
            args.output.write_text(loaded["notes"], encoding="utf-8")
        print(loaded["notes"])
        return
    if args.command == "assert-update-match":
        assert_update_match(load_json(args.live), load_json(args.candidate))
        print("update-match")
        return
    if args.command == "gate-candidate":
        version, code = gradle_identity(args.gradle.read_text(encoding="utf-8"))
        if args.runs_json:
            runs = json.loads(args.runs_json.read_bytes())
            if isinstance(runs, dict):
                runs = runs["workflow_runs"]
        else:
            runs = github_api(args.repository, f"actions/runs?head_sha={args.sha}&per_page=100")["workflow_runs"]
        latest = latest_named_runs(runs)
        build = latest.get("Android APK")
        if args.artifacts_json:
            artifacts = json.loads(args.artifacts_json.read_bytes())
            if isinstance(artifacts, dict):
                artifacts = artifacts["artifacts"]
        elif build:
            artifacts = github_api(args.repository, f"actions/runs/{build['id']}/artifacts?per_page=100")["artifacts"]
        else:
            artifacts = []
        selected = select_candidate_run(runs, artifacts, args.sha, version, code)
        output = args.github_output or (Path(os.environ["GITHUB_OUTPUT"]) if os.environ.get("GITHUB_OUTPUT") else None)
        if output:
            write_github_output(
                output,
                {
                    "proceed": "true",
                    "sha": selected["sha"],
                    "version": selected["version"],
                    "code": str(selected["code"]),
                    "run": str(selected["run"]),
                },
            )
        print(json.dumps(selected, sort_keys=True))
        return
    if args.command == "post-publish-verify":
        ok, report = post_publish_verify(
            gradle=args.gradle,
            repo=args.repo,
            notes_path=args.notes_file,
            public_key=args.public_key,
            repo_update=args.repo_update,
            release_update=args.release_update,
            latest_update=args.latest_update,
            release_apk=args.release_apk,
            latest_apk=args.latest_apk,
            skipped=args.skipped,
        )
        print(report, end="")
        if args.summary:
            with args.summary.open("a", encoding="utf-8") as handle:
                handle.write(report)
        raise SystemExit(0 if ok else 1)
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
