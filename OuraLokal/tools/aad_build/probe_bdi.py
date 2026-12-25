"""AP-1 probe: sleepnet_bdi_0_4_0.pt on purely synthetic nights (IBI-only contract).
  python3 probe_bdi.py [--models DIR]"""
import argparse, os, warnings
from collections import Counter
import numpy as np, torch
from synth.night import synth_night, DEEP, LIGHT, REM, WAKE
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
m = torch.jit.load(os.path.join(a.models, "sleepnet_bdi_0_4_0.pt"), map_location="cpu"); m.eval()
print("model", m.version(), "| tasks", list(m._postprocessor.tasks), "| metrics", list(m._postprocessor.metrics_names))
f32 = lambda x: torch.tensor(x, dtype=torch.float32); i64 = lambda x: torch.tensor(x, dtype=torch.int64)
def run(night, label):
    bs, be = night["bedStartMs"], night["bedEndMs"]
    bett = i64([bs, be]); ibi_v = f32([[b["ibiMs"], b["amp"], b["valid"]] for b in night["ibi"]]); ibi_t = i64([b["tMs"] for b in night["ibi"]])
    bett_f = torch.floor_divide(bett, 1000) * 1000
    ref = torch.floor_divide(torch.floor_divide(bett_f.min() + bett_f.max(), 2), 60000) * 60000
    rel = lambda t: torch.div((t - ref).to(torch.float32), 1000)
    with torch.no_grad():
        sample = m._preprocessor.forward(rel(bett_f), torch.cat([rel(ibi_t).unsqueeze(1), ibi_v], 1), True)
        preds = m._model_runner.forward(sample); post = m._postprocessor.forward(preds, sample, ref)
        full = m(bett, ibi_v, ibi_t)
    assert all(torch.equal(post[i], full[i]) for i in range(3)), "staged != full"
    stages = full[1][:, 0].tolist(); apnea = full[2][:, 0].tolist(); prob = full[2][:, 1].tolist()
    metrics = dict(zip(list(m._postprocessor.metrics_names), [round(float(x), 3) for x in full[3].reshape(-1).tolist()]))
    mask = sample["mask"].reshape(-1).to(torch.bool); idx = torch.nonzero(mask).reshape(-1)
    contiguous = int(idx[-1]) - int(idx[0]) + 1 == int(mask.sum())
    n = len(stages); c = Counter(int(s) for s in stages)
    fr = {k: c.get(v, 0) / n for k, v in (("deep", DEEP), ("light", LIGHT), ("rem", REM), ("wake", WAKE))}
    print(f"{label:26s} epochs={n:4d} contiguous={contiguous} deep={fr['deep']:.2f} light={fr['light']:.2f} rem={fr['rem']:.2f} wake={fr['wake']:.2f} "
          f"apnea_epochs={int(sum(apnea))} apnea_prob_mean={float(np.mean(prob)):.3f} metrics={metrics}")
    fin = all(np.isfinite(list(metrics.values())))

    return contiguous and fin and 0.05 <= fr["deep"] <= 0.40 and 0.08 <= fr["rem"] <= 0.40 and fr["wake"] <= 0.35 and sum(apnea) / n < 0.15
res = [run(synth_night(seed=42), "synthetic 8.0 h seed=42"),
       run(synth_night(seed=7, duration_h=5.5, rhr_bpm=54.0), "synthetic 5.5 h seed=7"),
       run(synth_night(seed=3, duration_h=9.5, rhr_bpm=66.0, rmssd_ms=40.0), "synthetic 9.5 h seed=3")]
print("\nVERDICT bdi:", "FEASIBLE" if all(res) else "NEEDS WORK")
