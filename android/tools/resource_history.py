"""Verify published predecessors and bind new releases to the exact predecessor."""
import hashlib,json,re,subprocess,tempfile
from pathlib import Path
from resource_modules import validate
from resource_policy import supported
def read_previous(path,public_key,code):
    path=Path(path)
    sig=path.with_name("manifest.sig")
    if not path.exists() and not sig.exists():
        if path.parent.exists() and any(p.is_dir() and p.name.isdecimal() for p in path.parent.iterdir()):
            raise ValueError("Release history missing signed head")
        return None
    if not path.is_file() or not sig.is_file():raise ValueError("Incomplete signed history")
    raw=path.read_bytes()
    if not 0<len(raw)<=2_000_000 or not 0<sig.stat().st_size<=1024:raise ValueError("History limits")
    with tempfile.TemporaryDirectory() as d:
        pub=Path(d)/"pub.pem"
        subprocess.run(["openssl","pkey","-pubin","-inform","DER","-in",str(public_key),"-out",str(pub)],check=True)
        subprocess.run(["openssl","dgst","-sha256","-verify",str(pub),"-signature",str(sig),str(path)],check=True)
    j=json.loads(raw)
    if j["schema"]!=1 or j["clientVersionCode"]!=code or type(j["resourceVersion"]) is not int or j["resourceVersion"]<=0:raise ValueError("History target mismatch")
    files=j["files"]
    if not 0<len(files)<=10000 or len({f["path"] for f in files})!=len(files):raise ValueError("History file count")
    if any(not supported(f["path"],code) or type(f["size"]) is not int or not 0<f["size"]<=100_000_000 or not re.fullmatch("[0-9a-f]{64}",f["sha256"]) for f in files) or sum(f["size"] for f in files)>250_000_000:raise ValueError("Invalid history entry")
    validate(j)
    return j,hashlib.sha256(raw).hexdigest()
def predecessor(previous):
    return {"resourceVersion":previous[0]["resourceVersion"],"sha256":previous[1]} if previous else None
def difference(files,previous):
    old={f["path"]:f for f in previous[0]["files"]} if previous else {}
    new={f["path"]:f for f in files}
    added=sorted(new.keys()-old.keys())
    removed=sorted(old.keys()-new.keys())
    changed=sorted(p for p in new.keys()&old.keys() if new[p]!=old[p])
    known={(f["sha256"],f["size"]) for f in old.values()}
    needed={(f["sha256"],f["size"]) for f in files}-known
    return dict(added=added,removed=removed,changed=changed,unchanged=len(new)-len(added)-len(changed),estimatedNewBytes=sum(s for _,s in needed),uniqueNewObjects=len(needed))
