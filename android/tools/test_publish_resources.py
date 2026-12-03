import pathlib
import subprocess
import sys
import tempfile
import zipfile
import json
import hashlib

with tempfile.TemporaryDirectory() as tmp:
    t = pathlib.Path(tmp)
    apk = t / "fixture.apk"
    data = b"fixture image bytes"
    with zipfile.ZipFile(apk, "w") as z:
        z.writestr("assets/assets/landscape/test.png", data)
        z.writestr("assets/assets/audio/test.mp3", b"excluded")
    key = t / "private.pem"
    pub = t / "public.der"
    subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(key)], check=True, stderr=subprocess.DEVNULL)
    subprocess.run(["openssl", "pkey", "-in", str(key), "-pubout", "-outform", "DER", "-out", str(pub)], check=True)
    subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name("publish_resources.py")), str(apk), "0.10.0", "70", "2", str(key), str(pub), str(t / "out")], check=True)
    dest = t / "out/resource-updates/70"
    manifest = json.loads((dest / "manifest.json").read_bytes())
    assert manifest["resourceVersion"] == 2
    assert manifest["files"] == [{"path":"assets/landscape/test.png","size":len(data),"sha256":hashlib.sha256(data).hexdigest()}]
    assert (dest / "2/assets/landscape/test.png").read_bytes() == data
    assert (dest / "manifest.sig").stat().st_size == 256
    print("Resource publication smoke test passed")

    pem = t / "public.pem"
    subprocess.run(["openssl", "pkey", "-pubin", "-inform", "DER", "-in", str(pub), "-out", str(pem)], check=True)
    tampered = t / "tampered.json"
    tampered.write_bytes((dest / "manifest.json").read_bytes() + b" ")
    assert subprocess.run(["openssl", "dgst", "-sha256", "-verify", str(pem), "-signature", str(dest / "manifest.sig"), str(tampered)], capture_output=True).returncode != 0
    wrong = t / "wrong.pem"
    subprocess.run(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", str(wrong)], check=True, stderr=subprocess.DEVNULL)
    assert subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name("publish_resources.py")), str(apk), "0.10.0", "70", "3", str(wrong), str(pub), str(t / "out")], capture_output=True).returncode != 0
    assert not (dest / "3").exists()
    print("Tampered manifest and mismatched signing key rejected")
