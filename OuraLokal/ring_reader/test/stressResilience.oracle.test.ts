import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { stressResilience, type ResilienceInput } from '../src/stressResilience.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

interface Case {
  sleep_start: number[]; sleep_end: number[];
  sleep_score: number; hrv_balance: number | null; recovery_index: number; resting_heart_rate: number;
  stress: number[]; stress_ts: number[];
  daily_stress_list: number[]; daily_restorative_list: number[]; daily_sleep_recovery_list: number[];
  out: (number | null)[];
}

const MUST = [0, 1, 2, 3, 4, 5, 6, 9];
const NAMES = ['dailyStress', 'dailyRestorative', 'dailySleepRecovery', 'levelStress',
  'levelRestorative', 'levelSleepRecovery', 'longTermRestorative', 'longTermStress'];

const QUIRK = [7, 8, 10, 11];
const QUIRK_NAMES = ['longTermSleepRecovery', 'longTermRecovery', 'resilienceLevel', 'granularLevel'];

function run(): boolean {
  const g: Record<string, Case> = JSON.parse(readFileSync(`${SCR}/resilience_golden.json`, 'utf8'));

  let worst = 0;
  let worstWhere = '';
  const rows: string[] = [];
  for (const [name, c] of Object.entries(g)) {
    const inp: ResilienceInput = {
      sleepStartMs: c.sleep_start, sleepEndMs: c.sleep_end,
      sleepScore: c.sleep_score, hrvBalance: c.hrv_balance ?? Number.NaN,
      recoveryIndex: c.recovery_index, restingHeartRate: c.resting_heart_rate,
      stress: c.stress, stressMs: c.stress_ts,
      stressLim: -0.5, recoveryLim: 0.5, satStress: -2.0, satRecovery: 2.0,
      dailyStressList: c.daily_stress_list, dailyRestorativeList: c.daily_restorative_list,
      dailySleepRecoveryList: c.daily_sleep_recovery_list,
    };
    const r = stressResilience(inp);
    if (!r) { rows.push(`  ${name.padEnd(13)} FEHLER: keine Ausgabe`); worst = Infinity; continue; }

    const mineByIdx: Record<number, number> = {
      0: r.dailyStress, 1: r.dailyRestorative, 2: r.dailySleepRecovery,
      3: r.levelStress, 4: r.levelRestorative, 5: r.levelSleepRecovery,
      6: r.longTermRestorative, 9: r.longTermStress,
    };
    const quirkByIdx: Record<number, number> = {
      7: r.longTermSleepRecovery, 8: r.longTermRecovery, 10: r.resilienceLevel, 11: r.granularLevel,
    };

    let caseWorst = 0, caseIdx = -1;
    for (const i of MUST) {
      const soll = c.out[i];
      if (soll == null) continue;
      const d = Math.abs(mineByIdx[i] - soll);
      if (d > caseWorst) { caseWorst = d; caseIdx = i; }
    }
    if (caseWorst > worst) { worst = caseWorst; worstWhere = `${name}/${NAMES[MUST.indexOf(caseIdx)]}`; }

    const quirkStr = QUIRK.map((i, k) =>
      `${QUIRK_NAMES[k]} TS=${quirkByIdx[i].toFixed(2)}/.pt=${c.out[i]}`).join(', ');
    rows.push(`  ${name.padEnd(13)} MUST max|Δ|=${caseWorst.toExponential(2)} (@${NAMES[MUST.indexOf(caseIdx)]}), `
      + `res=${r.resilienceLevel}  [.pt-Bug: ${quirkStr}]`);
  }

  console.log('\n=== Stress-Resilienz (stress_resilience_2_2_1) ===');
  for (const row of rows) console.log(row);
  console.log(`  → 8 nachgebaute Ausgaben, 6 Fälle: max|Δ| = ${worst.toExponential(3)} @${worstWhere}   (Ziel < 1e-4)`);

  const pass = worst < 1e-4;
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if (run()) { console.log('\nRESILIENZ-TEST BESTANDEN'); process.exit(0); }
  console.log('\nRESILIENZ-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
