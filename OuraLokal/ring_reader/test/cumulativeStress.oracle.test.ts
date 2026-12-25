import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { cumulativeStress, type CumulativeStressInput } from '../src/cumulativeStress.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));
const NN = (a: (number | null)[]): number[] => a.map((x) => (x == null ? Number.NaN : x));

function build(a: Record<string, (number | null)[]>): CumulativeStressInput {
  return {
    gotUps: NN(a.got_ups), lowestHeartRate: NN(a.lowest_heart_rate), averageHrv: NN(a.average_hrv),
    restingHrAverage: NN(a.resting_hr_average), longSleepHrv: NN(a.long_sleep_hrv),
    highestTemperature: NN(a.highest_temperature), temperatureDev: NN(a.temperature_dev),
    temperatureDevBaseline: NN(a.temperature_dev_baseline), totalSleepDuration: NN(a.total_sleep_duration),
    cyclePhase: NN(a.cycle_phase), interpretedCyclePhase: NN(a.interpreted_cycle_phase),
    sleepFragmentationIndex: NN(a.sleep_fragmentation_index), normHrvMedianHR5min: NN(a.norm_hrv_medianHR_5min),
    medianHrvQuality5min: NN(a.median_hrv_quality_5min), normalisedIqr: NN(a.normalised_iqr),
    normTempWake: NN(a.norm_temp_wake), averageMetMinutes: NN(a.average_met_minutes),
    sleepPhase30Sec: NN(a.sleep_phase_30_sec), hrvItems: NN(a.hrv_items), hrvMedianHR5min: NN(a.hrv_medianHR_5min),
    hrvQuality5min: NN(a.hrv_quality_5min), tempSkin: NN(a.temp_skin),
    temperatureAvg: NN(a.temperature_avg)[0], nDaysToOvulation: NN(a.n_days_to_ovulation)[0],
    nDaysToPeriod: NN(a.n_days_to_period)[0], bedtimeStartMs: NN(a.bedtime_start)[0],
    tempSkinTimestampsMs: NN(a.temp_skin_timestamps),
  };
}

const NAMES = ['score', 'contrib_fragmentation', 'contrib_heart', 'contrib_sleepMotions', 'contrib_activity',
  'contrib_temperature', 'latest_sfi', 'latest_normHrvMedianHR', 'latest_medianHrvQuality', 'latest_normIqr',
  'latest_normTempWake', 'cyclePhaseLatest', 'ui_fragmentation', 'ui_heart', 'ui_sleepMotions', 'ui_activity', 'ui_temperature'];

interface Case { args: Record<string, (number | null)[]>; out: (number | number[] | null)[] }

function run(): boolean {
  const g: Record<string, Case> = JSON.parse(readFileSync(`${SCR}/cumstress_golden.json`, 'utf8'));

  let worst = 0, worstWhere = '';
  const rows: string[] = [];
  for (const [name, c] of Object.entries(g)) {
    const r = cumulativeStress(build(c.args));
    const mine = [r.score, r.contributors.fragmentation, r.contributors.heart, r.contributors.sleepMotions,
      r.contributors.activity, r.contributors.temperature, r.latest.sfi, r.latest.normHrvMedianHR5min,
      r.latest.medianHrvQuality5min, r.latest.normalisedIqr, r.latest.normTempWake, r.interpretedCyclePhaseLatest,
      r.ui.fragmentation, r.ui.heart, r.ui.sleepMotions, r.ui.activity, r.ui.temperature];

    let cw = 0, ci = -1;
    for (let i = 0; i < 17; i++) {
      const soll = c.out[i];
      if (typeof soll !== 'number' || !Number.isFinite(soll)) continue;
      const d = Math.abs(mine[i] - soll);
      if (d > cw) { cw = d; ci = i; }
    }

    const cp = c.out[17] as number[];
    let cpMax = 0;
    for (let k = 0; k < cp.length; k++) cpMax = Math.max(cpMax, Math.abs(r.clusterProba[k] - cp[k]));

    const caseWorst = Math.max(cw, cpMax);
    const where = cpMax > cw ? 'cluster_proba' : NAMES[ci];
    if (caseWorst > worst) { worst = caseWorst; worstWhere = `${name}/${where}`; }
    rows.push(`  ${name.padEnd(14)} score TS=${r.score}/.pt=${c.out[0]}  max|Δ|=${caseWorst.toExponential(2)} @${where}`);
  }

  console.log('\n=== Kumulativer Stress (cumulative_stress_1_2_2) ===');
  for (const row of rows) console.log(row);
  console.log(`  → alle Ausgaben (Score, 5 Beiträge, 5 latest, cycle, 5 UI, cluster_proba), 8 Fälle:`);
  console.log(`     max|Δ| = ${worst.toExponential(3)} @${worstWhere}   (Ziel < 1e-4; Rest = float32 vs float64)`);

  const pass = worst < 1e-4;
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if (run()) { console.log('\nKUMULATIV-STRESS-TEST BESTANDEN'); process.exit(0); }
  console.log('\nKUMULATIV-STRESS-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
