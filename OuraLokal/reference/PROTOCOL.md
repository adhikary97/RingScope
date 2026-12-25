# Ring 4 BLE protocol

The ring exposes a proprietary service with notify/write characteristics. All details were reconstructed
from the Oura Android app (jadx decompile, `decompiled/oura_app/`) and from the native code of the
scoring library (`models/native/libappecore.so`), and implemented in `ring_reader/src/ouraFraming.ts`,
`ring_reader/src/ouraDecoders.ts` and `ring_reader/src/ouraDecodersExt.ts`.

## 1. Connect + authenticate

1. **Scan** for the ring (name prefix as in `ring_reader/src/ouraBle.ts`).
2. **Notify** on the event characteristic.
3. **Auth handshake** (AES-CCM, 32-byte key):
   - App → Ring: `2F 01 2B` (request nonce)
   - Ring → App: `2F 10 2C ⟨15-byte nonce⟩`
   - App → Ring: `2F 11 2D ⟨CMAC over (nonce || bundle-ID-hash)⟩`
   - Ring → App: `2F 02 2E 00` (AUTH OK)
4. **Set the ring clock**: `12 09 07 ⟨LE unix time⟩ 00 00 00 00 00 00`
5. Enable long events, read battery / firmware, then start sync.

The 32-byte auth key is **per ring, per account**. It is stored in `oura_auth_key` (Capacitor Preferences).
Extraction: pair the ring once with the official Oura app and read the key out of that app's account
manager blob — details in `AUTH_KEY_EXTRACTION.md`. No key is included in the repo.

## 2. Framing

Each event on the notify characteristic has the layout

```
0x1D  ⟨len⟩  ⟨body⟩
```

`body` starts with an 8-bit tag, followed by tag-specific fields. `ring_reader/src/ouraFraming.ts`
reconstructs event timestamps from the ring's own counter (`ringTime`, tenths of a second) and an anchor
from the state-change event (0x45).

## 3. All 40+ tags on the Ring 4

From `RingEventType.java` (decompiled) — see `decompiled/oura_app/com/ouraring/ringeventparser/data/RingEventType.java`.

| Tag  | Name (per Oura)                       | Decoder function                      |
|-----:|---------------------------------------|---------------------------------------|
| 0x40 | RING_START                            | (marker)                              |
| 0x41 | TIME_SYNC                             | (handshake)                           |
| 0x42 | DEBUG_EVENT                           | `decodeDebugEvent`                    |
| 0x43 | IBI_EVENT (obsolete)                  | `decodeIbiEvent`                      |
| 0x44 | IBI_EVENT_NEW                         | `decodeIbiNew`                        |
| 0x45 | STATE_CHANGE                          | `decodeStateChange` (time anchor!)    |
| 0x46 | TEMP_EVENT                            | `decodeTemp`                          |
| 0x47 | MOTION_EVENT                          | `decodeMotion` (orientation + motion seconds + axis means) |
| 0x48–0x4F | SLEEP_SUMMARY_1..4, SLEEP_PHASE_* | Ring 4: not sent (server-only)        |
| 0x50 | ACTIVITY_INFO                         | `decodeActivityInfo` (status + MET bins) |
| 0x53 | WEAR_EVENT                            | `decodeWearEvent`                     |
| 0x56 | ALERT_EVENT                           | `decodeAlert` (low battery, etc.)     |
| 0x5D | HRV_EVENT                             | `decodeHrv`                           |
| 0x60 | IBI_AND_AMPLITUDE                     | `decodeIbiAmplitude` (14 bytes, bit-packed) |
| 0x61 | DEBUG_DATA                            | battery sub-type 0x24                 |
| 0x67 | ON_DEMAND_MEAS                        | `decodeOnDemandMeas`                  |
| 0x68 | PPG_PEAK_EVENT                        | `decodePpgPeak`                       |
| 0x69 | RAW_PPG_EVENT                         | (not used — too dense, no use)        |
| 0x6A | ON_DEMAND_SESSION                     | `decodeOnDemandSession`               |
| 0x6C | FEATURE_SESSION                       | `decodeFeatureSession` (sessions + abort reasons) |
| 0x6E | SPO2_IBI_AND_AMPLITUDE                | `decodeSpo2IbiAmp`                    |
| 0x6F | SPO2_EVENT                            | `decodeSpo2`                          |
| 0x70 | SPO2_SMOOTHED                         | `decodeSpo2Smoothed`                  |
| 0x72 | SLEEP_ACM_PERIOD                      | `decodeSleepAcmPeriod`                |
| 0x73 | EHR_TRACE_EVENT                       | `decodeEhrTrace`                      |
| 0x74 | EHR_ACM_INTENSITY                     | `decodeEhrAcm` (workout intensity, 7 samples per 14-byte record) |
| 0x75 | SLEEP_TEMP_EVENT                      | `decodeSleepTemp`                     |
| 0x76 | BEDTIME_PERIOD                        | `decodeBedtimePeriod`                 |
| 0x77 | SPO2_DC_EVENT                         | `decodeSpo2Dc`                        |
| 0x79 | TAG_EVENT                             | `decodeTagEvent`                      |
| 0x7E | REAL_STEP_FEATURE_1                   | 14-byte FFT feature (step counter)    |
| 0x7F | REAL_STEP_FEATURE_2                   | 14-byte FFT feature (partner of 0x7E) |
| 0x80 | GREEN_IBI_QUALITY                     | `decodeIbiQuality` (2-byte samples, all 16 bits used) |
| 0x81 | CVA_RAW_PPG                           | `decodeCvaRaw` (very large volume!)   |
| 0x8B | SPO2_R_PI (Ring 4/5 new)              | `decodeSpo2RPi` (header + 3-byte samples) |

**Fine points**

- `avg_x/y/z` in 0x47 are int8 × 8 (mg scale).
- 0x60: 6 IBIs + amplitudes bit-packed into exactly 14 bytes (`decodeIbiAmplitude`).
- 0x80: `quality_a ≤ 1 && quality_b == 0` reproduces Oura's heart-rate filter.
- 0x81 and 0x60 are the volume-heavy tags (~50 % of the history); decode lazily on demand.

## 4. Sync pump (do not touch)

Two paths in parallel, with fallback:

1. **Long-events API** (`OuraRing.syncExt`, ~2900 records/s) — modern path.
2. **Classic GetEvent pump** — fallback on full dump, ring restart, unsupported.
3. **ExtGetEvent re-read** for gaps; end gap detected up to 240 h (`historyGaps.endMaxHours`).

The official Oura app reads past the shared pointer — parallel operation is survivable, but a race.
The link is temperamental (5–500 records/s depending on ring state).

## 5. Storage

`Directory.Data/oura_history.ndjson` — one line per event as `{"t":tag,"rt":ringTime,"b":"hex bytes"}`.
Written atomically (`schreibeAtomar` in `ring_reader/src/ouraStore.ts`). Storage format = sync format —
that's why a full import from an exported file is bit-identical to a live sync.
