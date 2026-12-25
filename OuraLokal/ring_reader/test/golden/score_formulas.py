#!/usr/bin/env python3

"""
Oura 0-100 Score-Formeln, rekonstruiert aus libappecore.so (armeabi-v7a, Thumb-2).
Phase 3 des iPhone-Nachbaus. Reine Arithmetik -> nativ in TS/Swift reimplementierbar.

QUELLE (alle Adressen = virtuelle Adr. in libappecore.so):
  get_activity_score_raw            @ 0x896bc  (0x1a6c B) -> ACTIVITY 7 Roh-Contributor
                                                             [c0-c4 + c6 EXAKT, c5 fast]
  actinfo_get_default_met_values_for_categories @ 0x867d0 (0xc8 B) -> MET-Schwellen [EXAKT]
  get_activity_score_from_raw_100   @ 0x8b128  (0x120 B)  -> ACTIVITY total-combine   [EXAKT]
  sleep_timing_score_calculate      @ 0xb9ac4  (0x190 B)  -> SLEEP timing-contributor  [EXAKT]
  ecore_sleep_score_calculate       @ 0xa3ba0  (Body)     -> SLEEP contributors+total  [EXAKT Algo+Tabellen]
    -> lokaler Helper                @ 0xa3d68            -> Contributor-Loop
  ecore_sleep_score_init_limits     @ 0xa39cc  (0xcc B)   -> alters-personalisierte Limits (sl0/1/2)

Disassembliert mit capstone 5.0.7 (CS_MODE_THUMB). Alle Gewichte sind Inline-VFP-
Immediates bzw. .rodata/.data-Tabellen, die hier verifiziert extrahiert wurden.
"""

ACTIVITY_WEIGHTS = [25, 15, 10, 10, 15, 10, 15]

def activity_score_from_raw(raw, feature23=True):
    """raw = 7 Contributor-Scores in [0..100] (Ausgabe von get_activity_score_raw).
    Rueckgabe: total (0-100) + die 6 Anzeige-Contributor."""
    assert len(raw) == 7
    total_fx_f = sum(raw[i] * ACTIVITY_WEIGHTS[i] for i in range(7))
    total_fx = int(total_fx_f + 0.5)
    disp_fx = [max(int(raw[i] * 100.0), 100) for i in range(5)]
    if feature23:
        v = (raw[6] * 15.0 + raw[5] * 10.0) / 25.0
    else:
        v = (raw[5] + raw[6]) * 0.5
    disp_fx.append(max(int(v * 100.0), 100))
    return {"total_fx": total_fx,
            "total": total_fx / 100.0,
            "contributors": [c / 100.0 for c in disp_fx]}

def _interp(x_lo, x_hi, y_lo, y_hi, x):
    if x_hi == x_lo:
        return y_lo
    r = y_lo + (x - x_lo) * (y_hi - y_lo) / (x_hi - x_lo)
    return max(0.0, min(100.0, r))

def sleep_timing_score(flag, bedtime, midsleep):
    narrow = 1 <= flag <= 6
    s10 = 30.0 if narrow else 45.0
    s4  = -30.0 if narrow else -45.0
    s6  = float(bedtime) if narrow else 180.0
    s8  = s4 - 150.0
    mid = float(midsleep)
    s12 = s6 + s8

    if not (s12 < mid):
        s8b = s6 + (s8 - 130.0)
        if not (s8b > mid):
            return _interp(s8b, s12, 0.0, 25.0, mid)

    s14 = s6 + s4
    if not (s14 < mid):
        if not (s12 > mid):
            return _interp(s12, s14, 25.0, 100.0, mid)

    s8c = s6 + s10
    if not (s14 > mid):
        if not (s8c < mid):
            return _interp(s14, s8c, 100.0, 100.0, mid)

    s14b = s10 + 150.0
    s12b = s6 + s14b
    if not (s8c > mid):
        if not (s12b < mid):
            return _interp(s8c, s12b, 100.0, 25.0, mid)

    if s12b > mid:
        return 0.0
    s4d = s14b + 130.0
    s6d = s6 + s4d
    if s6d < mid:
        return 0.0
    return _interp(s12b, s6d, 25.0, 0.0, mid)

