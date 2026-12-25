import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  ecoreReadinessSelfTest, recoveryDefaultBaselines, readinessTotal, rcTemperature,
  rcPreviousNight, rcSleepBalance, rcPrevDayActivity, rcActivityBalance, rcRestingHr,
  rcRecoveryIndex, rcHrvBalance, afWeightedMean,
} from '../src/ecoreReadinessScore.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

let fail = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) { fail++; console.error(`  ✗ ${name} ${extra}`); }
  else console.log(`  ✓ ${name}`);
};

console.log('Fixpunkte:');
ok('Self-Test Referenzfall (Seed-Baselines) → 77', ecoreReadinessSelfTest() === 77, `= ${ecoreReadinessSelfTest()}`);
const B = recoveryDefaultBaselines(34);
ok('Baseline Temperatur 36,70 / 0,50', B.mean[7] === 3670 && B.dev[7] === 50);
ok('Baseline Schlaf-Score 90 / 10', B.mean[0] === 90 && B.dev[0] === 10);
ok('Baseline Ruhepuls 60 / 20', B.mean[2] === 60 && B.dev[2] === 20);
ok('Temp z=0 → 100', rcTemperature(3670, 29360, 400) === 100);
ok('Temp z=+2 → 55', rcTemperature(3770, 29360, 400) === 55);
ok('Temp z=−2 → 85', rcTemperature(3570, 29360, 400) === 85);
ok('Temp 0 / ≥43 °C → 0', rcTemperature(0, 29360, 400) === 0 && rcTemperature(4300, 29360, 400) === 0);
ok('Gate: Temp-Contributor 100 → kein 2. Pass',
  readinessTotal([60, 70, 82, 76, 100, 100, 88, 87, 0]).twoPass === false);
ok('Gate: Temp-Contributor 55 → 2. Pass',
  readinessTotal([60, 70, 82, 76, 100, 55, 88, 87, 0]).twoPass === true);

console.log('Fuzz gegen Python (6000 Zustände):');
let seed = 424242;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const ri = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const rf = (lo: number, hi: number) => lo + rnd() * (hi - lo);

interface Case {
  age: number; sleepScore: number; sleep14: number[]; eq14: number[];
  zEq: number; zVig: number; zSed: number; actValue: number;
  rhr: number; temp: number; rhrTime: number; rmssd: number; off: number;
}
const cases: Case[] = [];
for (let i = 0; i < 6000; i++) {
  const n14 = ri(1, 14);
  const sleep14: number[] = []; const eq14: number[] = [];
  for (let d = 0; d < n14; d++) {
    sleep14.push(rnd() < 0.1 ? 0 : ri(120, 700));
    eq14.push(rnd() < 0.1 ? 0 : ri(1, 3000));
  }
  cases.push({
    age: ri(18, 80), sleepScore: ri(1, 100), sleep14, eq14,
    zEq: rf(-3, 3), zVig: rf(-3, 3), zSed: rf(-3, 3), actValue: rf(0, 3000),
    rhr: rf(35, 95), temp: ri(3400, 3950), rhrTime: rf(0, 600), rmssd: rf(5, 200),
    off: ri(0, 8),
  });
}

const py = `
import sys, json
sys.path.insert(0, ${JSON.stringify(SCR)})
import score_formulas as s
out = []
for c in json.load(sys.stdin):
    B = s.recovery_default_baselines(c['age'])
    cc = [
        s.rc_previous_night(c['sleepScore'], *B[0]),
        s.rc_sleep_balance(c['sleep14'], *B[1]),
        s.rc_prev_day_activity(c['zEq'], c['zVig'], c['zSed']),
        s.rc_activity_balance(c['actValue'], B[4][0]),
        s.rc_resting_hr(c['rhr'], *B[2]),
        s.rc_temperature(c['temp'], 29360, 400),
        s.rc_recovery_index(c['rhrTime'], *B[3]),
        s.rc_hrv_balance(c['rmssd'], *B[8]),
        0,
    ]
    cc[c['off']] = 0
    r = s.readiness_total(cc)
    out.append({'c': cc, 'total': r['total'], 'p1': r['pass_normal'],
                'p2': r['pass_temp'], 'two': r['two_pass'],
                'afm': s.af_weighted_mean(c['eq14'])})
print(json.dumps(out))
`;
const refRaw = execFileSync('python3', ['-c', py], {
  input: JSON.stringify(cases), maxBuffer: 1 << 27,
}).toString();
const ref: { c: number[]; total: number; p1: number; p2: number | null; two: boolean; afm: number }[] =
  JSON.parse(refRaw);

let mism = 0; let firstBad = '';
for (let i = 0; i < cases.length; i++) {
  const q = cases[i];
  const Bi = recoveryDefaultBaselines(q.age);
  const c = [
    rcPreviousNight(q.sleepScore, Bi.mean[0], Bi.dev[0]),
    rcSleepBalance(q.sleep14, Bi.mean[1], Bi.dev[1]),
    rcPrevDayActivity(q.zEq, q.zVig, q.zSed),
    rcActivityBalance(q.actValue, Bi.mean[4]),
    rcRestingHr(q.rhr, Bi.mean[2], Bi.dev[2]),
    rcTemperature(q.temp, 29360, 400),
    rcRecoveryIndex(q.rhrTime, Bi.mean[3], Bi.dev[3]),
    rcHrvBalance(q.rmssd, Bi.mean[8], Bi.dev[8]),
    0,
  ];
  c[q.off] = 0;
  const r = readinessTotal(c);
  const w = ref[i];
  let bad = r.score !== w.total || r.passNormal !== w.p1 || r.twoPass !== w.two
    || r.passTemp !== w.p2 || afWeightedMean(q.eq14) !== w.afm;
  for (let k = 0; k < 9 && !bad; k++) if (c[k] !== w.c[k]) bad = true;
  if (bad) {
    mism++;
    if (!firstBad) {
      firstBad = `case ${i}\n     TS c=${JSON.stringify(c)} total=${r.score} p1=${r.passNormal} p2=${r.passTemp}`
        + `\n     PY c=${JSON.stringify(w.c)} total=${w.total} p1=${w.p1} p2=${w.p2}`;
    }
  }
}
ok('6000 Zustände bit-genau (9 Contributor + beide Pässe + Total + Recency-Mittel)', mism === 0,
  mism ? `\n     ${mism} Abweichungen, erste:\n     ${firstBad}` : '');

console.log(fail === 0 ? '\nALLE TESTS BESTANDEN ✅' : `\n${fail} TEST(S) FEHLGESCHLAGEN ❌`);
process.exit(fail === 0 ? 0 : 1);
