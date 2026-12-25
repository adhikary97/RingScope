"""Repliziere app.forward via Direktaufruf der Submodule; speichere alle Zwischenwerte."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import json, warnings, sys
import torch
warnings.filterwarnings("ignore")
torch.set_printoptions(precision=3, sci_mode=False, linewidth=200)

BASE = _os.path.join(_WORK, "aad")
m = torch.jit.load(_os.path.join(_MODELS, "automatic_activity_detection_3_1_12.pt"), map_location="cpu"); m.eval()

input_path = _os.environ.get("AAD_INPUTS") or _os.path.join(_os.path.dirname(__file__), "..", "..", "ring_reader", "test", "golden", "golden_aad_synth.json")
with open(input_path) as source:
    data = json.load(source)
days = data.get("days", [data])
DAY = sys.argv[1] if len(sys.argv) > 1 else days[0]["day"]
d = next(x for x in days if x["day"] == DAY)

NAN = float("nan")
def _f(v): return NAN if v is None else float(v)
def T(x):
    if x and isinstance(x[0], list):
        return torch.tensor([[_f(v) for v in r] for r in x], dtype=torch.float32)
    return torch.tensor([_f(v) for v in x], dtype=torch.float32)

context = T(d["context"]); user = T(d["user"]); met = T(d["met"]); stepmotion = T(d["stepmotion"])
motion = T(d["motion"]); temperature = T(d["temp"]); heartrate = T(d["hr"])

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
    raw_segments = out[0].squeeze(0); attn = out[1]
    workouts, segments = m.post_processor.forward(raw_segments, ring_met_segments, segment_speeds,
                                                  segment_has_location, None, None)

save = dict(day=DAY, context=context, user=user, met=met, stepmotion=stepmotion, motion=motion,
            temp=temperature, hr=heartrate, merged=merged, user1=user1,
            seg_prob=prob, seg_bp_time=breakpoints_timestamps, seg_bp_idx=breakpoints_idx,
            features=features, past0=past0, raw_segments=raw_segments, workouts=workouts, segments=segments)
_os.makedirs(BASE, exist_ok=True); torch.save(save, BASE + "/ref.pt")

print("DAY", DAY)
for k, v in save.items():
    if isinstance(v, torch.Tensor):
        print(f"  {k:14s} {str(tuple(v.shape)):14s} {str(v.dtype):12s} "
              f"min={float(v.min()):.3f} max={float(v.max()):.3f}" if v.numel() else f"  {k}: EMPTY {tuple(v.shape)}")
print("\nbreakpoints_idx:", breakpoints_idx.tolist() if breakpoints_idx.numel() < 120 else f"{breakpoints_idx.numel()} bps")
print("prob peaks>0.2:", int((prob > 0.2).sum()), "/", prob.numel())
print("raw_segments cols:", raw_segments.shape)
print("workouts:\n", workouts)
print("segments[:8]:\n", segments[:8])
