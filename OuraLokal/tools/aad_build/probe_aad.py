"""AP-1 probe: automatic_activity_detection_3_1_12.pt end-to-end on a synthetic scripted day.
  python3 probe_aad.py [--models DIR]"""
import argparse, os, warnings
import numpy as np, torch
from synth.day import synth_day
from user_profile import aad_user_list
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
m = torch.jit.load(os.path.join(a.models, "automatic_activity_detection_3_1_12.pt"), map_location="cpu"); m.eval()
dec = torch.jit.load(os.path.join(a.models, "steps_motion_decoder_2_0_0.pt"), map_location="cpu"); dec.eval()
print("aad", m.version())
day = synth_day(seed=42)
with torch.no_grad():
    rt, rd = dec(torch.tensor(day["code_ts"], dtype=torch.int64), torch.tensor(day["codes"], dtype=torch.float32))
stepmotion = [[float(rt[j, 0] - day["day_start_ms"]) / 60000.0] + rd[j].tolist() for j in range(rd.shape[0])]
T = lambda x: torch.tensor(x, dtype=torch.float32)
user, context = T(aad_user_list()), T([2020.0, 1.0, 1.0, 2.0])
with torch.no_grad():
    user1, *_, merged = m.pre_processor.forward(user, T(day["met"]), T(stepmotion), T(day["motion"]), T(day["temp"]), T(day["hr"]), None, True)
    bp_ts, bp_idx, prob = m.segmentation.forward(merged, False)
    feats = m.features_extractor.forward(bp_ts, context, user1, merged)
    past0 = m.history_preprocessor.forward(None, user1, context, True, True, None, None, None)
    raw = m.predictor.forward(feats.unsqueeze(0), past0.unsqueeze(0), None, None, None)[0].squeeze(0)
    fe = m.features_extractor
    workouts, segments = m.post_processor.forward(raw, feats[:, fe.ring_met_avg_idx], feats[:, fe.speed_idx], feats[:, fe.has_location_idx], None, None)
print(f"merged {tuple(merged.shape)} nan-frac={float(torch.isnan(merged).float().mean()):.3f} | breakpoints={int(bp_idx.numel())} | features {tuple(feats.shape)}")
print("scripted:", [(a, b, l) for a, b, l in day["schedule"] if l in ("walk", "run", "cycle")])
print("workouts (start_min, end_min, conf, activity_id):")
for w in workouts.numpy(): print(f"   {w[0]:6.0f} {w[1]:6.0f}  conf={w[2]:.3f}  id={int(w[3])}")
print("segments (start, end, id, conf):")
for s in segments.numpy(): print(f"   {s[0]:6.0f} {s[1]:6.0f}  id={int(s[7]) if s.shape[0] > 7 else -1:6d}  ring_met={s[2]:.2f}")
wk = workouts.numpy()
hit_cycle = any(abs(w[0] - 1020) <= 5 and int(w[3]) == 5 for w in wk)
print("\nVERDICT aad: chain runs on synthetic day;", "scripted cycling block detected as id 5" if hit_cycle else "cycling block NOT detected",
      "=> FEASIBLE (runtime); detection tuning = AP-4")
