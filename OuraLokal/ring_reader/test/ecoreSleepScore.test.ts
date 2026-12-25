import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  ecoreSleepSelfTest, sleepInitLimits, sleepTimingScore, sleepContributor,
  sleepScoreEndToEnd, SLEEP_BP_STATIC,
} from '../src/ecoreSleepScore.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

let fail = 0;
const ok = (name: string, cond: boolean, extra = '') => {
  if (!cond) { fail++; console.error(`  ✗ ${name} ${extra}`); }
  else console.log(`  ✓ ${name}`);
};

console.log('Fixpunkte:');
ok('Self-Test Referenznacht → 73', ecoreSleepSelfTest() === 73, `= ${ecoreSleepSelfTest()}`);

const L25 = sleepInitLimits(25);
ok('init_limits(25) sl0', JSON.stringify(L25[0]) === JSON.stringify([0, 221, 521, 553]), JSON.stringify(L25[0]));
ok('init_limits(25) sl1', JSON.stringify(L25[1]) === JSON.stringify([0, 27, 97, 150]), JSON.stringify(L25[1]));
ok('init_limits(25) sl2', JSON.stringify(L25[2]) === JSON.stringify([0, 32, 117, 150]), JSON.stringify(L25[2]));

ok('timing mid=180 → 100', sleepTimingScore(0, 0, 180) === 100);
ok('timing mid=540 → 0', sleepTimingScore(0, 0, 540) === 0);
ok('timing mid=300 → 62.5', sleepTimingScore(0, 0, 300) === 62.5, `= ${sleepTimingScore(0, 0, 300)}`);
ok('contributor eff m=92 → 97', sleepContributor(92, SLEEP_BP_STATIC[3]) === 97);
ok('contributor sl8 m=110 → 90', sleepContributor(110, SLEEP_BP_STATIC[8]) === 90);
ok('synthetische Nacht (age 35) → 73', sleepScoreEndToEnd({
  totalMin: 420, remMin: 100, deepMin: 80, tibMin: 460, latencyMin: 12,
  midsleepMin: 500, age: 35, restfulnessSub: [70, 70, 70],
}).score === 73);

console.log('Fuzz gegen Python (4000 Nächte):');
interface Case { totalMin: number; remMin: number; deepMin: number; tibMin: number; latencyMin: number; midsleepMin: number; age: number; r: [number, number, number]; }
const cases: Case[] = [];
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const ri = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
for (let i = 0; i < 4000; i++) {
  const totalMin = ri(120, 620);
  const remMin = ri(0, Math.min(220, totalMin));
  const deepMin = ri(0, Math.min(200, totalMin - remMin));
  const tibMin = totalMin + ri(0, 120);
  cases.push({
    totalMin, remMin, deepMin, tibMin,
    latencyMin: ri(0, 90), midsleepMin: ri(-260, 600), age: ri(18, 80),
    r: [ri(1, 100), ri(1, 100), ri(1, 100)],
  });
}

const py = `
import sys, json
sys.path.insert(0, ${JSON.stringify(SCR)})
import score_formulas as s
cases = json.load(sys.stdin)
out = []
for c in cases:
    r = s.sleep_score_end_to_end(c['totalMin'], c['deepMin'], c['remMin'], c['tibMin'],
        c['latencyMin'], c['midsleepMin'], c['age'], tuple(c['r']))
    out.append([r['total'], r['subscores']['total'], r['subscores']['rem'], r['subscores']['deep'],
                r['subscores']['eff'], r['subscores']['latency'], r['subscores']['timing']])
print(json.dumps(out))
`;
const refRaw = execFileSync('python3', ['-c', py], { input: JSON.stringify(cases), maxBuffer: 1 << 26 }).toString();
const ref: number[][] = JSON.parse(refRaw);

let mism = 0; let firstBad = '';
for (let i = 0; i < cases.length; i++) {
  const c = cases[i];
  const r = sleepScoreEndToEnd({
    totalMin: c.totalMin, remMin: c.remMin, deepMin: c.deepMin, tibMin: c.tibMin,
    latencyMin: c.latencyMin, midsleepMin: c.midsleepMin, age: c.age, restfulnessSub: c.r,
  });

  const mine = [r.score, r.sub[0], r.sub[2], r.sub[1], r.sub[3], r.sub[4], r.sub[8]];
  const want = ref[i];
  if (JSON.stringify(mine) !== JSON.stringify(want)) {
    mism++;
    if (!firstBad) firstBad = `case ${JSON.stringify(c)}\n     TS=${JSON.stringify(mine)} PY=${JSON.stringify(want)}`;
  }
}
ok(`4000 Nächte bit-genau (Score + 6 Sub-Scores)`, mism === 0, mism ? `\n     ${mism} Abweichungen, erste:\n     ${firstBad}` : '');

console.log(fail === 0 ? '\nALLE TESTS BESTANDEN ✅' : `\n${fail} TEST(S) FEHLGESCHLAGEN ❌`);
process.exit(fail === 0 ? 0 : 1);
