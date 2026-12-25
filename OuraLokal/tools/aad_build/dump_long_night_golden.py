"""Golden reference for a LONG synthetic night (11.9 h in bed) from the ORIGINAL models
sleepnet_moonstone_1_2_0.pt and sleepnet_bdi_0_4_0.pt.

WHY: with short nights the distance to the reference timestamp stays below 2^24 ms and a
port error stays invisible: the model converts the millisecond difference to float32 FIRST
(`torch.div((t - ref).to(torch.float32), 1000)`). Only beyond ~9.3 h in bed does a
double-precision `relS` diverge (high_res max|Δ| ~1.5e-1 before the fix).

  python3 dump_long_night_golden.py [--models DIR] [--out DIR] [--seed N] [--hours H]

Writes longnight_input.json, longnight_sleepnet_{high_res,low_res,staging_logits}.npy,
longnight_sleepnet_meta.json, longnight_bdi_high_res.npy, longnight_bdi_meta.json.
"""
import argparse, json, math, os, warnings
import numpy as np, torch
from synth.night import synth_night
from user_profile import sleepnet_scalars
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--hours", type=float, default=11.9)
args = ap.parse_args()
PRAEFIX = "longnight"
SKALARE = sleepnet_scalars()
f32 = lambda x: torch.tensor(x, dtype=torch.float32); i64 = lambda x: torch.tensor(x, dtype=torch.int64)
ca = lambda t: np.ascontiguousarray(t.numpy().astype(np.float32))

