"""Named visual cues + SFX events for the JWT logout short."""
import json, os
from pathlib import Path
OUT = Path(__file__).resolve().parents[3] / "episodes" / os.environ["EP"]
T = json.loads((OUT / "timings.json").read_text())
S = [s["start"] for s in T["sentences"]]
def w(si, text, nth=0):
    hits = [x["start"] for x in T["words"] if x["sentence"] == si and x["text"].rstrip(".,?:!").lower() == text.lower()]
    return hits[nth]
c = dict(
    out=w(0, "out"), stolen=w(0, "stolen"), works=w(0, "works"), why=w(0, "why"),
    intro=S[1], jwt=w(1, "JWT"), uid=w(1, "ID"), expiry=w(1, "expiry"), sig=w(1, "signature"),
    req=S[2], checks=w(2, "checks"), sig2=w(2, "signature"), exp2=w(2, "expiry"), db=w(2, "database"), fast=w(2, "fast"),
    catch=S[3], deletes=w(3, "deletes"), your=w(3, "your"),
    att=S[4], copied=w(4, "copied"), valid=w(4, "valid"), lets=w(4, "in"), expires=w(4, "expires"),
    fix=S[5], short=w(5, "short"), minutes=w(5, "Minutes"), days=w(5, "days"),
    refresh=S[6], rtok=w(6, "refresh"), tracks=w(6, "tracks"), revoke=w(6, "revoke"),
    deny=S[7], denylist=w(7, "denylist"), check=w(7, "check"), every=w(7, "every"),
    end=S[8], promise=w(8, "promise"), back=w(8, "back"), expire=w(8, "expire"), fastE=w(8, "fast"),
    duration=T["duration"],
)
sfx = []
def add(kind, t, **k): sfx.append(dict(type=kind, t=round(t, 3), **k))
for k in ("intro", "req", "catch", "att", "fix", "refresh", "deny", "end"): add("whoosh", c[k] - 0.05)
add("click", c["out"]); add("zap", c["out"] + 0.15, gain=0.5); add("thud", c["stolen"], gain=0.8); add("whoosh", c["works"] - 0.3, gain=0.6); add("thud", c["works"] + 0.2)
add("type", c["jwt"], dur=0.9)
for k in ("uid", "expiry", "sig", "sig2", "exp2", "db", "fast", "your", "valid", "expires", "short", "minutes", "days", "tracks", "denylist", "every", "promise", "back", "expire", "fastE"):
    add("click", c[k] + 0.05)
add("whoosh", c["req"] + 0.3, gain=0.5); add("zap", c["deletes"], gain=0.6)
add("thud", c["copied"], gain=0.7); add("whoosh", c["copied"] + 0.6, gain=0.5); add("thud", c["lets"], gain=0.9)
add("power", c["rtok"]); add("zap", c["revoke"] + 0.1, gain=0.7); add("thud", c["revoke"] + 0.15)
add("whoosh", c["check"] - 0.6, gain=0.5); add("zap", c["check"] + 0.2, gain=0.8); add("thud", c["check"] + 0.25)
(OUT / "cues.json").write_text(json.dumps(dict(c=c, sfx=sorted(sfx, key=lambda e: e["t"])), indent=1))
print(len(sfx), "sfx events")
