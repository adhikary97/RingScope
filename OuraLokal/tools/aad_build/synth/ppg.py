"""Synthetic 50 Hz reflectance-PPG burst (raw ADC counts) for the CVA / Halite models.

Morphology: per beat one systolic Gaussian upstroke plus a smaller dicrotic
Gaussian; beat-to-beat interval jitter; slow respiratory baseline wander;
white sensor noise. DC operating point and AC amplitude are hardware-scale
parameters (ADC counts), not personal measurements.
"""
import numpy as np

DEFAULTS = dict(
    fs=50,
    seconds=30,
    hr_bpm=64.0,
    hrv_sd_ms=30.0,
    dc=5.0e5,
    ac=320.0,
    kind="asym_sat",
    width=1.0,
    notch=0.0,
    resp_hz=0.25,
    resp_amp=40.0,
    noise_sd=6.0,
    polarity=+1,
)

def _pulse(kind, x, w, notch, ibi):
    """Single-beat waveform on relative time x (s). Selected by the model's own
    preprocessing gate (cva_pp: normalised-token mean 52..80/128, std >= 20): a real
    PPG never returns to baseline between beats, so the accepted shape is a fast
    half-cosine upstroke followed by an exponential decay that saturates on a
    plateau until the next foot ("asym_sat")."""
    if kind == "asym_sat":
        rise, tau = 0.12 * w, 0.35 * w
        y = np.where((x >= 0) & (x < rise), 0.5 * (1 - np.cos(np.pi * x / rise)), 0.0)
        y = y + np.where(x >= rise, 0.25 + 0.75 * np.exp(-(x - rise) / tau), 0.0)
        y = np.where(x >= ibi, 0.0, y)
        return y + notch * np.exp(-0.5 * ((x - (rise + 0.22)) / 0.07) ** 2)
    if kind == "gauss2":
        return np.exp(-0.5 * ((x - 0.15) / (0.06 * w)) ** 2) + notch * np.exp(-0.5 * ((x - 0.42) / (0.09 * w)) ** 2)
    raise ValueError(kind)

def synth_ppg(seed=42, **kw):
    p = {**DEFAULTS, **kw}
    rng = np.random.default_rng(seed)
    n = int(p["fs"] * p["seconds"])
    t = np.arange(n) / p["fs"]
    mean_ibi = 60.0 / p["hr_bpm"]
    onsets = []
    t0 = -rng.uniform(0.0, mean_ibi)
    while t0 < p["seconds"] + 1.5:
        onsets.append(t0)
        t0 += float(np.clip(rng.normal(mean_ibi, p["hrv_sd_ms"] / 1000.0), 0.4, 1.6))
    shape = np.zeros(n)
    for i, o in enumerate(onsets):
        ibi = (onsets[i + 1] - o) if i + 1 < len(onsets) else mean_ibi
        shape += _pulse(p["kind"], t - o, p["width"], p["notch"], ibi)
    shape /= shape.max()
    phase = rng.uniform(0, 2 * np.pi)
    ppg = (p["dc"]
           + p["polarity"] * p["ac"] * shape
           + p["resp_amp"] * np.sin(2 * np.pi * p["resp_hz"] * t + phase)
           + rng.normal(0.0, p["noise_sd"], n))
    return np.round(ppg).astype(np.float64), dict(seed=seed, **p, n_beats=len(onsets))

def white_noise_ppg(seed=42, fs=50, seconds=30, dc=5.0e5, sd=300.0):
    """Deliberately invalid input (no pulse structure) for quality-gate checks."""
    rng = np.random.default_rng(seed)
    return np.round(dc + rng.normal(0.0, sd, int(fs * seconds))).astype(np.float64)
