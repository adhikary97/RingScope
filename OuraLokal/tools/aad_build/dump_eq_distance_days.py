"""Equivalent-walking-distance day cases with the ORIGINAL engine (emulator) as oracle:
reads test/golden/actinfo_cases.json (synthetic days), converts the 0x50 MET bytes to MET values
and pairs them with the engine's equivalentWalkingDistanceInMeters -> eq_distance_days.json.
  python3 dump_eq_distance_days.py [--golden DIR]"""
import argparse, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--golden", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
a = ap.parse_args()
cases = json.load(open(os.path.join(a.golden, "actinfo_cases.json")))
met_of = lambda x: round(x * 0.1, 2) if x < 128 else round(12.8 + (x - 128) * 0.2, 2)
out = []
for c in cases:
    if not c["name"].startswith("synthetic"): continue
    items = [met_of(b) for b in c["input"]["ringMet"][:c["input"]["metCount"]]]
    out.append(dict(day=c["name"], equivalent_walking_distance=int(c["output"]["equivalentWalkingDistanceInMeters"]), items=items))
json.dump(out, open(os.path.join(a.golden, "eq_distance_days.json"), "w"))
print("eq_distance_days.json:", [(d["day"], d["equivalent_walking_distance"]) for d in out])
