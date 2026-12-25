"""AP-1 probe: halite_1_2_0.pt (PulseNet) on purely synthetic PPG.
  python3 probe_halite.py [--models DIR]"""
import argparse, os, warnings
import numpy as np, torch
from synth.ppg import synth_ppg, white_noise_ppg
from user_profile import USER_PROFILE
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
m = torch.jit.load(os.path.join(a.models, "halite_1_2_0.pt"), map_location="cpu"); m.eval()
print("model", m.version(), "aggregate:", m.aggregate_method, "thresholds:", tuple(float(t) for t in m.thresholds))
NAN = -999.0
def user_info(sex):
    p = USER_PROFILE
    return torch.tensor([[sex, float(p["age"]), p["height_m"], p["weight_kg"], NAN, NAN, NAN, NAN]], dtype=torch.float32)
baselines = torch.full((1, 4), NAN, dtype=torch.float32)
def run(ppg, sex, label):
    x = torch.tensor([ppg], dtype=torch.float32)
    with torch.no_grad():
        filt = m.pulsenet_model.filter_data(x.clone())
        emb = m.pulsenet_model.forward(x.clone(), m.aggregate_method)
        (out,) = m(x.clone(), user_info(sex), baselines.clone())
    cal, risk, ppg_score, raw = [float(v) for v in out[0]]
    fin = bool(np.isfinite([cal, risk, ppg_score, raw]).all()) and bool(torch.isfinite(emb).all())
    print(f"{label:32s} ppg_score={ppg_score:8.5f} raw={raw:8.5f} calibrated={cal:8.5f} risk={risk:.2f} "
          f"emb|.|={float(emb.norm()):7.2f} filt_sd={float(filt.std()):8.2f} finite={fin}")
    return dict(cal=cal, risk=risk, ppg=ppg_score, finite=fin)
res = []
for seed in (1, 2, 3):
    for pol in (+1, -1):
        ppg, meta = synth_ppg(seed=seed, polarity=pol); res.append(run(ppg, 1.0, f"synth seed={seed} pol={pol:+d}"))
for hr in (52.0, 78.0):
    ppg, _ = synth_ppg(seed=11, hr_bpm=hr); res.append(run(ppg, 1.0, f"synth hr={hr}"))
ppg, _ = synth_ppg(seed=1); run(ppg, 0.0, "synth seed=1 FEMALE")
noise = run(white_noise_ppg(seed=9), 1.0, "white-noise")
ok = all(r["finite"] and 0.0 <= r["cal"] <= 1.0 and 0.0 <= r["risk"] <= 2.0 for r in res)
spread = max(r["cal"] for r in res) - min(r["cal"] for r in res)
print("\nVERDICT halite:", f"all finite & in-range={ok}, calibrated spread over seeds={spread:.4f}, noise finite={noise['finite']}",
      "=> FEASIBLE" if ok else "=> NEEDS WORK")
