"""Synthetic night as v2-sleep model inputs (absolute ms) -> test/golden/v2/synth_night.json.
  python3 dump_v2_input.py [--out DIR] [--seed N]"""
import argparse, json, os
from synth.night import synth_night
from user_profile import v2_scalars
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "ring_reader", "test", "golden", "v2"))
ap.add_argument("--seed", type=int, default=42)
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
n = synth_night(seed=a.seed)
out = dict(seed=a.seed, generator="synth/night.py", bedtime_ms=[n["bedStartMs"], n["bedEndMs"]], scalars=v2_scalars(),
           ibi=dict(t=[b["tMs"] for b in n["ibi"]], v=[[b["ibiMs"], b["amp"]] for b in n["ibi"]]),
           acm=dict(t=[s["tMs"] for s in n["acm"]], mad=[s["mad"] for s in n["acm"]]),
           temp=dict(t=[s["tMs"] for s in n["temp"]], c=[s["tempC"] for s in n["temp"]]))
json.dump(out, open(os.path.join(a.out, "synth_night.json"), "w"))
print(f"synth_night.json: {len(out['ibi']['t'])} IBI, {len(out['acm']['t'])} acm epochs, {len(out['temp']['t'])} temp -> {a.out}")
