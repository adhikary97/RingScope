"""nightly_temperature_calculate(u16* temps, u16 n) oracle via the Unicorn emulator on SYNTHETIC
60-s skin-temperature series (centi-degrees; 0 = empty slot) -> test/golden/nightly_temperature.json.
Requires a Python with `unicorn`.
  python3 dump_temperature_golden.py [--out DIR] [--seed N]"""
import argparse, json, os, struct, sys, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "ring_reader", "tools", "emu"))
import emu
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
e = emu.Emu(); NT = emu.symbols['_Z29nightly_temperature_calculatePtt'][0] & ~1
rng = random.Random(a.seed)
def series(kind, n):
    base = rng.uniform(3300, 3520); v = []
    for i in range(n):
        x = base + 60 * (1 - 2.718 ** (-i / 40.0)) + rng.gauss(0, 6)
        if kind == "gaps" and rng.random() < 0.15: x = 0
        if kind == "spike" and 150 <= i < 165: x += 400
        if kind == "cold" and i > n - 60: x -= 300
        if kind == "zeros_start" and i < 45: x = 0
        v.append(int(max(0, min(4500, round(x)))))
    return v
cases = []
for k in range(30):
    kind = ["plain", "gaps", "spike", "cold", "zeros_start", "short"][k % 6]
    n = rng.randint(60, 110) if kind == "short" else rng.randint(240, 560)
    vals = series(kind, n)
    p = e.alloc(struct.pack('<%dH' % len(vals), *vals))
    out = e.call(NT, (p, len(vals))) & 0xffff
    cases.append({"kind": kind, "in": vals, "out": out})
json.dump(cases, open(os.path.join(a.out, "nightly_temperature.json"), "w"))
print("nightly_temperature.json:", len(cases), "series; outputs:", [c["out"] for c in cases])
