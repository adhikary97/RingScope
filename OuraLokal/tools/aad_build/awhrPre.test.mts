
import { readFileSync } from 'node:fs';
import { buildAwhrInput, AWHR_FEATURES } from '../../ring_reader/src/awhr.ts';
const g = JSON.parse(readFileSync(new URL('../../ring_reader/test/golden/golden_awhr.json', import.meta.url), 'utf8'));
const hr = (g.hr as number[][]).map(([t, q, b]) => ({ t, quality: q, bpm: b }));
const sm = (g.sm as number[][]).map((r) => ({ t: r[0], v: r.slice(1) }));
const got = buildAwhrInput(hr, sm);
if (!got) { console.error('FAIL: kein Input gebaut'); process.exit(1); }
const exp: number[][] = g.model_input;
console.log(`Zeilen: got ${got.rows}, erwartet ${exp.length}`);
if (got.rows !== exp.length) { console.error('FAIL: Zeilenzahl'); process.exit(1); }

let tsBad = 0;
for (let i = 0; i < got.rows; i++) if (got.timestamps[i] !== g.resampled_ts[i]) tsBad++;
console.log(`Zeitstempel abweichend: ${tsBad}`);

let maxD = 0, worst = [-1, -1];
for (let i = 0; i < got.rows; i++)
  for (let c = 0; c < AWHR_FEATURES; c++) {
    const d = Math.abs(got.x[i * AWHR_FEATURES + c] - exp[i][c]);
    if (d > maxD) { maxD = d; worst = [i, c]; }
  }
console.log(`max|Δ| Features = ${maxD.toExponential(3)}  @ Zeile ${worst[0]}, Spalte ${worst[1]}`);
const ok = tsBad === 0 && maxD < 5e-5;
console.log(ok ? 'PASS ✓' : 'FAIL ✗');
if (!ok) process.exit(1);
