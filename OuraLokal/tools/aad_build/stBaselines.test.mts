
import { readFileSync } from 'node:fs';
import { shortTermBaselines } from '../../ring_reader/src/stBaselines.ts';
const cases = JSON.parse(readFileSync(new URL('../../ring_reader/test/golden/golden_stbaselines.json', import.meta.url), 'utf8'));
let ok = true, maxD = 0;
for (const c of cases) {
  if (!c.expect) continue;
  const nights = c.tsd.map((s: number, i: number) => ({
    totalSleepS: s, lowestHr: c.lhr[i], highestTempC: c.ht[i], averageHrv: c.ahv[i],
  }));
  const got = shortTermBaselines(c.dhrv, c.skin, c.hrmin, nights);
  const pairs: [string, number, number][] = [
    ['dhrv', got.dhrv, c.expect[0]], ['skin', got.skinTemp, c.expect[1]],
    ['hrMin', got.hrMin, c.expect[2]], ['nightHrv', got.nightHrv, c.expect[3]],
  ];
  const line = pairs.map(([n, g, e]) => {
    const d = Math.abs(g - e); if (d > maxD) maxD = d;
    if (!(d < 1e-4)) ok = false;
    return `${n} ${g.toFixed(4)}/${e.toFixed(4)}`;
  }).join('  ');
  console.log(`N=${String(c.N).padStart(2)}  ${line}`);
}
console.log(`max|Δ| = ${maxD.toExponential(3)}`);
console.log(ok ? 'PASS ✓' : 'FAIL ✗');
if (!ok) process.exit(1);
