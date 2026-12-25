"""Full AAD reference (golden_aad_synth.json) from the ORIGINAL TorchScript model on a
SYNTHETIC day (synth/day.py) — including every intermediate the golden tests need
(aadPre/aadSeg/aadFeatures/aadPost/aadChain). Also writes aad_synth_predictor_raw.json
(raw predictor output + ring_met/speeds/has_loc) for aadPost.confidence.test.ts.

  python3 dump_golden.py [--models DIR] [--out DIR] [--seed N]
"""
import argparse, json, os, warnings
import torch
from synth.day import synth_day
from user_profile import aad_user_list
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args(); os.makedirs(args.out, exist_ok=True)
NAN = float("nan")
m = torch.jit.load(os.path.join(args.models, "automatic_activity_detection_3_1_12.pt"), map_location="cpu"); m.eval()
dec = torch.jit.load(os.path.join(args.models, "steps_motion_decoder_2_0_0.pt"), map_location="cpu"); dec.eval()
day = synth_day(seed=args.seed)
DAY = "2020-01-01"

def T(x):
    if x and isinstance(x[0], list): return torch.tensor([[NAN if v is None else float(v) for v in r] for r in x], dtype=torch.float32)
    return torch.tensor([NAN if v is None else float(v) for v in x], dtype=torch.float32)

with torch.no_grad():
    rt, rd = dec(torch.tensor(day["code_ts"], dtype=torch.int64), torch.tensor(day["codes"], dtype=torch.float32))
stepmotion_rows = [[float(rt[j, 0] - day["day_start_ms"]) / 60000.0] + rd[j].tolist() for j in range(rd.shape[0])]
context = T([[2020.0, 1.0, 1.0, 2.0]]); user = T([aad_user_list()])
met, stepmotion, motion, temperature, heartrate = T(day["met"]), T(stepmotion_rows), T(day["motion"]), T(day["temp"]), T(day["hr"])
context0 = torch.squeeze(context); user_sq = torch.squeeze(user)
with torch.no_grad():
    pp = m.pre_processor.forward(user_sq, met, stepmotion, motion, temperature, heartrate, None, True)
    user1, met0, stepmotion0, motion0, temp0, hr0, loc0, merged = pp
    seg = m.segmentation.forward(merged, False)
    breakpoints_timestamps, breakpoints_idx, prob = seg
    features = m.features_extractor.forward(breakpoints_timestamps, context0, user1, merged)
    ring_met_segments = features[:, m.features_extractor.ring_met_avg_idx]
    segment_speeds = features[:, m.features_extractor.speed_idx]
    segment_has_location = features[:, m.features_extractor.has_location_idx]
    past0 = m.history_preprocessor.forward(None, user1, context0, True, True, None, None, None)
    out = m.predictor.forward(features.unsqueeze(0), past0.unsqueeze(0), None, None, None)
    raw_segments = out[0].squeeze(0)
    workouts, segments = m.post_processor.forward(raw_segments, ring_met_segments, segment_speeds, segment_has_location, None, None)

save = dict(day=DAY, generator="synth/day.py", seed=args.seed, schedule=day["schedule"],
            context=context0, user=user_sq, met=met, stepmotion=stepmotion, motion=motion, temp=temperature, hr=heartrate,
            user1=user1, merged=merged, seg_prob=prob, seg_bp_time=breakpoints_timestamps, seg_bp_idx=breakpoints_idx,
            features=features, past0=past0, raw_segments=raw_segments, workouts=workouts, segments=segments)
out_json = {k: (v.tolist() if isinstance(v, torch.Tensor) else v) for k, v in save.items()}
with open(os.path.join(args.out, "golden_aad_synth.json"), "w") as fh: json.dump(out_json, fh)
raw_json = dict(day=DAY, seed=args.seed, raw=raw_segments.tolist(), ring_met=ring_met_segments.tolist(),
                speeds=segment_speeds.tolist(), has_loc=segment_has_location.tolist())
with open(os.path.join(args.out, "aad_synth_predictor_raw.json"), "w") as fh: json.dump(raw_json, fh)
print(f"written golden_aad_synth.json + aad_synth_predictor_raw.json -> {args.out}")
for k, v in save.items():
    if isinstance(v, torch.Tensor): print(f"  {k:16s} {str(tuple(v.shape)):16s}")
print("workouts:", [[round(float(x), 3) for x in w] for w in workouts.tolist()])
