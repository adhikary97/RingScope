"""Golden dump of the ORIGINAL Oura CVA model (cva_2_1_0.pt) on a SYNTHETIC 50 Hz PPG
burst (synth/ppg.py, fixed seed) for test/cva.oracle.test.ts.

  python3 dump_cva_oracle_golden.py [--models DIR] [--out DIR] [--seed N]

Outputs (in --out, default ring_reader/test/golden):
  synth_ppg.npy          1500  raw PPG (input, float64)   -- shared with the Halite golden
  cva_pulses.npy         1499  cva_pp.forward -> normalized_pulses
  cva_emb_ref.npy         128  MainAlgo.get_embeddings (Transformer)
  cva_ground_truth.json        daily_cva/daily_pwv/seg_metrics/features/demographics + generator params
Demographics = user_profile.cva_oracle_demographics() ([gender, height_m, age, ring_size, weight_kg]).
"""
import argparse, json, os, warnings
import numpy as np, torch
from synth.ppg import synth_ppg
from user_profile import cva_oracle_demographics
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args()
SEGMENT_LEN = 1500

def rein(x):
    if isinstance(x, dict): return {k: rein(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [rein(v) for v in x]
    if isinstance(x, (np.floating, np.integer)): x = x.item()
    if isinstance(x, float): return None if (x != x or x in (float("inf"), float("-inf"))) else x
    return x

def main():
    os.makedirs(args.out, exist_ok=True)
    samples, meta = synth_ppg(seed=args.seed)
    assert len(samples) == SEGMENT_LEN
    demo_list = cva_oracle_demographics()
    ppg = torch.tensor([samples], dtype=torch.float32)
    demo = torch.tensor([demo_list], dtype=torch.float32)
    m = torch.jit.load(os.path.join(args.models, "cva_2_1_0.pt"), map_location="cpu"); m.eval()
    with torch.no_grad():
        pulses, features = m.cva_pp.forward(ppg.clone())
        embeddings = m.get_embeddings(ppg.clone())
        daily_cva, quality, daily_quality, daily_pwv, seg = m(ppg.clone(), demo.clone())
    pulses_np = pulses[0].double().numpy(); emb_np = embeddings[0].double().numpy()
    feat_np = features[0].double().numpy(); seg_np = seg[0].double().numpy()
    np.save(os.path.join(args.out, "synth_ppg.npy"), np.asarray(samples, dtype=np.float64))
    np.save(os.path.join(args.out, "cva_pulses.npy"), pulses_np)
    np.save(os.path.join(args.out, "cva_emb_ref.npy"), emb_np)
    gt = {
        "quelle": {"generator": "synth/ppg.py", "seed": args.seed, "params": {k: v for k, v in meta.items() if k != "seed"},
                   "modell": "cva_2_1_0.pt", "version": str(m.version())},
        "demographics": demo_list,
        "features": feat_np.tolist(),
        "daily_cva": daily_cva.double().numpy().tolist(),
        "daily_pwv": daily_pwv.double().numpy().tolist(),
        "quality": quality.double().numpy().tolist(),
        "daily_quality": daily_quality.double().numpy().tolist(),
        "seg_metrics": {"mean_dc": seg_np[0], "max_min": seg_np[1], "accepted": seg_np[2], "snr": seg_np[3], "hr": seg_np[4],
                        "cva": seg_np[5], "pwv": seg_np[6], "cva_uncal": seg_np[7], "prediction_quality": seg_np[8],
                        "sbp": seg_np[9], "dbp": seg_np[10]},
    }
    with open(os.path.join(args.out, "cva_ground_truth.json"), "w") as f:
        json.dump(rein(gt), f, indent=1, allow_nan=False)
    print(f"cva: accepted={feat_np[2]:.0f} snr={feat_np[3]:.2f} hr={feat_np[4]:.2f} daily_cva={gt['daily_cva']} pwv={gt['daily_pwv']} q={gt['quality']}")
    print(f"written to {args.out}: synth_ppg.npy, cva_pulses.npy, cva_emb_ref.npy, cva_ground_truth.json")

if __name__ == "__main__":
    main()
