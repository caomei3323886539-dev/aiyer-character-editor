import ast
import json
import py_compile
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

from auto_publish import (
    digest,
    gradle_identity,
    json_field,
    main_accepts_candidate,
    load_receipt,
    ota_decision,
    ota_payload,
    payload_files,
    post_publish_verify,
    publication_commit,
    release_notes_for_gradle,
    resource_decision,
    resources_unchanged,
    select_candidate_run,
    should_run_automatic_publish,
    validate_android_identity,
    verify_live_resources,
    verify_receipt,
    verify_signature,
)


ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github/workflows"
AUTO_PUBLISH = ROOT / "android/tools/auto_publish.py"
GITHUB_EXPR = re.compile(r"\$\{\{.*?\}\}")
INLINE_PY = re.compile(r"python3?\s+-c\s+")
HEREDOC_PY = re.compile(r"python3?\s+-\s+<<['\"]?([A-Za-z0-9_]+)['\"]?\n(.*?)\n\1", re.S)


def run_auto_publish(*args: str, check: bool = False) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(AUTO_PUBLISH), *args],
        check=check,
        capture_output=True,
        text=True,
        cwd=ROOT,
    )


def load_workflow(text: str) -> dict:
    data = yaml.safe_load(text)
    if True in data and "on" not in data:
        data["on"] = data.pop(True)
    return data


BOT_PUBLICATION_FILES = (
    "resource-updates/303/1/manifest.json",
    "resource-updates/303/1/assets/1.webp",
    "ota/update.json",
)
PREFLIGHT_REQUIRED_RE = re.compile(r"required=\{([^}]+)\}")


def github_glob_regex(pattern: str) -> re.Pattern:
    parts = ["^"]
    i = 0
    while i < len(pattern):
        char = pattern[i]
        if char == "*":
            if i + 1 < len(pattern) and pattern[i + 1] == "*":
                if i + 2 < len(pattern) and pattern[i + 2] == "/":
                    parts.append("(?:.*/)?")
                    i += 3
                    continue
                parts.append(".*")
                i += 2
                continue
            parts.append("[^/]*")
            i += 1
            continue
        if char == "?":
            parts.append("[^/]")
            i += 1
            continue
        if char == "[":
            end = pattern.find("]", i + 1)
            if end == -1:
                parts.append(re.escape(char))
                i += 1
                continue
            parts.append(pattern[i : end + 1])
            i = end + 1
            continue
        parts.append(re.escape(char))
        i += 1
    parts.append("$")
    return re.compile("".join(parts))


def github_glob_match(pattern: str, value: str) -> bool:
    return github_glob_regex(pattern).match(value) is not None


def as_list(value) -> list:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    return [value]


def workflow_push_triggers(workflow: dict, branch: str, changed_files: list[str]) -> bool:
    trigger = (workflow.get("on") or {}).get("push")
    if trigger is None:
        return False
    if trigger is True:
        return True
    branches = as_list(trigger.get("branches"))
    branches_ignore = as_list(trigger.get("branches-ignore"))
    if branches and not any(github_glob_match(pattern, branch) for pattern in branches):
        return False
    if branches_ignore and any(github_glob_match(pattern, branch) for pattern in branches_ignore):
        return False
    paths = as_list(trigger.get("paths"))
    paths_ignore = as_list(trigger.get("paths-ignore"))
    if paths:
        return any(any(github_glob_match(pattern, path) for pattern in paths) for path in changed_files)
    if paths_ignore:
        return any(not any(github_glob_match(pattern, path) for pattern in paths_ignore) for path in changed_files)
    return True


def repo_files() -> list[str]:
    files = []
    for path in ROOT.rglob("*"):
        if path.is_file() and ".git" not in path.parts:
            files.append(path.relative_to(ROOT).as_posix())
    return files


def samples_for_push_path(pattern: str, files: list[str]) -> list[str]:
    matched = [path for path in files if github_glob_match(pattern, path)]
    if matched:
        return matched
    synthetic = (
        pattern.replace("**/", "sample/")
        .replace("**", "sample/file")
        .replace("*", "sample")
        .replace("?", "x")
    )
    return [synthetic]


def required_preflight_checks(preflight_text: str) -> set[str]:
    match = PREFLIGHT_REQUIRED_RE.search(preflight_text)
    if not match:
        raise AssertionError("Unified release preflight is missing the required check set")
    return set(re.findall(r'"([^"]+)"', match.group(1)))


def workflows_by_name() -> dict[str, tuple[Path, dict]]:
    mapping = {}
    for path in sorted(WORKFLOWS.glob("*.yml")):
        data = load_workflow(path.read_text(encoding="utf-8"))
        mapping[data["name"]] = (path, data)
    return mapping


def workflow_run_scripts(text: str) -> list[str]:
    data = load_workflow(text)
    scripts = []
    for job in (data.get("jobs") or {}).values():
        for step in job.get("steps") or []:
            run = step.get("run")
            if isinstance(run, str):
                scripts.append(run)
    return scripts


def bash_syntax_check(script: str) -> None:
    sanitized = GITHUB_EXPR.sub("GITHUB_EXPR", script)
    subprocess.run(["bash", "-n"], input=sanitized, text=True, check=True, capture_output=True)


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")), encoding="utf-8")


class AutoPublishTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        key = Path(folder.name) / "key.pem"
        subprocess.run(
            ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(key)],
            check=True,
            stderr=subprocess.DEVNULL,
        )
        cls.key = key
        cls.public = Path(folder.name) / "public.der"
        subprocess.run(
            ["openssl", "pkey", "-in", str(key), "-pubout", "-outform", "DER", "-out", str(cls.public)],
            check=True,
        )

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def sign(self, manifest: Path) -> Path:
        signature = manifest.with_suffix(".sig")
        subprocess.run(
            ["openssl", "dgst", "-sha256", "-sign", str(self.key), "-out", str(signature), str(manifest)],
            check=True,
        )
        return signature

    def manifest(self, folder: Path, files, resource_version=1, code=303, version="0.18.0") -> Path:
        path = folder / "manifest.json"
        write_json(
            path,
            dict(
                schema=1,
                clientVersion=version,
                clientVersionCode=code,
                resourceVersion=resource_version,
                files=files,
            ),
        )
        self.sign(path)
        return path

    def sample_files(self, digest_byte="a"):
        return [{"path": "assets/landscape/test.png", "size": 4, "sha256": digest_byte * 64}]

    def test_automatic_publish_requires_successful_main_preflight(self):
        ok, reason = should_run_automatic_publish(
            conclusion="success",
            branch="main",
            event_name="workflow_run",
            head_sha="a" * 40,
            commit_message="Chain Android 0.18.0 (303) build, resource signing and preflight (#66)",
            actor="caomei3323886539-dev",
            repository="caomei3323886539-dev/aiyer-character-editor",
            head_repository="caomei3323886539-dev/aiyer-character-editor",
        )
        self.assertTrue(ok, reason)
        blocked = [
            dict(conclusion="failure"),
            dict(branch="integration/astral-resource-engine-v1-rc1"),
            dict(event_name="push"),
            dict(head_repository="someone/fork"),
            dict(commit_message="Publish signed resources", actor="github-actions[bot]"),
            dict(commit_message="Publish approved Android OTA", actor="github-actions[bot]"),
        ]
        base = dict(
            conclusion="success",
            branch="main",
            event_name="workflow_run",
            head_sha="b" * 40,
            commit_message="Normal candidate",
            actor="caomei3323886539-dev",
            repository="caomei3323886539-dev/aiyer-character-editor",
            head_repository="caomei3323886539-dev/aiyer-character-editor",
        )
        for change in blocked:
            allowed, _ = should_run_automatic_publish(**(base | change))
            self.assertFalse(allowed, change)

    def test_publication_commits_are_detected(self):
        self.assertTrue(publication_commit("Publish signed resources", "github-actions[bot]"))
        self.assertTrue(publication_commit("Publish approved Android OTA"))
        self.assertFalse(publication_commit("Bump Android build", "caomei3323886539-dev"))

    def test_unchanged_resource_payload_skips_publish(self):
        live_dir = self.root / "live"
        staged_dir = self.root / "staged"
        files = self.sample_files()
        live = self.manifest(live_dir, files, resource_version=4)
        staged = self.manifest(staged_dir, files, resource_version=5)
        self.assertTrue(resources_unchanged(live, staged))
        self.assertEqual(
            resource_decision(live, staged, live.with_suffix(".sig"), self.public),
            "skip",
        )

    def test_changed_or_missing_resources_publish(self):
        staged = self.manifest(self.root / "staged", self.sample_files("b"), resource_version=2)
        self.assertEqual(resource_decision(None, staged, None, self.public), "publish")
        live = self.manifest(self.root / "live", self.sample_files("a"), resource_version=1)
        self.assertEqual(resource_decision(live, staged, live.with_suffix(".sig"), self.public), "publish")

    def test_stale_resource_version_fails_closed(self):
        live = self.manifest(self.root / "live", self.sample_files("a"), resource_version=3)
        staged = self.manifest(self.root / "staged", self.sample_files("b"), resource_version=3)
        with self.assertRaisesRegex(ValueError, "must increase"):
            resource_decision(live, staged, live.with_suffix(".sig"), self.public)

    def workflow_decision(self, *args: str) -> subprocess.CompletedProcess:
        script = (
            "set -euo pipefail\n"
            'DECISION=$(python3 "$1" "${@:2}")\n'
            'printf "%s" "$DECISION"\n'
        )
        return subprocess.run(
            ["bash", "-c", script, "bash", str(AUTO_PUBLISH), *args],
            capture_output=True,
            text=True,
            cwd=ROOT,
        )

    def test_resource_decision_cli_stdout_stays_pure_when_openssl_prints_verified_ok(self):
        live_dir = self.root / "live"
        staged_dir = self.root / "staged"
        files = self.sample_files()
        live = self.manifest(live_dir, files, resource_version=4)
        staged = self.manifest(staged_dir, files, resource_version=5)
        skip_args = [
            "resource-decision",
            "--live-manifest",
            str(live),
            "--live-signature",
            str(live.with_suffix(".sig")),
            "--staged-manifest",
            str(staged),
            "--public-key",
            str(self.public),
        ]
        skip = run_auto_publish(*skip_args, check=True)
        self.assertEqual(skip.stdout, "skip\n")
        self.assertEqual(skip.stderr, "")
        self.assertNotIn("Verified OK", skip.stdout)
        parsed_skip = self.workflow_decision(*skip_args)
        self.assertEqual(parsed_skip.returncode, 0, parsed_skip.stderr)
        self.assertEqual(parsed_skip.stdout, "skip")

        changed = self.manifest(self.root / "changed", self.sample_files("b"), resource_version=6)
        publish_args = [
            "resource-decision",
            "--live-manifest",
            str(live),
            "--live-signature",
            str(live.with_suffix(".sig")),
            "--staged-manifest",
            str(changed),
            "--public-key",
            str(self.public),
        ]
        publish = run_auto_publish(*publish_args, check=True)
        self.assertEqual(publish.stdout, "publish\n")
        self.assertNotIn("Verified OK", publish.stdout)
        parsed_publish = self.workflow_decision(*publish_args)
        self.assertEqual(parsed_publish.returncode, 0, parsed_publish.stderr)
        self.assertEqual(parsed_publish.stdout, "publish")

        fresh = run_auto_publish(
            "resource-decision",
            "--staged-manifest",
            str(staged),
            "--public-key",
            str(self.public),
            check=True,
        )
        self.assertEqual(fresh.stdout, "publish\n")

    def test_captured_workflow_commands_keep_single_value_stdout(self):
        gradle = run_auto_publish("gradle-identity", "android/app/build.gradle.kts", check=True)
        expected = json.loads((ROOT / "android/release-notes.json").read_text(encoding="utf-8"))
        self.assertEqual(gradle.stdout, f'{expected["version"]} {expected["code"]}\n')
        update = self.root / "update.json"
        write_json(update, dict(sha256="a" * 64, versionCode=303, resourceVersion=7))
        field = run_auto_publish("json-field", str(update), "sha256", check=True)
        self.assertEqual(field.stdout, "a" * 64 + "\n")
        write_json(update, dict(versionName="0.18.0", versionCode=303, sha256="e" * 64))
        ota = run_auto_publish(
            "ota-decision",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--sha256",
            "e" * 64,
            "--release-exists",
            "true",
            "--release-update",
            str(update),
            "--repo-update",
            str(update),
            "--latest-code",
            "303",
            check=True,
        )
        self.assertEqual(ota.stdout, "skip\n")
        parsed = self.workflow_decision(
            "ota-decision",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--sha256",
            "e" * 64,
            "--release-exists",
            "true",
            "--release-update",
            str(update),
            "--repo-update",
            str(update),
            "--latest-code",
            "303",
        )
        self.assertEqual(parsed.returncode, 0, parsed.stderr)
        self.assertEqual(parsed.stdout, "skip")

        apk = self.root / "app-release.apk"
        apk.write_bytes(b"exact-apk")
        manifest = self.manifest(self.root / "staged-receipt", self.sample_files(), resource_version=1)
        receipt = dict(
            commit="c" * 40,
            run=17,
            version="0.18.0",
            code=303,
            apkSha256=digest(apk),
            resourceVersion=1,
            manifestSha256=digest(manifest),
        )
        receipt_path = self.root / "receipt.json"
        write_json(receipt_path, receipt)
        verified = run_auto_publish(
            "verify-receipt",
            str(receipt_path),
            "--commit",
            "c" * 40,
            "--run",
            "17",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--apk",
            str(apk),
            "--manifest",
            str(manifest),
            "--signature",
            str(manifest.with_suffix(".sig")),
            "--public-key",
            str(self.public),
            check=True,
        )
        self.assertNotIn("Verified OK", verified.stdout)
        self.assertEqual(json.loads(verified.stdout)["code"], 303)

    def test_receipt_and_signature_fail_closed(self):
        apk = self.root / "app-release.apk"
        apk.write_bytes(b"exact-apk")
        manifest = self.manifest(self.root / "staged", self.sample_files(), resource_version=1)
        receipt = dict(
            commit="c" * 40,
            run=17,
            version="0.18.0",
            code=303,
            apkSha256=digest(apk),
            resourceVersion=1,
            manifestSha256=digest(manifest),
        )
        receipt_path = self.root / "receipt.json"
        write_json(receipt_path, receipt)
        loaded = load_receipt(receipt_path)
        verify_signature(manifest, manifest.with_suffix(".sig"), self.public)
        verify_receipt(
            loaded,
            commit="c" * 40,
            run_id=17,
            version="0.18.0",
            code=303,
            apk=apk,
            manifest=manifest,
        )
        with self.assertRaisesRegex(ValueError, "commit"):
            verify_receipt(loaded, commit="d" * 40, run_id=17, version="0.18.0", code=303, apk=apk, manifest=manifest)
        with self.assertRaisesRegex(ValueError, "run"):
            verify_receipt(loaded, commit="c" * 40, run_id=18, version="0.18.0", code=303, apk=apk, manifest=manifest)
        apk.write_bytes(b"tampered")
        with self.assertRaisesRegex(ValueError, "APK digest"):
            verify_receipt(loaded, commit="c" * 40, run_id=17, version="0.18.0", code=303, apk=apk, manifest=manifest)
        manifest.with_suffix(".sig").write_bytes(b"bad-signature")
        with self.assertRaises(subprocess.CalledProcessError):
            verify_signature(manifest, manifest.with_suffix(".sig"), self.public)

    def test_live_resources_must_match_staged_payload(self):
        repo = self.root / "repo"
        files = self.sample_files()
        live = self.manifest(repo / "resource-updates/303", files, resource_version=1)
        staged = self.manifest(self.root / "staged", files, resource_version=2)
        verified = verify_live_resources(repo, 303, self.public, payload_files(json.loads(staged.read_bytes())))
        self.assertEqual(verified["resourceVersion"], 1)
        other = self.manifest(self.root / "other", self.sample_files("c"), resource_version=2)
        with self.assertRaisesRegex(ValueError, "does not match"):
            verify_live_resources(repo, 303, self.public, payload_files(json.loads(other.read_bytes())))
        live.with_suffix(".sig").write_bytes(b"nope")
        with self.assertRaises(subprocess.CalledProcessError):
            verify_live_resources(repo, 303, self.public)

    def test_existing_release_or_matching_ota_skips(self):
        sha = "e" * 64
        published = dict(versionName="0.18.0", versionCode=303, sha256=sha)
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=True,
                release_update=published,
                repo_update=published,
                latest_code=303,
            ),
            "skip",
        )
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=False,
                release_update=None,
                repo_update=published,
                latest_code=301,
            ),
            "publish-release",
        )
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=True,
                release_update=published,
                repo_update=None,
                latest_code=303,
            ),
            "repair-metadata",
        )
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=False,
                release_update=None,
                repo_update=None,
                latest_code=301,
            ),
            "publish",
        )

    def published_ota(self, sha="e" * 64, size=12, version="0.18.0", code=303, url=None):
        return dict(
            versionName=version,
            versionCode=code,
            sha256=sha,
            size=size,
            url=url
            or (
                "https://github.com/caomei3323886539-dev/aiyer-character-editor/"
                f"releases/download/android-v{version}/AstralArchive.apk"
            ),
        )

    def test_conflicting_release_or_stale_code_fails_closed(self):
        sha = "e" * 64
        with self.assertRaisesRegex(ValueError, "does not match"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=True,
                release_update=dict(versionName="0.18.1", versionCode=180100, sha256="f" * 64),
                repo_update=None,
                latest_code=303,
            )
        with self.assertRaisesRegex(ValueError, "must increase"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=False,
                release_update=None,
                repo_update=None,
                latest_code=303,
            )

    def test_fully_published_ota_skips_when_rebuilt_candidate_differs(self):
        published = self.published_ota()
        rebuilt_sha = "69dec9e1edd616c624e6de55310022be807d56c00e301d1903a86d7fee0d47f9"
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=rebuilt_sha,
                release_exists=True,
                release_update=published,
                repo_update=dict(published),
                latest_code=303,
            ),
            "skip",
        )
        release_update = self.root / "release-update.json"
        repo_update = self.root / "repo-update.json"
        write_json(release_update, published)
        write_json(repo_update, published)
        skipped = run_auto_publish(
            "ota-decision",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--sha256",
            rebuilt_sha,
            "--release-exists",
            "true",
            "--release-update",
            str(release_update),
            "--repo-update",
            str(repo_update),
            "--latest-code",
            "303",
            check=True,
        )
        self.assertEqual(skipped.stdout, "skip\n")
        self.assertIn("已发布版本与本次重打候选 APK 哈希不同，按不可变发布原则幂等跳过", skipped.stderr)
        self.assertNotIn("已发布版本", skipped.stdout)
        parsed = self.workflow_decision(
            "ota-decision",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--sha256",
            rebuilt_sha,
            "--release-exists",
            "true",
            "--release-update",
            str(release_update),
            "--repo-update",
            str(repo_update),
            "--latest-code",
            "303",
        )
        self.assertEqual(parsed.returncode, 0, parsed.stderr)
        self.assertEqual(parsed.stdout, "skip")
        self.assertIn("幂等跳过", parsed.stderr)

        matching = run_auto_publish(
            "ota-decision",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--sha256",
            published["sha256"],
            "--release-exists",
            "true",
            "--release-update",
            str(release_update),
            "--repo-update",
            str(repo_update),
            "--latest-code",
            "303",
            check=True,
        )
        self.assertEqual(matching.stdout, "skip\n")
        self.assertEqual(matching.stderr, "")

    def test_live_release_and_repo_ota_drift_fails_closed(self):
        published = self.published_ota()
        drifted = self.published_ota(sha="f" * 64)
        with self.assertRaisesRegex(ValueError, "inconsistent"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=published["sha256"],
                release_exists=True,
                release_update=published,
                repo_update=drifted,
                latest_code=303,
            )
        with self.assertRaisesRegex(ValueError, "inconsistent"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256="a" * 64,
                release_exists=True,
                release_update=published,
                repo_update=self.published_ota(size=99),
                latest_code=303,
            )
        with self.assertRaisesRegex(ValueError, "inconsistent"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=published["sha256"],
                release_exists=True,
                release_update=published,
                repo_update=self.published_ota(
                    url="https://example.invalid/releases/download/android-v0.18.0/AstralArchive.apk"
                ),
                latest_code=303,
            )
        release_update = self.root / "release-update.json"
        repo_update = self.root / "repo-update.json"
        write_json(release_update, published)
        write_json(repo_update, drifted)
        failed = run_auto_publish(
            "ota-decision",
            "--version",
            "0.18.0",
            "--code",
            "303",
            "--sha256",
            published["sha256"],
            "--release-exists",
            "true",
            "--release-update",
            str(release_update),
            "--repo-update",
            str(repo_update),
            "--latest-code",
            "303",
        )
        self.assertNotEqual(failed.returncode, 0)
        self.assertEqual(failed.stdout, "")
        self.assertIn("inconsistent", failed.stderr)

    def test_partial_ota_publish_still_fails_when_candidate_differs(self):
        published = self.published_ota(sha="f" * 64)
        rebuilt_sha = "e" * 64
        with self.assertRaisesRegex(ValueError, "does not match"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=rebuilt_sha,
                release_exists=True,
                release_update=published,
                repo_update=None,
                latest_code=303,
            )
        with self.assertRaisesRegex(ValueError, "must increase"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=rebuilt_sha,
                release_exists=False,
                release_update=None,
                repo_update=published,
                latest_code=303,
            )
        with self.assertRaisesRegex(ValueError, "must increase"):
            ota_decision(
                version="0.17.62",
                code=302,
                sha256=rebuilt_sha,
                release_exists=True,
                release_update=self.published_ota(version="0.17.62", code=302, sha="f" * 64),
                repo_update=self.published_ota(version="0.17.62", code=302, sha="f" * 64),
                latest_code=303,
            )
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=published["sha256"],
                release_exists=True,
                release_update=published,
                repo_update=None,
                latest_code=303,
            ),
            "repair-metadata",
        )
        self.assertEqual(
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=published["sha256"],
                release_exists=False,
                release_update=None,
                repo_update=published,
                latest_code=301,
            ),
            "publish-release",
        )

    def test_post_publish_verify_accepts_live_release_after_ota_skip(self):
        kwargs = self._consistent_publish_tree()
        rebuilt = self.root / "rebuilt-candidate.apk"
        rebuilt.write_bytes(b"rebuilt-apk-bytes")
        self.assertNotEqual(digest(rebuilt), digest(kwargs["release_apk"]))
        ok, report = post_publish_verify(**kwargs)
        self.assertTrue(ok, report)
        self.assertIn("release APK matches OTA sha256/size", report)
        self.assertNotIn(digest(rebuilt), report)

    def test_ota_payload_matches_existing_publish_logic(self):
        apk = self.root / "AstralArchive.apk"
        apk.write_bytes(b"apk-bytes")
        payload = ota_payload("0.18.0", 303, apk, "caomei3323886539-dev/aiyer-character-editor", "正式版本更新")
        self.assertEqual(payload["url"], "https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v0.18.0/AstralArchive.apk")
        self.assertEqual(payload["sha256"], digest(apk))
        self.assertEqual(payload["size"], 9)

    def test_gradle_identity(self):
        version, code = gradle_identity('val astralVersion = "0.18.0"\nval astralBuildCode = 303\n')
        self.assertEqual((version, code), ("0.18.0", 303))

    def test_structured_version_code_scheme_b(self):
        validate_android_identity("0.18.0", 303)
        validate_android_identity("0.17.62", 301)
        for version, code in (
            ("0.18.1", 180100),
            ("0.18.1", 180101),
            ("0.18.1", 180199),
            ("0.19.0", 190000),
            ("1.0.0", 1000000),
            ("1.0.0", 1000099),
        ):
            validate_android_identity(version, code)
            gradle_identity(f'val astralVersion = "{version}"\nval astralBuildCode = {code}\n')

        rejected = (
            ("0.18.1", 304),
            ("0.18.1", 180200),
            ("0.18.1", 180099),
            ("0.100.0", 1000000),
            ("0.18.100", 181000),
            ("0.18.1", 1801000),
        )
        for version, code in rejected:
            with self.assertRaises(ValueError):
                validate_android_identity(version, code)

        with self.assertRaises(ValueError):
            validate_android_identity("0.18", 180100)
        with self.assertRaises(ValueError):
            gradle_identity('val astralVersion = "0.18.1"\nval astralBuildCode = 304\n')

        live = run_auto_publish("gradle-identity", "android/app/build.gradle.kts", check=True)
        expected = json.loads((ROOT / "android/release-notes.json").read_text(encoding="utf-8"))
        self.assertEqual(live.stdout, f'{expected["version"]} {expected["code"]}\n')
        accepted = run_auto_publish("validate-identity", "--version", "0.18.1", "--code", "180100", check=True)
        self.assertEqual(accepted.stdout, "0.18.1 180100\n")
        blocked = run_auto_publish("validate-identity", "--version", "0.18.1", "--code", "304")
        self.assertNotEqual(blocked.returncode, 0)
        self.assertIn("structured encoding", blocked.stderr)

        approval = json.loads((ROOT / "android/release-approval.json").read_text(encoding="utf-8"))
        self.assertEqual(set(approval), {"candidate", "run", "version", "code", "notes"})
        self.assertRegex(approval["candidate"], r"^[0-9a-f]{40}$")
        self.assertEqual((approval["version"], approval["code"]), ("0.18.0", 303))
        self.assertIsInstance(approval["run"], int)
        self.assertGreater(approval["run"], 0)
        self.assertTrue(str(approval["notes"]).strip())

    def test_main_may_only_advance_with_publication_commits(self):
        candidate = "a" * 40
        main_accepts_candidate(candidate, candidate, [])
        main_accepts_candidate(
            candidate,
            "b" * 40,
            [("Publish signed resources", "github-actions[bot]")],
        )
        with self.assertRaisesRegex(ValueError, "advanced past"):
            main_accepts_candidate(
                candidate,
                "c" * 40,
                [("Fix lobby layout", "caomei3323886539-dev")],
            )

    def test_workflow_policy_keeps_manual_hatches_and_auto_chain(self):
        android = (WORKFLOWS / "android-build.yml").read_text(encoding="utf-8")
        source_build = (WORKFLOWS / "resource-source-build.yml").read_text(encoding="utf-8")
        source_publish = (WORKFLOWS / "resource-source-publish.yml").read_text(encoding="utf-8")
        auto = (WORKFLOWS / "automatic-production-publish.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", android)
        self.assertIn("workflow_dispatch:", source_build)
        self.assertIn("workflow_dispatch:", source_publish)
        self.assertIn("publish:", android)
        self.assertIn("approve:", source_publish)
        self.assertIn("workflow_run:", auto)
        self.assertIn("Unified release preflight", auto)
        self.assertIn("conclusion == 'success'", auto)
        self.assertIn("cancel-in-progress: false", auto)
        self.assertIn("astral-resource-production", auto)
        self.assertIn("astral-approved-ota", auto)
        resource_at = auto.index("Publish signed resources")
        ota_at = auto.index("Publish approved Android OTA")
        self.assertLess(resource_at, ota_at)
        self.assertIn("github-actions[bot]", auto)
        self.assertNotIn("workflow_dispatch:", auto)
        self.assertNotIn("python3 -c", auto)
        self.assertNotIn("NOTES: 正式版本更新", auto)
        self.assertIn("android/release-notes.json", auto)
        self.assertIn("post-publish-verify", auto)
        self.assertIn("verify_publish:", auto)

    def test_json_field_cli_reads_update_metadata(self):
        update = self.root / "update.json"
        write_json(update, dict(sha256="a" * 64, versionCode=303, resourceVersion=7))
        sha = run_auto_publish("json-field", str(update), "sha256", check=True)
        code = run_auto_publish("json-field", str(update), "versionCode", check=True)
        resource = run_auto_publish("json-field", str(update), "resourceVersion", check=True)
        self.assertEqual(sha.stdout.strip(), "a" * 64)
        self.assertEqual(code.stdout.strip(), "303")
        self.assertEqual(resource.stdout.strip(), "7")
        self.assertEqual(json_field(update, "sha256"), "a" * 64)
        broken = subprocess.run(
            [sys.executable, "-c", "import json; print(json.load(open(sys.argv[1]))['sha256'])", str(update)],
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(broken.returncode, 0)
        self.assertIn("sys", broken.stderr)

    def test_assert_update_match_cli(self):
        live = self.root / "live.json"
        candidate = self.root / "candidate.json"
        payload = dict(versionName="0.18.0", versionCode=303, sha256="b" * 64)
        write_json(live, payload)
        write_json(candidate, payload)
        matched = run_auto_publish("assert-update-match", "--live", str(live), "--candidate", str(candidate), check=True)
        self.assertIn("update-match", matched.stdout)
        write_json(candidate, dict(payload, sha256="c" * 64))
        mismatched = run_auto_publish("assert-update-match", "--live", str(live), "--candidate", str(candidate))
        self.assertNotEqual(mismatched.returncode, 0)

    def test_release_notes_must_match_gradle(self):
        notes = release_notes_for_gradle(ROOT / "android/app/build.gradle.kts", ROOT / "android/release-notes.json")
        version, code = gradle_identity((ROOT / "android/app/build.gradle.kts").read_text(encoding="utf-8"))
        raw_notes = json.loads((ROOT / "android/release-notes.json").read_text(encoding="utf-8"))
        self.assertEqual((notes["version"], notes["code"]), (version, code))
        self.assertEqual((version, code), (raw_notes["version"], raw_notes["code"]))
        stale = self.root / "stale-notes.json"
        write_json(stale, dict(version="0.17.62", code=301, notes="old notes"))
        with self.assertRaisesRegex(ValueError, "do not match Gradle"):
            release_notes_for_gradle(ROOT / "android/app/build.gradle.kts", stale)
        failed = run_auto_publish(
            "release-notes",
            "--gradle",
            str(ROOT / "android/app/build.gradle.kts"),
            "--notes-file",
            str(stale),
        )
        self.assertNotEqual(failed.returncode, 0)
        self.assertIn("stale notes", failed.stderr)

    def test_gate_candidate_selects_exact_successful_run(self):
        sha = "a" * 40
        runs = [
            dict(
                id=11,
                name="Android APK",
                status="completed",
                conclusion="success",
                head_sha=sha,
                head_branch="main",
                path=".github/workflows/android-build.yml",
            ),
            dict(
                id=12,
                name="Unified release preflight",
                status="completed",
                conclusion="success",
                head_sha=sha,
                head_branch="main",
                path=".github/workflows/unified-release-preflight.yml",
            ),
        ]
        artifacts = [
            dict(name="AstralArchive-Android-v0.18.0-signed", expired=False, size_in_bytes=10),
            dict(name="independent-signed-resource-staging", expired=False, size_in_bytes=10),
            dict(name="android-release-receipt", expired=False, size_in_bytes=10),
        ]
        selected = select_candidate_run(runs, artifacts, sha, "0.18.0", 303)
        self.assertEqual(selected["run"], 11)
        runs_path = self.root / "runs.json"
        artifacts_path = self.root / "artifacts.json"
        output = self.root / "github-output.txt"
        write_json(runs_path, {"workflow_runs": runs})
        write_json(artifacts_path, {"artifacts": artifacts})
        gradle = self.root / "build.gradle.kts"
        gradle.write_text('val astralVersion = "0.18.0"\nval astralBuildCode = 303\n', encoding="utf-8")
        result = run_auto_publish(
            "gate-candidate",
            "--sha",
            sha,
            "--repository",
            "caomei3323886539-dev/aiyer-character-editor",
            "--gradle",
            str(gradle),
            "--github-output",
            str(output),
            "--runs-json",
            str(runs_path),
            "--artifacts-json",
            str(artifacts_path),
            check=True,
        )
        self.assertIn('"run": 11', result.stdout)
        written = output.read_text(encoding="utf-8")
        self.assertIn("proceed=true", written)
        self.assertIn("version=0.18.0", written)
        self.assertIn("code=303", written)

    def _consistent_publish_tree(self):
        repo = self.root / "repo"
        apk = self.root / "AstralArchive.apk"
        apk.write_bytes(b"signed-apk")
        sha = digest(apk)
        notes = dict(version="0.18.0", code=303, notes="Fixture release notes")
        gradle = repo / "android/app/build.gradle.kts"
        gradle.parent.mkdir(parents=True)
        gradle.write_text('val astralVersion = "0.18.0"\nval astralBuildCode = 303\n', encoding="utf-8")
        notes_path = repo / "android/release-notes.json"
        write_json(notes_path, notes)
        files = self.sample_files()
        self.manifest(repo / "resource-updates/303", files, resource_version=1)
        update = dict(
            versionName="0.18.0",
            versionCode=303,
            size=apk.stat().st_size,
            sha256=sha,
            url="https://github.com/caomei3323886539-dev/aiyer-character-editor/releases/download/android-v0.18.0/AstralArchive.apk",
            notes=notes["notes"],
        )
        repo_update = repo / "ota/update.json"
        write_json(repo_update, update)
        release_update = self.root / "release-update.json"
        latest_update = self.root / "latest-update.json"
        write_json(release_update, update)
        write_json(latest_update, update)
        return dict(
            gradle=gradle,
            repo=repo,
            notes_path=notes_path,
            public_key=self.public,
            repo_update=repo_update,
            release_update=release_update,
            latest_update=latest_update,
            release_apk=apk,
            latest_apk=apk,
        )

    def test_post_publish_verify_accepts_consistent_state(self):
        kwargs = self._consistent_publish_tree()
        ok, report = post_publish_verify(**kwargs)
        self.assertTrue(ok, report)
        self.assertIn("0.18.0", report)
        summary = self.root / "summary.md"
        result = run_auto_publish(
            "post-publish-verify",
            "--gradle",
            str(kwargs["gradle"]),
            "--repo",
            str(kwargs["repo"]),
            "--notes-file",
            str(kwargs["notes_path"]),
            "--public-key",
            str(kwargs["public_key"]),
            "--repo-update",
            str(kwargs["repo_update"]),
            "--release-update",
            str(kwargs["release_update"]),
            "--latest-update",
            str(kwargs["latest_update"]),
            "--release-apk",
            str(kwargs["release_apk"]),
            "--latest-apk",
            str(kwargs["latest_apk"]),
            "--summary",
            str(summary),
            check=True,
        )
        self.assertIn("Result", result.stdout)
        self.assertTrue(summary.is_file())

    def test_post_publish_verify_fails_closed_on_partial_state(self):
        kwargs = self._consistent_publish_tree()
        kwargs["repo_update"].unlink()
        ok, report = post_publish_verify(**kwargs)
        self.assertFalse(ok)
        self.assertIn("Missing main ota/update.json", report)
        skipped_ok, skipped_report = post_publish_verify(**kwargs, skipped=True)
        self.assertTrue(skipped_ok)
        self.assertIn("skipped by the gate", skipped_report)
        skipped = run_auto_publish(
            "post-publish-verify",
            "--gradle",
            str(kwargs["gradle"]),
            "--repo",
            str(kwargs["repo"]),
            "--notes-file",
            str(kwargs["notes_path"]),
            "--skipped",
            check=True,
        )
        self.assertIn("skipped by the gate", skipped.stdout)

    def test_preflight_paths_cover_frontend_and_omit_bot_publication_paths(self):
        android = load_workflow((WORKFLOWS / "android-build.yml").read_text(encoding="utf-8"))
        preflight = load_workflow((WORKFLOWS / "unified-release-preflight.yml").read_text(encoding="utf-8"))
        android_paths = set(android["on"]["push"]["paths"])
        preflight_paths = set(preflight["on"]["push"]["paths"])
        for required in ("*.html", "*.js", "*.css", "assets/**", "android/**"):
            self.assertIn(required, android_paths)
            self.assertIn(required, preflight_paths)
        self.assertNotIn("resource-updates/**", preflight_paths)
        self.assertNotIn("ota/**", preflight_paths)
        self.assertNotIn("pull_request", android["on"])
        self.assertNotIn("pull_request", preflight["on"])
        self.assertIn("android/tools/auto_publish.py", (WORKFLOWS / "unified-release-preflight.yml").read_text(encoding="utf-8"))
        self.assertIn("gradle-identity", (WORKFLOWS / "unified-release-preflight.yml").read_text(encoding="utf-8"))
        self.assertIn("validate-identity", (WORKFLOWS / "android-build.yml").read_text(encoding="utf-8"))
        self.assertIn("gradle-identity", (WORKFLOWS / "resource-publishing-test.yml").read_text(encoding="utf-8"))

    def test_preflight_push_paths_trigger_every_required_workflow(self):
        preflight_text = (WORKFLOWS / "unified-release-preflight.yml").read_text(encoding="utf-8")
        preflight = load_workflow(preflight_text)
        required = required_preflight_checks(preflight_text)
        self.assertEqual(len(required), 9)
        named = workflows_by_name()
        files = repo_files()
        preflight_push = preflight["on"]["push"]
        self.assertIn("main", as_list(preflight_push.get("branches")))
        publishing = load_workflow((WORKFLOWS / "resource-publishing-test.yml").read_text(encoding="utf-8"))
        self.assertIn("pull_request", publishing["on"])
        self.assertEqual(
            publishing["on"]["pull_request"]["paths"],
            [
                "android/tools/**",
                "android/release-notes.json",
                "android/app/build.gradle.kts",
                ".github/workflows/android-build.yml",
                ".github/workflows/unified-release-preflight.yml",
                ".github/workflows/resource-publishing-test.yml",
                ".github/workflows/automatic-production-publish.yml",
            ],
        )
        archive = load_workflow((WORKFLOWS / "archive-regression.yml").read_text(encoding="utf-8"))
        self.assertIn("pull_request", archive["on"])

        for pattern in preflight_push["paths"]:
            samples = samples_for_push_path(pattern, files)
            self.assertTrue(samples, pattern)
            for sample in samples:
                self.assertTrue(
                    workflow_push_triggers(preflight, "main", [sample]),
                    f"preflight path {pattern} sample {sample} must trigger preflight",
                )
                for name in sorted(required):
                    self.assertIn(name, named, name)
                    workflow = named[name][1]
                    self.assertTrue(
                        workflow_push_triggers(workflow, "main", [sample]),
                        f"{name} must run on main when preflight path {pattern} changes ({sample})",
                    )

        for bot_file in BOT_PUBLICATION_FILES:
            self.assertFalse(
                workflow_push_triggers(preflight, "main", [bot_file]),
                f"preflight must ignore bot publication path {bot_file}",
            )
            for name in sorted(required):
                workflow = named[name][1]
                self.assertFalse(
                    workflow_push_triggers(workflow, "main", [bot_file]),
                    f"{name} must ignore bot publication path {bot_file}",
                )
                push = (workflow.get("on") or {}).get("push") or {}
                watched = as_list(push.get("paths"))
                self.assertNotIn("resource-updates/**", watched)
                self.assertNotIn("ota/**", watched)
                for pattern in watched:
                    self.assertFalse(
                        pattern.startswith("resource-updates/") or pattern.startswith("ota/"),
                        f"{name} must not watch bot publication path {pattern}",
                    )

    def test_workflow_shell_and_remaining_python_are_executable(self):
        py_compile.compile(str(AUTO_PUBLISH), doraise=True)
        auto = (WORKFLOWS / "automatic-production-publish.yml").read_text(encoding="utf-8")
        self.assertIsNone(INLINE_PY.search(auto))
        for workflow in sorted(WORKFLOWS.glob("*.yml")):
            text = workflow.read_text(encoding="utf-8")
            load_workflow(text)
            if workflow.name != "automatic-production-publish.yml":
                continue
            scripts = workflow_run_scripts(text)
            self.assertTrue(scripts)
            for script in scripts:
                bash_syntax_check(script)
                self.assertIsNone(INLINE_PY.search(script), script)
                for _, body in HEREDOC_PY.findall(script):
                    ast.parse(body)
                    compile(body, workflow.name, "exec")
        gradle = run_auto_publish("gradle-identity", "android/app/build.gradle.kts", check=True)
        expected = json.loads((ROOT / "android/release-notes.json").read_text(encoding="utf-8"))
        self.assertEqual(gradle.stdout.strip(), f'{expected["version"]} {expected["code"]}')
        notes = run_auto_publish(
            "release-notes",
            "--gradle",
            "android/app/build.gradle.kts",
            "--notes-file",
            "android/release-notes.json",
            check=True,
        )
        self.assertEqual(notes.stdout, expected["notes"].strip() + "\n")


if __name__ == "__main__":
    unittest.main()

