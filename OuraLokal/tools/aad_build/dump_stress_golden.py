"""Golden-Dump für test/stress.oracle.test.ts aus den ECHTEN Oura-Modellen.

Zwei Ketten:
  1) stress_daytime_sensing_1_1_0.pt — je Bin die 8 Modell-Ausgaben
     (Reihenfolge exakt wie im forward-Tupel: intensity, stress_threshold,
     recovery_threshold, stress_saturation, recovery_saturation,
     scaled_intensity(=dsa), scaled_stress_threshold, scaled_recovery_threshold)
     über einen dichten Sweep: night_hrv_baseline an ALLEN Grenzen der beiden
     Sättigungstabellen (+ den Neutralzonen-Grenzen 40/75) × Intensität von
     voller Stress- bis voller Erholungssättigung.
  2) astd_event_detection_0_1_0.pt — 14 dsa-Sequenzen -> Events + Tagessummen.

Zahlenwahl (WICHTIG, sonst vergleicht man float32 gegen float64 statt Logik):
  * Alle Eingaben liegen auf einem 1/1024-Raster und sind damit in float32 UND
    float64 EXAKT darstellbar. dhrv_baseline = 128.0, dhrv_value = 128 + intensity
    -> die Differenz ist in float32 exakt, es bleibt nur die Rundung der
    nachfolgenden Divisionen (~1e-8).
  * astd-Zeitstempel liegen auf vollen Minuten -> (end-start)/60000 ist ganzzahlig
    und in beiden Präzisionen identisch (das Modell rechnet die Dauer in float32).

Ausgabe: test/golden/stress_golden.json

    python3 dump_stress_golden.py [ziel.json]
"""
import json
import math
import os
import sys
import warnings

import torch

warnings.filterwarnings('ignore')

MODELS = os.environ.get('MODELS') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0')
SDS_PT = os.path.join(MODELS, 'stress_daytime_sensing_1_1_0.pt')
ASTD_PT = os.path.join(MODELS, 'astd_event_detection_0_1_0.pt')
DEFAULT_OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'ring_reader', 'test', 'golden', 'stress_golden.json')

SDS_OUT_NAMES = ['intensity', 'stress_threshold', 'recovery_threshold',
                 'stress_saturation', 'recovery_saturation', 'dsa',
                 'scaled_stress_threshold', 'scaled_recovery_threshold']

STRESS_SAT_LIMITS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 90, 120]
STRESS_SAT_VALUES = [12, 13, 15, 16, 18, 20, 22, 24, 25, 27, 28, 29, 30, 31, 33, 34]
RECOVERY_SAT_LIMITS = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 95, 110, 120]
RECOVERY_SAT_VALUES = [18, 19, 21, 24, 26, 27, 30, 32, 34, 35, 37, 38, 39, 42, 44, 45]

Q = 1024.0
BASE = 128.0
MIN = 60_000

def grid(x):
    """Auf das 1/1024-Raster runden -> exakt in float32 wie float64."""
    return round(x * Q) / Q

def stress_saturation(nhb):
    for lim, val in zip(STRESS_SAT_LIMITS, STRESS_SAT_VALUES):
        if nhb < lim:
            return -float(val)
    return -35.0

def recovery_saturation(nhb):
    for lim, val in zip(RECOVERY_SAT_LIMITS, RECOVERY_SAT_VALUES):
        if nhb < lim:
            return float(val)
    return 46.0

