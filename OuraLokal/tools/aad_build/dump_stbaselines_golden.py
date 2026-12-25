"""daily_short_term_baselines_1_1_0.pt reference on SYNTHETIC night series -> test/golden/golden_stbaselines.json.
  python3 dump_stbaselines_golden.py [--models DIR] [--out DIR] [--seed N]"""
import argparse, json, math, os, warnings
import numpy as np, torch
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
m = torch.jit.load(os.path.join(a.models, "daily_short_term_baselines_1_1_0.pt"), map_location="cpu"); m.eval()
rng = np.random.default_rng(a.seed)
f32 = lambda x: torch.tensor(x, dtype=torch.float32)
cases = []
for N in (5, 7, 10, 14, 21):
    dhrv = [round(float(rng.normal(45, 6)), 3) for _ in range(N)]
    skin = [round(float(rng.normal(34.6, 0.25)), 3) for _ in range(N)]
    hrmin = [round(float(rng.normal(52, 3)), 3) for _ in range(N)]
    tsd = [int(rng.normal(25200, 2400)) for _ in range(N)]
    lhr = [round(float(rng.normal(50, 3)), 3) for _ in range(N)]
    ht = [round(float(rng.normal(35.1, 0.2)), 3) for _ in range(N)]
    ahv = [round(float(rng.normal(52, 8)), 3) for _ in range(N)]
    with torch.no_grad():
        try:
            out = m(f32(dhrv), f32(skin), f32(hrmin), f32(tsd), f32(lhr), f32(ht), f32(ahv))
            expect = [None if (isinstance(v, float) and math.isnan(v)) else v for v in [float(o.reshape(-1)[0]) for o in out]]
        except Exception as e:
            expect = None; print(f"N={N}: model raised: {str(e)[:90]}")
    cases.append(dict(N=N, dhrv=dhrv, skin=skin, hrmin=hrmin, tsd=tsd, lhr=lhr, ht=ht, ahv=ahv, expect=expect))
    print(f"N={N}: expect={expect}")
json.dump(cases, open(os.path.join(a.out, "golden_stbaselines.json"), "w"))
print("golden_stbaselines.json written")
