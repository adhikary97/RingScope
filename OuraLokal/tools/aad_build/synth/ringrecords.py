"""Synthetic ring-record history in the app's NDJSON store format ({t: tag, rt: ringTime, b: hex body}).
Byte layouts are the inverses of ring_reader/src/ouraDecoders*.ts. Ring time = deciseconds.
Covers: 0x85 RTC beacons (anchors), 0x42 time sync, 0x45 state text (hibernate = ring reset), 0x50 MET,
0x47 motion, 0x7e/0x7f step features, 0x46 skin temperature, 0x5d HRV, 0x60 IBI+amplitude, 0x72 acm MAD,
0x76 bedtime period. Entirely generic physiology, fixed seed, neutral 2020 epoch."""
import struct, numpy as np
from .ringbytes import pack_step_codes, pack_motion_body, BITS

NEUTRAL_T0_S = 1577836800

def pack_ibi_amp(ibis, amps):
    """Inverse of decodeIbiAmplitude: 6 IBIs (ms, <= 2047) + 6 amplitudes (7 bits << shift) -> 14 bytes."""
    assert len(ibis) == 6 and len(amps) == 6
    shift = 3; b = [0] * 14; b[13] = shift - 1
    hi2 = []
    for k, v in enumerate(ibis):
        v = int(v) & 0x7ff
        b[k] = (v >> 3) & 0xff; low = v & 1; mid = (v >> 1) & 3; hi2.append(mid)
        a7 = min(127, int(amps[k]) >> shift); b[6 + k] = (a7 << 1) | low

    b[12] = (hi2[0] << 5) | (hi2[1] << 3) | (hi2[2] << 1) | (hi2[3] >> 1); b[12] &= 0xff
    b[12] |= 0
    b[12] = (hi2[0] << 5) | (hi2[1] << 3) | (hi2[3] & 3) | (hi2[2] << 1 & 0)

    b12 = (hi2[0] << 6) | (hi2[1] << 4) | (hi2[2] << 2) | hi2[3]
    b13 = (hi2[4] << 6) | (hi2[5] << 4) | (shift - 1)
    b[12] = b12 & 0xff; b[13] = b13 & 0xff
    return bytes(b)

def pack_acm_mad(mad6):
    """Inverse of decodeSleepAcmPeriod: 3x (frac,int) + 3x q12 -> 12 bytes."""
    b = []
    for v in mad6[:3]:
        i = int(v); f = int(round((v - i) * 255)); b += [f & 0xff, i & 0xff]
    for v in mad6[3:]:
        i = int(v); q = int(round((v - i) * 4095)); b += [q & 0xff, ((q >> 8) & 0x0f) | ((i & 0x0f) << 4)]
    return bytes(b)

def pack_met(state, mets):
    out = [state & 0xff]
    for m in mets:
        out.append(int(round(m * 10)) if m < 12.8 else min(255, 128 + int(round((m - 12.8) / 0.2))))
    return bytes(out)

