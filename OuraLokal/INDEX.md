# Package contents

| Path | Purpose |
| --- | --- |
| `README.md` | Setup, local profile and verification |
| `HANDOVER.md` | Handover overview and limitations |
| `MODEL_SETUP.md` | Model-asset layout and how to verify them |
| `MODEL_ASSETS.json` | Model-asset paths and SHA256 hashes (assets included in-tree) |
| `LICENSE_NOTICE.md` | Distribution scope |
| `scripts/` | Setup, build, tests, simulator and unsigned IPA packaging |
| `reference/` | Protocol, authentication, architecture, model interfaces and pitfalls |
| `ring_reader/src/` | TypeScript application and model ports |
| `ring_reader/ios/` | Native app and widget source |
| `ring_reader/test/golden/` | Synthetic fixtures and regeneration manifest |
| `ring_reader/tools/` | Emulator and optional local device debugging tools |
| `tools/aad_build/` | Synthetic generators, reference dumps and model conversion tools |
| `examples/sample_history/` | Synthetic ring-record example |
| `RELEASE_MANIFEST.json` | Exact hashes of public package files |

The original model archives, extracted tables, converted CoreML packages and native
reference library are included in-tree (Oura's intellectual property; see
LICENSE_NOTICE.md). Personal recordings, cloud exports, signing material, build
outputs and development history are excluded.
