import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  ecoreActivitySelfTest, activityScoreEndToEnd, activityScoreFromRaw, actInterp,
  actinfoDefaultMetValues, type ActivityDay,
} from '../src/ecoreActivityScore.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

let fail = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) { fail++; console.error(`  ✗ ${name} ${extra}`); }
  else console.log(`  ✓ ${name}`);
};

console.log('Fixpunkte:');
ok('Self-Test Referenzwoche → 98.69 (Ruhetag-Regel Feature 3+23, Emulator-verifiziert)', ecoreActivitySelfTest() === 98.69, `= ${ecoreActivitySelfTest()}`);
ok('raw=alle 100 → 100', activityScoreFromRaw([100, 100, 100, 100, 100, 100, 100]).total === 100);
ok('raw=alle 95 → 95', activityScoreFromRaw([95, 95, 95, 95, 95, 95, 95]).total === 95);
ok('Kurven-Anker c1(955)=25', Math.abs(actInterp(1, 955) - 25) < 1e-9);
ok('Kurven-Anker c1(400)=95', Math.abs(actInterp(1, 400) - 95) < 1e-9);
ok('Kurven-Anker c4(850)=95', Math.abs(actInterp(4, 850) - 95) < 1e-9);
ok('Kurven-Anker c3(2.8)=95', Math.abs(actInterp(3, 2.8) - 95) < 1e-9);
ok('Kurven-Anker c6(7)=25', Math.abs(actInterp(6, 7) - 25) < 1e-9);
ok('c2(0)=100 / c2(10)=0', actInterp(2, 0) === 100 && actInterp(2, 10) === 0);
ok('MET age25/g1 intensiv', actinfoDefaultMetValues(25, 1)[2] === 1.8 + (7.72 - 1.8) * 1.25);
ok('MET unbekanntes Geschlecht → 0',
  JSON.stringify(actinfoDefaultMetValues(99, 9)) === JSON.stringify([0, 0, 0]));

console.log('Fuzz gegen Emulator (4000 Zustände):');
const G = JSON.parse(readFileSync(join(SCR, 'activity_fuzz_emu.json'), 'utf8')) as {
  cases: { today: ActivityDay; history: ActivityDay[]; age: number; gender: number; f23: boolean }[];
  ref: { fx: number; raw: number[]; disp: number[] }[];
};
let mism = 0; let firstBad = '';
for (let i = 0; i < G.cases.length; i++) {
  const c = G.cases[i];
  const r = activityScoreEndToEnd({
    today: c.today, history: c.history, age: c.age, gender: c.gender, feature23: c.f23,
    baseline: { distanceAverage: c.today.targetReference, vigorousTimeAverage: 20 },
  });
  const w = G.ref[i];

  let bad = Math.abs(r.totalFx - w.fx) > 1;
  for (let k = 0; k < 7 && !bad; k++) if (Math.abs(r.raw[k] - w.raw[k]) > 0.02) bad = true;
  for (let k = 0; k < 6 && !bad; k++) if (Math.abs(Math.round(r.display[k] * 100) - w.disp[k]) > 1) bad = true;
  if (bad) {
    mism++;
    if (!firstBad) {
      firstBad = `case ${i} (f23=${c.f23})\n     TS fx=${r.totalFx} raw=${JSON.stringify(r.raw.map((x) => Math.round(x * 100) / 100))} disp=${JSON.stringify(r.display.map((x) => Math.round(x * 100)))}`
        + `\n     EMU fx=${w.fx} raw=${JSON.stringify(w.raw.map((x) => Math.round(x * 100) / 100))} disp=${JSON.stringify(w.disp)}`;
    }
  }
}
ok('4000 Zustände gegen den Emulator (7 raw exakt, Total + 6 Anzeige ±1 Festkomma = float32-Rundung)', mism === 0,
  mism ? `\n     ${mism} Abweichungen, erste:\n     ${firstBad}` : '');

console.log(fail === 0 ? '\nALLE TESTS BESTANDEN ✅' : `\n${fail} TEST(S) FEHLGESCHLAGEN ❌`);
process.exit(fail === 0 ? 0 : 1);
