"""Regenerate EVERY public golden from synthetic input, in dependency order, and write
test/golden/MANIFEST.json (script -> outputs, SHA256 hashes, tool versions).

  python3 regen_goldens.py [--torch-python PY] [--emu-python PY] [--out DIR] [--only NAME[,NAME]]

Torch scripts need a Python with torch (+ scikit-image for lineaa); emulator scripts need a Python
with `unicorn` (torch not required). Node (>= 22, --experimental-strip-types) is needed for the v2
self-consistency golden. Measurement inputs come from tools/aad_build/synth/ or
procedural scenarios in the individual dump scripts; the reference runs also read
local model assets. Seeds and scenario parameters live in those scripts and are not
recorded in MANIFEST.json. The default workflow does not read personal recordings.
"""
import argparse, hashlib, json, os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
RR = os.path.join(ROOT, "ring_reader")
ap = argparse.ArgumentParser()
ap.add_argument("--torch-python", default=sys.executable)
ap.add_argument("--emu-python", default=sys.executable)
ap.add_argument("--out", default=os.path.join(RR, "test", "golden"))
ap.add_argument("--only", default="")
ap.add_argument("--check", action="store_true", help="Regenerate into a fresh directory and compare without updating fixtures")
a = ap.parse_args()
expected_out = os.path.abspath(a.out)
if a.check:
    import tempfile
    if a.only: raise SystemExit('--check requires a complete run')
    a.out = tempfile.mkdtemp(prefix='ring-goldens-')
os.makedirs(a.out, exist_ok=True)

STEPS = [
    ("cva",        "torch", "dump_cva_oracle_golden.py",   [], ["synth_ppg.npy", "cva_pulses.npy", "cva_emb_ref.npy", "cva_ground_truth.json"]),
    ("halite",     "torch", "dump_halite_oracle_golden.py",[], ["halite_filt_ref.npy", "halite_emb_ref.npy", "halite_feats_ref.npy", "halite_ground_truth.json"]),
    ("cva_cal",    "torch", "dump_cva_golden.py",          [], ["golden_cva_cal.json"]),
    ("sleepnet",   "torch", "dump_sleepnet_golden.py",     [], ["oracle_zero.json", "oracle_zero_high_res.npy", "oracle_zero_low_res.npy", "oracle_zero_staging_logits.npy", "oracle_motion.json", "oracle_motion_high_res.npy", "oracle_motion_low_res.npy", "oracle_motion_staging_logits.npy"]),
    ("bdi",        "torch", "dump_bdi_golden.py",          [], ["bdi_oracle.json", "bdi_high_res.npy", "bdi_staging_logits.npy", "bdi_apnea_logits.npy"]),
    ("longnight",  "torch", "dump_long_night_golden.py",   [], ["longnight_input.json", "longnight_sleepnet_high_res.npy", "longnight_sleepnet_low_res.npy", "longnight_sleepnet_staging_logits.npy", "longnight_sleepnet_meta.json", "longnight_bdi_high_res.npy", "longnight_bdi_meta.json"]),
    ("v2_input",   "torch", "dump_v2_input.py",            [], ["v2/synth_night.json"]),
    ("v2_oracle",  "node",  "dump_v2_selfconsistency.mts", [], ["v2/synth_oracle.json"]),
    ("steps",      "torch", "dump_steps_golden.py",        [], ["steps_golden.json"]),
    ("whr_enc",    "torch", "dump_whr_golden.py",          [], ["golden_whr_encoder.json"]),
    ("whr_win",    "torch", "dump_whr_windows.py",         [], ["golden_whr_windows.json"]),
    ("lineaa",     "torch", "dump_lineaa_golden.py",       [], ["golden_lineaa.json"]),
    ("aad",        "torch", "dump_golden.py",              [], ["golden_aad_synth.json", "aad_synth_predictor_raw.json"]),
    ("histprep",   "torch", "dump_histprep.py",            [], ["histprep_const.json", "histprep_ref.json"]),
    ("ee",         "torch", "ee_reference.py",             [], ["golden_ee.json"]),
    ("awhr",       "torch", "dump_awhr_golden.py",         [], ["golden_awhr.json"]),
    ("dhrv",       "torch", "dump_dhrv_golden.py",         [], ["golden_dhrv.json"]),
    ("stbase",     "torch", "dump_stbaselines_golden.py",  [], ["golden_stbaselines.json"]),
    ("stress",     "torch", "dump_stress_golden.py",       [], ["stress_golden.json"]),
    ("cumstress",  "torch", "cs_ref.py",                   [], ["cumstress_golden.json"]),
    ("resilience", "torch", "dump_resilience_golden.py",   [], ["resilience_golden.json"]),
    ("tss",        "torch", "dump_tss_golden.py",          [], ["golden_tss.json"]),
    ("illness",    "torch", "dump_illness_golden.py",      [], ["golden_illness.json"]),
    ("dm",         "torch", "dump_dm_golden.py",           [], ["golden_dm.json"]),
    ("location",   "torch", "dump_loc_golden.py",          [], ["golden_location.json"]),
    ("erholung",   "plain", "dump_erholung_golden.py",     [], ["erholung_cloud.json"]),
    ("dbfixture",  "torch", "dump_db_fixture.py",          [], ["db_fixture.ndjson"]),
    ("anchors",    "torch", "dump_aad_anchors.py",         [], ["aad_anchors.json"]),
    ("actinfo_tab","emu",   "dump_actinfo_tables.py",      [], ["actinfo_tables.json"]),
    ("actinfo",    "emu",   os.path.join(RR, "tools", "emu", "act_golden.py"), [], ["actinfo_cases.json"]),
    ("act_fuzz",   "emu",   os.path.join(RR, "tools", "emu", "act_score_golden.py"), [], ["activity_fuzz_emu.json"]),
    ("eqdays",     "plain", "dump_eq_distance_days.py",    [], ["eq_distance_days.json"]),
    ("temperature","emu",   "dump_temperature_golden.py",  [], ["nightly_temperature.json"]),
    ("vo2max",     "emu",   "dump_vo2max_golden.py",       [], ["vo2max_ukk.json"]),
]
only = set(a.only.split(",")) if a.only else None
sha = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()
manifest = {"generated_with": {}, "steps": {}}
_mf = os.path.join(a.out, "MANIFEST.json")
if only and os.path.exists(_mf):
    try: manifest = json.load(open(_mf))
    except Exception: pass
