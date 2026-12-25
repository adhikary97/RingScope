import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { preprocess, postprocess, type IllnessInput } from '../../ring_reader/src/illness.ts';
const F = fileURLToPath(new URL('../../ring_reader/test/golden/golden_illness.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const g = JSON.parse(readFileSync(F, 'utf8'));
let fail = 0;
const pad = (a: (number|null)[], n = 30) =>
  Array.from({ length: n }, (_, i) => (i < a.length && a[i] != null ? a[i] as number : NaN));

for (const [name, c] of Object.entries<any>(g)) {
  const inp: IllnessInput = {
    averageBreath: pad(c.average_breath), averageHeartRate: pad(c.average_heart_rate),
    lowestHeartRate: pad(c.lowest_heart_rate), averageHrv: pad(c.average_hrv),
    temperatureDeviation: pad(c.temperature_deviation), sedentaryTime: pad(c.sedentary_time),
    restingTime: pad(c.resting_time), age: c.age, bmi: c.bmi, sex: c.sex, dayOfWeek: c.dow,
    restingHrAvg: 52, restingHrDev: 3, hrvAvg: 58, hrvDev: 8,
    temperatureAvg: 0, temperatureDev: 0.15,
    sedentaryActivityAvg: 28000, sedentaryActivityDev: 2000,
    reasonForNoCyclePhase: 3,
  };
  const pre = preprocess(inp);
  let wSc = 0, wSe = 0;
  for (let i = 0; i < 4; i++) wSc = Math.max(wSc, Math.abs(pre.scalars[i] - c.scalars[i]));
  for (let f = 0; f < 8; f++) for (let d = 0; d < 30; d++)
    wSe = Math.max(wSe, Math.abs(pre.series[f][d] - c.series[f][d]));

  const post = postprocess(c.raw, inp);
  const dScore = Math.abs(post.score - c.score);
  const dDec = Math.abs(post.decision - c.decision);
  let wBio = 0;
  for (let i = 0; i < 7; i++) {
    const [fl, va, lo, hi] = c.biomarkers[i];
    const b = post.biomarkers[i];
    const cmp = (a: number, e: number|null) =>
      e === null ? (Number.isNaN(a) ? 0 : 1) : Math.abs(a - e) / Math.max(1e-3, Math.abs(e));
    wBio = Math.max(wBio, cmp(b.flag, fl), cmp(b.value, va), cmp(b.low, lo), cmp(b.high, hi));
  }
  const ok = wSc < 1e-5 && wSe < 1e-5 && dScore < 1e-5 && dDec === 0 && wBio < 1e-4;
  if (!ok) fail++;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}: Skalare ${wSc.toExponential(1)}, Reihen ${wSe.toExponential(1)}, ` +
              `Score ${dScore.toExponential(1)}, Stufe ${dDec === 0 ? 'ok' : 'FALSCH'}, Biomarker ${wBio.toExponential(1)}`);
}
console.log(fail ? `\n${fail} FEHLER` : '\nKrankheitserkennung stimmt mit dem Original überein ✅');
process.exit(fail ? 1 : 0);
