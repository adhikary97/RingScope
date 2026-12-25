import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { cvaCalibrate, type CvaCalibratorInput } from '../../ring_reader/src/cvaCalibrator.ts';
const F = fileURLToPath(new URL('../../ring_reader/test/golden/golden_cva_cal.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const g = JSON.parse(readFileSync(F, 'utf8'));
const T0 = 1753315200;
let fail = 0;
for (const [name, c] of Object.entries<any>(g)) {
  const n = c.n as number;
  const inp: CvaCalibratorInput = {
    dailyCva: c.cva, hwSerialChangeS: T0 - 86400 * c.hw_vor_tagen,
    calibratedValues: c.werte, offsets: c.offsets, isOffsetFrozen: c.frozen,
    timestampsS: Array.from({ length: n }, (_, i) => T0 - 86400 * (n - i)),
    sexAtBirth: c.sex, freezeOffsetDays: c.freeze_days ?? undefined,
    resetBaseline: !!c.reset,
  };
  const r = cvaCalibrate(inp);
  const meine = [r.calibratedCva, r.offset, r.isOffsetFrozen, r.pwv, r.smoothedCva, r.smoothedPwv];
  const soll = c.out as number[];
  let worst = 0, wi = -1;
  for (let i = 0; i < 6; i++) {
    const a = meine[i], b = soll[i];
    const bNaN = b === null || Number.isNaN(b);
    if (bNaN) { if (!Number.isNaN(a)) { worst = Infinity; wi = i; } continue; }
    const d = Math.abs(a - b) / Math.max(1e-6, Math.abs(b));
    if (d > worst) { worst = d; wi = i; }
  }
  const ok = worst < 1e-5;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}: max. rel. Abw. ${worst.toExponential(1)}` +
    (ok ? '' : `  bei [${wi}] (${meine[wi]} vs ${soll[wi]})`));
}
console.log(fail ? `\n${fail} FEHLER` : '\nCVA-Kalibrator stimmt mit dem Original überein ✅');
process.exit(fail ? 1 : 0);
