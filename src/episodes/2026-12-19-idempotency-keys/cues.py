"""Named visual cues + SFX events for the idempotency-keys short."""
import json, os
from pathlib import Path
OUT = Path(__file__).resolve().parents[3] / "episodes" / os.environ["EP"]
T = json.loads((OUT / "timings.json").read_text())
S = [s["start"] for s in T["sentences"]]
def w(si, text, nth=0):
    hits = [x["start"] for x in T["words"] if x["sentence"] == si and x["text"].rstrip(".,?:!").lower() == text.lower()]
    return hits[nth]
c = dict(
    pay=w(0, "Pay"), freezes=w(0, "freezes"), again=w(0, "again"), twice=w(0, "twice"),
    prob=S[1], reach=w(1, "reach"), charged=w(1, "charged"), response=w(1, "response"), lost=w(1, "lost"),
    retry=S[2], retries=w(2, "retries"), new=w(2, "new"), two=w(2, "two"),
    fix=S[3], key=w(3, "key"), random=w(3, "random"), id=w(3, "ID"), every=w(3, "every"),
    check=S[4], seen=w(4, "seen"), no=w(4, "No"), run=w(4, "Run"), save=w(4, "save"),
    yes=S[5], dont=w(5, "Don't"), ret=w(5, "return"), saved=w(5, "saved"),
    stripe=S[6], keeps=w(6, "keeps"), h24=w(6, "24"), errors=w(6, "errors"),
    ietf=S[7], draft=w(7, "draft"), header=w(7, "header"), standard=w(7, "standard"),
    end=S[8], retries2=w(8, "Retries"), safe=w(8, "safe"), repeat=w(8, "repeat"),
    duration=T["duration"],
)
sfx = []
def add(kind, t, **k): sfx.append(dict(type=kind, t=round(t, 3), **k))
for k in ("prob", "retry", "fix", "stripe", "ietf", "end"): add("whoosh", c[k] - 0.05)
add("click", c["pay"]); add("click", c["again"]); add("click", c["again"] + 0.18)
add("zap", c["freezes"], gain=0.6); add("thud", c["twice"] + 0.1)
add("whoosh", c["reach"] - 0.2, gain=0.6); add("thud", c["charged"], gain=0.8)
add("zap", c["lost"], gain=0.8)
add("whoosh", c["retries"] - 0.1, gain=0.6); add("thud", c["two"], gain=1.0); add("zap", c["two"] + 0.05, gain=0.5)
add("power", c["key"]); add("type", c["random"], dur=0.8)
for k in ("id", "every", "seen", "no", "save", "dont", "ret", "saved", "keeps", "h24", "errors", "draft", "header", "standard", "safe", "repeat"):
    add("click", c[k] + 0.05)
add("thud", c["run"] + 0.1, gain=0.6); add("power", c["yes"] + 0.05)
(OUT / "cues.json").write_text(json.dumps(dict(c=c, sfx=sorted(sfx, key=lambda e: e["t"])), indent=1))
print(len(sfx), "sfx events")
