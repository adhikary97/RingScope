"""Canonical placeholder user profile — mirrors ring_reader/src/config/userProfile.ts.

Both files feed the same regeneration; keep numerically identical.
Do NOT hard-code the positional vectors at call sites; use the helpers.

Sex flag conventions differ per model:
  - Most ML models (WHR, ECORE, SleepNet, illness): m = 1, f = 0
  - Oura raw ``biological_sex`` field: m = 2, f = 1
"""

import math
from types import MappingProxyType

USER_PROFILE = MappingProxyType({
    "age": 35,
    "sex": "M",
    "biological_sex": 2,
    "weight_kg": 75.0,
    "height_m": 1.75,
    "height_cm": 175.0,
    "bmi": 75.0 / (1.75 ** 2),
    "resting_hr": 60.0,
    "resting_hr_dev": 3.0,
    "hrv_ms": 55.0,
    "hrv_dev": 8.0,
    "ring_size": 8,
    "day_of_week": 4,
})

_ALGO_SEX_M = 1

def whr_demo_list():
    p = USER_PROFILE
    return [float(_ALGO_SEX_M), float(p["age"]), p["weight_kg"],
            p["height_cm"], p["bmi"], p["resting_hr"]]

def whr_demo_tensor():
    import torch
    return torch.tensor(whr_demo_list(), dtype=torch.float32)

def ee_reference_list():

    p = USER_PROFILE
    ee_sex = 1.0 if p["sex"] == "M" else -1.0
    return [ee_sex, p["height_m"], float(p["age"]),
            p["weight_kg"], float(p["ring_size"])]

def ee_reference_tensor():
    import torch
    return torch.tensor(ee_reference_list(), dtype=torch.float32)

def sleepnet_scalars():
    p = USER_PROFILE
    return [float(p["age"]), p["weight_kg"], float(_ALGO_SEX_M), -1.0, -1.0]

def cva_oracle_demographics():
    p = USER_PROFILE
    return [float(_ALGO_SEX_M), p["height_m"], float(p["age"]),
            float(p["ring_size"]), p["weight_kg"]]

def act_emu_tuple():
    p = USER_PROFILE
    return (int(p["age"]), int(p["weight_kg"]), int(p["biological_sex"]), 0, 1000)

def aad_user_list():
    p = USER_PROFILE
    return [float(p["age"]), math.nan, p["height_m"], p["weight_kg"]] + [math.nan] * 10

def v2_scalars():
    p = USER_PROFILE
    return [int(p["age"]), int(round(p["bmi"])), int(_ALGO_SEX_M)]

def illness_kwargs(include_day=False):
    import torch
    p = USER_PROFILE
    kw = dict(
        age=torch.tensor([[float(p["age"])]]),
        BMI=torch.tensor([[round(p["bmi"])]]),
        sex=torch.tensor([[float(_ALGO_SEX_M)]]),
        resting_hr_avg=torch.tensor([[p["resting_hr"]]]),
        resting_hr_dev=torch.tensor([[p["resting_hr_dev"]]]),
        hrv_avg=torch.tensor([[p["hrv_ms"]]]),
        hrv_dev=torch.tensor([[p["hrv_dev"]]]),
    )
    if include_day:
        kw["day_of_week"] = torch.tensor([[float(p["day_of_week"])]])
    return kw
