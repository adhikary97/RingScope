# Ring Reader

An independent local ring reader with a React/Capacitor iOS app, model ports and synthetic regression tests. Not an official Oura product.

## Start

1. The model assets are included in this repository: the converted CoreML packages, the original TorchScript reference archives, the native reference library and the extracted weight tables. [MODEL_SETUP.md](MODEL_SETUP.md) documents their layout and how to verify them against `MODEL_ASSETS.json`. No separate import step is needed.
2. Install Node 23.7.0 and Python 3; use Xcode on macOS for iOS builds.
3. Run `bash scripts/setup.sh`, then `bash scripts/test.sh`.
4. For the browser: `cd ring_reader && npm run dev`. Native model execution and BLE require the iOS app.
5. For iOS: `bash scripts/ipa.sh` builds an unsigned `ring_reader/output/ring_reader.ipa`. Sign it locally with your own identifiers and account. `bash scripts/sim.sh` builds and opens the simulator version.
6. In the **profile settings**, enter your own body measurements and baseline values. Then supply your own ring authentication key. Profile changes invalidate derived results; raw ring records are retained.

## Verification

The suite inventory distinguishes passed, failed and intentionally skipped suites. Missing fixtures fail. The one optional cloud-comparison suite requires personal exports and is excluded from public data. The v2 sleep comparison pins the current implementation's synthetic output; it is not an independent oracle against the original classifier.

All supplied measurement fixtures are generated from artificial signals. To regenerate them, install Python 3.12.13 and `tools/aad_build/requirements.lock`, supply the reference assets locally, then run `python tools/aad_build/regen_goldens.py --check`. This creates outputs in a fresh temporary directory and checks them against the delivered hashes. See `ring_reader/test/golden/README.md` for the family matrix.

## Publishing and privacy

Do not publish app builds, credentials, personal profiles/recordings, private audit rules or development history. Review the Git staging area before committing. Note that the bundled model assets are Oura's intellectual property (see LICENSE_NOTICE.md).

The source package is checked for specified identifying content and metadata. This is not a guarantee that an author cannot be recognized from code, prior publications, an account or external knowledge. `scripts/setup_anon_git.sh` sets a local commit identity only.

See [LICENSE_NOTICE.md](LICENSE_NOTICE.md) for the distribution scope and [reference/](reference/) for technical documentation.
