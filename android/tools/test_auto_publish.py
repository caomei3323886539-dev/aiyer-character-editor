import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from auto_publish import (
    digest,
    gradle_identity,
    main_accepts_candidate,
    load_receipt,
    ota_decision,
    ota_payload,
    payload_files,
    publication_commit,
    resource_decision,
    resources_unchanged,
    should_run_automatic_publish,
    verify_live_resources,
    verify_receipt,
    verify_signature,
)


ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github/workflows"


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

    def test_conflicting_release_or_stale_code_fails_closed(self):
        sha = "e" * 64
        with self.assertRaisesRegex(ValueError, "does not match"):
            ota_decision(
                version="0.18.0",
                code=303,
                sha256=sha,
                release_exists=True,
                release_update=dict(versionName="0.18.0", versionCode=303, sha256="f" * 64),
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


if __name__ == "__main__":
    unittest.main()
