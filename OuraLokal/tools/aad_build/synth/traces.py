"""Synthetic 0x73 ehr-trace windows + 0x74 acm intensity in the raw-export layout used by
dump_whr_golden.py: {"traces": [{"t","seq","flag","tri":[[f0,f1,strength]...]}], "acm": [{"t","b":[14 u16]}]}.
Each 12 s window has 5 triples per channel (flag 0 = PPG, 1 = accelerometer) split over a
4-triple record and a 1-triple record. f0/f1 in BPM (50..210), strength 0..255 (bytes)."""
import numpy as np

def hr_profile(s, rest=68.0, peak=150.0, start_min=3.0, ramp_min=2.5, end_min=9.0, cool_min=2.0, recovery=80.0):
    mnt = s / 60.0
    if mnt < start_min: return rest
    if mnt < end_min: return rest + (peak - rest) * min(1.0, (mnt - start_min) / ramp_min)
    return peak - (peak - recovery) * min(1.0, (mnt - end_min) / cool_min)

def synth_traces(seed=42, minutes=24, t0_ms=1577836800000, cadence_spm=165.0, strength=200):
    rng = np.random.default_rng(seed)
    W = 12.0; nw = int(minutes * 60 / W)
    traces, acm = [], []
    seq = {0: 0, 1: 0}
    for k in range(nw):
        s0 = k * W; hr = hr_profile(s0); moving = 3.0 <= s0 / 60 < 9.0
        cad = cadence_spm if moving else 0.0

        ppg = [[hr - 1.0, hr + 1.0, strength]]
        if moving: ppg.append([cad, cad, int(0.6 * strength)])
        while len(ppg) < 5:
            f = rng.uniform(50, 210); ppg.append([f, f + rng.normal(0, 2), int(rng.uniform(0.03, 0.15) * strength)])
        acc = ([[cad, cad, strength], [cad / 2, cad / 2, int(0.5 * strength)]] if moving else [])
        while len(acc) < 5:
            f = rng.uniform(50, 210); acc.append([f, f, int(rng.uniform(0.02, 0.08) * strength)])
        t_ms = int(t0_ms + s0 * 1000)
        for flag, tri in ((0, ppg), (1, acc)):
            tri = [[int(round(max(50, min(210, a)))), int(round(max(50, min(210, b)))), int(max(0, min(255, c)))] for a, b, c in tri]
            traces.append(dict(t=t_ms, seq=seq[flag], flag=flag, tri=tri[:4])); seq[flag] = (seq[flag] + 1) % 256
            traces.append(dict(t=t_ms, seq=seq[flag], flag=flag, tri=tri[4:5])); seq[flag] = (seq[flag] + 1) % 256

    total_s = int(minutes * 60)
    for s in range(0, total_s, 14):
        b = [int(max(0, min(65535, (2500.0 if 3.0 <= (s + i) / 60 < 9.0 else 120.0) + rng.normal(0, 30)))) for i in range(14)]
        acm.append(dict(t=int(t0_ms + s * 1000), b=b))
    return dict(traces=traces, acm=acm, params=dict(seed=seed, minutes=minutes, cadence_spm=cadence_spm, strength=strength))
