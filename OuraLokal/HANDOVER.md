# Handover

Start with README.md and MODEL_SETUP.md. The model assets are included in-tree; verify them with `python3 scripts/model_assets.py --group all` before building and running the model suite. No account or personal ring data is included.

The app now has a persisted profile editor. All demographic adapters and legacy display/calorie paths read the same profile. Stored computations and display caches are bound to the profile identity.

Validation entry points:
- `bash scripts/test.sh`: web build and the entire reviewed app/tools suite inventory.
- `python3 scripts/model_assets.py`: verify local runtime assets.
- `python tools/aad_build/regen_goldens.py --check`: regenerate every reference output in a fresh directory and compare hashes, using the locked Python environment and local reference assets.
- `bash scripts/sim.sh`: build, install and launch in an iOS simulator.
- `bash scripts/ipa.sh`: build an unsigned IPA for local signing.

The optional private cloud comparison is skipped explicitly. The v2 reference is a regression snapshot of the same implementation. Simulator operation does not prove Bluetooth communication with physical ring hardware.