def sauber(x):
    if isinstance(x, dict): return {k: sauber(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [sauber(v) for v in x]
    if isinstance(x, (float, np.floating)):
        f = float(x); return None if (math.isnan(f) or math.isinf(f)) else f
    if isinstance(x, np.integer): return int(x)
    return x

def main():
    os.makedirs(args.out, exist_ok=True)
    n = synth_night(seed=args.seed, duration_h=args.hours)
    bs, be = n["bedStartMs"], n["bedEndMs"]
    print(f"synthetic long night: {(be - bs) / 3600_000:.2f} h, {len(n['ibi'])} IBI, {len(n['acm'])} ACM, {len(n['temp'])} temp")
    bett = i64([bs, be])
    ibi_v = f32([[b["ibiMs"], b["amp"], b["valid"]] for b in n["ibi"]]); ibi_t = i64([b["tMs"] for b in n["ibi"]])
    acm_v = f32([[s["motion"]] for s in n["acm"]]); acm_t = i64([s["tMs"] for s in n["acm"]])
    tmp_v = f32([[s["tempC"]] for s in n["temp"]]); tmp_t = i64([s["tMs"] for s in n["temp"]])
    eingabe = dict(tag=f"synthetic-seed-{args.seed}", generator="synth/night.py", hours=args.hours, bedtime_ms=[bs, be],
                   ibi_abs=dict(t=[b["tMs"] for b in n["ibi"]], v=[[b["ibiMs"], b["amp"], 1.0] for b in n["ibi"]]),
                   acm_abs=dict(t=[s["tMs"] for s in n["acm"]], v=[s["motion"] for s in n["acm"]]),
                   temp_abs=dict(t=[s["tMs"] for s in n["temp"]], v=[s["tempC"] for s in n["temp"]]))
    with open(os.path.join(args.out, f"{PRAEFIX}_input.json"), "w") as fh: json.dump(sauber(eingabe), fh, allow_nan=False)

    m = torch.jit.load(os.path.join(args.models, "sleepnet_moonstone_1_2_0.pt"), map_location="cpu"); m.eval()
    ref = torch.floor_divide(torch.floor_divide(bett.min() + bett.max(), 2), 60000) * 60000
    rel = lambda t: torch.div((t - ref).to(torch.float32), 1000)
    with torch.no_grad():
        sample = m._preprocessor.forward(rel(bett), torch.cat([rel(ibi_t).unsqueeze(1), ibi_v], 1), torch.cat([rel(acm_t).unsqueeze(1), acm_v], 1),
                                         torch.cat([rel(tmp_t).unsqueeze(1), tmp_v], 1), torch.empty([0, 2], dtype=torch.float32), f32(SKALARE), True)
        preds = m._model_runner.forward(sample); post = m._postprocessor.forward(preds, sample, ref)
        voll = m(bett, ibi_v, ibi_t, acm_v, acm_t, tmp_v, tmp_t, torch.zeros((0, 1), dtype=torch.float32), i64([]), f32(SKALARE))
    assert torch.equal(post[0], voll[0]) and torch.equal(post[1], voll[1])
    mask = sample["mask"].reshape(-1).to(torch.bool); idx = torch.nonzero(mask).reshape(-1)
    pad_left, event_len = int(idx[0]), int(mask.sum()); assert int(idx[-1]) - pad_left + 1 == event_len
    hr = ca(sample["high_res"].unsqueeze(0)); lr = ca(sample["low_res"].unsqueeze(0)); lg = ca(preds[m._postprocessor.tasks.index("staging")])
    assert hr.shape == (1, 115200, 3) and lr.shape == (1, 1800, 1) and lg.shape == (1, 4, 1800)
    np.save(os.path.join(args.out, f"{PRAEFIX}_sleepnet_high_res.npy"), hr); np.save(os.path.join(args.out, f"{PRAEFIX}_sleepnet_low_res.npy"), lr)
    np.save(os.path.join(args.out, f"{PRAEFIX}_sleepnet_staging_logits.npy"), lg)
    sn_meta = dict(modell="sleepnet_moonstone_1.2.0", tag=eingabe["tag"], scalars=SKALARE, ref_ms=int(ref), bedtime_ms=[bs, be],
                   pad_left=pad_left, event_len=event_len, final_stages=[int(x) for x in post[1][:, 0].tolist()],
                   final_timestamps_ms=[int(x) for x in post[0].tolist()])
    with open(os.path.join(args.out, f"{PRAEFIX}_sleepnet_meta.json"), "w") as fh: json.dump(sauber(sn_meta), fh, allow_nan=False)
    z = {s: sn_meta["final_stages"].count(s) for s in (1, 2, 3, 4)}
    print(f"SleepNet: pad_left={pad_left} event_len={event_len} stages={z}")

    b = torch.jit.load(os.path.join(args.models, "sleepnet_bdi_0_4_0.pt"), map_location="cpu"); b.eval()
    bett_f = torch.floor_divide(bett, 1000) * 1000
    refb = torch.floor_divide(torch.floor_divide(bett_f.min() + bett_f.max(), 2), 60000) * 60000
    relb = lambda t: torch.div((t - refb).to(torch.float32), 1000)
    with torch.no_grad():
        sb = b._preprocessor.forward(relb(bett_f), torch.cat([relb(ibi_t).unsqueeze(1), ibi_v], 1), True)
        pb = b._model_runner.forward(sb); postb = b._postprocessor.forward(pb, sb, refb); vollb = b(bett, ibi_v, ibi_t)
    assert torch.equal(postb[1], vollb[1])
    maskb = sb["mask"].reshape(-1).to(torch.bool); idxb = torch.nonzero(maskb).reshape(-1)
    hrb = ca(sb["high_res"].unsqueeze(0)); assert hrb.shape == (1, 115200, 2)
    np.save(os.path.join(args.out, f"{PRAEFIX}_bdi_high_res.npy"), hrb)
    bdi_meta = dict(modell="sleepnet_bdi_0.4.0", tag=eingabe["tag"], ref_ms=int(refb), bedtime_ms=[bs, be], pad_left=int(idxb[0]), event_len=int(maskb.sum()))
    with open(os.path.join(args.out, f"{PRAEFIX}_bdi_meta.json"), "w") as fh: json.dump(sauber(bdi_meta), fh, allow_nan=False)
    print(f"BDI: pad_left={bdi_meta['pad_left']} event_len={bdi_meta['event_len']}  -> {args.out}")

if __name__ == "__main__":
    main()
