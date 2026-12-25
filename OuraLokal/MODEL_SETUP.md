# Model assets

The model assets are included in this repository, in place:

- Converted CoreML packages under `ring_reader/ios/App/App/*.mlpackage/`
- Original TorchScript reference archives under `models/originals/`
- Native reference library `models/native/libappecore.so`
- Extracted weight tables (e.g. `ring_reader/src/*Weights.ts`) and the packed v2 classifier
- Decompiled upstream Java references under `decompiled/`

Their exact relative paths and SHA256 hashes are listed in `MODEL_ASSETS.json`.

## Verify the assets

```sh
python3 scripts/model_assets.py --group all
```

This checks every listed file against its SHA256 in `MODEL_ASSETS.json`. It copies nothing
and makes no network request; it only confirms the in-tree assets are intact.

## Build and test

```sh
cd ring_reader
npm ci
npm run build
npm test
```

The runtime CoreML packages are already in place, so the iOS build and the model tests run
without any extra import step.

## Regenerating the goldens

The reference `.pt` archives and `libappecore.so` are only needed to regenerate the synthetic
goldens. Install Python 3.12.13 and `tools/aad_build/requirements.lock`, then run
`python tools/aad_build/regen_goldens.py --check`. The existing synthetic goldens do not require
the reference archives for the TypeScript tests.

## Licensing

The model archives, CoreML conversions, native library and decompiled references are Oura's
intellectual property, extracted from the Android APK and included here for reference and
reproduction. This project grants no license or redistribution permission for them; see
`LICENSE_NOTICE.md`.
