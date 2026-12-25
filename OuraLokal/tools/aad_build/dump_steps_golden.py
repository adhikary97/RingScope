"""Golden dump for test/steps.oracle.test.ts from the ORIGINAL Oura models
(steps_motion_decoder_2_0_0 + step_counter_1_3_0) on a SYNTHETIC day (synth/day.py):
27 step-feature codes per 30 s window packed into 0x7e/0x7f bytes (synth/ringbytes.py),
0x47 motion bodies every 10 s.

Chain (identical to src/steps.ts):
    0x7e/0x7f raw bytes -> 27 bit-packed codes -> steps_motion_decoder_2_0_0.pt (3 rows x 11
    features per 30 s window) -> column permutation -> step_counter_1_3_0.pt (merge with 0x47
    motion + eligibility MLP + gates + multiplier) -> steps per 10 s row -> daily sum

  python3 dump_steps_golden.py [--models DIR] [--out DIR] [--seed N]
Output: steps_golden.json {"pairs","motion","codes","steps","total","daily"}
"""
import json
import math
import os
import sys
import warnings
from datetime import datetime

import torch

warnings.filterwarnings('ignore')

import argparse
HERE = os.path.dirname(os.path.abspath(__file__))
_ap = argparse.ArgumentParser()
_ap.add_argument('--models', default=os.path.join(HERE, '..', '..', 'models', 'originals', 'apk_7.12.1_und_7.15.0'))
_ap.add_argument('--out', default=os.path.join(HERE, '..', '..', 'ring_reader', 'test', 'golden'))
_ap.add_argument('--seed', type=int, default=42)
ARGS = _ap.parse_args() if __name__ == '__main__' else _ap.parse_args([])
MODELS = ARGS.models
DEC_PT = os.path.join(MODELS, 'steps_motion_decoder_2_0_0.pt')
CNT_PT = os.path.join(MODELS, 'step_counter_1_3_0.pt')
DEFAULT_OUT = os.path.join(ARGS.out, 'steps_golden.json')

PERM = [6, 7, 9, 10, 8, 5, 4, 0, 3, 1, 2]

def extract_step_codes(e, f):
    """0x7e+0x7f (je 14 Byte) -> 27 Codes.

    Layout aus Ouras eigenem Parser (libringeventparser.so,
    EventParser::parse_api_real_steps_features_1/_2): drei FFT-Saetze
    (Breiten 9,9,9,7,8,8,8,8) + Shared-Trailer; f[13] ist das Spill-Byte.
    """
    bit = lambda x, k: (x >> k) & 1
    c = [0] * 27

    c[0] = (f[10] << 2) | (f[13] & 3)
    c[1] = f[11]
    c[2] = f[12]

    c[3] = (e[0] << 1) | (e[3] >> 7)
    c[4] = (e[1] << 1) | bit(f[13], 7)
    c[5] = (e[2] << 1) | bit(f[13], 6)
    c[6] = e[3] & 0x7F
    c[7] = e[4]
    c[8] = e[5]
    c[9] = e[6]
    c[10] = e[7]

    c[11] = (e[8] << 1) | (e[11] >> 7)
    c[12] = (e[9] << 1) | bit(f[13], 5)
    c[13] = (e[10] << 1) | bit(f[13], 4)
    c[14] = e[11] & 0x7F
    c[15] = e[12]
    c[16] = e[13]
    c[17] = f[0]
    c[18] = f[1]

    c[19] = (f[2] << 1) | (f[5] >> 7)
    c[20] = (f[3] << 1) | bit(f[13], 3)
    c[21] = (f[4] << 1) | bit(f[13], 2)
    c[22] = f[5] & 0x7F
    c[23] = f[6]
    c[24] = f[7]
    c[25] = f[8]
    c[26] = f[9]
    return c

