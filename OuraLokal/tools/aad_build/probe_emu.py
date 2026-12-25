"""AP-1 probe: libappecore.so activity engine (Unicorn emulator) on a synthetic day.
Requires a Python with `unicorn` installed (pip install unicorn); torch is NOT needed.
  python3 probe_emu.py"""
import os, sys, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "ring_reader", "tools", "emu"))
from emu_jni_act import JniEmu
rng = random.Random(42)
LEV = {"sleep": 0.9, "sedentary": 1.3, "walk": 3.6, "cycle": 6.5}
SCHED = [(0, 420, "sleep"), (420, 540, "sedentary"), (540, 600, "walk"), (600, 1020, "sedentary"), (1020, 1065, "cycle"), (1065, 1380, "sedentary"), (1380, 1440, "sleep")]
def lab(mn):
    for a, b, l in SCHED:
        if a <= mn < b: return l
    return "sedentary"
ring = bytearray(max(0, min(255, round((LEV[lab(mn)] + rng.gauss(0, 0.15)) * 10))) for mn in range(1440))
prev = bytearray(max(0, min(255, round((1.2 + rng.gauss(0, 0.1)) * 10))) for _ in range(1440))
hist = [{'eqDistance': 6000 + 300 * k, 'eqDistanceTarget': 8000, 'eqDistanceAverage': 7000, 'moderateMetMinutes': 90 + 5 * k, 'vigorousMetMinutes': 20,
         'sedentaryTimeMinutes': 500, 'moderateTimeMinutes': 40, 'vigorousTimeMinutes': 5, 'sitAlerts': 1, 'targetReached': 1} for k in range(7)]
DAY0 = 1577836800
inp = {'activityDayTimeSeconds': DAY0, 'activityDayTimeZone': 0, 'ringDayNumber': 100, 'readinessScore': 80,
       'restRecoveryModeInput': {'restPeriodStarUtcTimeSeconds': 0, 'restPeriodEndUtcTimeSeconds': 0, 'currentMidnightUtcTimeSeconds': DAY0 + 86400},
       'sitAlerts': 0, 'metCount': 1440, 'ringMet': ring, 'previousDayMet': prev, 'stepCount': 7500, 'isCompletedDay': True,
       'distanceAverage': 8000, 'vigorousTimeAverage': 20, 'addActivityEventCount': 0, 'ppvAddedActivity': [],
       'activityHistorySize': 7, 'activityHistory': hist, 'sleepPeriodCount': 1,
       'sleepPeriods': [{'sleepPeriodId': 1, 'sleepDateUtcSeconds': DAY0, 'bedtimeStartUtcSeconds': DAY0 - 3600, 'bedtimeStartTimeZone': 0,
                         'bedtimeEndUtcSeconds': DAY0 + 7 * 3600, 'bedtimeEndTimeZone': 0}]}
e = JniEmu(); e.set_user(35, 75, 2, 0, 1000)
res = e.calculate(inp)
keys = ['score', 'activeCalories', 'totalCalories', 'targetCalories', 'equivalentWalkingDistanceInMeters', 'targetDistanceInMeters', 'metersToTarget',
        'sedentaryTimeInMinutes', 'restingTimeInMinutes', 'nonWearTimeInMinutes', 'lightActivityTimeInMinutes', 'moderateActivityTimeInMinutes', 'vigorousActivityTimeInMinutes',
        'inactivityAlertCount', 'sevenDayTargetScore', 'twentyFourHourInactiveAlertScore', 'sevenDayRestScore', 'twentyFourHourInactiveTimeScore', 'sevenDayExerciseFrequencyScore', 'sevenDayExerciseAmountScore']
print({k: res[k] for k in keys if k in res})
cls = res['setActivityClassPer5Minutes']
from collections import Counter; print("class per 5 min:", dict(Counter(cls)))
ok = all(k in res for k in keys) and 0 <= res['score'] <= 100 and len(cls) == 288
print("\nVERDICT emu(actinfo):", "FEASIBLE" if ok else "NEEDS WORK")
