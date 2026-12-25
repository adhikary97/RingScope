import { buildDays, type Profile } from '../src/ouraBuild.ts';
import { eqMetersTag, eqMetersProMinute } from '../src/ouraEqDistance.ts';
import type { RingRecord } from '../src/ouraFraming.ts';
import type { SleepSummary } from '../src/sleepnet.ts';
import { readinessTotal, READINESS_W_NORMAL, READINESS_SLOT2W } from '../src/ecoreReadinessScore.ts';

let fail = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) { fail++; console.error(`  ✗ ${name} ${extra}`); }
  else console.log(`  ✓ ${name}  ${extra}`);
};

const PROFILE: Profile = { age: 35, sex: 0, female: false, weightKg: 75 };
const BED_START_MIN = 0, BED_END_MIN = 480, SLEEP_MIN = 450;
const DAYS = 16;
const LAST = new Date(2020, 0, 17);
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayAt = (i: number) => new Date(LAST.getFullYear(), LAST.getMonth(), LAST.getDate() - (DAYS - 1 - i));

const rec = (tag: number, t: number, decoded: Record<string, unknown>): RingRecord => ({
  tag, name: `t${tag}`, ringTime: Math.floor(t / 1000), body: new Uint8Array(0),
  decoded, tEventMs: t,
});

function metProfile(sedentaryMin: number, workoutMin: number, workoutMet: number): number[] {
  const met = new Array<number>(1440).fill(1.8);
  for (let m = BED_START_MIN; m < BED_END_MIN; m++) met[m] = 0.9;

  let placed = 0;
  const slots = [0, 60, 120, 180, 240, 730, 790, 850, 910, 970, 1030, 1090, 1150, 1210, 1270, 1330, 1390];
  for (const s of slots) {
    if (placed >= sedentaryMin) break;
    const n = Math.min(50, sedentaryMin - placed);
    for (let m = s; m < s + n && m < 1440; m++) if (met[m] > 1) { met[m] = 1.2; placed++; }
  }
  for (let m = 800; m < 800 + workoutMin; m++) met[m] = workoutMet;
  return met;
}

function dayRecords(d: Date, rest: boolean): { recs: RingRecord[]; sleep: SleepSummary } {
  const t0 = d.getTime();
  const recs: RingRecord[] = [];

  const met = rest ? metProfile(1440, 0, 1.8) : metProfile(400, 45, 6.5);
  for (let i = 0; i < 1440; i += 13) {
    const chunk = met.slice(i, i + 13);
    const record = rec(0x50, t0 + (i + chunk.length) * 60_000, { met: chunk });

    record.body = Uint8Array.from([1, ...chunk.map((m) => Math.round(m * 10))]);
    recs.push(record);
  }

  const bedStart = t0 + BED_START_MIN * 60_000;
  const bedEnd = t0 + BED_END_MIN * 60_000;
  recs.push(rec(0x76, bedEnd, { bedtime_start_ms: bedStart, bedtime_end_ms: bedEnd, duration_hours: (BED_END_MIN - BED_START_MIN) / 60 }));

  const nEp = Math.floor((bedEnd - bedStart) / 300_000);
  for (let e = 0; e < nEp; e++) {
    const frac = e / nEp;
    const hr = 60 + 10 * Math.abs(frac - 0.12) + (rest ? 1 : 0);
    const rm = 55 + 8 * frac;
    recs.push(rec(0x5d, bedStart + (e + 1) * 300_000, { hr_bpm: [hr], rmssd_ms: [rm] }));
  }

  for (let e = 0; e < nEp; e++) {
    recs.push(rec(0x75, bedStart + (e + 1) * 300_000, { temps_c: [35.2, 35.2, 35.2, 35.2, 35.2, 35.2] }));
  }

  const sleep: SleepSummary = {
    epochSec: 30, hypnogram: '', stagesH: { deep: 90 / 60, light: 270 / 60, rem: 90 / 60, awake: 30 / 60 },
    timeInBedH: (BED_END_MIN - BED_START_MIN) / 60, totalSleepH: SLEEP_MIN / 60,
    efficiencyPct: SLEEP_MIN / (BED_END_MIN - BED_START_MIN) * 100, latencyMin: 15,
    wakeCount: 3, wasoMin: 15, bedStartMs: bedStart, bedEndMs: bedEnd,
  };
  return { recs, sleep };
}

const records: RingRecord[] = [];
const nights: Record<string, { sleep: SleepSummary }> = {};
const steps: Record<string, number> = {};
for (let i = 0; i < DAYS; i++) {
  const d = dayAt(i);
  const isRest = i === DAYS - 3;
  const { recs, sleep } = dayRecords(d, isRest);
  records.push(...recs);
  nights[key(d)] = { sleep };
  steps[key(d)] = isRest ? 2100 : 6600;
}
records.sort((a, b) => (a.tEventMs ?? 0) - (b.tEventMs ?? 0));

const built = buildDays(records, PROFILE, { nights, steps });
const K = key(LAST);
const d = built.days[K];
const sc = built.scores[K];

