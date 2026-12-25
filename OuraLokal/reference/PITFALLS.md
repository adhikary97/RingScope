# Pitfalls that cost time

Order: those that can still bite you today, first.

## 1. SleepNet + BDI = CPU-only

On GPU/ANE both models deliver **null logits** (SleepNet: hypnogram is all "deep"; BDI: apnoea probability
sigmoid(0)=0.5). Two independent output readers confirm that the GPU/ANE instance runs empty. If you touch
those two model runners and suddenly every night looks identical: this is the cause. In
`CoreMLRunnerPlugin.swift`: `cpuModelle = ["sleepnet_moonstone_net", "sleepnet_bdi_net"]`.

## 2. Call-site spreads over large arrays silently kill iOS 15

`Math.max(...arr)`, `push(...arr)`, `String.fromCharCode(...bytes)` with > 1000 elements: crashes on the
device, the simulator misses it. Replacement: `minOf`/`maxOf` in `util.ts` (identical Infinity edge cases)
and the base64 table encoder `zuB64`.

Review large call-site spreads against `tools/spread_baseline.txt`. The current IPA script runs the build and test suites; it does not enforce this spread baseline automatically.

## 3. cfprefsd caches UserDefaults in the simulator

If you set preferences (token, ring key, compute-unit choice) and the app starts with a stale value:
`xcrun simctl spawn <udid> defaults …` alone is NOT enough. Pattern:
1. kill cfprefsd (`simctl spawn <udid> killall cfprefsd`)
2. write the plist via `plistlib.dump` (not via `defaults write`)
3. launch the app

## 4. CoreML instance per compute unit

The CoreML plugin cache keys are `name#tag` (tag = "all" | "cpu_gpu" | "cpu"). When switching between
units, the base key `name` must be used for unload (`unloadModels` does `key.split("#").first`). Otherwise
instances leak.

## 5. Sim installs a fresh app UUID on every `simctl install`

The data-container path changes. Install first, then get the path:
```bash
xcrun simctl install <udid> <App.app>
C=$(xcrun simctl get_app_container <udid> com.example.ringreader data)
```

## 6. `pymobiledevice3 apps pull` reports success even for missing files

Scripts have to check with `[ -f "$local" ]` whether something actually arrived.

## 7. `--terminate-existing` in the middle of a BLE sync

`xcrun devicectl device process launch --terminate-existing …` leaves a phantom crash entry "Sync:
Connect/Auth". Always check `oura_sync_log.json` first and wait for the sync to finish.

## 8. Newer iOS / Xcode toolchain quirks

- `devicectl device info apps` returns nothing — fallback: `pymobiledevice3 apps list`.
- System crash logs: `devicectl device copy from --domain-type systemCrashLogs` works.
- `idevicecrashreport` / `idevicesyslog` blocked without root tunnel.

## 9. SideStore = bundle-ID suffix

SideStore signs and appends a team suffix to bundle-IDs AND app groups
(`com.example.ringreader.<TEAMSUFFIX>`, `group.com.example.ringreader.<TEAMSUFFIX>`). The WidgetBridge and
AppGruppe file are prepared for it: candidates from embedded.mobileprovision AND a fixed prefix. The static
app-group entitlement stays `group.com.example.ringreader`.

**Limit**: free Apple ID = **3 apps** in parallel, **10 app-IDs per week**. Widget costs one extra app-ID.

## 10. Personal Team ≠ Verifiable Health Records

For a direct Xcode install on a device, Apple blocks the HealthKit access capability for personal teams.
`ios/App/App/App.entitlements` therefore only declares `com.apple.developer.healthkit` (write ok), NOT
`com.apple.developer.healthkit.access` (clinical health records).

## 11. Xcode destination = hardware UDID

`xcodebuild -destination "platform=iOS,id=<UDID>"` needs the hardware UDID from `pymobiledevice3 usbmux
list` (`UniqueDeviceID`), NOT the devicectl CoreDevice UUID.

## 12. Daytime stress needs sufficient history

Sparse heart-rate data can prevent stable stress-event detection. Optional cloud
seeding can supply an initial history when the operator provides their own credentials.
This introduces a cloud dependency; a successful local build does not establish
that all future daytime-stress outputs are reproducible without cloud access.

## 13. Recovery-index threshold sensitivity

The local rule finds the first five-minute window at or below the nightly minimum
plus 3 bpm, then measures the interval to waking. Small heart-rate changes near
that threshold can move the selected window substantially. Check edge cases with
synthetic signals; a regression test does not establish accuracy on every night.

## 14. AAD classification depends on confirmed history

The activity detector can produce false positives or confuse activity classes when
confirmed history is absent. Pass the operator's locally stored confirmations as
`past_activities`. Present alternative classes for review instead of fitting a
threshold to a small set of private recordings.

## 15. Illness-detector input coverage

Exercise both stress-like and recovery-like synthetic inputs when checking the
illness detector. Model output and UI persistence are separate behaviors; verify
each independently. The output is not a clinical diagnosis.

## 16. White screen in the simulator

Two known causes: CSS `mask-image` (→ 2.9 GB WebKit raster → jetsam kill) and
`odiRem NaN → JSON null → null.toFixed` crash. Reproducible ONLY in the iOS simulator (not in a browser).
No more `mask-image`; ErrorBoundary present. If it comes back: DevTools + `oura_console.log`.

## 17. Step counts from different sources

Ring records, phone pedometer data and cloud summaries may use different windows,
merge rules or activity corrections. Align those contracts before comparing totals.
Use synthetic decoder and counter references to test the local implementation;
no private per-day measurements are included as a public benchmark.

## 18. Calories on workout days

Confirmed workouts can enter the activity engine as `AddManualActivity` events
(type, intensity 0x40/0x80/0xC0 and optional calories). These events can replace
calories and MET minutes. A flat MET replacement does not reproduce that contract;
inspect the native `actinfo_process_event` path and exercise it with synthetic inputs.

## 19. Fixture parity ≠ end-to-end correctness

Before a COMPUTE_VERSION bump, compare old and new outputs on the synthetic fixtures,
including missing-data and degenerate-baseline cases. A degenerate baseline can zero
the recovery-index contributor. Additional comparisons against an operator's own cloud
exports remain private and do not replace the reproducible regression checks.

## 20. Goldens ALWAYS in the repo (test/golden/), never in scratchpad

Otherwise the suite is dead in a month.

## 21. AAD history is mandatory for cycling

Provide confirmed activity history through `past_activities` when evaluating cycling.
History can change the classification; it does not guarantee the correct label for every
recording. For CoreML conversion problems, check the available PyTorch reconstruction
before modifying the exported graph.
