"""Recovery-index rule (resting-HR time) reference on SYNTHETIC 5-min heart-rate series, evaluated
INDEPENDENTLY in Python (not by the TS port): first 5-min bucket whose rounded mean <= night minimum + 3 bpm
-> minutes until bed end. Writes test/golden/erholung_cloud.json (same schema as the original fixture).
  python3 dump_erholung_golden.py [--out DIR] [--seed N]"""
import argparse, json, math, os, random
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
rng = random.Random(a.seed)
jsround = lambda x: math.floor(x + 0.5)
def rule(slots):
    means = [(i, jsround(v)) for i, v in enumerate(slots) if v is not None]
    if len(means) < 12: return None, None, None
    mn = min(m for _, m in means)
    stab = next(i for i, m in means if m <= mn + 3)
    return max(0, jsround((len(slots) * 300000 - stab * 300000) / 60000)), stab, mn
naechte = []
for k in range(6):
    n = rng.randint(70, 110); start = rng.randint(58, 72); low = start - rng.randint(6, 12)
    slots = []
    for i in range(n):
        frac = i / n
        v = low + (start - low) * (1 - min(1.0, frac / 0.35)) + 2.0 * math.sin(i / 7.0) + rng.gauss(0, 1.2)
        if k == 1 and 20 <= i < 26: v += 12
        if k == 3 and rng.random() < 0.1: slots.append(None); continue
        slots.append(round(v, 1))
    erw, stab, mn = rule(slots)
    naechte.append(dict(tag=f"synth-{k}", slots=slots, erwartetMin=erw, stabSlot=stab, minimum=mn))
json.dump({"naechte": naechte}, open(os.path.join(a.out, "erholung_cloud.json"), "w"))
print("erholung_cloud.json:", [(n["tag"], n["erwartetMin"], n["stabSlot"], n["minimum"]) for n in naechte])
