import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { trainingStress, type Sex } from '../../ring_reader/src/trainingStress.ts';
const F = fileURLToPath(new URL('../../ring_reader/test/golden/golden_tss.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const g = JSON.parse(readFileSync(F, 'utf8'));
let fail = 0;
for (const [name, c] of Object.entries<any>(g)) {
  const r = trainingStress(c.mets, c.start, c.age, c.sex as Sex, c.rhr, c.rd, c.vo2 == null ? NaN : c.vo2);
  if (!r) { console.log(`FAIL  ${name}: keine Ausgabe`); fail++; continue; }
  const wantOts: (number|null)[] = c.ots, wantTs: number[] = c.ts, wantHl: (number|null)[] = c.hl;
  if (r.ots.length !== wantOts.length) {
    console.log(`FAIL  ${name}: ${r.ots.length} Werte statt ${wantOts.length}`); fail++; continue;
  }
  let wOts = 0, tsOk = true, hlOk = true;
  for (let i = 0; i < wantOts.length; i++) {
    const a = r.ots[i], b = wantOts[i];
    if (b === null) { if (!Number.isNaN(a)) { wOts = Infinity; } }
    else wOts = Math.max(wOts, Math.abs(a - b) / Math.max(1e-6, Math.abs(b)));
    if (r.tMs[i] !== wantTs[i]) tsOk = false;
    const ha = r.highLow[i], hb = wantHl[i];
    if (hb === null ? !Number.isNaN(ha) : ha !== hb) hlOk = false;
  }
  const ok = wOts < 1e-5 && tsOk && hlOk;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}: n=${r.ots.length}, max.rel.Abw. ${wOts.toExponential(1)}` +
              `${tsOk ? '' : ', ZEITSTEMPEL falsch'}${hlOk ? '' : ', HOCH/NIEDRIG falsch'}`);
}
console.log(fail ? `\n${fail} FEHLER` : '\nTrainingsbelastung stimmt mit dem Original überein ✅');
process.exit(fail ? 1 : 0);
