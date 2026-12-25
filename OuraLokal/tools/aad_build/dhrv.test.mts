import { readFileSync } from 'node:fs';
import { imputeDhrv } from '../../ring_reader/src/dhrv.ts';
const g = JSON.parse(readFileSync(new URL('../../ring_reader/test/golden/golden_dhrv.json', import.meta.url), 'utf8'));
let ok = true, maxD = 0;
for (const [i, c] of g.cases.entries()) {
  const got = imputeDhrv({ tempSkin: c.temp, met: c.met, hr: c.hr }, { dhrv: c.dhrv_b, hr: c.hr_b, temp: c.temp_b });
  if (got == null) { console.log(`case${i}: NULL (erwartet ${c.pred})`); ok = false; continue; }
  const d = Math.abs(got - c.pred); if (d > maxD) maxD = d;
  if (!(d < 1e-3)) ok = false;
  console.log(`case${i}: ${got.toFixed(4)} / ${c.pred.toFixed(4)}  |Δ|=${d.toExponential(2)}`);
}
console.log(`max|Δ| = ${maxD.toExponential(3)}`);
console.log(ok ? 'PASS ✓' : 'FAIL ✗');
if (!ok) process.exit(1);
