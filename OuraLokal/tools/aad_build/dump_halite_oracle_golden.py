"""Golden dump of the ORIGINAL Oura Halite model (halite_1_2_0.pt) on the same SYNTHETIC
PPG burst as the CVA golden (synth/ppg.py, fixed seed) for test/halite.oracle.test.ts.

  python3 dump_halite_oracle_golden.py [--models DIR] [--out DIR] [--seed N]

Outputs (in --out): halite_filt_ref.npy (1500), halite_emb_ref.npy (256), halite_feats_ref.npy (13),
halite_ground_truth.json. user_info from user_profile (sex 1=male/0=female, age, height_m, weight_kg).
"""
import argparse, json, os, warnings
import numpy as np, torch
from synth.ppg import synth_ppg
from user_profile import USER_PROFILE
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args()
PPG_LEN = 1500
NAN_PLACEHOLDER = -999.0
P = USER_PROFILE
SEX, AGE, HEIGHT_M, WEIGHT_KG = (1.0 if P["sex"] == "M" else 0.0), float(P["age"]), float(P["height_m"]), float(P["weight_kg"])

def rein(x):
    if isinstance(x, dict): return {k: rein(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [rein(v) for v in x]
    if isinstance(x, (np.floating, np.integer)): x = x.item()
    if isinstance(x, float): return None if (x != x or x in (float("inf"), float("-inf"))) else x
    return x

def main():
    os.makedirs(args.out, exist_ok=True)
    samples, meta = synth_ppg(seed=args.seed)
    assert len(samples) == PPG_LEN
    ppg = torch.tensor([samples], dtype=torch.float32)
    user_info = torch.tensor([[SEX, AGE, HEIGHT_M, WEIGHT_KG, NAN_PLACEHOLDER, NAN_PLACEHOLDER, NAN_PLACEHOLDER, NAN_PLACEHOLDER]], dtype=torch.float32)
    baselines = torch.full((1, 4), NAN_PLACEHOLDER, dtype=torch.float32)
    m = torch.jit.load(os.path.join(args.models, "halite_1_2_0.pt"), map_location="cpu"); m.eval()
    with torch.no_grad():
        filt = m.pulsenet_model.filter_data(ppg.clone())
        emb = m.pulsenet_model.forward(ppg.clone(), m.aggregate_method)
        ppg_score_t = m.embedding_model.forward(emb)
        ui = user_info.clone(); ui[0][3] = ui[0][3] / (ui[0][2] * ui[0][2])
        feats = torch.cat([ui, baselines, ppg_score_t], dim=-1)
        _, p_tree = m.tree_model.forward(feats)
        raw_score = float(p_tree[0][1])
        (out,) = m(ppg.clone(), user_info.clone(), baselines.clone())
    calibrated, risk_level, ppg_score_out, raw_score_out = [float(v) for v in out[0]]
    np.save(os.path.join(args.out, "halite_filt_ref.npy"), filt[0].double().numpy())
    np.save(os.path.join(args.out, "halite_emb_ref.npy"), emb[0].double().numpy())
    np.save(os.path.join(args.out, "halite_feats_ref.npy"), feats[0].double().numpy())
    gt = {
        "quelle": {"generator": "synth/ppg.py", "seed": args.seed, "modell": "halite_1_2_0.pt", "version": str(m.version()),
                   "aggregate_method": str(m.aggregate_method), "thresholds": [float(t) for t in m.thresholds]},
        "demographics": {"sex": SEX, "age": AGE, "heightM": HEIGHT_M, "weightKg": WEIGHT_KG},
        "user_info": user_info[0].double().numpy().tolist(),
        "baselines": baselines[0].double().numpy().tolist(),
        "ppg_score": ppg_score_out, "raw_score": raw_score_out, "calibrated": calibrated, "risk_level": risk_level,
        "calibrated_x100": calibrated * 100.0,
        "ppg_score_direkt": float(ppg_score_t[0][0]), "raw_score_direkt": raw_score,
    }
    with open(os.path.join(args.out, "halite_ground_truth.json"), "w") as f:
        json.dump(rein(gt), f, indent=1, allow_nan=False)
    print(f"halite: ppg_score={ppg_score_out:.6f} raw={raw_score_out:.6f} calibrated={calibrated:.6f} risk={risk_level}")
    print(f"written to {args.out}: halite_filt_ref.npy, halite_emb_ref.npy, halite_feats_ref.npy, halite_ground_truth.json")

if __name__ == "__main__":
    main()
