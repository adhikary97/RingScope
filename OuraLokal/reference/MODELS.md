# Model inventory

The paths below describe the in-tree model-asset layout. The reference archives,
extracted tables and converted CoreML packages are included in the repository;
see [MODEL_SETUP.md](../MODEL_SETUP.md) and `MODEL_ASSETS.json` for the layout and hashes.

The local reference set covers `apk_7.12.1_und_7.15.0/` and `apk_7.23.0/`.
The table documents implementation coverage. Reference checks use the shipped synthetic
fixtures and the tolerances declared in each test; they do not establish universal
accuracy or complete equivalence to the official service. The v2 tests check only
self-consistency. Physical-ring operation requires separate device validation.

## Status table

Legend: **CoreML** = converted model asset included in-tree. **B64 bridge** = tensor as Base64 instead of number[]-JSON between JS and
Swift (dramatically faster on hot paths). **CPU-only** = model has to run on `.cpuOnly`; GPU/ANE return
null outputs (see PITFALLS).

| Original (.pt)                            | CoreML                     | TS port(s)                                        | Status |
|-------------------------------------------|----------------------------|---------------------------------------------------|--------|
| automatic_activity_detection_3_1_12       | aad_segmentation, aad_predictor, aad_predictor_hist | aadPre/aadSeg/aadFeatures/aadPost/aadHistory/aadAnchors/aadInputs/activityRun/aadClassify/aadCloudSeed | synthetic reference tests |
| whr_2_7_1                                 | whr_unet                   | whr.ts + whrRun.ts (B64 bridge)                   | synthetic reference tests; per-day runs |
| awhr_imputation_1_2_0                     | awhr_impute                | awhr.ts + awhrRun.ts                              | ported, day chunks ≤ 8640 |
| sleepnet_moonstone_1_2_0                  | sleepnet_moonstone_net     | sleepnet.ts + sleepnetRun.ts                      | synthetic reference tests; **CPU-only** |
| sleepnet_bdi_0_4_0                        | sleepnet_bdi_net           | bdi.ts + bdiRun.ts                                | synthetic reference tests; **CPU-only** |
| sleepstaging_2_6_0 ("v2")                 | — (pure JS)                | src/v2/* (classifierV2/featuresV2/dspV2/hypnoV2)  | synthetic self-consistency check |
| cva_2_1_0 + cva_calibrator_1_3_0          | cva_ppgt_net               | cva.ts + cvaRun.ts + cvaWeights.ts + cvaCalibrator.ts | synthetic CVA and calibrator references |
| halite_1_2_0 (PulseNet)                   | halite_pulsenet            | halite.ts + haliteRun.ts + haliteWeights.ts       | synthetic reference tests |
| energy_expenditure_1_0_0                  | ee_hr, ee_no_hr            | ee.ts + eeFeatures.ts + eeRun.ts                  | synthetic reference tests; height in METERS |
| step_counter_1_3_0 + steps_motion_decoder_2_0_0 | —                    | steps.ts + stepsRun.ts + stepsWeights.ts          | synthetic reference tests; per-day (steps2) |
| stress_daytime_sensing_1_1_0 + astd_event_detection_0_1_0 + dhrv_imputation_1_1_0 | — | stress.ts + stressRun.ts + dhrv.ts + dhrvWeights.ts | ported, cloud seed for history |
| cumulative_stress_1_2_2                   | —                          | cumulativeStress.ts + cumulativeStressRun.ts       | synthetic reference tests |
| stress_resilience_2_2_1                   | —                          | stressResilience.ts + stressResilienceRun.ts       | synthetic references; documented recovery-window difference |
| training_stress_score_0_2_1               | —                          | trainingStress.ts + trainingStressWeights.ts       | synthetic reference tests |
| illness_detection_0_5_1                   | illness_net                | illness.ts + illnessRun.ts                         | synthetic reference tests; eager rebuild |
| daily_medians_1_1_0                       | —                          | dailyMedians.ts                                    | synthetic reference tests; Math.fround time windows |
| daily_short_term_baselines_1_1_0          | —                          | stBaselines.ts                                     | synthetic reference tests |
| LocationPreprocessor (in AAD)             | —                          | aadLocation.ts + ouraLocation.ts + aadFills.ts     | synthetic reference tests; float32 bins |
| libappecore scores (disassembled)         | —                          | ecoreSleepScore + ecoreReadinessScore + ecoreActivityScore + ecoreBaseline + sri.ts | native score references; synthetic tests |
| Respiratory rate (zero-crossing method)   | —                          | in ouraAnalysis / ouraBuild                        | ported; no public cloud benchmark |
| BLE protocol (from Oura APK)              | —                          | ouraBle.ts + ouraFraming.ts + ouraDecoders.ts + ouraDecodersExt.ts | protocol implementation; device validation required |

## New in 7.23.0 but not ported

- **cva_2_1_5** — just a linear head (5 feature probes → 136 features → PWV per sex → CVA-LUT) on top of
  embeddings from a **PPG foundation model** (`ppg-foundation_v1.0.1_cpu.pt`) that ships in **no APK split**
  → server-side, **not portable cloud-free**. Our CVA 2.1.0 + calibrator stays.
- **energy_expenditure_2_1_1** — identical forward signature and feature lists to 1.0.0; new is an
  internal HeartRateProcessor (slot-grid interpolation, HRR percentile). Value uncertain: the calorie
  deviation lives at the motor event handler for confirmed workouts, not at the EE model itself.

## Discarded models (no data source on Ring 4)

- popsicle, pregnancy_biometrics, atlas / atlas_trendline (BioZ/EDA), meal_timing, awhr_profile_selector
- Reason: the associated tag streams (0x48–0x4F etc.) are not sent by the Ring 4 → no input.

## Porting a new model — the proven order

1. Open the `.pt` as a zip → read the TorchScript source (`__torch__/…/model.py`).
2. Find the input shapes via the validator error-message loop (fastest doc there is).
3. Call submodules one by one (isolated test).
4. **Golden dump** from the Torch original (`tools/aad_build/` has the pattern, Python scripts).
5. TS port bit-exact against the golden (float32 traps: `Math.fround`, time in ms vs. s).
6. CoreML only for pure networks — for models with training branches, rebuild eagerly in TS.
7. Oracle test in `ring_reader/test/` + one noisy test case.
8. Bump `COMPUTE_VERSION`.
9. Simulator run and device validation; optional cloud comparisons use the operator's own private exports.

Tools:

- `tools/aad_build/dump_golden.py` — Torch-oracle pattern (needs a Python venv with torch 2.5, see `tools/aad_build/requirements.lock`; `tools/aad_build/regen_goldens.py` runs all 34 dumps).
- `models/native/libappecore.so` + `ring_reader/tools/emu/` — Unicorn ARM emulator to run Oura's native scoring
  functions as oracles for the ecore ports. Example: `activity_calculate` bit-exact across 30 golden cases.
