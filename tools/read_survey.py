#!/usr/bin/env python3
"""Reads the details back from Survey camera pictures.   pip install zxing-cpp pillow ;  python tools/read_survey.py photo.jpg ..."""
import json, sys
import zxingcpp
from PIL import Image

FLOORS = {"G": "ground", "1": "first", "2": "second", "T": "terrace"}

def parse(text):
    head, *rest = text.split(";")
    if head != "SKR1": return None
    f = dict(q.split("=", 1) for q in rest)
    nums = lambda k, names: dict(zip(names, (float(v) if v else None for v in f[k].split(",")))) if k in f else None
    return {"id": f.get("id"), "time": f.get("t"), "mode": f.get("m"), "house": f.get("c"), "shot": f.get("s"), "floor": FLOORS.get(f.get("f")),
            "gps": nums("g", ["lat", "lon", "accuracy_m"]), "pin": nums("p", ["lat", "lon", "by_hand"]), "game": nums("x", ["x", "z"]),
            "aim": nums("a", ["heading", "pitch", "roll"]), "sensor": nums("r", ["alpha", "beta", "gamma", "compass", "compass_accuracy", "screen", "north_age_s"]),
            "picture": f.get("w"), "zoom": f.get("z"), "lens": f.get("l"), "note": f.get("n", "")}

def read(path):
    im = Image.open(path).convert("RGB"); w, h = im.size
    strip = im.crop((0, int(h * .6), int(w * .5), h))        # the code is always at the bottom left
    for part in (strip, strip.resize((strip.width * 2, strip.height * 2), Image.LANCZOS), strip.resize((strip.width * 3, strip.height * 3), Image.LANCZOS), im):
        for c in zxingcpp.read_barcodes(part):
            r = parse(c.text)
            if r: return r
    return None

if __name__ == "__main__":
    bad = 0
    for p in sys.argv[1:]:
        r = read(p); bad += r is None
        print(json.dumps({"file": p, "details": r}, ensure_ascii=False, indent=1))
    sys.exit(bad > 0)
