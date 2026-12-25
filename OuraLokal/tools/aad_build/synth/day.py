"""Synthetic 24 h ring day driven by a scripted activity schedule.

Produces the minute/30 s series the day models consume (AAD, energy expenditure,
awhr, actinfo emulator): MET per minute, HR per minute, skin temperature,
0x47-style motion columns per 30 s and 27 step-feature codes per 30 s (to be run
through steps_motion_decoder for the stepmotion rows). All levels are generic
textbook values; nothing is taken from a real recording.
"""
import numpy as np

BITS = [10, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8]

DEFAULT_SCHEDULE = [(0, 420, "sleep"), (420, 540, "sedentary"), (540, 600, "walk"), (600, 1020, "sedentary"),
                    (1020, 1065, "cycle"), (1065, 1380, "sedentary"), (1380, 1440, "sleep")]
LEVELS = {
    "sleep":     dict(met=0.9, hr=56.0,  sec=(0, 1),   low=(0, 1),   high=(0, 0),  code=0.00, regular=0),
    "sedentary": dict(met=1.3, hr=72.0,  sec=(0, 4),   low=(0, 6),   high=(0, 0),  code=0.05, regular=0),
    "walk":      dict(met=3.6, hr=98.0,  sec=(24, 31), low=(25, 45), high=(3, 12), code=0.75, regular=1),
    "run":       dict(met=8.5, hr=150.0, sec=(28, 31), low=(20, 40), high=(25, 50), code=0.90, regular=1),
    "cycle":     dict(met=6.5, hr=138.0, sec=(20, 31), low=(15, 35), high=(8, 25), code=0.35, regular=0),
}

def label_at(schedule, minute):
    for a, b, lab in schedule:
        if a <= minute < b: return lab
    return "sedentary"

def synth_day(seed=42, schedule=DEFAULT_SCHEDULE, day_start_ms=1577836800000):
    rng = np.random.default_rng(seed)
    lab = lambda mn: label_at(schedule, mn)
    met = [[mn, float(np.clip(LEVELS[lab(mn)]["met"] + rng.normal(0, 0.15), 0.9, 12.0))] for mn in range(1440)]
    hr = [[mn, float(LEVELS[lab(mn)]["hr"] + rng.normal(0, 3))] for mn in range(1440)]
    temp = [[mn, float(34.5 + (0.6 if lab(mn) == "sleep" else 0.0) + rng.normal(0, 0.05))] for mn in range(0, 1440, 5)]
    motion, codes, code_ts = [], [], []
    for i in range(2880):
        mn = i / 2; L = LEVELS[lab(mn)]
        sec = int(rng.integers(L["sec"][0], L["sec"][1] + 1)); low = int(rng.integers(L["low"][0], L["low"][1] + 1))
        high = int(rng.integers(L["high"][0], L["high"][1] + 1))
        motion.append([mn, 1, sec, 0, 0, 64, L["regular"], low, high])
        codes.append([int((2 ** b - 1) * L["code"] * rng.uniform(0.85, 1.0)) for b in BITS])
        code_ts.append(day_start_ms + 30000 * i)
    return dict(day_start_ms=day_start_ms, schedule=list(schedule), met=met, hr=hr, temp=temp,
                motion=motion, codes=codes, code_ts=code_ts, label_at=lab)
