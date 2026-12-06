import json
RACES=set(["龙族","神族","魔族","天翼族","精灵族","兽族","人类族"])
def validate_data(raw):
    if not 0<len(raw)<=32768:raise ValueError("Data size")
    j=json.loads(raw)
    if set(j)!={"schema","templates"} or type(j["schema"]) is not int or j["schema"]!=1 or not isinstance(j["templates"],list) or len(j["templates"])!=len(RACES):raise ValueError("Data schema")
    seen=set()
    for t in j["templates"]:
        if set(t)!={"race","name","effect"} or t["race"] not in RACES or t["race"] in seen:raise ValueError("Race identity")
        seen.add(t["race"])
        for k,limit in (("name",80),("effect",2000)):
            s=t[k]
            if not isinstance(s,str) or not s.strip() or len(s.encode("utf-16-le"))//2>limit or any(ord(c)<32 or c in "<>" for c in s):raise ValueError("Invalid text")
