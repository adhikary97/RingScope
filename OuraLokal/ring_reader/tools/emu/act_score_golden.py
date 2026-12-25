"""Emulator-Orakel für den Activity-Score-Fuzz (4000 Zustände wie in test/ecoreActivityScore.test.ts):
Feature 3 an, Feature 23 je Fall, Baseline = (today.targetReference, 20), 9 Historientage per activity_score_update_history,
dann activity_score_calculate_100(today, out, 400). Ausgabe: test/golden/activity_fuzz_emu.json (Fälle + fx/raw/disp)."""
import json, struct, sys, math
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emu_jni_act import JniEmu
from emu import symbols
from unicorn import *
from unicorn.arm_const import *
S_ = lambda n: symbols[n][0] & ~1
EN = S_('ecore_enable_feature'); DIS = S_('ecore_disable_feature')
SET_SL = S_('_Z26actinfo_set_stateless_modeb'); SC_SL = [v[0] & ~1 for k, v in symbols.items() if k.startswith('_Z33activity_score_set_stateless_mode')][0]
MET_SL = [v[0] & ~1 for k, v in symbols.items() if 'met_set_stateless_mode' in k][0]
BASE = S_('_Z46activity_score_set_stateless_baseline_averagesjj'); UPD = S_('_Z29activity_score_update_historyP22activity_score_input_t')
CALC = S_('_Z28activity_score_calculate_100P22activity_score_input_tP23activity_score_output_tj'); RAW = S_('_Z22get_activity_score_rawP22activity_score_input_tP33activity_score_raw_contributors_tj')
e = JniEmu()
e.call(SET_SL, (1,)); e.call(SC_SL, (1,)); e.call(MET_SL, (1,)); e.call(EN, (3,))
seed = 987654321
def rnd():
    global seed
    seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff
def ri(lo, hi): return lo + math.floor(rnd() * (hi - lo + 1))
def mk_day():
    if rnd() < 0.12:
        return dict(targetProgress=0, dailyTarget=ri(0, 600), inactiveMinutes=0, metMinMedium=0, metMinHigh=0, inactivityAlerts=0, targetReference=ri(0, 900), minutesMedium=0, minutesHigh=0, goalMetFlag=ri(0, 2))
    return dict(targetProgress=ri(0, 900), dailyTarget=ri(100, 700), inactiveMinutes=ri(120, 1300), metMinMedium=ri(0, 400), metMinHigh=ri(0, 250), inactivityAlerts=ri(0, 12), targetReference=ri(0, 1400), minutesMedium=ri(0, 260), minutesHigh=ri(0, 120), goalMetFlag=ri(0, 2))
cases = []
for i in range(4000):
    hist = [mk_day() for _ in range(9)]
    cases.append(dict(today=mk_day(), history=hist, age=ri(18, 80), gender=ri(1, 3), f23=rnd() < 0.8))
def pack(d, age, gender):
    return struct.pack('<HHHHHBBIHHHBB', d['targetProgress'], d['dailyTarget'], d['inactiveMinutes'], d['metMinMedium'], d['metMinHigh'], d['inactivityAlerts'], age, gender, d['targetReference'], d['minutesMedium'], d['minutesHigh'], d['goalMetFlag'], 0)
raw_ptr = {}
def hook(uc, address, size, ud):
    if address == RAW: raw_ptr['p'] = uc.reg_read(UC_ARM_REG_R1)
e.uc.hook_add(UC_HOOK_CODE, hook, begin=RAW, end=RAW + 2)
buf_in = e.alloc(b'\0' * 24); buf_out = e.alloc(b'\0' * 32)
out = []
for i, c in enumerate(cases):
    e.call(EN if c['f23'] else DIS, (0x17,))
    e.call(BASE, (c['today']['targetReference'], 20 * 8))
    for h in c['history']:
        e.uc.mem_write(buf_in, pack(h, c['age'], c['gender'])); e.call(UPD, (buf_in,))
    e.uc.mem_write(buf_in, pack(c['today'], c['age'], c['gender'])); e.uc.mem_write(buf_out, b'\0' * 32)
    e.call(CALC, (buf_in, buf_out, 400))
    o = struct.unpack('<7H', e.uc.mem_read(buf_out, 14)); raw = struct.unpack('<7f', e.uc.mem_read(raw_ptr['p'], 28))
    out.append(dict(fx=o[0], disp=list(o[1:7]), raw=[round(x, 6) for x in raw]))
    if i % 500 == 0: print(i, o, [round(x, 2) for x in raw], flush=True)
import os
OUT = os.environ.get('GOLDEN_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'test', 'golden', 'activity_fuzz_emu.json')
json.dump({'cases': cases, 'ref': out}, open(OUT, 'w'))
print('written', OUT)
print('fertig', len(out))