def motion_cols_from_body(b):
    """0x47-Body -> die 8 Motion-Spalten des Counters (parse_api_motion_events)."""
    i8 = lambda v: v - 256 if v >= 128 else v
    orientation = b[0] >> 5
    motion_seconds = b[0] & 0x1F
    x, y, z = i8(b[1]) * 8, i8(b[2]) * 8, i8(b[3]) * 8
    regular = (b[4] >> 7) if len(b) > 4 else 0
    low_int = (b[4] & 0x3F) if len(b) > 4 else 0
    high_int = (b[5] & 0x3F) if len(b) > 5 else 0
    return [orientation, motion_seconds, x, y, z, regular, low_int, high_int]

def sanitize(o):
    """NaN/Infinity sind KEIN gueltiges JSON -> rekursiv durch null ersetzen."""
    if isinstance(o, float):
        return None if (math.isnan(o) or math.isinf(o)) else o
    if isinstance(o, dict):
        return {k: sanitize(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [sanitize(v) for v in o]
    return o

def day_key(ms):
    """Lokaler Kalendertag 'YYYY-MM-DD' — gleiche Logik wie steps.ts dayKey()."""
    return datetime.fromtimestamp(ms / 1000.0).strftime('%Y-%m-%d')

def synth_raw(seed):
    """Synthetic {"pairs","motion"} in the raw-export format, from synth/day.py + synth/ringbytes.py."""
    from synth.day import synth_day
    from synth.ringbytes import pack_step_codes, pack_motion_body
    day = synth_day(seed=seed)
    pairs = []
    for t, codes in zip(day['code_ts'], day['codes']):
        e, f = pack_step_codes(codes); pairs.append({'t': int(t), 'e': e, 'f': f})
    motion = []
    for i, row in enumerate(day['motion']):
        cols = row[1:9]
        for k in range(3):
            motion.append({'t': int(day['day_start_ms'] + 30000 * i + 10000 * k), 'body': pack_motion_body(cols)})
    return {'pairs': pairs, 'motion': motion}

def main():
    out_path = DEFAULT_OUT
    raw = synth_raw(ARGS.seed)
    pairs, motion = raw['pairs'], raw['motion']
    print(f'Paare: {len(pairs)}  Motion-Events: {len(motion)}  (synthetic, seed {ARGS.seed})')

    codes = [extract_step_codes(p['e'], p['f']) for p in pairs]
    win_ts = [p['t'] for p in pairs]

    dec = torch.jit.load(DEC_PT, map_location='cpu')
    dec.eval()
    cnt = torch.jit.load(CNT_PT, map_location='cpu')
    cnt.eval()
    print(f'Modelle geladen: decoder {dec.version()}  counter {cnt.version()}')

    with torch.no_grad():
        ts_t = torch.tensor(win_ts, dtype=torch.int64)
        data_t = torch.tensor(codes, dtype=torch.float32)
        row_ts, row_data = dec(ts_t, data_t)

        sm_data = row_data[:, PERM].contiguous()

        mo_ts = torch.tensor([m['t'] for m in motion], dtype=torch.int64)
        mo_data = torch.tensor([motion_cols_from_body(m['body']) for m in motion],
                               dtype=torch.float32)

        out_ts, out_data = cnt(row_ts, sm_data, mo_ts, mo_data)

    steps = [float(v) for v in out_data[:, 0].tolist()]
    row_ts_list = [int(v) for v in row_ts[:, 0].tolist()]

    total = 0.0
    daily = {}
    for t, s in zip(row_ts_list, steps):
        if math.isfinite(s) and s > 0:
            total += s
            k = day_key(t)
            daily[k] = daily.get(k, 0.0) + s

    golden = {
        'pairs': pairs,
        'motion': motion,
        'codes': codes,
        'steps': steps,
        'total': total,
        'daily': daily,
    }

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, 'w') as fh:
        json.dump(sanitize(golden), fh, allow_nan=False)

    nz = sum(1 for s in steps if s > 0)
    print(f'Zeilen: {len(steps)}  davon >0: {nz}  Summe: {total:.2f}')
    print('Tage (PY):', '  '.join(f'{d}={round(v)}' for d, v in sorted(daily.items())))
    print('geschrieben:', out_path)

if __name__ == '__main__':
    main()
