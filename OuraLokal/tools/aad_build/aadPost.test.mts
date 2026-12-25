import { fileURLToPath } from 'node:url';

import { readFileSync } from 'node:fs';
import { postProcess } from '../../ring_reader/src/aadPost.ts';

const AAD = fileURLToPath(new URL('../../ring_reader/test/golden/', import.meta.url));
const GOLDEN = `${AAD}/golden_aad_synth.json`;
const ANCHORS = `${AAD}/aad_anchors.json`;

const nn = (v: unknown): number => (v === null ? NaN : (v as number));
const loadJson = (p: string) =>
  JSON.parse(readFileSync(p, 'utf8').replace(/-?Infinity/g, 'null').replace(/NaN/g, 'null'));

const g = loadJson(GOLDEN);
const a = loadJson(ANCHORS);

const raw: number[][] = g.raw_segments.map((r: unknown[]) => r.map(nn));
const features: number[][] = g.features.map((r: unknown[]) => r.map(nn));
const anchors: number[][] = a.target_embeddings.map((r: unknown[]) => r.map(nn));
const mapping: number[] = a.activity_id_mapping.map((v: number) => v | 0);

const ringMet = features.map((f) => f[20]);
const speeds = features.map((f) => f[95]);
const hasLoc = features.map((f) => f[84]);

const goldWorkouts: number[][] = g.workouts.map((r: unknown[]) => r.map(nn));
const goldSegments: number[][] = g.segments.map((r: unknown[]) => r.map(nn));

const { workouts, segments } = postProcess(raw, ringMet, speeds, hasLoc, anchors, mapping);

let ok = true;
const fail = (msg: string) => { ok = false; console.error('FAIL: ' + msg); };

console.log(`\n=== WORKOUTS ===`);
console.log(`rows: got ${workouts.length}, expected ${goldWorkouts.length}`);
if (workouts.length !== goldWorkouts.length) fail(`workout row count ${workouts.length} != ${goldWorkouts.length}`);

const ID_COLS = [3, 5, 7];
const NUM_COLS = [2, 4, 6, 8];
const START_END = [0, 1];
let wMaxNumDelta = 0;
for (let i = 0; i < Math.min(workouts.length, goldWorkouts.length); i++) {
  const got = workouts[i], exp = goldWorkouts[i];
  for (const c of START_END) if (got[c] !== exp[c]) fail(`workout ${i} col ${c} (start/end) EXACT: got ${got[c]} exp ${exp[c]}`);
  for (const c of ID_COLS) if ((got[c] | 0) !== (exp[c] | 0)) fail(`workout ${i} col ${c} (activity_id) EXACT: got ${got[c]} exp ${exp[c]}`);
  for (const c of NUM_COLS) {
    const d = Math.abs(got[c] - exp[c]);
    if (d > wMaxNumDelta) wMaxNumDelta = d;
    if (!(d < 1e-3)) fail(`workout ${i} col ${c} (proba/conf) |Δ|=${d.toExponential(3)} >= 1e-3`);
  }
  console.log(`  w${i}: [${got.map((v, k) => (ID_COLS.includes(k) ? v | 0 : v.toFixed(4))).join(', ')}]`);
}
console.log(`workouts proba/confidence max|Δ| = ${wMaxNumDelta.toExponential(4)}`);

console.log(`\n=== SEGMENTS ===`);
console.log(`shape: got [${segments.length}, ${segments[0]?.length}] expected [${goldSegments.length}, ${goldSegments[0]?.length}]`);
if (segments.length !== goldSegments.length) fail(`segment row count`);
let sMaxDelta = 0, sWorstR = -1, sWorstC = -1;
const sColMax = new Array<number>(goldSegments[0].length).fill(0);
for (let i = 0; i < Math.min(segments.length, goldSegments.length); i++) {
  for (let c = 0; c < goldSegments[i].length; c++) {
    const gv = goldSegments[i][c], sv = segments[i][c];
    const d = (Number.isNaN(gv) && Number.isNaN(sv)) ? 0 : Math.abs(sv - gv);
    if (d > sColMax[c]) sColMax[c] = d;
    if (d > sMaxDelta) { sMaxDelta = d; sWorstR = i; sWorstC = c; }
  }
}
console.log(`segments max|Δ| = ${sMaxDelta.toExponential(4)}  @ seg ${sWorstR}, col ${sWorstC}`);
console.log(`  per-col max|Δ|: ${sColMax.map((v, c) => `${c}:${v.toExponential(1)}`).join('  ')}`);
if (!(sMaxDelta < 1e-3)) fail(`segments max|Δ| ${sMaxDelta.toExponential(3)} >= 1e-3`);

console.log(ok ? '\nPASS ✓' : '\nFAIL ✗');
if (!ok) process.exit(1);
