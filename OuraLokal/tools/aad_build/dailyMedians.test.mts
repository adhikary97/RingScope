import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { dailyMedians } from '../../ring_reader/src/dailyMedians.ts';
const F = fileURLToPath(new URL('../../ring_reader/test/golden/golden_dm.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const g = JSON.parse(readFileSync(F, 'utf8'));
let fail = 0;
for (const [name, c] of Object.entries<any>(g)) {
  const r = dailyMedians({
    hrv: c.hrv, hrvAccuracy: c.hrv_accuracy, hrvTimestamps: c.hrv_timestamps, hrMin: c.hr_min,
    skinTemp: c.skin_temp, skinTempTimestamps: c.skin_temp_timestamps,
    met: c.met, metTimestamps: c.met_timestamps, sleepTimestamps: c.sleep_timestamps,
  });
  const d = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-6, Math.abs(b));
  const w = Math.max(d(r.dhrvMedian, c.out_dhrv), d(r.hrMinMedian, c.out_hr_min), d(r.skinTempMedian, c.out_skin));
  const ok = w < 1e-5;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}: max. rel. Abw. ${w.toExponential(1)}  ` +
              `(dhrv ${r.dhrvMedian.toFixed(4)}/${c.out_dhrv.toFixed(4)}, haut ${r.skinTempMedian.toFixed(4)}/${c.out_skin.toFixed(4)})`);
}
console.log(fail ? `\n${fail} FEHLER` : '\nTagesmediane stimmen mit dem Original überein ✅');
process.exit(fail ? 1 : 0);
