"""AP-1 feasibility probe: does the ORIGINAL cva_2_1_0.pt accept a purely synthetic
PPG burst and produce plausible, quality-gated outputs?

  python3 probe_cva.py [--models DIR]

Explicit paths only — no searching of home folders."""
import argparse, os, warnings
import numpy as np, torch
from synth.ppg import synth_ppg, white_noise_ppg
from user_profile import cva_oracle_demographics, USER_PROFILE
warnings.filterwarnings("ignore")

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
m = torch.jit.load(os.path.join(a.models, "cva_2_1_0.pt"), map_location="cpu"); m.eval()
print("model", m.version())

def run(ppg, demo, label):
    x = torch.tensor([ppg], dtype=torch.float32)
    d = torch.tensor([demo], dtype=torch.float32)
    with torch.no_grad():
        pulses, feat = m.cva_pp.forward(x.clone())
        emb = m.get_embeddings(x.clone())
        cva, q, dq, pwv, seg = m(x.clone(), d.clone())
    f = feat[0].tolist(); s = seg[0].tolist()
    print(f"{label:34s} accepted={int(f[2])} snr={f[3]:6.2f} dB hr={f[4]:5.1f} maxmin={f[1]:8.1f} "
          f"| cva={float(cva[0]):5.1f} pwv={float(pwv[0]):4.2f} sbp/dbp={s[9]:5.1f}/{s[10]:5.1f} "
          f"q={int(q[0])} dq={int(dq[0])} predq={int(s[8])} emb|.|={float(emb.norm()):.2f}")
    return dict(accepted=int(f[2]), hr=f[4], snr=f[3], cva=float(cva[0]), pwv=float(pwv[0]), q=int(q[0]), dq=int(dq[0]))

demo_m = cva_oracle_demographics()
demo_f = list(demo_m); demo_f[0] = 0.0
res = []
for seed in (1, 2, 3):
    for pol in (+1, -1):
        ppg, meta = synth_ppg(seed=seed, polarity=pol)
        r = run(ppg, demo_m, f"synth seed={seed} pol={pol:+d} hr={meta['hr_bpm']}"); r["hr_true"] = meta["hr_bpm"]; res.append(r)
for hr in (52.0, 78.0):
    ppg, meta = synth_ppg(seed=11, hr_bpm=hr)
    r = run(ppg, demo_m, f"synth hr={hr}"); r["hr_true"] = hr; res.append(r)
for dc in (3.0e5, 7.0e5):
    ppg, meta = synth_ppg(seed=5, dc=dc)
    r = run(ppg, demo_m, f"synth dc={dc:.0e}"); r["hr_true"] = meta["hr_bpm"]; res.append(r)
ppg, meta = synth_ppg(seed=1)
run(ppg, demo_f, "synth seed=1 FEMALE profile")
noise = run(white_noise_ppg(seed=9), demo_m, "white-noise (should be rejected)")

ok_accept = all(r["accepted"] == 1 for r in res)
ok_hr = all(abs(r["hr"] - r["hr_true"]) <= 3.0 for r in res)
ok_noise = noise["accepted"] == 0
print("\nVERDICT cva:",
      f"all synthetic accepted={ok_accept}, hr within ±3 bpm={ok_hr}, noise rejected={ok_noise}",
      "=> FEASIBLE" if (ok_accept and ok_hr and ok_noise) else "=> NEEDS WORK")