def sanitize(o):
    """NaN/Infinity sind KEIN gültiges JSON -> rekursiv durch null ersetzen."""
    if isinstance(o, float):
        return None if (math.isnan(o) or math.isinf(o)) else o
    if isinstance(o, dict):
        return {k: sanitize(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [sanitize(v) for v in o]
    return o

def build_sds_cases():
    eps = 1.0 / Q
    nhbs = set()
    for lim in sorted(set(STRESS_SAT_LIMITS + RECOVERY_SAT_LIMITS + [40, 75])):
        for d in (-1.0, -eps, 0.0, eps, 1.0):
            v = grid(lim + d)
            if v > 0:
                nhbs.add(v)
    for v in (1.0, 5.0, 9.5, 125.0, 160.0, 250.0):
        nhbs.add(grid(v))
    nhbs = sorted(nhbs)

    cases = []
    for nhb in nhbs:
        ssat = stress_saturation(nhb)
        rsat = recovery_saturation(nhb)
        hw = 2.0 if nhb < 40 else (3.0 if nhb < 75 else 4.0)
        ints = set()

        for d in (5.0, 2.0, eps):
            ints.add(grid(ssat - d))
            ints.add(grid(rsat + d))
        ints.add(grid(ssat))
        ints.add(grid(rsat))

        for k in range(21):
            ints.add(grid(ssat * (1.0 - k / 20.0)))
            ints.add(grid(rsat * (k / 20.0)))

        for base in (0.4 * ssat, 0.4 * rsat):
            for d in (-eps, 0.0, eps):
                ints.add(grid(base + d))

        for base in (-hw, hw):
            for d in (-eps, 0.0, eps):
                ints.add(grid(base + d))
        ints.add(0.0)
        for it in sorted(ints):
            dhrv = grid(BASE + it)
            if dhrv <= 0:
                continue
            cases.append((dhrv, BASE, nhb))
    return cases

def run_sds(out_path_cases):
    m = torch.jit.load(SDS_PT, map_location='cpu')
    m.eval()
    print('daytime_sensing version:', m.version())
    nan = float('nan')
    ts = torch.tensor([1_577_836_800_000.0], dtype=torch.float64)
    bed_s = torch.tensor([nan], dtype=torch.float64)
    bed_e = torch.tensor([nan], dtype=torch.float64)
    met = torch.tensor([1.0], dtype=torch.float32)

    rows = []
    with torch.no_grad():
        for dhrv, base, nhb in out_path_cases:
            outs = m(torch.tensor([dhrv], dtype=torch.float32), ts, bed_s, bed_e,
                     torch.tensor([base], dtype=torch.float32),
                     torch.tensor([nhb], dtype=torch.float32), met)
            rows.append({'dhrv': dhrv, 'base': base, 'nhb': nhb,
                         'out': [float(t.reshape(-1)[0]) for t in outs]})
    return rows

T0 = 1_577_836_800_000

def seq(values, step_min=15, start=T0, steps=None):
    """(dsa, ts) — Zeitstempel auf vollen Minuten."""
    if steps is None:
        ts = [start + i * step_min * MIN for i in range(len(values))]
    else:
        ts, t = [], start
        for i in range(len(values)):
            ts.append(t)
            t += (steps[i] if i < len(steps) else step_min) * MIN
    return list(values), ts

def build_astd_cases():
    N = None
    S, R = -0.75, 0.75
    BS, BR = -0.4375, 0.4375
    n = 12
    c = {}

    c['voll_gestresst'] = seq([S] * n)
    c['voll_erholt'] = seq([R] * n)

    c['neutral'] = seq([0.0] * n)

    c['nur_grenzwertig'] = seq([BS] * n)

    c['grenzwertig_mit_voll'] = seq([BS, BS, BS, S, BS, BS, BS, S, BS, BS, BS, S])

    e = 1.0 / 1024.0
    c['schwellen_exakt'] = seq([-0.5, -0.4, -0.5, -0.4, -0.4 + e, -0.5, -0.5, -0.5,
                                0.5, 0.4, 0.5, 0.4])

    c['eine_nan_luecke'] = seq([S, S, N, S, S, S, S, S, S, S, S, S])

    c['zwei_nan_luecken'] = seq([S, N, N, S, S, S, S, S, S, S, S, S])

    c['nan_am_rand'] = seq([N, S, S, S, N, S, S, S, S, N, S, S])

    v, t = seq([S] * 4)
    v2, t2 = seq([S] * 4, start=t[-1] + 2 * 15 * MIN)
    c['merge_luecke_30min'] = (v + v2, t + t2)

    v, t = seq([S] * 4)
    v2, t2 = seq([S] * 4, start=t[-1] + 4 * 15 * MIN)
    c['keine_merge_luecke'] = (v + v2, t + t2)

    v, t = seq([S] * 3)
    v2, t2 = seq([S] * 5, start=t[-1] + 90 * MIN)
    c['zeitluecke_zu_lang'] = (v + v2, t + t2)

    c['unregelmaessig'] = seq([S] * 12, steps=[14, 16, 15, 13, 17, 15, 20, 12, 15, 15, 18, 15])

    v, t = seq([S] * 6)
    v2, t2 = seq([R] * 6, start=t[-1] + 8 * 15 * MIN)
    c['stress_dann_erholung'] = (v + v2, t + t2)
    return c

def run_astd(cases):
    m = torch.jit.load(ASTD_PT, map_location='cpu')
    m.eval()
    print('astd version:', m.version())
    out = {}
    with torch.no_grad():
        for name, (dsa, ts) in cases.items():
            dv = torch.tensor([float('nan') if v is None else float(v) for v in dsa],
                              dtype=torch.float32)
            tv = torch.tensor(ts, dtype=torch.int64)
            try:
                r = m(dv, tv)
            except Exception as exc:
                print(f'  {name:22s} MODELL-FEHLER: {str(exc)[:90]}')
                raise
            ns, nr, tsm, trm, ids, st, en, dur = r
            out[name] = {
                'dsa': [None if v is None else float(v) for v in dsa],
                'ts': ts,
                'out': {
                    'n_stressed': int(ns.reshape(-1)[0]),
                    'n_restored': int(nr.reshape(-1)[0]),
                    'total_stressed_min': float(tsm.reshape(-1)[0]),
                    'total_restored_min': float(trm.reshape(-1)[0]),
                    'event_type_ids': [int(v) for v in ids.tolist()],
                    'event_start_ms': [int(v) for v in st.tolist()],
                    'event_end_ms': [int(v) for v in en.tolist()],
                    'durations_min': [float(v) for v in dur.tolist()],
                },
            }
            o = out[name]['out']
            print(f'  {name:22s} n={len(dsa):3d}  {o["n_stressed"]}st/{o["n_restored"]}re  '
                  f'{o["total_stressed_min"]:.0f}/{o["total_restored_min"]:.0f} min')
    return out

def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ['GOLDEN_OUT'], 'stress_golden.json') if os.environ.get('GOLDEN_OUT') else DEFAULT_OUT

    cases = build_sds_cases()
    print(f'daytime_sensing-Fälle: {len(cases)}')
    sds = run_sds(cases)
    dsas = [r['out'][5] for r in sds]
    print(f'  dsa-Bereich: {min(dsas):.4f} .. {max(dsas):.4f}')

    astd = run_astd(build_astd_cases())

    golden = {'sds': sds, 'astd': astd, 'sds_out_names': SDS_OUT_NAMES}
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, 'w') as fh:
        json.dump(sanitize(golden), fh, allow_nan=False)
    print('geschrieben:', out_path)

if __name__ == '__main__':
    main()
