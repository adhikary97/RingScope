"""Golden reference for test/sleepnet.oracle.test.ts from the ORIGINAL Oura model
`sleepnet_moonstone_1_2_0.pt` (TorchScript) on SYNTHETIC nights (synth/night.py).

For each configuration ("zero" = motion forced to 0, "motion" = generated motion
seconds) four files are written to --out:

    oracle_<cfg>.json                 inputs + structure + final stages
    oracle_<cfg>_high_res.npy         (1, 115200, 3)  NN input
    oracle_<cfg>_low_res.npy          (1,   1800, 1)  NN input
    oracle_<cfg>_staging_logits.npy   (1,      4, 1800) NN output (raw logits)

  python3 dump_sleepnet_golden.py [--models DIR] [--out DIR] [--seed N]

The model is not called as a whole but stage-wise (_preprocessor -> _model_runner ->
_postprocessor) so the intermediates are available; the full forward() is asserted
to be bit-identical.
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
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args()
MODELL = os.path.join(args.models, "sleepnet_moonstone_1_2_0.pt")
ZIEL = args.out
TAG = f"synthetic-seed-{args.seed}"
SKALARE = sleepnet_scalars()

def lade_nacht():
    return synth_night(seed=args.seed)

def sauber(x):
    if isinstance(x, dict): return {k: sauber(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [sauber(v) for v in x]
    if isinstance(x, float): return None if (math.isnan(x) or math.isinf(x)) else x
    if isinstance(x, (np.floating,)):
        f = float(x); return None if (math.isnan(f) or math.isinf(f)) else f
    if isinstance(x, (np.integer,)): return int(x)
    return x

f32 = lambda x: torch.tensor(x, dtype=torch.float32)
i64 = lambda x: torch.tensor(x, dtype=torch.int64)

def lauf(m, nacht, cfg):
    bs, be = nacht["bedStartMs"], nacht["bedEndMs"]
    ibi = nacht["ibi"]

    if cfg == "zero":
        acm = [{"tMs": int(s["tMs"]), "motion": 0.0} for s in nacht["acm"]]
    elif cfg == "motion":
        acm = [{"tMs": int(s["tMs"]), "motion": float(s["motion"])} for s in nacht["acm"]]
    else:
        raise SystemExit(f"unbekannte Konfiguration {cfg}")
    temp = nacht["temp"]

    bett = i64([int(bs), int(be)])
    ibi_v = f32([[b["ibiMs"], b["amp"], b["valid"]] for b in ibi])
    ibi_t = i64([int(b["tMs"]) for b in ibi])
    acm_v = f32([[s["motion"]] for s in acm])
    acm_t = i64([int(s["tMs"]) for s in acm])
    tmp_v = f32([[s["tempC"]] for s in temp])
    tmp_t = i64([int(s["tMs"]) for s in temp])
    skal = f32(SKALARE)

    ref = torch.floor_divide(torch.floor_divide(bett.min() + bett.max(), 2), 60000) * 60000
    rel = lambda t: torch.div((t - ref).to(torch.float32), 1000)
    bedtime_rel = rel(bett)
    ibi_input = torch.cat([torch.unsqueeze(rel(ibi_t), 1), ibi_v], 1)
    acm_input = torch.cat([torch.unsqueeze(rel(acm_t), 1), acm_v], 1)
    tmp_input = torch.cat([torch.unsqueeze(rel(tmp_t), 1), tmp_v], 1)
    spo2_input = torch.empty([0, 2], dtype=torch.float32)

    with torch.no_grad():
        sample = m._preprocessor.forward(bedtime_rel, ibi_input, acm_input, tmp_input,
                                         spo2_input, skal, True)
        preds = m._model_runner.forward(sample)
        post = m._postprocessor.forward(preds, sample, ref)

        voll = m(bett, ibi_v, ibi_t, acm_v, acm_t, tmp_v, tmp_t,
                 torch.zeros((0, 1), dtype=torch.float32), i64([]), skal)
    assert torch.equal(post[0], voll[0]), "Zeitstempel weichen vom vollen forward ab"
    assert torch.equal(post[1], voll[1]), "Stadien weichen vom vollen forward ab"

    timestamps, staging_outputs = post[0], post[1]
    staging_logits = preds[m._postprocessor.tasks.index("staging")]
    mask = sample["mask"].reshape(-1).to(torch.bool)
    idx = torch.nonzero(mask).reshape(-1)
    pad_left = int(idx[0])
    event_len = int(mask.sum())
    assert int(idx[-1]) - pad_left + 1 == event_len, "Maske ist nicht zusammenhängend"

    ca = lambda t: np.ascontiguousarray(t.numpy().astype(np.float32))
    high_res = ca(sample["high_res"].unsqueeze(0))
    low_res = ca(sample["low_res"].unsqueeze(0))
    logits = ca(staging_logits)
    assert high_res.shape == (1, 115200, 3), high_res.shape
    assert low_res.shape == (1, 1800, 1), low_res.shape
    assert logits.shape == (1, 4, 1800), logits.shape

    np.save(os.path.join(ZIEL, f"oracle_{cfg}_high_res.npy"), high_res)
    np.save(os.path.join(ZIEL, f"oracle_{cfg}_low_res.npy"), low_res)
    np.save(os.path.join(ZIEL, f"oracle_{cfg}_staging_logits.npy"), logits)

    o = dict(
        cfg=cfg, tag=TAG, modell="sleepnet_moonstone_1.2.0", scalars=SKALARE, generator="synth/night.py", seed=args.seed,
        ref_ms=int(ref), bedtime_ms=[int(bs), int(be)],
        ibi_abs=dict(t=[int(b["tMs"]) for b in ibi],
                     v=[[float(b["ibiMs"]), float(b["amp"]), float(b["valid"])] for b in ibi]),
        acm_abs=dict(t=[int(s["tMs"]) for s in acm], v=[float(s["motion"]) for s in acm]),
        temp_abs=dict(t=[int(s["tMs"]) for s in temp], v=[float(s["tempC"]) for s in temp]),
        pad_left=pad_left, event_len=event_len,
        final_stages=[int(x) for x in staging_outputs[:, 0].tolist()],
        final_timestamps_ms=[int(x) for x in timestamps.tolist()],
    )
    pfad = os.path.join(ZIEL, f"oracle_{cfg}.json")
    with open(pfad, "w") as fh:
        json.dump(sauber(o), fh, allow_nan=False)
    z = {s: o["final_stages"].count(s) for s in (1, 2, 3, 4)}
    print(f"{cfg}: pad_left={pad_left} event_len={event_len} Stadien={z}  -> {pfad}")

def main():
    os.makedirs(ZIEL, exist_ok=True)
    nacht = lade_nacht()
    m = torch.jit.load(MODELL, map_location="cpu")
    m.eval()
    print("low_res-Spalten:", m._preprocessor.column_names.get("low_res"))
    print("high_res-Spalten:", m._preprocessor.column_names.get("high_res"))
    for cfg in ("zero", "motion"):
        lauf(m, nacht, cfg)

if __name__ == "__main__":
    main()