def ver(py, mod):
    try: return subprocess.check_output([py, "-c", f"import {mod}; print({mod}.__version__)"], text=True, stderr=subprocess.DEVNULL).strip()
    except Exception: return None

pyver = lambda py: subprocess.run([py, "-c", "import platform; print(platform.python_version())"], capture_output=True, text=True).stdout.strip() or None
manifest["generated_with"] = {"torch_python_version": pyver(a.torch_python), "torch": ver(a.torch_python, "torch"), "numpy": ver(a.torch_python, "numpy"),
                              "skimage": ver(a.torch_python, "skimage"), "emu_python_version": pyver(a.emu_python), "unicorn": ver(a.emu_python, "unicorn"),
                              "node": subprocess.check_output(["node", "--version"], text=True).strip()}
t_all = time.time(); failed = []
for name, kind, script, extra, outputs in STEPS:
    if only and name not in only: continue
    t0 = time.time()
    path = script if os.path.isabs(script) else os.path.join(HERE, script)
    env = dict(os.environ, PYTHONHASHSEED="0", GOLDEN_OUT=os.path.join(a.out, "activity_fuzz_emu.json") if name == "act_fuzz" else a.out)
    if kind == "torch" or kind == "plain": cmd = [a.torch_python if kind == "torch" else sys.executable, path, *extra] + ([] if name in ("erholung",) else [])
    elif kind == "emu": cmd = [a.emu_python, path, *extra] + (["--out", os.path.join(a.out, "actinfo_cases.json")] if name == "actinfo" else [])
    elif kind == "node": cmd = ["node", "--experimental-strip-types", "--import", "./test/tsresolve.mjs", os.path.relpath(path, RR)]

    if kind in ("torch", "plain") and name not in ("cumstress", "resilience", "tss", "illness", "dm", "location", "cva_cal", "stress", "eqdays", "erholung"):
        cmd += ["--out", a.out if name != "v2_input" else os.path.join(a.out, "v2")]
    if name == "eqdays": cmd += ["--golden", a.out]
    if name == "erholung": cmd += ["--out", a.out]
    if name in ("actinfo_tab", "temperature", "vo2max"): cmd += ["--out", a.out]
    r = subprocess.run(cmd, cwd=RR if kind == "node" else HERE, env=env, capture_output=True, text=True)
    ok = r.returncode == 0 and all(os.path.exists(os.path.join(a.out, o)) for o in outputs)
    manifest["steps"][name] = {"script": os.path.relpath(path, ROOT), "ok": ok,
                               "outputs": {o: (sha(os.path.join(a.out, o)) if os.path.exists(os.path.join(a.out, o)) else None) for o in outputs}}
    print(f"{'OK ' if ok else 'ERR'} {name:12s} {time.time() - t0:6.1f}s  {script if not os.path.isabs(script) else os.path.relpath(script, ROOT)}")
    if not ok:
        failed.append(name); print("   ", (r.stderr or r.stdout).strip().split("\n")[-1][:200])
if a.check:
    for st in manifest["steps"].values():
        for name, digest in st["outputs"].items():
            target = os.path.join(expected_out, name)
            if not os.path.isfile(target) or sha(target) != digest:
                failed.append(name); print('DIFF', name)
else:
    json.dump(manifest, open(os.path.join(a.out, "MANIFEST.json"), "w"), indent=1)
print(f"\n{sum(st['ok'] for st in manifest['steps'].values())}/{len(manifest['steps'])} steps completed; {len(failed)} errors/differences")
sys.exit(1 if failed else 0)