Y_ANCHORS = [0, 25, 95, 100]
SLEEP_WEIGHTS = [35, 10, 10, 10, 10, 5, 5, 5, 10]

SLEEP_BP_STATIC = {
    3: [30, 60, 90, 95],
    4: [60, 28, 2, 0],
    5: [240, 128, 16, 0],
    6: [80, 50, 25, 15],
    7: [96, 48, 16, 0],
    8: [390, 240, 100, 90],
}

def sleep_init_limits(age):
    """ecore_sleep_score_init_limits(u8 age): personalisierte Breakpoints sl0/1/2.
    Exakt aus 0xa39cc dekodiert (Integer-Arithmetik wie im Binary)."""
    r4 = 0x1e6 - ((age * 0x1c5) >> 8)
    r2 = max(0x6d - ((age * 0x117) >> 8), 0x14)
    r3 = max(0x72 - ((age * 0x155) >> 9), 0x3c)

    bp0 = [0,
           (0x80 + (r4 << 7)) >> 8,
           (r4 * 0x12e + 0x80) >> 8,
           (5 * r4 + 2) >> 2]

    bp1 = [0, (r2 * 0x54 + 0x80) >> 8, (r2 * 0x12e + 0x80) >> 8, 0x96]

    bp2 = [0, (r3 * 0x54 + 0x80) >> 8, (r3 * 0x131 + 0x80) >> 8, 0x96]
    return {0: bp0, 1: bp1, 2: bp2}

def sleep_contributor(metric, breakpoints, y=Y_ANCHORS):
    """Stueckweise-lineare Interpolation metric -> Score[0..100] durch 4 Kontrollpunkte.
    Reproduziert die Loop-Interpolation c = y_lo + (y_hi-y_lo)*(m-x_lo)/(x_hi-x_lo)."""
    pts = sorted(zip(breakpoints, y), key=lambda p: p[0])
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    if metric <= xs[0]:
        c = ys[0]
    elif metric >= xs[-1]:
        c = ys[-1]
    else:
        for k in range(len(xs) - 1):
            if xs[k] <= metric <= xs[k + 1]:
                c = ys[k] + (ys[k + 1] - ys[k]) * (metric - xs[k]) / (xs[k + 1] - xs[k])
                break
    return int(max(0, min(100, round(c))))

def sleep_total_from_subscores(sub):
    """sub = 9 Sub-Scores c0..c8 in [0,100] -> (total, 7 Anzeige-Contributor)."""
    assert len(sub) == 9
    fp = sum(SLEEP_WEIGHTS[i] * sub[i] for i in range(9))
    total = (fp + 50) // 100

    def merge(c):
        return ((3 + 2 * c) & 0xff) * 0xab >> 10
    restful = merge(sub[5]) + merge(sub[6]) + merge(sub[7])
    disp = [sub[0], sub[1], sub[2], sub[3], sub[4], min(100, restful), sub[8]]
    disp = [min(100, max(1, c)) for c in disp]
    return {"total": total, "contributors": disp}