def synth_history(seed=42, days=3, t0_s=NEUTRAL_T0_S, reset_day=1):
    """Returns list of (tag, ringTime_ds, body_bytes) sorted by time, with one ring reset (hibernate) on `reset_day`."""
    rng = np.random.default_rng(seed)
    recs = []

    def add(tag, ds, body): recs.append((tag, int(ds), bytes(body)))

    session = 0; ds_base = 10_000; regime_start_s = t0_s
    def ds_of(s):
        return (session << 16) | (ds_base + int((s - (regime_start_s - t0_s)) * 10))
    total_s = days * 86400
    beacon_every = 600
    s = 0

    def label(mn):
        if mn < 420 or mn >= 1380: return "sleep"
        if 540 <= mn < 600: return "walk"
        if 1020 <= mn < 1065: return "cycle"
        return "sedentary"
    LEV = {"sleep": (0.9, 56), "sedentary": (1.3, 72), "walk": (3.6, 98), "cycle": (6.5, 138)}
    reset_s = reset_day * 86400 + 12 * 3600 + 137 if 0 < reset_day < days else None
    did_reset = False

    met_buf, met_start = [], 0
    hrv_pairs, hrv_start = [], 0
    beat_t = 0.0; ibi_buf, amp_buf, ibi_t = [], [], 0
    for s in range(0, total_s):
        mn = (s % 86400) // 60; lab = label(mn); met, hr = LEV[lab]

        if reset_s is not None and s == reset_s and not did_reset:
            add(0x45, ds_of(s), bytes([2]) + b"hibernate")
            session += 1; regime_start_s = t0_s + s; ds_base = 1_000; did_reset = True
            add(0x85, ds_of(s + 1), struct.pack('<I', t0_s + s + 1) + bytes(6))
        if s % beacon_every == 0: add(0x85, ds_of(s), struct.pack('<I', t0_s + s) + bytes(6))
        if s % 3600 == 1800: add(0x42, ds_of(s), struct.pack('<I', ((t0_s + s) // 256) * 256))
        if s % 60 == 0:
            met_buf.append(max(0.9, met + rng.normal(0, 0.15)))
            if len(met_buf) == 13: add(0x50, ds_of(s + 60), pack_met(1, met_buf)); met_buf = []
        if s % 30 == 0 and lab != "sleep":
            sec = int(rng.integers(24, 31)) if lab in ("walk", "cycle") else int(rng.integers(0, 4))
            low = int(rng.integers(25, 45)) if lab == "walk" else int(rng.integers(0, 8)); high = int(rng.integers(3, 12)) if lab == "walk" else 0
            add(0x47, ds_of(s), pack_motion_body([1, sec, 0, 0, 64, 1 if lab == "walk" else 0, low, high]))
            lvl = {"walk": 0.75, "cycle": 0.35, "sedentary": 0.05}[lab]
            codes = [int((2 ** b - 1) * lvl * rng.uniform(0.85, 1.0)) for b in BITS]
            e, f = pack_step_codes(codes); add(0x7e, ds_of(s), e); add(0x7f, ds_of(s) + 1, f)
        if s % 60 == 0 and lab == "sleep":
            add(0x46, ds_of(s), struct.pack('<h', int(3450 + 30 * np.sin(s / 3000) + rng.normal(0, 6))))
        if s % 30 == 0 and lab == "sleep":
            mad = [float(rng.uniform(1, 5)) for _ in range(3)] + [float(rng.uniform(1, 5)) for _ in range(3)]
            if rng.random() < 0.08: mad[int(rng.integers(0, 6))] = float(rng.uniform(20, 120))
            add(0x72, ds_of(s), pack_acm_mad(mad))
        if s % 300 == 0:
            hrv_pairs.append((int(hr + rng.normal(0, 3)), int(max(10, 55 + rng.normal(0, 8)))))
            if len(hrv_pairs) == 12:
                add(0x5d, ds_of(s), bytes([v for p in hrv_pairs for v in (min(255, p[0]), min(255, p[1]))])); hrv_pairs = []
        if lab == "sleep":
            while beat_t <= s:
                ibi = int(np.clip(60000.0 / hr + rng.normal(0, 40), 400, 1900)); ibi_buf.append(ibi); amp_buf.append(int(rng.integers(200, 700)))
                beat_t += ibi / 1000.0
                if len(ibi_buf) == 6:
                    add(0x60, ds_of(beat_t), pack_ibi_amp(ibi_buf, amp_buf)); ibi_buf, amp_buf = [], []
        else:
            beat_t = float(s)

        if s % 86400 == 420 * 60 and s > 0:
            bed_start_s = s - 420 * 60 - 60 * 60 if s >= 8 * 3600 else 0
            add(0x76, ds_of(s), struct.pack('<II', ds_of(bed_start_s), ds_of(s)))
    recs.sort(key=lambda r: r[1])
    return recs

def to_ndjson(recs):
    import json
    return "\n".join(json.dumps({"t": t, "rt": rt, "b": b.hex()}, separators=(",", ":")) for t, rt, b in recs) + "\n"
