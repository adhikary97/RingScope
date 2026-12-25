import { readFileSync } from 'node:fs';
import { eqMetersProMinute, eqMetersTag } from '../src/ouraEqDistance.ts';
let fails = 0;
function ok(cond: boolean, msg: string) { if (!cond) { fails++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); }
const ref = (met10: number): number => {
  if (met10 < 19) return 0;
  const v = BigInt(met10 < 33 ? 2200 * met10 - 39300 : 1000 * met10 + 300);
  const q = (v * 458129845n) >> 32n;
  const r = (q >> 6n) + ((q >> 31n) & 1n);
  return Number(r);
};
let alle = true;
for (let m = 0; m <= 255; m++) if (eqMetersProMinute(m) !== ref(m)) { alle = false; console.log(`  Abweichung met10 ${m}: ${eqMetersProMinute(m)} ≠ ${ref(m)}`); }
ok(alle, 'alle 256 met10-Werte identisch zur BigInt-Referenz der ARM-Sequenz');
{

  const tab = JSON.parse(readFileSync(new URL('./golden/actinfo_tables.json', import.meta.url), 'utf8')).eq_meters_met10 as number[];
  let bad = 0; for (let m = 0; m < tab.length; m++) if (eqMetersProMinute(m) !== tab[m]) bad++;
  ok(bad === 0, `alle ${tab.length} Werte identisch zur Emulator-Tabelle (Abweichungen: ${bad})`);
}
ok(eqMetersProMinute(18) === 0 && eqMetersProMinute(19) > 0, 'Schwelle 1,9 MET');
ok(eqMetersProMinute(32) < eqMetersProMinute(33), 'monoton am Knick 3,2/3,3 MET');
const tage = JSON.parse(readFileSync(new URL('./golden/eq_distance_days.json', import.meta.url), 'utf8')) as { day: string; equivalent_walking_distance: number; items: (number | null)[] }[];
for (const t of tage) {
  const s = eqMetersTag(t.items.filter((x): x is number => x != null));
  ok(s === t.equivalent_walking_distance, `${t.day}: Σ met.items → ${s} m = Engine ${t.equivalent_walking_distance} m`);
}
if (fails) { console.log(`FEHLER: ${fails}`); process.exit(1); } else console.log('eqDistance: alle Tests grün');
