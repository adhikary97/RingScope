# OuraLokal — second local ring reader bundled with this PR

This directory contains a second, independent ring reader written in TypeScript (React + Capacitor for iOS) alongside the Swift RingScope app at the repository root. It is not a drop-in for the Swift app. It is a sister application that reuses the same ring, the same BLE protocol and the same on-device machine learning models.

## What is in it

- `ring_reader/` — the Capacitor iOS app (TypeScript, React, Swift bridge).
- `models/` — the model assets this app runs on device: original TorchScript archives, the native reference library and converted CoreML packages.
- `decompiled/` — decompiled reference material used to derive the ports.
- `tools/` — regenerators and verification scripts.
- `examples/` — small synthetic inputs for the regression tests.
- `reference/` — technical notes.
- `MODEL_SETUP.md`, `MODEL_ASSETS.json`, `LICENSE_NOTICE.md` — model inventory and the distribution notice.

The model assets are Oura's intellectual property and ship here without a redistribution grant. See `LICENSE_NOTICE.md` in this directory. By accepting this PR, this repository will carry those assets and the responsibility that goes with them.

## Why it is in a PR to RingScope

The Swift change at the repository root fixes the stopped-clock bug on dates. Both apps hit the same bug — the models in this directory let the Swift app grow into the same on-device analytics the TypeScript app already runs. Keeping both in one repository makes it clear they target the same ring and share one protocol understanding.

If the Swift fix is wanted but the models are not, the first commit of this PR can be taken on its own.
