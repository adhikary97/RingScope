"""Determines the 89-column layout of the `history_preprocessor` and writes all
constants as JSON for the TypeScript port (histprep_const.json), plus a golden
reference (histprep_ref.json) computed on a SYNTHETIC day and synthetic past
activities (no recordings involved).

Some indices (is_labeling/is_workout/is_sleep, days_difference) are not reachable
via getattr on the RecursiveScriptModule; they are determined EMPIRICALLY by
perturbing one input and watching which output column reacts.

  python3 dump_histprep.py [--models DIR] [--out DIR] [--seed N]
"""
import argparse, json, os, warnings, torch
from datetime import date
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
ap.add_argument("--seed", type=int, default=42)
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
from synth.day import synth_day
from user_profile import aad_user_list

m = torch.jit.load(os.path.join(args.models, "automatic_activity_detection_3_1_12.pt"), map_location="cpu"); m.eval()
dec = torch.jit.load(os.path.join(args.models, "steps_motion_decoder_2_0_0.pt"), map_location="cpu"); dec.eval()
hp = m.history_preprocessor
NHF = int(hp.n_history_features)
NAN = float("nan")

def T(x):
    if x and isinstance(x[0], list):
        return torch.tensor([[NAN if v is None else float(v) for v in r] for r in x], dtype=torch.float32)
    return torch.tensor([NAN if v is None else float(v) for v in x], dtype=torch.float32)

day = synth_day(seed=args.seed)
with torch.no_grad():
    rt, rd = dec(torch.tensor(day["code_ts"], dtype=torch.int64), torch.tensor(day["codes"], dtype=torch.float32))
stepmotion = [[float(rt[j, 0] - day["day_start_ms"]) / 60000.0] + rd[j].tolist() for j in range(rd.shape[0])]
context = T([2020.0, 1.0, 1.0, 2.0])
with torch.no_grad():
    user1 = m.pre_processor(T(aad_user_list()), T(day["met"]), T(stepmotion), T(day["motion"]),
                            T(day["temp"]), T(day["hr"]), None, not bool(m.use_pelt))[0]

def zeile(y=2020, mo=1, dd=2, start=900, dauer=60, bid=5, src=1.0, met=4.5, extra=None):
    r = [NAN] * 72
    r[0] = float(start); r[1] = float(dauer)
    r[2], r[3], r[4] = float(y), float(mo), float(dd)
    r[5] = float(date(y, mo, dd).weekday())
    r[6] = float(bid); r[7] = float(src); r[9] = float(met)
    if extra:
        for k, v in extra.items():
            r[k] = float(v)
    return r

def prep(rows):
    """Nur der Rechenteil, Filter umgangen (die Zeilen sind absichtlich gültig)."""
    pa = T(rows)
    with torch.no_grad():
        f = torch.zeros(pa.shape[0], NHF)
        f = hp.api_features_selector(pa, f)
        f = hp.add_timing_features(f, pa, context)
        f = hp.add_source_features(f, pa)
        f = hp.add_user_features(f, user1)
        return torch.nan_to_num(f, 0.0, 0.0, 0.0)

BASIS = prep([zeile()])[0]

def reagiert(**kw):
    """Spalten, die sich gegenüber der Basiszeile ändern."""
    v = prep([zeile(**kw)])[0]
    return sorted(int(i) for i in (v - BASIS).abs().gt(1e-6).nonzero().flatten().tolist())

print("=" * 72)
print("EMPIRISCHE SPALTENZUORDNUNG (89 Rohmerkmale)")
print("=" * 72)
proben = {
    "start (Tagesminute)": dict(start=300),
    "dauer": dict(dauer=17),
    "jahr": dict(y=2019),
    "monat": dict(mo=3),
    "tag": dict(dd=9),
    "source_id 2": dict(src=2),
    "source_id 4": dict(src=4),
    "source_id 8": dict(src=8),
    "source_id -1": dict(src=-1),
    "api-Spalte 30": dict(extra={30: 7.0}),
    "api-Spalte 71": dict(extra={71: 7.0}),
}
for nm, kw in proben.items():
    print(f"  {nm:22s} → Spalten {reagiert(**kw)}")

usr_src = [int(x) for x in hp.user_features_selector.source_idx]
usr_tgt = [int(x) for x in hp.user_features_selector.target_idx]
api_src = [int(x) for x in hp.api_features_selector.source_idx]
api_tgt = [int(x) for x in hp.api_features_selector.target_idx]
te = hp.timing_extractor
const = {
    "n_history_features": NHF,
    "n_api_inputs": int(hp.n_api_inputs),
    "time_minutes_idx": int(hp.time_minutes_idx),
    "day_idxs": [int(x) for x in hp.day_idxs],
    "behavior_id_idx": int(hp.behavior_id_idx),
    "source_id_idx": int(hp.source_id_idx),
    "api_source_idx": api_src,
    "api_target_idx": api_tgt,
    "user_source_idx": usr_src,
    "user_target_idx": usr_tgt,
    "timing_idx": {n: int(getattr(te, n)) for n in (
        "day_of_week_sine_idx", "day_of_week_cosine_idx",
        "day_of_month_sine_idx", "day_of_month_cosine_idx",
        "day_of_year_sine_idx", "day_of_year_cosine_idx",
        "time_of_day_sine_idx", "time_of_day_cosine_idx")},
    "known_behavior_ids": [int(x) for x in hp._known_behavior_ids],
    "behavior_id_blacklist": [int(x) for x in hp._behavior_id_blacklist],
    "source_id_blacklist": [int(x) for x in hp._source_id_blacklist],
    "behavior_custom_keys": [int(x) for x in hp.behavior_embedding.custom_keys],
    "behavior_custom_vals": [int(x) for x in hp.behavior_embedding.custom_vals],
    "behavior_weight": hp.behavior_embedding.weight.tolist(),
    "source_weight": hp.source_extractor.source_embedding.weight.tolist(),
}
json.dump(const, open(os.path.join(args.out, "histprep_const.json"), "w"))
print("=" * 72)
print(f"histprep_const.json geschrieben  ({len(json.dumps(const)) // 1024} KB)")
print(f"  Verhaltens-Embedding {len(const['behavior_weight'])}x{len(const['behavior_weight'][0])}")
print(f"  Quellen-Embedding    {len(const['source_weight'])}x{len(const['source_weight'][0])}")
print(f"  Zeit-Indizes         {const['timing_idx']}")

CYCLING = 5
BEST = [(2020, 1, 2, 540, 45), (2020, 1, 3, 600, 62), (2020, 1, 3, 1020, 88), (2020, 1, 4, 891, 53)]
rows = [zeile(y, mo, dd, st, du, CYCLING) for (y, mo, dd, st, du) in BEST]
pa = T(rows)
with torch.no_grad():
    hist = hp(pa, user1, context, True, True, None, None, None)
golden = {
    "past": [[None if v != v else v for v in r] for r in pa.tolist()],
    "user": user1.tolist(),
    "context": context.tolist(),
    "hist": hist.tolist(),
}
json.dump(golden, open(os.path.join(args.out, "histprep_ref.json"), "w"))
print(f"histprep_ref.json geschrieben: hist {tuple(hist.shape)}")
