"""Synthetic sleep night for SleepNet / BDI: beat-by-beat IBI, 30 s motion grid,
30 s skin-temperature grid, driven by a scripted sleep macro-structure.

All parameters are generic textbook physiology (90-min cycles, nocturnal HR dip,
higher HRV in deep sleep, skin temperature rising after sleep onset). Nothing is
fitted to a real recording. Timestamps are anchored to a neutral epoch
(2020-01-01) so no calendar fingerprint exists.
"""
import numpy as np

DEEP, LIGHT, REM, WAKE = 1, 2, 3, 4
NEUTRAL_BED_START_MS = 1577919600000

DEFAULTS = dict(
    duration_h=8.0,
    rhr_bpm=60.0,
    rmssd_ms=50.0,
    amp_mean=400.0,
    amp_sigma=0.35,
    cycle_min=90.0,
    onset_min=12.0,
    mid_wake_at_h=4.5, mid_wake_min=6.0,
    end_wake_min=6.0,
    temp_start_c=33.2, temp_plateau_c=35.0, temp_tau_min=45.0,
    grid_s=30,
)

def _macro_structure(p, rng, n_epochs):
    """Epoch (30 s) sequence of DEEP/LIGHT/REM/WAKE — scripted, not model output."""
    st = np.full(n_epochs, LIGHT, dtype=np.int8)
    ep_per_min = 60 // p["grid_s"]
    onset = int(p["onset_min"] * ep_per_min)
    st[:onset] = WAKE
    cyc = int(p["cycle_min"] * ep_per_min)
    e = onset
    k = 0
    while e < n_epochs:

        deep_frac = max(0.05, 0.35 - 0.08 * k)
        rem_frac = min(0.35, 0.10 + 0.07 * k)
        l1 = int(cyc * 0.15); d = int(cyc * deep_frac); r = int(cyc * rem_frac)
        l2 = cyc - l1 - d - r
        for stage, ln in ((LIGHT, l1), (DEEP, d), (LIGHT, l2), (REM, r)):
            st[e:e + ln] = stage; e += ln
            if e >= n_epochs: break
        k += 1
    mw = int(p["mid_wake_at_h"] * 60 * ep_per_min)
    st[mw:mw + int(p["mid_wake_min"] * ep_per_min)] = WAKE
    st[n_epochs - int(p["end_wake_min"] * ep_per_min):] = WAKE

    for i in rng.choice(np.arange(onset, n_epochs), size=6, replace=False):
        st[i] = WAKE
    return st

def synth_night(seed=42, bed_start_ms=NEUTRAL_BED_START_MS, **kw):
    p = {**DEFAULTS, **kw}
    rng = np.random.default_rng(seed)
    grid_ms = p["grid_s"] * 1000
    dur_ms = int(p["duration_h"] * 3600 * 1000)
    bed_end_ms = bed_start_ms + dur_ms
    n_epochs = dur_ms // grid_ms
    macro = _macro_structure(p, rng, n_epochs)

    hr_off = {DEEP: -6.0, LIGHT: -3.0, REM: +2.0, WAKE: +8.0}
    rsa_amp = {DEEP: 1.25, LIGHT: 0.85, REM: 0.40, WAKE: 0.30}
    lf_amp = {DEEP: 0.20, LIGHT: 0.45, REM: 0.80, WAKE: 0.90}
    wn_sd = {DEEP: 0.10, LIGHT: 0.22, REM: 0.45, WAKE: 0.55}
    resp_jit = {DEEP: 0.005, LIGHT: 0.015, REM: 0.06, WAKE: 0.05}
    amp_mul = {DEEP: 1.15, LIGHT: 1.00, REM: 0.90, WAKE: 0.80}
    amp_sig = {DEEP: 0.20, LIGHT: 0.30, REM: 0.45, WAKE: 0.50}
    unit = p["rmssd_ms"] / np.sqrt(2)

    ibi = []
    t = bed_start_ms + 2 * 60 * 1000
    end_t = bed_end_ms - 60 * 1000
    x = 0.0
    f_resp = 0.25
    phase = rng.uniform(0, 2 * np.pi)
    lf_phase = rng.uniform(0, 2 * np.pi)
    burst_left = 0
    while t < end_t:
        ep = min(n_epochs - 1, int((t - bed_start_ms) // grid_ms))
        s = macro[ep]
        secs = (t - bed_start_ms) / 1000.0
        f_resp = float(np.clip(f_resp + rng.normal(0.0, resp_jit[s]), 0.18, 0.36))
        hr = p["rhr_bpm"] + hr_off[s] + 0.8 * np.sin(2 * np.pi * secs / (20 * 60))
        if s in (REM, WAKE) and burst_left == 0 and rng.random() < 0.01:
            burst_left = int(rng.integers(8, 25))
        if burst_left > 0:
            hr += 7.0; burst_left -= 1
        mean_ibi = 60000.0 / hr
        x = 0.6 * x + rng.normal(0.0, wn_sd[s] * unit * np.sqrt(1 - 0.36))
        rsa = rsa_amp[s] * unit * np.sin(phase)
        lf = lf_amp[s] * unit * np.sin(lf_phase)
        v = float(np.clip(mean_ibi + rsa + lf + x, 350.0, 1900.0))
        amp = float(rng.lognormal(np.log(p["amp_mean"] * amp_mul[s]), amp_sig[s]))

        ibi.append({"tMs": int(t), "ibiMs": float(int(round(v))), "amp": float(int(round(amp))), "valid": 1})
        t += int(round(v))
        phase += 2 * np.pi * f_resp * (v / 1000.0)
        lf_phase += 2 * np.pi * 0.1 * (v / 1000.0)

    acm = []
    temp = []
    next_shift = rng.exponential(25 * 60 * 1000)
    since_shift = 0.0
    for e in range(n_epochs):
        te = bed_start_ms + 60 * 1000 + e * grid_ms
        s = macro[e]
        if s == WAKE:
            m = rng.uniform(6, 26)
        else:
            m = 0.0
            since_shift += grid_ms
            if since_shift >= next_shift:
                m = rng.uniform(2, 9); since_shift = 0.0
                next_shift = rng.exponential(25 * 60 * 1000)
            elif s == REM and rng.random() < 0.06:
                m = rng.uniform(0.5, 2.5)
        m = float(np.clip(round(m, 1), 0.0, 30.0))

        covered = int(np.ceil(m / 5.0)); start = int(rng.integers(0, max(1, 7 - covered))) if covered else 0
        mad = [float(round(rng.uniform(20, 120) if start <= k < start + covered else rng.uniform(1, 5), 1)) for k in range(6)]
        acm.append({"tMs": int(te), "motion": m, "mad": mad})

        mins = e * p["grid_s"] / 60.0
        base = p["temp_plateau_c"] - (p["temp_plateau_c"] - p["temp_start_c"]) * np.exp(-mins / p["temp_tau_min"])
        drift = 0.15 * np.sin(2 * np.pi * mins / 200.0)
        dip = -0.3 if s == WAKE and e > 10 else 0.0
        temp.append({"tMs": int(te), "tempC": round(float(base + drift + dip + rng.normal(0, 0.03)), 3)})

    return dict(bedStartMs=int(bed_start_ms), bedEndMs=int(bed_end_ms),
                ibi=ibi, acm=acm, temp=temp,
                macro=[int(v) for v in macro], params=dict(seed=seed, **p))
