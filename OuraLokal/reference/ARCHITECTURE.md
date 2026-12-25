# Architecture

Capacitor 8 app (React + TypeScript + Swift plugins), iOS 15 target. Deployment via SideStore/AltStore with
a free Apple ID (10 app-IDs per week, three installed apps in parallel).

## Processes and memory

The app runs as one WebKit WKWebView (JS compute core) plus the iOS app process (Swift plugins, CoreML).
Both processes can die:

- **WebContent jetsam** (WebKit runs out of memory) — WebContent dies, the app process keeps running, the
  next JS call throws. Self-healing (cold storage, ErrorBoundary).
- **App-process death** (Swift plugin crashes, native SIGKILL) — the whole app is gone. Documented by the
  **crash watch**.

Crash watch: `ios/App/App/AppDelegate.swift` writes a stage marker BEFORE every CoreML stage
(`oura_nativ_phase.json`), samples the memory footprint every 100 ms (ring buffer), catches
SIGSEGV/BUS/ILL/FPE/ABRT/TRAP/SYS + NSException + MetricKit terminations. If the marker file is still there
on next launch, the app died exactly there — even on SIGKILL that no handler ever sees. In the debug report:
`nativ.absturzliste`.

## Cold storage (details)

Default: 21 days in memory. Selectable in Settings (21/35/60/all).

Data flow:
- **Sync merge** → history cache (JS map + NDJSON file). Merge rule: `keyIndex(record) = "tag/rt/hash(body)"`.
- **Kept in memory**: only records with `tag > today - N days`. Older records in the archive cache
  (`oura_archive_cache.json`, `oura_archive_index.json`).
- **Compute**: `buildDays` reads only resident days. Archive days read the cached document; `nights`
  stays untouched.
- **Cold run** (migration / "Recompute all"): in 10-day windows from newest to oldest;
  `oura_kalt_lauf.json` remembers progress → resume after WebContent kill.

**Trap**: migration infinite loop if a DOK_LOGIK bump doesn't recognise missing day memos for archive days
as 'migration' reason. Fix: in `kaltGrund`, after `migrationErledigt()`, check that
every day < residentStartDay has a memo doc; otherwise return 'migration'
(`ring_reader/src/kaltLauf.ts`).

## The B64 bridge

CoreML tensors are shipped between JS and Swift as **Base64 float32** (memcpy), not as number[]-JSON. An encoder (`zuB64`) builds the Base64 strings through a byte table, Uint8Array and
TextDecoder to reduce serialization overhead and intermediate allocations.

**IRON RULE**: never `String.fromCharCode(...arr)` with large arrays. Silently kills iOS 15 devices because
the JavaScriptCore stack is smaller than the simulator's. Grep: `grep -rnE '[a-zA-Z0-9_$]\(\s*\.\.\.' src/`.
Baseline in `ring_reader/tools/spread_baseline.txt`.

**Trap**: SleepNet and BDI must NOT use the B64 bridge. The GPU/ANE output buffer for those two models
reads as all zeros (root cause: unknown, but reproducibly measured). They run `.cpuOnly`.
The number-list path is enough — the models are small.

## Sync pump

Two paths with fallback. NEVER touch:

- Never reset the shared read pointer — Oura's own app reads ahead of it.
- Detect end gaps up to 240 h (another app steals events → re-read from ring).
- Classic pointer, integer cursor.

## Safety nets

- **Safe mode** from 2 crashes in a row (`oura_crash_folge.json`): refresh skips `computeMissing`, a red
  persistent banner at the top, export/sync still usable. Reset via `phaseFertig`.
- **whr day parking** (`oura_whr_tag_versuche_v1`): 1 crash → day runs in CPU-only mode, ≥ 2 → parked.
- **Zero-output self-heal** in CoreMLRunnerPlugin: detects null outputs, tries NSNumber reader, then CPU retry.

## Debug harness (`src/debugBridge.ts`)

Only active if the flag file `oura_devharness` exists in `Directory.Data`.
- Mirrors the console to `oura_console.log`.
- Reads commands from `oura_debug_cmd.json` (JSON), writes result to `oura_debug_result.json`.
- Commands: `recompute`, `importText`, `importFile`, `dumpWerte`, `coremlProbe`, `healthSteps`,
  `pedometerSteps`, `nativTest`, `bedEdit`, `setTab`, `healthExport`.
- Simulator: `simctl launch`; device: `pymobiledevice3 apps push/pull` (see `tools/geraet/`).

## Widget architecture

- Extension `ios/App/OuraWidget/`, WidgetKit (iOS 15, `containerBackground` from 17).
- App group determined at runtime from `embedded.mobileprovision` → bundle-ID → fixed fallback
  (`ios/App/Shared/AppGruppe.swift`). Reason: SideStore/AltStore append a team suffix to bundle-IDs AND
  app groups → a static declaration breaks.
- App side writes `widget.json` into the app group (`WidgetBridgePlugin.swift`); widget reads it.
- Effect in `App.tsx` writes only on change (dedup via JSON string).

## Automatic backup

- `OrdnerSicherungPlugin.swift`: system folder picker (iCloud Drive or "On My iPhone"), bookmark in
  UserDefaults, NSFileCoordinator writes, rotation per prefix.
- Triggers: after every sync (if due) + at startup; user data hourly, raw data daily.
- File names: `oura_nutzerdaten_<YYYY-MM-DD_HHMM>.json`, `oura_computed_<YYYY-MM-DD_HHMM>.json`,
  `oura_history_<YYYY-MM-DD>.ndjson`.
