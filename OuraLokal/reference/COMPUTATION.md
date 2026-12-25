# What the app computes and how

End to end: BLE raw data → NDJSON history → anchors → decoded events → per-day and per-night compute
pipeline → cache → UI + score.

## Pipeline

```
Ring 4 (BLE)
   ↓ ouraBle.ts (notify), handshake (AES-CCM), auth, sync pump (long events + fallback)
oura_history.ndjson (Documents)
   ↓ ouraStore.loadHistory → dekodiereText
records[] (with body, without decoded)
   ↓ anchorRecords (time from ringTime + state-change anchor)
anchored records[]
   ↓ buildDays (ouraBuild.ts) — days/nights incremental, fingerprint-cached
   ↓   • nights: window fp (±6 h, 10-s rounding, 10-min count edges)
   ↓   • aad4: day fp + confSig + missing-HR heal
   ↓   • steps2: day fp
   ↓   • whr strictly per day, awhr only over changed days
computed.json (persistent)
   ↓ ouraScores.ts → day documents + factor cards
UI (React) + widget (widget.json in app group)
```

## Documents

- `oura_history.ndjson` — the raw data
- `oura_computed.json` — per night/day: sleep, sleepV2, bdi, cva, halite, ee, steps, aad, actinfo, stress, tss…
- day documents (in memory) — score + factors + display values for every card
- `widget.json` — only the values for the home-screen widget (compact)

## Scoring in detail

Ports of `libappecore.so` (armv7, extracted from the `.pt` wrapper of the TorchScript zips resp. from the
Android APK):

- **Sleep score** `ecoreSleepScore.ts` — 7 contributors, correct age limits.
- **Readiness score** `ecoreReadinessScore.ts` — 9 contributors, baseline EMA `ecoreBaseline.ts` with the
  seed values from `recovery_init`. Contributor mapping `READINESS_SLOT2W =
  [0,1,2,3,4,6,5,7,8]` (6↔7 swap in code) and the native normal/temperature weight
  tables determine score aggregation. The source documents c1..c9 and their formulas
  (`85 + 12.5·z`, three-branch HRV etc.). Synthetic reference tests check the port;
  they do not establish equivalence to all cloud-side scoring behavior.
- **Activity score** `ecoreActivityScore.ts` — 6 contributors, from `actinfo_calculate_scores`.
- **Activity engine** `ecoreActinfo.ts` — the full port of `activity_calculate` including target calories
  (Schofield BMR), target distance (regression), sedentary minutes, MET classes, 5-min classification,
  movement rating. Verified via Unicorn emulator (JNI entry): 30/30 golden cases bit-exact.

## Personalised baselines (no warm start required)

`ecoreBaseline.ts` implements `baseline_update_lt_mean_and_dev` @0x0004a98c 1:1:
- winsorising from count ≥ 4 (outlier clamp with `dev` factor)
- separate EMA step sizes for mean and dev (count < 4 / < 15 / ≥ 15)
- per-contributor clamp tables `MEAN_LOW`, `DEV_LOW`, `DEV_HIGH`
- seed values `BASELINE_SEED = [[720,80],[0,360],[480,160],[2880,480],[8000,8000],[160,64],[3840,1600],
  [29360,400],[4400,2000]]` (raw 1/8 fixed-point).

Key lessons:
- The sleep-score baseline can adapt below its initial value; check the clamp and initialization paths separately.
- Resting-HR plausibility 35–100 bpm, so a partial-night outlier doesn't warp the EMA for weeks.
- HRV balance = 14-day trend (afWeightedMean) against decoded baseline idx 8, not single night.

## Model outputs and heuristic estimates

The SleepNet and v2 model pipelines retain their separate model-specific inputs and
reference tests. The optional heuristic `estimateStages` path requires an explicit,
complete `StageTuning` configuration from its caller, together with ring-derived or
explicit motion thresholds. It has no bundled stage-tuning fallback.

Breathing estimates report the underlying algorithm output without a fitted offset.
MET-based total energy adds energy above the one-MET resting reference. Active
energy uses a separate light-activity threshold; both branches share the same
MET-to-energy unit conversion. These estimates are distinct from the neural model reference
outputs and can differ from the official service.

Readiness scoring uses the native weight tables. Explicit local baseline means take
precedence when provided; otherwise the native seed values initialize the calculation.
The baseline update then adapts to the operator's own data. Sleep contributor scoring
uses the native formulas. The complete sleep-score wrapper labels its restfulness
fallback as an efficiency proxy; the partial display path can instead compare motion
with the operator's own history. Neither substitute establishes movement-model parity.

Activity goals use the current native engine's calorie and distance targets when
available. Without those targets, an explicit operator calorie goal takes precedence
over the approximate per-profile BMR goal. A calorie goal does not supply a distance
goal or a native rest-day reference. Legacy rows without the required native reference
remain on the approximate activity display even when a long history is available.

## Cold storage

Default residency: **21 days in RAM**, older days from the archive cache. Loading a large history at once can exceed the device memory budget; windowed
processing limits the working set.

- KeyIndex identical to the old dedup (including fuzz), window loader bit-identical to the full path.
- `computed.nights[k]` is only computed if the day is "resident"; archive days are left as-is.
- Cold run in 10-day windows with state file and resume after WebContent kill.
- Migration self-healing: new build with missing memo night → falls back to 'migration' in `kaltGrund`.

## Cache formats + versions

- `COMPUTE_VERSION` in `ring_reader/src/ouraStore.ts` — bump on compute change, NOT on display change.
- `DOK_LOGIK_VERSION` — bump on display-layer change, migrates in place.
- Format migrations: aad3 → aad4, steps2, night-fp restamping (patterns in `ouraStore.ts`).
