"""Named visual cues + SFX events for the chip-war / rare-earths short."""
import json, os
from pathlib import Path
OUT = Path(__file__).resolve().parents[3] / "episodes" / os.environ["EP"]
T = json.loads((OUT / "timings.json").read_text())
S = [s["start"] for s in T["sentences"]]
def w(si, text, nth=0):
    hits = [x["start"] for x in T["words"] if x["sentence"] == si and x["text"].rstrip(".,?:!").lower() == text.lower()]
    return hits[nth]
c = dict(
    nvidia=w(0, "Nvidia"), paused=w(0, "paused"), china0=w(0, "China"), allows=w(0, "allows"),
    reuters=S[1], halted=w(1, "halted"), compliant=w(1, "export-compliant"), l20=w(1, "L20"), reason=w(1, "reason"),
    wash=S[2], smuggling=w(2, "smuggling"), congress=w(2, "Congress"), bills=w(2, "bills"),
    lever=S[3], rare=w(3, "rare"), dy=w(3, "dysprosium"), magnets=w(3, "magnets"), hot=w(3, "hot"),
    refine=S[4], pct=w(4, "98%"), no=w(4, "no"), oxide=w(4, "oxide"), us=w(4, "U.S"), y2025=w(4, "2025"),
    trend=S[5], chips=w(5, "chips"), materials=w(5, "materials"), weapons=w(5, "weapons"),
    jan=S[6], tenth=w(6, "tenth"), pause=w(6, "pause"), endw=w(6, "end"),
    end=S[7], safe=w(7, "safe"), supply=w(7, "supply"), chain=w(7, "chain"),
    duration=T["duration"],
)
sfx = []
def add(kind, t, **k): sfx.append(dict(type=kind, t=round(t, 3), **k))
for k in ("reuters", "wash", "lever", "refine", "trend", "jan", "end"): add("whoosh", c[k] - 0.05)
add("thud", c["paused"] + 0.1, gain=1.0); add("zap", c["paused"] + 0.1, gain=0.6)
for k in ("nvidia", "china0", "allows", "compliant", "l20", "reason", "smuggling", "congress", "bills", "rare", "dy", "magnets",
          "pct", "oxide", "y2025", "chips", "materials", "tenth", "pause", "endw", "safe", "chain"):
    add("click", c[k] + 0.05)
add("type", c["reuters"] + 0.2, dur=0.9); add("type", c["wash"] + 0.2, dur=0.7)
add("power", c["hot"] - 0.1); add("thud", c["no"] + 0.1, gain=1.0); add("zap", c["no"] + 0.1, gain=0.5)
add("thud", c["weapons"], gain=0.9); add("zap", c["weapons"] + 0.05, gain=0.7)
add("type", c["jan"] + 0.2, dur=0.6)
(OUT / "cues.json").write_text(json.dumps(dict(c=c, sfx=sorted(sfx, key=lambda e: e["t"])), indent=1))
print(len(sfx), "sfx events")