console.log('Eingaben (Referenztag):');
const inp = d?.activity.ecore_inputs;
ok('ecore_inputs vorhanden', !!inp);
if (inp) {
  console.log('   ', JSON.stringify(inp));

  const prof = metProfile(400, 45, 6.5);
  let wantInactive = 0;
  for (let m = 0; m < 1440; m++) if (!(m >= BED_START_MIN && m < BED_END_MIN) && prof[m] < 1.5) wantInactive++;
  ok('Schlaf zählt NICHT als Sitzzeit', inp.inactive_minutes < 500,
    `inactive=${inp.inactive_minutes} min; bed window excluded (${BED_END_MIN - BED_START_MIN} min)`);
  ok('inaktive Minuten = wache Minuten unter 1,5 MET', inp.inactive_minutes === wantInactive,
    `= ${inp.inactive_minutes} (erwartet ${wantInactive})`);
  ok('Trainingsblock in der MET-Klasse „moderat"', inp.minutes_medium === 45,
    `minutes_medium=${inp.minutes_medium} minutes_high=${inp.minutes_high}`);
  ok('MET-Minuten über 1,5 = 45 × 5', inp.met_min_medium === 225, `= ${inp.met_min_medium}`);
  ok('keine Inaktivitäts-Alarme (Blöcke < 60 min)', inp.inactivity_alerts === 0,
    `= ${inp.inactivity_alerts}`);
  ok('MET-Abdeckung ≈ 100 %', inp.coverage > 0.95, `= ${inp.coverage}`);
}

const eqErwartet = Math.round(eqMetersTag(metProfile(400, 45, 6.5)) / 8);
ok('eq-Distanz aus der MET-Reihe (Ouras Formel)', d?.insights?.eq_distance_8m === eqErwartet,
  `= ${d?.insights?.eq_distance_8m} (erwartet ${eqErwartet} · 8-m-Einheiten; 45 min × ${eqMetersProMinute(65)} m bei 6,5 MET)`);
ok('Erholungsindex-Minuten abgeleitet', (d?.insights?.rhr_time_min ?? 0) > 0,
  `= ${d?.insights?.rhr_time_min} min vor dem Aufwachen`);
ok('Ruhepuls ≈ 60', Math.abs((d?.readiness.resting_hr_bpm ?? 0) - 60) < 2, `= ${d?.readiness.resting_hr_bpm}`);
ok('HRV ≈ 59', Math.abs((d?.readiness.hrv_rmssd_ms ?? 0) - 59) < 3, `= ${d?.readiness.hrv_rmssd_ms}`);

console.log('\nScores (Referenztag):');
ok('Schlaf exakt (ecore)', sc?.sleep.exact === true, `Score ${sc?.sleep.score}`);
ok('Aktivität exakt (ecore)', sc?.activity.exact === true, `Score ${sc?.activity.score}`);
ok('Readiness exakt (ecore)', sc?.readiness.exact === true, `Score ${sc?.readiness.score}`);

ok('Activity plausibel (0 < Score ≤ 100)',
  (sc?.activity.score ?? 0) > 0 && (sc?.activity.score ?? 0) <= 100, `= ${sc?.activity.score}`);
ok('Native activity engine receives the procedural MET bodies', sc?.activity.engine != null);
ok('Displayed calorie and distance goals come from the native engine',
  d?.activity.ecore_inputs?.daily_target === sc?.activity.engine?.targetKcal &&
  d?.activity.ecore_inputs?.target_meters === sc?.activity.engine?.targetM);
const readinessContributors = Array.from({ length: 9 }, (_, i) =>
  sc?.readiness.contributors.find((c) => c.key === `rdy${i}`)?.score ?? 0);
const expectedReadiness = readinessTotal(readinessContributors);
ok('Readiness aggregates displayed contributors with the native weights',
  sc?.readiness.score === expectedReadiness.score, `= ${sc?.readiness.score}; expected ${expectedReadiness.score}`);
ok('Readiness contributor weights retain the native slot mapping',
  Array.from({ length: 9 }, (_, i) =>
    sc?.readiness.contributors.find((c) => c.key === `rdy${i}`)?.weight === READINESS_W_NORMAL[READINESS_SLOT2W[i]]).every(Boolean));
ok('Näherung bleibt als Rückfall erhalten',
  d?.activity.score_approx != null && d?.readiness.score_approx != null,
  `Aktivität ≈ ${d?.activity.score_approx}, Readiness ≈ ${d?.readiness.score_approx}`);

console.log('\nActivity-Contributor (Ouras 7):');
for (const c of sc?.activity.contributors ?? []) {
  console.log(`   ${c.label.padEnd(20)} ${String(c.score).padStart(3)}  w=${(c.weight * 100).toFixed(0)} %  ${c.value}`);
}
console.log('Readiness-Contributor (Ouras 9):');
for (const c of sc?.readiness.contributors ?? []) {
  console.log(`   ${c.label.padEnd(24)} ${String(c.score ?? '—').padStart(3)}  w=${(c.weight * 100).toFixed(0)} %  ${c.value}`);
}

const first = built.days[key(dayAt(0))];
ok('erster Tag ohne Historie bleibt rechenbar', first?.activity.score != null && first?.readiness.score != null,
  `Aktivität ${first?.activity.score}, Readiness ${first?.readiness.score}`);

console.log(fail === 0 ? '\nALLE TESTS BESTANDEN ✅' : `\n${fail} TEST(S) FEHLGESCHLAGEN ❌`);
process.exit(fail === 0 ? 0 : 1);
