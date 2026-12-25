"""Golden reference for test/bdi.oracle.test.ts from the ORIGINAL Oura model
`sleepnet_bdi_0_4_0.pt` on a SYNTHETIC night (synth/night.py; IBI only).

  python3 dump_bdi_golden.py [--models DIR] [--out DIR] [--seed N]

Writes bdi_oracle.json, bdi_high_res.npy (1,115200,2), bdi_staging_logits.npy (1,4,1800),
bdi_apnea_logits.npy (1,1,1800) to --out.
"""
import argparse, json, math, os, warnings
import numpy as np, torch
from synth.night import synth_night
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args()
MODELL = os.path.join(args.models, "sleepnet_bdi_0_4_0.pt")
ZIEL = args.out
TAG = f"synthetic-seed-{args.seed}"

def lade_nacht():
    return synth_night(seed=args.seed)

def sauber(x):
    """NaN/Infinity -> null (Python schreibt sonst ungültiges JSON)."""
    if isinstance(x, dict):
        return {k: sauber(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return [sauber(v) for v in x]
    if isinstance(x, (float, np.floating)):
        f = float(x)
        return None if (math.isnan(f) or math.isinf(f)) else f
    if isinstance(x, np.integer):
        return int(x)
    return x

f32 = lambda x: torch.tensor(x, dtype=torch.float32)
i64 = lambda x: torch.tensor(x, dtype=torch.int64)

def main():
    os.makedirs(ZIEL, exist_ok=True)
    nacht = lade_nacht()
    m = torch.jit.load(MODELL, map_location="cpu")
    m.eval()

    bs, be, ibi = nacht["bedStartMs"], nacht["bedEndMs"], nacht["ibi"]
    bett = i64([int(bs), int(be)])
    ibi_v = f32([[b["ibiMs"], b["amp"], b["valid"]] for b in ibi])
    ibi_t = i64([int(b["tMs"]) for b in ibi])

    bett_f = torch.floor_divide(bett, 1000) * 1000
    ref = torch.floor_divide(torch.floor_divide(bett_f.min() + bett_f.max(), 2), 60000) * 60000
    rel = lambda t: torch.div((t - ref).to(torch.float32), 1000)
    bedtime_rel = rel(bett_f)
    ibi_input = torch.cat([torch.unsqueeze(rel(ibi_t), 1), ibi_v], 1)

    with torch.no_grad():
        sample = m._preprocessor.forward(bedtime_rel, ibi_input, True)
        preds = m._model_runner.forward(sample)
        post = m._postprocessor.forward(preds, sample, ref)
        voll = m(bett, ibi_v, ibi_t)
    assert torch.equal(post[0], voll[0]), "Zeitstempel weichen vom vollen forward ab"
    assert torch.equal(post[1], voll[1]), "Stadien weichen vom vollen forward ab"
    assert torch.equal(post[2], voll[2]), "Apnoe weicht vom vollen forward ab"

    timestamps, staging_outputs, apnea_outputs, output_metrics = post[0], post[1], post[2], post[3]
    tasks = list(m._postprocessor.tasks)
    staging_logits = preds[tasks.index("staging")]
    apnea_logits = preds[tasks.index("apnea")]

    mask = sample["mask"].reshape(-1).to(torch.bool)
    idx = torch.nonzero(mask).reshape(-1)
    pad_left = int(idx[0])
    event_len = int(mask.sum())
    assert int(idx[-1]) - pad_left + 1 == event_len, "Maske ist nicht zusammenhängend"

    ca = lambda t: np.ascontiguousarray(t.numpy().astype(np.float32))
    high_res = ca(sample["high_res"].unsqueeze(0))
    st = ca(staging_logits)
    ap = ca(apnea_logits)
    assert high_res.shape == (1, 115200, 2), high_res.shape
    assert st.shape == (1, 4, 1800), st.shape
    assert ap.shape == (1, 1, 1800), ap.shape

    np.save(os.path.join(ZIEL, "bdi_high_res.npy"), high_res)
    np.save(os.path.join(ZIEL, "bdi_staging_logits.npy"), st)
    np.save(os.path.join(ZIEL, "bdi_apnea_logits.npy"), ap)

    metrics = [float(x) for x in output_metrics.reshape(-1).tolist()]
    namen = list(m._postprocessor.metrics_names)
    o = dict(
        tag=TAG, modell="sleepnet_bdi_0.4.0", generator="synth/night.py", seed=args.seed,
        ref_ms=int(ref), bedtime_ms=[int(bs), int(be)],
        ibi_abs=dict(t=[int(b["tMs"]) for b in ibi],
                     v=[[float(b["ibiMs"]), float(b["amp"]), float(b["valid"])] for b in ibi]),
        pad_left=pad_left, event_len=event_len,
        final_stages=[int(x) for x in staging_outputs[:, 0].tolist()],
        final_apnea_events=[int(x) for x in apnea_outputs[:, 0].tolist()],
        final_apnea_prob=[float(x) for x in apnea_outputs[:, 1].tolist()],
        final_timestamps_ms=[int(x) for x in timestamps.tolist()],
        metrics=metrics, metrics_names=namen,
    )
    pfad = os.path.join(ZIEL, "bdi_oracle.json")
    with open(pfad, "w") as fh:
        json.dump(sauber(o), fh, allow_nan=False)
    z = {s: o["final_stages"].count(s) for s in (1, 2, 3, 4)}
    print(f"BDI: pad_left={pad_left} event_len={event_len} Stadien={z} "
          f"Apnoe-Epochen={sum(o['final_apnea_events'])}")
    print("     Metriken:", dict(zip(namen, metrics)))
    print("     ->", pfad)

if __name__ == "__main__":
    main()
