> Original and converted model assets are included in-tree. See `MODEL_SETUP.md`.

# test/golden — synthetic reference data

The measurement fixtures in this directory are generated from **synthetic input**.
`MANIFEST.json` maps generated data files to their scripts and SHA256 hashes and records
the tool versions used. Seeds and scenario parameters are defined in the delivered
scripts; some fixtures also include them in their metadata. The manifest does not
record seeds or hashes of the generator source files.

The generators in `tools/aad_build/synth/` produce PPG bursts, sleep nights, activity
days, workout heart-rate traces and ring-record histories from procedural signals
with fixed seeds. Smaller scenarios are defined directly in their reference-generation
scripts. These inputs do not use personal recordings. Some reference files also
contain constants extracted from the upstream models. `score_formulas.py` is reference
code, and this README and the manifest are documentation rather than generated measurements.

The **models** that turn those inputs into reference outputs are Oura's original TorchScript models
(`models/originals/`) and the native activity engine (`models/native/libappecore.so`, run in the
Unicorn emulator under `ring_reader/tools/emu/`). The tests in `ring_reader/test/` and
`tools/aad_build/*.test.mts` compare the TypeScript ports against these references.

| Golden | Generator → reference | Test |
|---|---|---|
| `synth_ppg.npy`, `cva_*`, `cva_ground_truth.json` | `synth/ppg.py` → `cva_2_1_0.pt` | `cva.oracle.test.ts` |
| `halite_*` | `synth/ppg.py` → `halite_1_2_0.pt` | `halite.oracle.test.ts` |
| `oracle_zero*`, `oracle_motion*` | `synth/night.py` → `sleepnet_moonstone_1_2_0.pt` | `sleepnet.oracle.test.ts` |
| `bdi_*` | `synth/night.py` → `sleepnet_bdi_0_4_0.pt` | `bdi.oracle.test.ts` |
| `longnight_*` | `synth/night.py` (11.9 h) → both sleep models | sleepnet/bdi long-night parts |
| `v2/synth_night.json`, `v2/synth_oracle.json` | `synth/night.py` → **JS v2 chain itself** (determinism pin, not an oracle) | `sleepV2.oracle.test.ts` |
| `steps_golden.json` | `synth/day.py` + `synth/ringbytes.py` → steps decoder + counter | `steps.oracle.test.ts` |
| `golden_whr_encoder.json`, `golden_whr_windows.json` | `synth/traces.py` → `whr_2_7_1.pt` | `whrEncoder`, `whrWindows` |
| `golden_lineaa.json` | integer inputs → `skimage.draw.line_aa` | `lineaa.test.ts` |
| `golden_aad_synth.json`, `aad_synth_predictor_raw.json`, `aad_anchors.json` | `synth/day.py` → `automatic_activity_detection_3_1_12.pt` | `aadPost.confidence`, `tools/aad_build/aad*.test.mts` |
| `histprep_const.json`, `histprep_ref.json` | synthetic past activities → AAD history preprocessor | `aadHistory.oracle.test.ts` |
| `golden_ee.json` | `synth/day.py` window → `energy_expenditure_1_0_0.pt` | `tools/aad_build/ee.test.mts` |
| `golden_awhr.json`, `golden_dhrv.json`, `golden_stbaselines.json` | synthetic series → awhr / dhrv / short-term-baselines models | tools tests |
| `stress_golden.json`, `cumstress_golden.json`, `resilience_golden.json`, `golden_tss.json`, `golden_illness.json`, `golden_dm.json`, `golden_location.json`, `golden_cva_cal.json` | procedural scenarios → the respective `.pt` | oracle tests |
| `actinfo_tables.json`, `actinfo_cases.json`, `activity_fuzz_emu.json`, `eq_distance_days.json`, `nightly_temperature.json`, `vo2max_ukk.json` | synthetic inputs → `libappecore.so` via emulator | `ecoreActinfo`, `ecoreActivityScore`, `eqDistance`, `temperatur`, `vo2maxUkk` |
| `erholung_cloud.json` | synthetic 5-min series → independent Python evaluation of the rule | `erholungRegel.test.ts` |
| `db_fixture.ndjson` | `synth/ringrecords.py` (3-day ring history incl. a session reset) | `dbCore`, `windowLoad`, `stepsIncremental`, `nightlyTemp`, `stressLocality` |
| `score_formulas.py` | Python reference port of the libappecore score formulas (code, not data) | ecore score tests |

Intentionally skipped: `sleepFaktorenCloud.test.ts` (comparison against Oura's cloud values for
your own nights — a private, optional check; see the stub's header).

## Regenerate everything

```bash
cd tools/aad_build
python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.lock
python3 regen_goldens.py --check     # fresh output directory; compare without changing shipped fixtures
```

With `--check`, the run writes only to a temporary directory and compares against
the delivered fixtures. Omit `--check` to rewrite the goldens and `MANIFEST.json`.
With the pinned tool versions, regenerated fixture bytes match the delivered hashes. Node 23.7.0 is required for the v2
self-consistency golden (`--experimental-strip-types`).
