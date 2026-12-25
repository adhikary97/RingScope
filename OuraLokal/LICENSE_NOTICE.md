# Sources and distribution scope

This repository contains the application source, technical documentation, test code and independently generated synthetic reference data. It also includes the upstream TorchScript archives, the native reference library, decompiled upstream Java, the converted CoreML models, extracted weight tables and the packed v2 classifier; see `MODEL_SETUP.md` and `MODEL_ASSETS.json`.

No license or redistribution permission for Oura's original or derived model assets is granted by this project. Access to an APK does not itself grant permission to redistribute its contents. Asset manifests identify compatible files; they do not grant rights to those files. Any separately supplied third-party dependencies retain their own licenses.

The source is a reverse-engineered implementation, not an official Oura product. Its model comparisons use synthetic inputs and do not establish clinical accuracy or full equivalence to Oura's cloud service. The optional comparison with personal cloud exports is excluded from the public test data.

Ring keys, profile settings and collected records are supplied by the person running the app. Optional cloud features, if enabled with that person's own credentials, communicate with the configured Oura API. The public release contains no personal credentials or recordings by design; audit results describe the checks performed rather than a guarantee against all possible attribution.
