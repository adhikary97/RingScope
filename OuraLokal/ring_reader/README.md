# Ring Reader app

React/Capacitor iOS source for reading a locally authenticated ring and computing
results on the device. Start with the repository [README](../README.md) and
[local model setup](../MODEL_SETUP.md); the model assets are included in-tree.

With the in-tree runtime assets in place:

```sh
npm ci
npm run build
npm test
npx cap sync ios
bash build-ipa.sh
```

`build-ipa.sh` checks the build and both test groups, then creates an unsigned
`output/ring_reader.ipa` for local signing. `IPA_OUT_DIR` overrides its output folder.
The simulator can validate startup and UI; it cannot validate BLE or device memory behavior.

Enter your own measurements in the **profile settings**. Settings persist locally; changing
them invalidates derived results. The shared profile adapters handle model-specific
units and sex encodings. Synthetic defaults are for tests; initial app computation
requires profile setup.

The reviewed inventory contains 43 app suites and 17 tooling suites: 59 active
suites and one explicit optional cloud-comparison skip. Missing required fixtures
fail. Golden data is synthetic and regenerated with the pinned Python environment;
the v2 snapshot is a self-consistency check, not an independent oracle.

For architecture, model interfaces and device constraints see `../reference/`.
Debug exports and device logs may contain personal data and remain local.
