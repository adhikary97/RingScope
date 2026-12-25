"""dhrv_imputation_1_1_0.pt reference on SYNTHETIC rest bins -> test/golden/golden_dhrv.json
({means, stds, cases:[{temp, met, hr, dhrv_b, hr_b, temp_b, pred}]}).
  python3 dump_dhrv_golden.py [--models DIR] [--out DIR] [--seed N]"""
import argparse, json, os, warnings
import numpy as np, torch
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
m = torch.jit.load(os.path.join(a.models, "dhrv_imputation_1_1_0.pt"), map_location="cpu"); m.eval()
rng = np.random.default_rng(a.seed)
f32 = lambda x: torch.tensor(x, dtype=torch.float32)
T_HR = 1577836800 + 15 * 3600
def run(temp, met, hr, db, hb, tb):
    args = dict(temp_skin_values=f32(temp), ring_met_values=f32(met), total_met_values=f32(met), hr_values=f32(hr))
    last = None
    for ts_shape, bed_shape in ((lambda: torch.tensor([T_HR], dtype=torch.int64), lambda v: torch.tensor([[v]], dtype=torch.int64)),
                                (lambda: torch.tensor([[T_HR]], dtype=torch.int64), lambda v: torch.tensor([[v]], dtype=torch.int64)),
                                (lambda: torch.tensor([T_HR], dtype=torch.float32), lambda v: torch.tensor([[v]], dtype=torch.float32))):
        try:
            with torch.no_grad():
                (pred,) = m(args["temp_skin_values"], args["ring_met_values"], args["total_met_values"], args["hr_values"], ts_shape(),
                            bed_shape(1577836800 - 3600), bed_shape(1577836800 + 7 * 3600), f32([db]), f32([hb]), f32([tb]))
            return float(pred.reshape(-1)[0]), None
        except Exception as e:
            last = str(e).split("\n")[0][:120]
    return None, last
cases = []
for k in range(12):
    n_t = int(rng.integers(8, 31)); n_m = int(rng.integers(20, 61)); n_h = int(rng.integers(1, 4))
    temp = [round(float(v), 3) for v in np.clip(34.6 + np.cumsum(rng.normal(0, 0.03, n_t)), 30, 37)]
    met = [round(float(v), 3) for v in np.clip(1.2 + rng.normal(0, 0.15, n_m), 0.9, 1.7)]
    hr_sorted = sorted(int(v) for v in rng.normal(62, 6, 3)); hr = hr_sorted[:1] if n_h == 1 else (hr_sorted[::2] if n_h == 2 else hr_sorted)
    db, hb, tb = round(float(rng.normal(40, 8)), 2), round(float(rng.normal(60, 5)), 2), round(float(rng.normal(34.5, 0.3)), 2)
    pred, err = run(temp, met, hr, db, hb, tb)
    if pred is None or pred <= 0: print(f"case {k}: rejected ({err})"); continue
    cases.append(dict(temp=temp, met=met, hr=hr, dhrv_b=db, hr_b=hb, temp_b=tb, pred=pred)); print(f"case {k}: pred={pred:.4f}")
json.dump(dict(model="dhrv_imputation_1_1_0", means=m.means.tolist(), stds=m.stds.tolist(), cases=cases), open(os.path.join(a.out, "golden_dhrv.json"), "w"))
print("golden_dhrv.json:", len(cases), "cases")
