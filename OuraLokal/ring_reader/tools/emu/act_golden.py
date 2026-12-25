"""Golden cases for the TS port of the activity engine: SYNTHETIC days through the ORIGINAL
libappecore engine (Unicorn emulator) -> test/golden/actinfo_cases.json.
Requires a Python with `unicorn`; torch is not needed.
  python3 act_golden.py [--out FILE] [--seed N]"""
import argparse, os, sys, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'tools', 'aad_build'))
from emu_jni_act import JniEmu
from emu import symbols
from user_profile import act_emu_tuple
ap = argparse.ArgumentParser()
ap.add_argument('--out', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'test', 'golden', 'actinfo_cases.json'))
ap.add_argument('--seed', type=int, default=7)
A = ap.parse_args()
random.seed(A.seed)
EN = symbols['ecore_enable_feature'][0] & ~1
DAY0 = 1577836800
LEV = {'sleep': 0.9, 'sedentary': 1.3, 'walk': 3.6, 'run': 8.5, 'cycle': 6.5}
SCHEDULES = {
  'base':      [(0, 420, 'sleep'), (420, 540, 'sedentary'), (540, 600, 'walk'), (600, 1020, 'sedentary'), (1020, 1065, 'cycle'), (1065, 1380, 'sedentary'), (1380, 1440, 'sleep')],
  'ruhetag':   [(0, 480, 'sleep'), (480, 1400, 'sedentary'), (1400, 1440, 'sleep')],
  'laufen':    [(0, 400, 'sleep'), (400, 420, 'sedentary'), (420, 460, 'run'), (460, 1380, 'sedentary'), (1380, 1440, 'sleep')],
  'viel_gehen':[(0, 420, 'sleep'), (420, 480, 'sedentary'), (480, 600, 'walk'), (600, 900, 'sedentary'), (900, 1020, 'walk'), (1020, 1380, 'sedentary'), (1380, 1440, 'sleep')],
}
def lab(sched, mn):
    for a, b, l in sched:
        if a <= mn < b: return l
    return 'sedentary'
def met_bytes(sched, rng, noise=0.15):
    return bytearray(max(0, min(255, round((LEV[lab(sched, mn)] + rng.gauss(0, noise)) * 10))) for mn in range(1440))
def hist_entry(k):
    return {'eqDistance': 6000 + 300 * k, 'eqDistanceTarget': 8000, 'eqDistanceAverage': 7000, 'moderateMetMinutes': 90 + 5 * k, 'vigorousMetMinutes': 20,
            'sedentaryTimeMinutes': 500, 'moderateTimeMinutes': 40, 'vigorousTimeMinutes': 5, 'sitAlerts': 1, 'targetReached': 1}
def build(name, seed=0, prev='ruhetag', readiness=80, steps=7500, alerts=0, sleeps=1, hist=9, tz=0):
    rng = random.Random(seed)
    sp = [{'sleepPeriodId': 1, 'sleepDateUtcSeconds': DAY0, 'bedtimeStartUtcSeconds': DAY0 - 3600, 'bedtimeStartTimeZone': tz,
           'bedtimeEndUtcSeconds': DAY0 + 7 * 3600, 'bedtimeEndTimeZone': tz}] if sleeps else []
    return {'activityDayTimeSeconds': DAY0, 'activityDayTimeZone': tz, 'ringDayNumber': 100, 'readinessScore': readiness,
            'restRecoveryModeInput': {'restPeriodStarUtcTimeSeconds': 0, 'restPeriodEndUtcTimeSeconds': 0, 'currentMidnightUtcTimeSeconds': DAY0 + 86400},
            'sitAlerts': alerts, 'metCount': 1440, 'ringMet': met_bytes(SCHEDULES[name], rng), 'previousDayMet': met_bytes(SCHEDULES[prev], random.Random(seed + 1000)),
            'stepCount': steps, 'isCompletedDay': True, 'distanceAverage': 8000, 'vigorousTimeAverage': 20, 'addActivityEventCount': 0, 'ppvAddedActivity': [],
            'activityHistorySize': hist, 'activityHistory': [hist_entry(k) for k in range(hist)], 'sleepPeriodCount': len(sp), 'sleepPeriods': sp}
cases = []
def add(name, inp, user):
    e = JniEmu(); e.call(EN, (3,)); e.call(EN, (0x17,))
    e.set_user(*user); r = e.calculate(inp)
    out = {k: (list(v) if isinstance(v, (bytes, bytearray)) else v) for k, v in r.items()}
    inp2 = dict(inp); inp2['ringMet'] = list(inp['ringMet']); inp2['previousDayMet'] = list(inp['previousDayMet']); inp2['ppvAddedActivity'] = [list(p) for p in inp['ppvAddedActivity']]
    cases.append({'name': name, 'user': list(user), 'features': [3, 23], 'input': inp2, 'output': out})
    print(f"{name:40s} score={out['score']} nw={out['nonWearTimeInMinutes']} sed={out['sedentaryTimeInMinutes']} act={out['activeCalories']} tot={out['totalCalories']} eq={out['equivalentWalkingDistanceInMeters']}")
U = act_emu_tuple()
for name in SCHEDULES: add(f'synthetic {name}', build(name, seed=1), U)
base = lambda **kw: build('base', seed=1, **kw)
def part(n, done):
    i = base(); m = bytearray(i['ringMet'])
    for k in range(n, 1440): m[k] = 0
    i['ringMet'] = m; i['metCount'] = n; i['isCompletedDay'] = done; return i
add('teil 900 offen', part(900, False), U); add('teil 900 fertig', part(900, True), U)
add('teil 61 offen', part(61, False), U); add('teil 1439 fertig', part(1439, True), U)
def tail(n):
    i = base(); m = bytearray(i['ringMet'])
    for k in range(1440 - n, 1440): m[k] = 1
    i['ringMet'] = m; return i
add('Ende 140 min Nichttragen', tail(140), U); add('Ende 7 min Nichttragen', tail(7), U)
add('ohne Schlafperioden', base(sleeps=0), U)
i = base(); i['previousDayMet'] = bytearray(1440); add('ohne Vortag', i, U)
add('ohne Historie', base(hist=0), U)
add('Readiness 60', base(readiness=60), U); add('Readiness 95', base(readiness=95), U)
add('Alarme 7', base(alerts=7), U); add('Schritte 0', base(steps=0), U)
add('Nutzer 40/90/1', base(), (40, 90, 1, 0, 1000)); add('Nutzer 33/75/3 mult 120', base(), (33, 75, 3, 0, 120)); add('Nutzer 60/80/2 mult 60', base(), (60, 80, 2, 1, 60))
def synth(seed):
    rnd = random.Random(seed); i = base(); m = bytearray(1440)
    for k in range(1440): m[k] = rnd.choice([9, 9, 9, 10, 11, 12, 13, 15, 20, 30, 45, 60, 80, 1, 0]) if rnd.random() < 0.9 else rnd.randint(0, 255)
    i['ringMet'] = m; i['metCount'] = 1440; return i
for s in range(3): add(f'zufaellig #{s}', synth(s), U)
os.makedirs(os.path.dirname(A.out), exist_ok=True)
json.dump(cases, open(A.out, 'w'))
print('cases:', len(cases), 'bytes:', os.path.getsize(A.out), '->', A.out)
