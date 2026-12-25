import { fileURLToPath } from 'node:url';

import { readFileSync } from 'node:fs';
import { postProcess } from '../../ring_reader/src/aadPost.ts';

const DIR = fileURLToPath(new URL('../../ring_reader/test/golden/', import.meta.url));
const nn = (v: unknown): number => (v === null ? NaN : (v as number));
const load = (p: string) =>
  JSON.parse(readFileSync(p, 'utf8').replace(/-?Infinity/g, 'null').replace(/NaN/g, 'null'));

const g = load(`${DIR}/golden_aad_synth.json`);
const a = load(`${DIR}/aad_anchors.json`);

const raw: number[][] = g.raw_segments.map((r: unknown[]) => r.map(nn));
const features: number[][] = g.features.map((r: unknown[]) => r.map(nn));
const anchors: number[][] = a.target_embeddings.map((r: unknown[]) => r.map(nn));
const mapping: number[] = a.activity_id_mapping.map((v: number) => v | 0);
const ringMet = features.map((f) => f[20]);
const speeds = features.map((f) => f[95]);
const hasLoc = features.map((f) => f[84]);

const { workouts } = postProcess(raw, ringMet, speeds, hasLoc, anchors, mapping);

let ok = true;
const fail = (m: string) => { ok = false; console.error('FAIL: ' + m); };
const CYCLING = 5;

const ride = workouts.find((w) => (w[3] | 0) === CYCLING && Math.abs(w[0] - 1020) <= 5);
if (!ride) fail('kein Radfahren (id 5) erkannt');
else {
  console.log(`Radfahren: ${ride[0]}–${ride[1]} min  proba ${ride[2].toFixed(3)}  conf ${ride[4].toFixed(3)}`);
  if (Math.abs(ride[0] - 1020) > 5) fail(`Start ${ride[0]} != ~1020`);
  if (Math.abs(ride[1] - 1063) > 6) fail(`Ende ${ride[1]} != ~1063`);
  if (!(ride[2] > 0.7)) fail(`is_workout_proba ${ride[2].toFixed(3)} <= 0.7`);
}
console.log(`workouts gesamt: ${workouts.length}  ids: ${workouts.map((w) => w[3] | 0).join(',')}`);
console.log(ok ? 'PASS ✓' : 'FAIL ✗');
if (!ok) process.exit(1);
