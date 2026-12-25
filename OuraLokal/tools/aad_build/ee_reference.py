"""EE reference run -> golden for the TS port (src/ee.ts), on a SYNTHETIC day (synth/day.py).
IMPORTANT: demographic.height is in METRES (BatchNorm training mean 1.699 m), not cm.
Captures source_tensor, extracted features, net output and the 6-tuple for BOTH paths
(no_hr = sparse HR; hr = dense HR).
  python3 ee_reference.py [--models DIR] [--out DIR] [--seed N]
"""
import argparse, os, torch, warnings, json, numpy as np
from user_profile import ee_reference_tensor
warnings.filterwarnings("ignore")
from synth.day import synth_day
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args(); os.makedirs(args.out, exist_ok=True)
M = torch.jit.load(os.path.join(args.models, "energy_expenditure_1_0_0.pt"), map_location="cpu"); M.eval()
dec = torch.jit.load(os.path.join(args.models, "steps_motion_decoder_2_0_0.pt"), map_location="cpu"); dec.eval()

day = synth_day(seed=args.seed)
with torch.no_grad():
    rt, rd = dec(torch.tensor(day["code_ts"], dtype=torch.int64), torch.tensor(day["codes"], dtype=torch.float32))
d = dict(motion=day["motion"], hr=day["hr"], met=day["met"], temp=day["temp"],
         stepmotion=[[float(rt[j, 0] - day["day_start_ms"]) / 60000.0] + rd[j].tolist() for j in range(rd.shape[0])])
W0, W1 = 1020.0, 1065.0
EP = day["day_start_ms"]
sw = lambda rows: [r for r in rows if W0 <= r[0] <= W1]
tsms = lambda rows: [[int(EP + r[0] * 60000)] for r in rows]

mo = sw(d["motion"]); sm = sw(d["stepmotion"]); hr = sw(d["hr"]); me = sw(d["met"]); tp = sw(d["temp"])
TRENDS_DEFAULT = [36.44123458862305, 1.2311444282531738, 55.125, 3.625, 36.567501068115234, 0.30000001192092896, 12478.0, 3707.0, 31417.5, 5407.5, 637.5, 675.0, 33.22957229614258, 69.70249938964844, 30.779300689697266]

demographic = ee_reference_tensor()
workout_activity = torch.tensor([5.0, 5.8, 7.5, 10.0], dtype=torch.float32)
wt = torch.tensor([int(EP + W0*60000), int(EP + W1*60000)], dtype=torch.int64)
motion = torch.tensor([r[1:9] for r in mo], dtype=torch.float32); mts = torch.tensor(tsms(mo), dtype=torch.int64)
step = torch.tensor([r[1:12] for r in sm], dtype=torch.float32); sts = torch.tensor(tsms(sm), dtype=torch.int64)
temp = torch.tensor([[r[1]] for r in tp], dtype=torch.float32); tts = torch.tensor(tsms(tp), dtype=torch.int64)
rm = torch.tensor([[r[1]] for r in me], dtype=torch.float32); rts = torch.tensor(tsms(me), dtype=torch.int64)
trends_nan = torch.full((15,), float("nan"), dtype=torch.float32)
loc = torch.zeros((0,5), dtype=torch.float32); lts = torch.zeros((0,1), dtype=torch.int64)
one_hot = (demographic[0] + torch.tensor([1.,-1.])) / torch.tensor([2.,-2.])

def schofield(age, weight, gender):
    br=[1.5,6.5,14.,24.,45.,500.]
    mult=[[58.317,20.315,13.384,14.818,8.126,9.082],[59.512,22.706,17.686,15.057,11.472,11.711]]
    bias=[[-31.1,485.9,692.6,486.6,845.6,658.5],[-30.4,504.3,658.2,692.2,873.1,587.7]]
    up=next(i for i,b in enumerate(br) if b>age); lo=up-1
    lb=mult[gender][lo]*weight+bias[gender][lo]
    if up==lo: return lb
    ub=mult[gender][up]*weight+bias[gender][up]
    return lb+(ub-lb)*((age-br[lo])/(br[up]-br[lo]))
from user_profile import USER_PROFILE
_AGE = float(USER_PROFILE["age"]); _KG = float(USER_PROFILE["weight_kg"])
bmr_day = schofield(_AGE,_KG,1)*float(one_hot[0]) + schofield(_AGE,_KG,0)*float(one_hot[1])
bmr_pm = torch.tensor((bmr_day/24.)/60., dtype=torch.float32)

dense = [[float(t),135.] for t in np.arange(W0, W1, 0.1)]

def golden_for(hr_rows, tag):
    hr_t = torch.tensor([[r[1],0.] for r in hr_rows], dtype=torch.float32); hts = torch.tensor(tsms(hr_rows), dtype=torch.int64)
    with_hr = M.has_enough_hr(wt, hr_t)
    with torch.no_grad():
        source = M.flatten_features(demographic, one_hot, bmr_pm, wt, workout_activity, motion, step, hr_t, temp,
                                    torch.tensor(TRENDS_DEFAULT), with_hr)
        ext = M.preprocess(demographic, one_hot, bmr_pm, wt, workout_activity, motion, step, hr_t, temp, trends_nan, with_hr)
        net = (M.energy_expenditure_model_hr if bool(with_hr) else M.energy_expenditure_model_no_hr).forward(ext)
        out = M.forward(demographic, torch.tensor([5.,-1.]), wt, rm, rts, motion, mts, step, sts, hr_t, hts, temp, tts, trends_nan, loc, lts)
    fwd = {k: float(t.detach().numpy().reshape(-1)[0]) for k,t in zip(
        ["predicted_kcal","met_from_ee","intensity_level","kcal_at_intensity","mode"], out[:5])}
    print(f"[{tag}] with_hr={bool(with_hr)} net={float(net):.4f} kcal/min → kcal={fwd['predicted_kcal']:.2f} met={fwd['met_from_ee']:.3f}")
    return {"tag": tag, "with_hr": bool(with_hr),
            "source_tensor": source.detach().numpy().reshape(-1).tolist(),
            "extracted": ext.detach().numpy().reshape(-1).tolist(),
            "net_out": float(net), "forward": fwd}

golden = {
    "window_minutes": W1-W0, "demographic": demographic.tolist(), "workout_activity": workout_activity.tolist(),
    "bmr_per_minute": float(bmr_pm), "trends_default": TRENDS_DEFAULT,
    "motion": [r[1:9] for r in mo], "step_motion": [r[1:12] for r in sm],
    "hr_bpm_sparse": [r[1] for r in hr], "hr_bpm_dense": [r[1] for r in dense],
    "temperature": [r[1] for r in tp], "ring_met": [r[1] for r in me],
    "cases": [golden_for(hr, "no_hr"), golden_for(dense, "hr")],
}
json.dump(golden, open(os.path.join(args.out, "golden_ee.json"), "w"))
print("saved:", os.path.join(args.out, "golden_ee.json"), " (source", len(golden["cases"][0]["source_tensor"]),
      "no_hr /", len(golden["cases"][1]["source_tensor"]), "hr)")
