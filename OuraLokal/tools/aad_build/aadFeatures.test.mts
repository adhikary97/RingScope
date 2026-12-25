import { fileURLToPath } from 'node:url';

import { readFileSync } from 'node:fs';
import { extractFeatures } from '../../ring_reader/src/aadFeatures.ts';

const GOLDEN =
  fileURLToPath(new URL('../../ring_reader/test/golden/golden_aad_synth.json', import.meta.url));
const nn = (v: unknown): number => (v === null ? NaN : (v as number));

const raw = readFileSync(GOLDEN, 'utf8').replace(/-?Infinity/g, 'null').replace(/NaN/g, 'null');
const g = JSON.parse(raw);
console.log('json keys:', Object.keys(g).join(', '));
const merged: number[][] = g.merged.map((r: unknown[]) => r.map(nn));
const context: number[] = g.context.map(nn);
const user1: number[] = g.user1.map(nn);
const segBp: number[] = g.seg_bp_idx.map((v: number) => v | 0);
const gold: number[][] = g.features.map((r: unknown[]) => r.map(nn));

const breakpointsTimestamps = segBp.map((i) => merged[i][0]);

const feat = extractFeatures(breakpointsTimestamps, context, user1, merged);

const N = gold.length;
const F = gold[0].length;
console.log(`shape: got [${feat.length}, ${feat[0]?.length}] expected [${N}, ${F}]`);
if (feat.length !== N || feat[0].length !== F) {
  console.error('SHAPE MISMATCH');
  process.exit(1);
}

let overallMax = 0;
let worstSeg = -1;
let worstCol = -1;
const colMax = new Array<number>(F).fill(0);
for (let s = 0; s < N; s++) {
  for (let c = 0; c < F; c++) {
    const d = Math.abs(feat[s][c] - gold[s][c]);
    if (d > colMax[c]) colMax[c] = d;
    if (d > overallMax) {
      overallMax = d;
      worstSeg = s;
      worstCol = c;
    }
  }
}

console.log(`overall max|Δ| = ${overallMax.toExponential(4)}  @ seg ${worstSeg}, col ${worstCol}`);
console.log(`  got=${feat[worstSeg][worstCol]}  gold=${gold[worstSeg][worstCol]}`);

const order = colMax.map((v, c) => [c, v] as [number, number]).sort((a, b) => b[1] - a[1]);
console.log('worst columns (col: max|Δ|):');
for (let k = 0; k < 12; k++) {
  const [c, v] = order[k];
  console.log(`  col ${String(c).padStart(3)}: ${v.toExponential(4)}`);
}

const sample = [0, 1, 2, 8, 9, 10, 20, 22, 46, 47, 79, 85, 91, 95, 96, 111, 112];
console.log('segment 0 sample (col: got | gold):');
for (const c of sample) {
  console.log(`  col ${String(c).padStart(3)}: ${feat[0][c]}  |  ${gold[0][c]}`);
}

const TARGET = 1e-2;
console.log(overallMax < TARGET ? `\nPASS (< ${TARGET})` : `\nFAIL (>= ${TARGET})`);
if (!(overallMax < TARGET)) process.exit(1);
