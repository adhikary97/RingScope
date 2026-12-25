"""awhr_imputation_1_2_0.pt PREPROCESSOR reference on a SYNTHETIC workout (sparse HR with gaps +
10-s step-motion features from the decoder) -> test/golden/golden_awhr.json
({hr:[[t_s, quality, bpm|null]], sm:[[t_s, ...11]], model_input:[[13]], resampled_ts:[...]}).
  python3 dump_awhr_golden.py [--models DIR] [--out DIR] [--seed N]"""
import argparse, json, math, os, warnings
import numpy as np, torch
from synth.day import BITS
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
m = torch.jit.load(os.path.join(a.models, "awhr_imputation_1_2_0.pt"), map_location="cpu"); m.eval()
dec = torch.jit.load(os.path.join(a.models, "steps_motion_decoder_2_0_0.pt"), map_location="cpu"); dec.eval()
rng = np.random.default_rng(a.seed)
T0 = 1577836800 + 17 * 3600
DUR = 40 * 60

hr = []
t = 0.0
gaps = [(6 * 60, 9 * 60), (18 * 60, 20 * 60), (30 * 60, 34 * 60)]
while t < DUR:
    frac = t / DUR; bpm = 95 + 55 * math.sin(math.pi * min(1.0, frac * 1.2)) + rng.normal(0, 2.5)
    q = float(np.clip(rng.normal(0.8, 0.15), 0, 1))
    missing = any(g0 <= t < g1 for g0, g1 in gaps)
    hr.append([int(T0 + t), round(q, 3), None if missing else round(float(bpm), 2)])
    t += float(rng.uniform(1.0, 2.0))

codes, ts = [], []
for i in range(0, DUR, 30):
    if rng.random() < 0.05: continue
    codes.append([int((2 ** b - 1) * 0.7 * rng.uniform(0.85, 1.0)) for b in BITS]); ts.append((T0 + i) * 1000)
with torch.no_grad():
    rt, rd = dec(torch.tensor(ts, dtype=torch.int64), torch.tensor(codes, dtype=torch.float32))
sm = [[int(rt[j, 0] // 1000)] + [round(float(v), 6) for v in rd[j].tolist()] for j in range(rd.shape[0])]

hr_ts = torch.tensor([r[0] for r in hr], dtype=torch.int64)
hr_data = torch.tensor([[r[1], float("nan") if r[2] is None else r[2]] for r in hr], dtype=torch.float64)
sm_ts = torch.tensor([r[0] for r in sm], dtype=torch.int64)
sm_data = torch.tensor([r[1:] for r in sm], dtype=torch.float64)
with torch.no_grad():
    model_input, resampled = m.preprocessor.forward(hr_ts, hr_data, sm_ts, sm_data)
mi = model_input.double().numpy()
assert not np.isnan(mi).any(), "model_input contains NaN"
golden = dict(model="awhr_imputation_1_2_0", seed=a.seed, hr=hr, sm=sm, model_input=mi.tolist(), resampled_ts=[int(x) for x in resampled.tolist()])
json.dump(golden, open(os.path.join(a.out, "golden_awhr.json"), "w"))
print(f"golden_awhr.json: hr {len(hr)} samples ({sum(1 for r in hr if r[2] is None)} missing bpm), sm {len(sm)} rows, model_input {mi.shape}, resampled {len(golden['resampled_ts'])}")
