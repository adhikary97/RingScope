"""libappecore MET/eq-distance/BMR/class-limit tables via the Unicorn emulator (ring_reader/tools/emu).
Writes test/golden/actinfo_tables.json. Requires a Python with `unicorn` (torch not needed).
  python3 dump_actinfo_tables.py [--out DIR]"""
import argparse, json, os, struct, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "ring_reader", "tools", "emu"))
import emu
ap = argparse.ArgumentParser(); ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden"))
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
e = emu.Emu()
S = lambda n: emu.symbols[n][0] & ~1
fb = lambda x: struct.unpack('<I', struct.pack('<f', x))[0]
asf = lambda u: struct.unpack('<f', struct.pack('<I', u & 0xffffffff))[0]
MET32_FROM_U8 = 0xaee0c
out = {}
out["met32_from_u8"] = [e.call(MET32_FROM_U8, (x,)) & 0xffffffff for x in range(256)]
out["met32_to_u8"] = [e.call(S('met_times_32_to_u8'), (v,)) & 0xff for v in range(1300)]
out["eq_meters_met10"] = [e.call(S('_Z25met_times_10_to_eq_meterst'), (m,)) & 0xffffffff for m in range(400)]
BMR_BASE = 75
out["act_cal_u8_b75"] = [e.call(S('met_act_calories_from_packed_u8'), (x, BMR_BASE)) & 0xffffffff for x in range(256)]

cl = {}
for age in (20, 25, 30, 35, 40, 50, 60, 70):
    for g in (1, 2, 3):
        e.call(S('met_set_user_info'), (age, g))
        cl[f"{age},{g}"] = [e.call(S('met_get_moderate_limit_times_32'), ()) & 0xffffffff, e.call(S('met_get_vigorous_limit_times_32'), ()) & 0xffffffff]
out["class_limits"] = cl
out["_provenance"] = {"source": "libappecore.so via Unicorn emulator (ring_reader/tools/emu)", "act_cal_base": BMR_BASE, "note": "BMR (schofield) is covered by actinfo_cases.json (calorie outputs), not tabled here"}
json.dump(out, open(os.path.join(a.out, "actinfo_tables.json"), "w"))
print("actinfo_tables.json written; eq_meters(40)=", out["eq_meters_met10"][40], "(expected 67) eq(20)=", out["eq_meters_met10"][20], "(expected 7)")
print("class_limits 35,2:", cl["35,2"])
