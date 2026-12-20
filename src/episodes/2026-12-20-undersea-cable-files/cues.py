"""Named visual cues + SFX events for the undersea-cable files short."""
import json, os
from pathlib import Path
OUT = Path(__file__).resolve().parents[3] / "episodes" / os.environ["EP"]
T = json.loads((OUT / "timings.json").read_text())
S = [s["start"] for s in T["sentences"]]
def w(si, text, nth=0):
    hits = [x["start"] for x in T["words"] if x["sentence"] == si and x["text"].rstrip(".,?:!").lower() == text.lower()]
    return hits[nth]
c = dict(
    weak=w(0, "weak"), floor=w(0, "floor"),
    s1=S[1], cables=w(1, "cables"), sat=w(1, "Satellites"), tiny=w(1, "tiny"),
    s2=S[2], red=w(2, "Red"), ship=w(2, "cargo"), missiles=w(2, "missiles"), drifts=w(2, "drifts"), anchor=w(2, "anchor"),
    s3=S[3], cut=w(3, "cut"), quarter=w(3, "quarter"), disrupted=w(3, "disrupted"),
    s4=S[4], baltic=w(4, "Baltic"), dark=w(4, "dark"), chinese=w(4, "Chinese"), yi=w(4, "Yi"), suspected=w(4, "suspected"),
    s5=S[5], tanker=w(5, "tanker"), eagle=w(5, "Eagle"), drags=w(5, "drags"), power=w(5, "power"), four=w(5, "four"), data=w(5, "data"),
    s6=S[6], seizes=w(6, "seizes"), court=w(6, "court"), dismisses=w(6, "dismisses"),
    s7=S[7], hormuz=w(7, "Hormuz"), iran=w(7, "Iran"), permits=w(7, "permits"), fees=w(7, "fees"),
    s8=S[8], bombs=w(8, "bombs"), anchors=w(8, "anchors"), permits2=w(8, "permits"), deny=w(8, "deniability"),
    s9=S[9], open=w(9, "open"),
    duration=T["duration"],
)
sfx = []
def add(kind, t, **k): sfx.append(dict(type=kind, t=round(t, 3), **k))
for k in ("s1", "s2", "s4", "s6", "s7", "s8"): add("whoosh", c[k] - 0.05)
add("whoosh", c["sat"] + 0.95, gain=0.8)            # cut to the case-file book
add("whoosh", c["s3"] + 0.9, gain=0.7)              # cut to the evidence board
add("click", c["weak"]); add("power", c["floor"] + 0.1)
add("zap", c["sat"] + 0.3, gain=0.4); add("thud", c["sat"] + 1.3, gain=0.8); add("type", c["sat"] + 1.5, dur=0.9)
add("zap", c["missiles"], gain=0.8); add("thud", c["missiles"] + 0.1, gain=0.9); add("type", c["anchor"], dur=0.5)
add("zap", c["cut"], gain=1.0); add("thud", c["cut"] + 0.05)
add("pops", c["s3"] + 1.0, dur=0.4); add("click", c["quarter"] + 0.05)
add("zap", c["dark"], gain=0.8); add("thud", c["dark"] + 0.05, gain=0.8); add("click", c["yi"]); add("click", c["suspected"] + 0.1)
add("type", c["drags"], dur=0.6)
for k in ("power", "four", "data"): add("zap", c[k] + 0.1, gain=0.5)
add("pops", c["s6"] + 0.1, dur=0.4); add("thud", c["seizes"] + 0.1, gain=1.0); add("thud", c["dismisses"] + 0.2, gain=1.1)
add("click", c["hormuz"]); add("thud", c["permits"] + 0.05, gain=0.7); add("thud", c["fees"] + 0.05, gain=0.7)
for k in ("anchors", "permits2", "deny"): add("click", c[k] + 0.05); add("thud", c[k] + 0.08, gain=0.5)
add("thud", c["open"], gain=1.2)
(OUT / "cues.json").write_text(json.dumps(dict(c=c, sfx=sorted(sfx, key=lambda e: e["t"])), indent=1))
print(len(sfx), "sfx events")
