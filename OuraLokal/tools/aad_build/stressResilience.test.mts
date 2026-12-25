import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { stressResilience, type ResilienceInput } from '../../ring_reader/src/stressResilience.ts';
const F = fileURLToPath(new URL('../../ring_reader/test/golden/resilience_golden.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const g = JSON.parse(readFileSync(F, 'utf8'));
let fail = 0;

for (const [name, c] of Object.entries<any>(g)) {
  const inp: ResilienceInput = {
    sleepStartMs: c.sleep_start, sleepEndMs: c.sleep_end,
    sleepScore: c.sleep_score, hrvBalance: c.hrv_balance ?? NaN,
    recoveryIndex: c.recovery_index, restingHeartRate: c.resting_heart_rate,
    stress: c.stress, stressMs: c.stress_ts,
    stressLim: -0.5, recoveryLim: 0.5, satStress: -2.0, satRecovery: 2.0,
    dailyStressList: c.daily_stress_list, dailyRestorativeList: c.daily_restorative_list,
    dailySleepRecoveryList: c.daily_sleep_recovery_list,
  };
  const r = stressResilience(inp);
  if (!r) { console.log(`FAIL  ${name}: keine Ausgabe`); fail++; continue; }
  const soll = c.out as (number | null)[];

  const meine = [r.dailyStress, r.dailyRestorative, r.dailySleepRecovery,
                 r.levelStress, r.levelRestorative, r.levelSleepRecovery];
  let worst = 0, wi = -1;
  for (let i = 0; i < 6; i++) {
    if (soll[i] == null) continue;
    const d = Math.abs(meine[i] - (soll[i] as number)) / Math.max(1e-3, Math.abs(soll[i] as number));
    if (d > worst) { worst = d; wi = i; }
  }
  const ok = worst < 1e-4;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}: max. rel. Abw. ${worst.toExponential(1)}` +
    (ok ? '' : ` bei [${wi}] (${meine[wi]?.toFixed(4)} vs ${soll[wi]})`) +
    `   Stufe ${r.resilienceLevel}`);
}
if (fail) {
  console.log(`\n${fail} FEHLER — BEKANNT: Der Fall „sprunghaft" weicht um ~1 % ab.`);
  console.log('Ursache: Das Modell belegt nur 1.134 der 1.428 Rasterpunkte, unsere Rasterung alle.');
  console.log('Weder exaktes noch float32-Raster reproduziert die 1.134 — die Verluste entstehen');
  console.log('offenbar erst beim Mitteln je Block. Bei realistischen (glatten) Reihen stimmt alles');
  console.log('auf 1e-7; nur bei harten Sprüngen wirkt sich der Unterschied aus.');
  console.log('Der Test bleibt bewusst ROT, statt die Toleranz aufzuweichen.');
} else console.log('\nStress-Resilienz stimmt mit dem Original überein ✅');
process.exit(fail ? 1 : 0);
