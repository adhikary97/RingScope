"""AP-1 feasibility probe: does the ORIGINAL sleepnet_moonstone_1_2_0.pt accept a
purely synthetic night and stage it plausibly?

  python3 probe_sleepnet.py [--models DIR]"""
import argparse, os, warnings
from collections import Counter
import numpy as np, torch
from synth.night import synth_night, DEEP, LIGHT, REM, WAKE
from user_profile import sleepnet_scalars
warnings.filterwarnings("ignore")

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
m = torch.jit.load(os.path.join(a.models, "sleepnet_moonstone_1_2_0.pt"), map_location="cpu"); m.eval()
print("model", m.version(), "| high_res cols", m._preprocessor.column_names["high_res"])
f32 = lambda x: torch.tensor(x, dtype=torch.float32); i64 = lambda x: torch.tensor(x, dtype=torch.int64)
NAMES = {DEEP: "deep", LIGHT: "light", REM: "rem", WAKE: "wake"}

def run(night, label):
    bs, be = night["bedStartMs"], night["bedEndMs"]
    bett = i64([bs, be])
    ibi_v = f32([[b["ibiMs"], b["amp"], b["valid"]] for b in night["ibi"]]); ibi_t = i64([b["tMs"] for b in night["ibi"]])
    acm_v = f32([[s["motion"]] for s in night["acm"]]); acm_t = i64([s["tMs"] for s in night["acm"]])
    tmp_v = f32([[s["tempC"]] for s in night["temp"]]); tmp_t = i64([s["tMs"] for s in night["temp"]])
    skal = f32(sleepnet_scalars())
    ref = torch.floor_divide(torch.floor_divide(bett.min() + bett.max(), 2), 60000) * 60000
    rel = lambda t: torch.div((t - ref).to(torch.float32), 1000)
    with torch.no_grad():
        sample = m._preprocessor.forward(rel(bett), torch.cat([rel(ibi_t).unsqueeze(1), ibi_v], 1),
                                         torch.cat([rel(acm_t).unsqueeze(1), acm_v], 1),
                                         torch.cat([rel(tmp_t).unsqueeze(1), tmp_v], 1),
                                         torch.empty([0, 2], dtype=torch.float32), skal, True)
        preds = m._model_runner.forward(sample)
        post = m._postprocessor.forward(preds, sample, ref)
        full = m(bett, ibi_v, ibi_t, acm_v, acm_t, tmp_v, tmp_t, torch.zeros((0, 1)), i64([]), skal)
    assert torch.equal(post[1], full[1]), "staged path != full forward"
    stages = full[1][:, 0].tolist(); ts = full[0].tolist()
    mask = sample["mask"].reshape(-1).to(torch.bool); idx = torch.nonzero(mask).reshape(-1)
    contiguous = int(idx[-1]) - int(idx[0]) + 1 == int(mask.sum())
    c = Counter(int(s) for s in stages); n = len(stages)
    frac = {NAMES[k]: c.get(k, 0) / n for k in (DEEP, LIGHT, REM, WAKE)}

    macro = night["macro"]; k = min(len(macro), n)
    agree = sum(1 for i in range(k) if macro[i] == stages[i]) / k
    print(f"{label:28s} n_ibi={len(night['ibi']):6d} epochs={n:4d} pad_left={int(idx[0]):4d} contiguous={contiguous} "
          f"deep={frac['deep']:.2f} light={frac['light']:.2f} rem={frac['rem']:.2f} wake={frac['wake']:.2f} "
          f"| macro-agreement={agree:.2f} | span={(ts[-1]-ts[0])/3.6e6:.2f} h")
    plaus = (0.05 <= frac["deep"] <= 0.35 and 0.08 <= frac["rem"] <= 0.40 and frac["wake"] <= 0.30
             and all(s in (1, 2, 3, 4) for s in stages) and contiguous)
    return plaus

results = [
    run(synth_night(seed=42), "synthetic 8.0 h seed=42"),
    run(synth_night(seed=7, duration_h=5.5, rhr_bpm=54.0), "synthetic 5.5 h seed=7"),
    run(synth_night(seed=3, duration_h=9.5, rhr_bpm=66.0, rmssd_ms=30.0), "synthetic 9.5 h seed=3"),
]
print("\nVERDICT sleepnet:", "all nights validator-accepted, staged, plausible proportions =>",
      "FEASIBLE" if all(results) else "NEEDS WORK")