def _uidiv_round(num, den):
    """round(num/den) wie im Binary (uidiv mit Vorab-Add den/2)."""
    den = max(den, 1)
    return (num + den // 2) // den

def sleep_metrics_from_epochs(a, b, c, d, e, f, g, h, i, j, k):
    """Exakte Metrik-Ableitung aus den 12 Roh-Args (Dauern in 30s-Epochen)."""
    m0 = ((b + 1) + c + d) >> 1
    m1 = (b + 1) >> 1
    m2 = (d + 1) >> 1
    fp = max(m0, 60)
    m3 = _uidiv_round(m0 * 100, a // 2)
    m4 = abs(((e + 1) >> 1) - 15)
    m5 = _uidiv_round(f * 6720, fp)
    m6 = _uidiv_round(g * 50,   fp)
    m7 = _uidiv_round(h * 6720, fp)
    m8 = abs(i - 90)
    return [m0, m1, m2, m3, m4, m5, m6, m7, m8]

def sleep_score_end_to_end(total_min, rem_min, deep_min, tib_min, latency_min,
                           midsleep_min, age,
                           restfulness_sub=(70, 70, 70), chronotype_flag=0,
                           bedtime=0.0):
    """End-zu-End Sleep-Score aus realen Nacht-Kennwerten (Minuten).
    restfulness_sub = die 3 Bewegungs-Sub-Scores (nicht aus Aggregat ableitbar)."""
    light_min = max(0, total_min - rem_min - deep_min)

    a = tib_min * 2; b = rem_min * 2; c = light_min * 2; d = deep_min * 2; e = latency_min * 2
    m = sleep_metrics_from_epochs(a, b, c, d, e, 0, 0, 0, 0, chronotype_flag, 0)
    L = sleep_init_limits(age)
    sub = [
        sleep_contributor(m[0], L[0]),
        sleep_contributor(m[1], L[1]),
        sleep_contributor(m[2], L[2]),
        sleep_contributor(m[3], SLEEP_BP_STATIC[3]),
        sleep_contributor(m[4], SLEEP_BP_STATIC[4]),
        restfulness_sub[0], restfulness_sub[1], restfulness_sub[2],
        int(round(sleep_timing_score(chronotype_flag, bedtime, midsleep_min))),
    ]
    res = sleep_total_from_subscores(sub)
    res["subscores"] = {"total": sub[0], "rem": sub[1], "deep": sub[2], "eff": sub[3],
                        "latency": sub[4], "restful_subs": sub[5:8], "timing": sub[8]}
    res["metrics"] = m
    return res

ACT_Y = [0.0, 25.0, 95.0, 100.0]
ACT_X = {
    0: [0.0, 1.0, 5.0, 6.0],
    1: [1020.0, 955.0, 400.0, 300.0],
    2: [10.0, 5.0, 1.0, 0.0],
    3: [0.0, 0.5, 2.8, 4.0],
    4: [0.0, 150.0, 850.0, 2000.0],
    5: [0.0, 0.5, 1.0, 2.0],
    6: [9.0, 7.0, 3.0, 2.0],
}

ACT_VOLUME_WEIGHTS = [19.0, 42.0, 77.0, 109.0, 134.0, 153.0, 166.0]

def actinfo_default_met_values(age, gender):
    """actinfo_get_default_met_values_for_categories(u8 age, actinfo_gender, out*) @0x867d0
    [VOLL EXAKT] - NEON-Code, d-Register = 2 x f32 (Lane0=vigorous, Lane1=moderate).
      a       = |age - 25|                          (vcvt.f64.u32 / vadd -25.0 / vabs)
      gender1 : v,m = 7.72 - 0.050*a , 4.11 - 0.020*a     (Basen @0x86880, Slopes @0x86870)
      gender2 : v,m = 8.52 - 0.041*a , 4.40 - 0.017*a     (Basen @0x86878, Slopes @0x86868)
      gender3 : Mittelwert beider (vmul mit d17=0x3f000000=0.5)
      sonst   : schreibt nichts (out bleibt 0)
    Ausgabe (3 floats):
      out[0] = 1.8 + (m - 1.8) * 0.275
      out[1] = m + (v - m) * 0.2
      out[2] = 1.8 + (v - 1.8) * 1.25
    """
    a = abs(float(age) - 25.0)
    if gender == 1:
        v, m = 7.72 - 0.050 * a, 4.11 - 0.020 * a
    elif gender == 2:
        v, m = 8.52 - 0.041 * a, 4.40 - 0.017 * a
    elif gender == 3:
        v = ((7.72 - 0.050 * a) + (8.52 - 0.041 * a)) * 0.5
        m = ((4.11 - 0.020 * a) + (4.40 - 0.017 * a)) * 0.5
    else:
        return [0.0, 0.0, 0.0]
    return [1.8 + (m - 1.8) * 0.275,
            m + (v - m) * 0.2,
            1.8 + (v - 1.8) * 1.25]

def _act_interp(idx, x):
    """Stueckweise-lineare Contributor-Kurve wie im Binary (monoton steigende ODER
    fallende x-Tabelle; das Binary waehlt das Segment per Compare-Kette)."""
    xs, ys = ACT_X[idx], ACT_Y
    asc = xs[-1] > xs[0]

    seg = None
    for i in range(1, 4):
        lo, hi = xs[i - 1], xs[i]
        if (asc and x <= hi) or ((not asc) and x >= hi):
            seg = i
            break
    if seg is None:
        return 100.0
    if (asc and x <= xs[0]) or ((not asc) and x >= xs[0]):
        return ys[0]
    y = ys[seg - 1] + (ys[seg] - ys[seg - 1]) * (x - xs[seg - 1]) / (xs[seg] - xs[seg - 1])
    return min(y, 100.0)

def _has_data(d):
    """cmn-Idiom @0x89736 / 0x89778: Summe der 6 u16-Felder != 0."""
    return (d["target_progress"] + d["inactive_minutes"] + d["met_min_medium"]
            + d["met_min_high"] + d["minutes_medium"] + d["minutes_high"]) != 0

def _coverage(valid_days):
    """s10 = clamp(valid/7, 0, 1); wenn 0 -> 1  (0x897b8..0x897f6)."""
    c = valid_days * (1.0 / 7.0)
    c = min(c, 1.0)
    if c < 0:
        c = 0.0
    return c if c != 0.0 else 1.0

def _is_rest_day(d):
    """Ruhetag-Praedikat, identisch in c5 (0x8ab36/0x8ab7e) und c6 (0x8ad48):
       minutes_high <= 14  AND  (minutes_medium+minutes_high) <= 84
       AND  2*target_progress < target_reference."""
    if d["minutes_high"] > 14:
        return False
    if d["minutes_medium"] + d["minutes_high"] > 84:
        return False
    return 2 * d["target_progress"] < d["target_reference"]

def activity_raw_contributors(today, history, met_medium, met_high):
    """history = Liste von 9 Tages-Records (Index 0 = aeltester, 8 = gestern),
    today = heutiger Record. met_medium/met_high = die beiden MET-Schwellen aus
    actinfo_get_default_met_values_for_categories(age, gender) (alters-/geschlechts-
    abhaengig, Werte NICHT in dieser Datei rekonstruiert -> als Parameter).
    Rueckgabe: 7 Roh-Contributor in [0..100]."""
    assert len(history) == 9
    win = history[3:] + [today]
    valid = [d for d in win if _has_data(d)]

    met = 0
    nval = 0
    for d in history[3:]:
        if not _has_data(d):
            continue
        nval += 1
        f = d["goal_met_flag"]
        if f == 1:
            met += 1
        elif f == 0 and d["target_progress"] >= d["daily_target"]:
            met += 1
    if _has_data(today):
        f = today["goal_met_flag"]
        ok = (f == 1) or (f == 0 and today["target_progress"] >= today["daily_target"])
        if ok:
            met += 1; nval += 1
        elif nval <= 1 and met == 0:
            nval += 1; met += 1; nval += 1
        else:
            nval += 1
    x0 = met / _coverage(nval) if nval > 0 else met
    c0 = 0.0 if x0 <= 0 else _act_interp(0, x0)

    v = today["inactive_minutes"]
    c1 = 0.0 if (v >> 2) > 0xfe else _act_interp(1, float(v))

    a = today["inactivity_alerts"]
    c2 = 0.0 if a > 9 else _act_interp(2, float(a))

    thr_med = (met_medium - 1.5) * 45.0
    thr_high = (met_high - 1.5) * 10.0
    def _is_training(d):
        return (float(d["met_min_medium"] + d["met_min_high"]) >= thr_med
                or float(d["met_min_high"]) >= thr_high)
    tdays = 0
    nval = 0
    for d in history[3:]:
        if not _has_data(d):
            continue
        nval += 1
        if _is_training(d):
            tdays += 1
    if _has_data(today):
        if _is_training(today):
            tdays += 1; nval += 1
        elif nval <= 1 and tdays == 0:
            nval += 1; tdays += 1; nval += 1
        else:
            nval += 1
    x3 = tdays / _coverage(nval) if nval > 0 else tdays
    c3 = 0.0 if x3 <= 0 else _act_interp(3, x3)

    acc = 0.0
    k = 0
    for d in win:
        if not _has_data(d):
            continue
        acc += float(d["met_min_medium"] + d["met_min_high"]) * ACT_VOLUME_WEIGHTS[k]
        k += 1
    x4 = acc / 100.0
    if k > 0:
        x4 /= _coverage(k)
    c4 = 0.0 if x4 <= 0 else _act_interp(4, x4)

    rest = sum(1 for d in win if _is_rest_day(d))
    c5 = 0.0 if rest == 0 else _act_interp(5, float(rest))

    since = 1
    for d in reversed(history):
        if _is_rest_day(d):
            break
        since += 1
    since = min(since, 10)
    c6 = 0.0 if since > 8 else _act_interp(6, float(since))

    return [c0, c1, c2, c3, c4, c5, c6]

def activity_score_end_to_end(today, history, met_medium=None, met_high=None,
                              feature23=True, age=None, gender=1):
    """Komplette Kette get_activity_score_raw -> get_activity_score_from_raw_100.
    Ohne met_medium/met_high werden die Schwellen exakt wie im Binary aus
    (age, gender) hergeleitet; age default = today['age'] falls gesetzt."""
    if met_medium is None or met_high is None:
        a = age if age is not None else today.get("age", 34)
        mv = actinfo_default_met_values(a, gender)
        met_medium, met_high = mv[1], mv[2]
    raw = activity_raw_contributors(today, history, met_medium, met_high)
    res = activity_score_from_raw(raw, feature23=feature23)
    res["raw"] = raw
    return res

def act_day(target_progress=0, daily_target=0, inactive_minutes=0,
            met_min_medium=0, met_min_high=0, inactivity_alerts=0,
            target_reference=0, minutes_medium=0, minutes_high=0, goal_met_flag=0):
    """Bequemer Konstruktor fuer einen 0x18-Byte Tages-Record."""
    return dict(target_progress=target_progress, daily_target=daily_target,
                inactive_minutes=inactive_minutes, met_min_medium=met_min_medium,
                met_min_high=met_min_high, inactivity_alerts=inactivity_alerts,
                target_reference=target_reference, minutes_medium=minutes_medium,
                minutes_high=minutes_high, goal_met_flag=goal_met_flag)

READINESS_W_NORMAL = [0.15, 0.25, 0.10, 0.10, 0.15, 0.10, 0.00, 0.15, 0.00]
READINESS_W_TEMP   = [0.12, 0.20, 0.07, 0.07, 0.14, 0.04, 0.22, 0.14, 0.00]
READINESS_SLOT2W   = [0, 1, 2, 3, 4, 6, 5, 7, 8]
AF_WEIGHT_FACTORS  = [0.02, 0.05, 0.08, 0.11, 0.15, 0.18, 0.22, 0.30,
                      0.38, 0.48, 0.55, 0.63, 0.71, 0.72]

RECOVERY_BASELINE_SEED = [(720, 80), (0, 360), (480, 160), (2880, 480), (8000, 8000),
                          (160, 64), (3840, 1600), (29360, 400), (4400, 2000)]

def baseline_real(raw):
    """1/8-Festkomma -> realer Wert (belegt: vmov.f32 s0,#0.125 an allen Lesestellen)."""
    return raw * 0.125

def recovery_default_baselines(age):
    """Die 9 (mean, dev) Paare in realen Einheiten. idx1 (sleep_time) ist alters-
    abhaengig: mean = 506 - 1.77*Alter [Minuten]."""
    out = [(baseline_real(m), baseline_real(d)) for m, d in RECOVERY_BASELINE_SEED]
    out[1] = (506.0 - 1.77 * age, out[1][1])
    return out

def _z(value, mean, dev):
    return 0.0 if dev == 0 else (value - mean) / dev

def _clamp_contrib(x):
    """clamp(round(x), 1, 100) - das Muster am Ende jedes Contributors."""
    return max(1, min(100, int(round(x))))

def af_weighted_mean(values):
    """Recency-gewichteter Mittelwert ueber bis zu 14 Tage (aeltester zuerst).
    Werte < 1 werden in Zaehler UND Nenner uebersprungen (0xb3db4-Muster)."""
    num = den = 0.0
    n = min(len(values), 14)
    off = 14 - n
    for i in range(n):
        v = values[i]
        if v < 1:
            continue
        w = AF_WEIGHT_FACTORS[off + i]
        num += v * w
        den += w
    return num / den if den > 0 else 0.0

def rc_previous_night(sleep_score, mean, dev):
    return _clamp_contrib(85.0 + 12.5 * _z(sleep_score, mean, dev))

def rc_sleep_balance(sleep_time_14d, mean, dev):
    return _clamp_contrib(85.0 + 15.0 * _z(af_weighted_mean(sleep_time_14d), mean, dev))

def rc_prev_day_activity(z_eq, z_vig, z_sed):
    return _clamp_contrib(85.0 - 6.0 * (z_eq + z_vig + z_sed))

def rc_activity_balance(value, mean):
    if mean == 0:
        return 0
    return _clamp_contrib(100.0 - 60.0 * abs((value - mean) / mean + 0.25))

def rc_resting_hr(rhr, mean, dev):
    z = _z(rhr, mean, dev)
    return _clamp_contrib(87.5 - 30.0 * z if z > -1.0 else 116.0 + 16.0 * z)

def rc_temperature(temp_c100, mean_raw, dev_raw):
    """temp_c100 = Temperatur in 1/100 Grad C (z.B. 3670 = 36.70).
    mean_raw/dev_raw = die int16-Rohwerte aus state+0x4e / state+0x60."""
    dev = dev_raw * 0.125 / 100.0
    if dev == 0:
        return 0
    temp = temp_c100 / 100.0
    if temp == 0 or temp >= 43.0:
        return 0
    mean = mean_raw * 0.125 / 100.0
    z = (temp - mean) / dev
    if z > 0.15:
        score = 105.0 - 25.0 * z
    elif z < -0.5:
        score = 105.0 + 10.0 * z
    else:
        score = 100.0
    return _clamp_contrib(score)

def rc_recovery_index(rhr_time_min, mean, dev):
    return _clamp_contrib(85.0 + 15.0 * _z(rhr_time_min, mean, dev))

def rc_hrv_balance(rmssd_ms, mean, dev):
    import math
    z = _z(math.log2(rmssd_ms) * 100.0, mean, dev)
    if z <= 0.0:
        score = 85.0 + 42.5 * z
    elif z <= 1.0:
        score = 85.0 + 16.0 * z
    else:
        score = 117.0 - 16.0 * z
    return _clamp_contrib(score)

def readiness_combine(c, weights):
    """c = [c1..c9] (0 = nicht verfuegbar). Exakt 0xb53e8."""
    assert len(c) == 9
    num = den = 0.0
    for slot in range(9):
        v = c[slot]
        if v < 1:
            continue
        w = weights[READINESS_SLOT2W[slot]]
        num += v * w
        den += w
    if den <= 0:
        return 0
    return min(100, int(round(num / den)))

def _readiness_compress(score):
    """Kompression der Extrembereiche (0xb4846 / 0xb487a)."""
    if score >= 81:
        return int(round(80.0 + (score - 80) / 5.0))
    if score <= 19:
        return int(round(20.0 - (20 - score) * 0.5))
    return score

def readiness_total(c):
    """KORREKTUR ggue. der ersten Lesart: der temperatur-lastige 2. Pass laeuft
    NICHT immer. Beide Codepfade (0xb480c..0xb48c0 und 0xb4934..0xb4950) pruefen
    denselben Gate:
        temp_contrib = c[5]   (Slot 6 = [fp+6])
        nur wenn 1 <= temp_contrib <= 74  (cmp #0x4a) laeuft Pass 2,
        und dann ist das Ergebnis min(pass1, kompr(pass2)).
        Sonst bleibt es bei Pass 1.
    D.h. die Temperatur wirkt ausschliesslich als ABWERTUNG bei erhoehter/
    erniedrigter Koerpertemperatur - im Normalfall (Contributor > 74) ist sie
    komplett wirkungslos (Gewicht 0 im Normalvektor)."""
    p1 = readiness_combine(c, READINESS_W_NORMAL)
    temp_contrib = c[5]
    if 1 <= temp_contrib <= 74:
        p2 = _readiness_compress(readiness_combine(c, READINESS_W_TEMP))
        return {"total": min(p1, p2), "pass_normal": p1, "pass_temp": p2,
                "two_pass": True, "contributors": c}
    return {"total": p1, "pass_normal": p1, "pass_temp": None,
            "two_pass": False, "contributors": c}

if __name__ == "__main__":
    print("=== 1) ACTIVITY combine (get_activity_score_from_raw_100) ===")

    a = activity_score_from_raw([100.0]*7)
    print(" raw=all 100 -> total_fx", a["total_fx"], "-> Score", a["total"], "(erwartet 100)")
    a = activity_score_from_raw([95.0]*7)
    print(" raw=all 95  -> total_fx", a["total_fx"], "-> Score", a["total"], "(erwartet 95)")
    assert activity_score_from_raw([100.0]*7)["total"] == 100.0
    assert activity_score_from_raw([95.0]*7)["total"] == 95.0
    a = activity_score_from_raw([95.0, 100.0, 90.0, 100.0, 98.0, 100.0, 92.0])
    print(" gemischt    -> Score", a["total"], " Contributor:", [round(c) for c in a["contributors"]])

    print("\n=== 2) SLEEP TIMING (sleep_timing_score_calculate), Default-Fenster ===")
    for mid in [-200, -145, -15, 100, 135, 180, 225, 300, 375, 505, 560]:
        print(f"   midsleep={mid:5}: {sleep_timing_score(0, 0.0, mid):6.1f}")

    print("\n=== 3) SLEEP init_limits (alters-personalisierte Breakpoints) ===")
    for age in (25, 35, 55):
        L = sleep_init_limits(age)
        print(f"   age={age}: sl0(total)={L[0]}  sl1={L[1]}  sl2={L[2]}")

    print("\n=== 4) SLEEP contributor-interp (statische Breakpoints) ===")
    print("   sl3 (eff. [30,60,90,95]) metric=92 ->", sleep_contributor(92, SLEEP_BP_STATIC[3]))
    print("   sl8 ([390,240,100,90])   metric=110->", sleep_contributor(110, SLEEP_BP_STATIC[8]))

    print("\n=== 5) SLEEP total (gewichtete Summe) ===")

    print("   alle Sub=70 ->", sleep_total_from_subscores([70]*9)["total"], "(erwartet 70)")
    print("   alle Sub=85 ->", sleep_total_from_subscores([85]*9)["total"], "(erwartet 85)")

    print("\n=== 6) ACTIVITY RAW: Contributor-Kurven (get_activity_score_raw) ===")
    print("  c0 Ziel-Tage      ", [(x, round(_act_interp(0, x), 1)) for x in (0, 1, 3, 5, 6, 7)])
    print("  c1 inaktive Min   ", [(x, round(_act_interp(1, x), 1)) for x in (1020, 955, 700, 400, 300, 200)])
    print("  c2 Inakt.-Alarme  ", [(x, round(_act_interp(2, x), 1)) for x in (10, 7, 5, 3, 1, 0)])
    print("  c3 Trainingstage  ", [(x, round(_act_interp(3, x), 1)) for x in (0, 0.5, 1.5, 2.8, 4, 5)])
    print("  c4 Volumen        ", [(x, round(_act_interp(4, x), 1)) for x in (0, 150, 500, 850, 2000)])
    print("  c5 Ruhetage       ", [(x, round(_act_interp(5, x), 1)) for x in (0, 0.5, 1, 2, 3)])
    print("  c6 Tage seit Ruhe ", [(x, round(_act_interp(6, x), 1)) for x in (9, 8, 7, 5, 3, 2, 1)])

    assert abs(_act_interp(1, 955.0) - 25.0) < 1e-6
    assert abs(_act_interp(1, 400.0) - 95.0) < 1e-6
    assert abs(_act_interp(4, 850.0) - 95.0) < 1e-6
    assert abs(_act_interp(3, 2.8) - 95.0) < 1e-6
    assert abs(_act_interp(6, 7.0) - 25.0) < 1e-6
    assert _act_interp(2, 0.0) == 100.0 and _act_interp(2, 10.0) == 0.0

    print("\n=== 7) MET-Schwellen (actinfo_get_default_met_values_for_categories) ===")
    for ag in (25, 34, 45, 60):
        mv = actinfo_default_met_values(ag, 1)
        print(f"   age={ag} gender=1 -> out={[round(x,3) for x in mv]}"
              f"   c3-Schwellen: med={(mv[1]-1.5)*45:.1f}  high={(mv[2]-1.5)*10:.1f} MET-min")
    assert actinfo_default_met_values(25, 1)[2] == 1.8 + (7.72 - 1.8) * 1.25
    assert actinfo_default_met_values(99, 9) == [0.0, 0.0, 0.0]

    print("\n=== 8) READINESS Baselines (recovery_init Seeds, 1/8-Festkomma) ===")
    B = recovery_default_baselines(34)
    nm = ["sleep_score", "sleep_time", "resting_hr", "resting_hr_time", "eq_distance",
          "vigorous", "sedentary", "TEMPERATUR", "hrv(log2*100)"]
    for i, (n, (m, d)) in enumerate(zip(nm, B)):
        print(f"   [{i}] {n:16s} mean={m:8.2f}  dev={d:7.2f}")
    assert B[7] == (3670.0, 50.0)
    assert B[0] == (90.0, 10.0) and B[2] == (60.0, 20.0)

    print("\n=== 9) READINESS Temperatur-Contributor (0xb4fd0) ===")
    for t in (3670, 3690, 3720, 3770, 3850, 3640, 3600, 3550):
        print(f"   {t/100:5.2f} C  z={(t/100-36.70)/0.50:+5.2f} -> {rc_temperature(t,29360,400):3d}")
    assert rc_temperature(3670, 29360, 400) == 100
    assert rc_temperature(3677, 29360, 400) == 100
    assert rc_temperature(3645, 29360, 400) == 100
    assert rc_temperature(3770, 29360, 400) == 55
    assert rc_temperature(3570, 29360, 400) == 85
    assert rc_temperature(0, 29360, 400) == 0
    assert rc_temperature(4300, 29360, 400) == 0

    print("\n=== 10) READINESS Contributor-Kurven ===")
    print("   Ruhepuls (mean 60, dev 20):",
          [(hr, rc_resting_hr(hr, 60, 20)) for hr in (70, 60, 55, 49, 40, 35)])
    print("   HRV      (mean 550,dev 250):",
          [(r, rc_hrv_balance(r, 550, 250)) for r in (25, 40, 55, 70, 100)])
    print("   Vorige Nacht (mean 90,dev 10):",
          [(s, rc_previous_night(s, 90, 10)) for s in (90, 80, 70, 60)])

    print("\n=== 11) READINESS Temperatur-Gate (2. Pass) ===")
    base = [60, 70, 82, 76, 100, 100, 88, 87, 0]
    for tc in (100, 90, 74, 55, 30):
        cc = list(base); cc[5] = tc
        rr = readiness_total(cc)
        print(f"   Temp-Contributor {tc:3d} -> 2.Pass={str(rr['two_pass']):5s} "
              f"p1={rr['pass_normal']} p2={rr['pass_temp']} -> Total {rr['total']}")
    assert readiness_total([60,70,82,76,100,100,88,87,0])["two_pass"] is False
    assert readiness_total([60,70,82,76,100, 55,88,87,0])["two_pass"] is True
