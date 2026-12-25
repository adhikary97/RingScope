import { readFileSync } from 'node:fs';
import { flattenFeatures, extractFeatures, eePostProcess, type EeInputs } from '../../ring_reader/src/ee.ts';

const g = JSON.parse(readFileSync(new URL('../../ring_reader/test/golden/golden_ee.json', import.meta.url), 'utf8'));
const [sex, heightM, age, weight, ring] = g.demographic;
const met3 = [g.workout_activity[1], g.workout_activity[2], g.workout_activity[3]] as [number, number, number];

let ok = true, maxSrc = 0, maxExt = 0, maxFwd = 0;
for (const c of g.cases) {
  const hrBpm: number[] = c.with_hr ? g.hr_bpm_dense : g.hr_bpm_sparse;
  const inp: EeInputs = {
    demographic: [sex, heightM, age, weight, ring],
    activityMet: met3, durationMin: g.window_minutes,
    motion: g.motion, stepMotion: g.step_motion, hrBpm, temperature: g.temperature,

  };
  const src = flattenFeatures(inp, c.with_hr);
  const ext = extractFeatures(src, c.with_hr);

  if (src.length !== c.source_tensor.length) { console.log(`[${c.tag}] LÄNGE src ${src.length} ≠ ${c.source_tensor.length}`); ok = false; }
  let dSrc = 0, worstI = -1;
  for (let i = 0; i < src.length; i++) {
    const d = Math.abs(src[i] - c.source_tensor[i]);
    if (Number.isNaN(d) && Number.isNaN(c.source_tensor[i]) && Number.isNaN(src[i])) continue;
    if (d > dSrc) { dSrc = d; worstI = i; }
  }

  let dExt = 0;
  for (let i = 0; i < ext.length; i++) { const d = Math.abs(ext[i] - c.extracted[i]); if (d > dExt) dExt = d; }

  const pp = eePostProcess(c.net_out, g.window_minutes, sex, age, weight);
  const dKcal = Math.abs(pp.kcal - c.forward.predicted_kcal);
  const dMet = Math.abs(pp.met - c.forward.met_from_ee);

  maxSrc = Math.max(maxSrc, dSrc); maxExt = Math.max(maxExt, dExt); maxFwd = Math.max(maxFwd, dKcal, dMet);
  const pass = dSrc < 1e-3 && dExt < 1e-3 && dKcal < 1e-2 && dMet < 1e-3;
  if (!pass) ok = false;
  console.log(`[${c.tag}] with_hr=${c.with_hr}  src|Δ|=${dSrc.toExponential(2)}(i${worstI}) ext|Δ|=${dExt.toExponential(2)} `
    + `kcal ${pp.kcal.toFixed(2)}/${c.forward.predicted_kcal.toFixed(2)} met ${pp.met.toFixed(3)}/${c.forward.met_from_ee.toFixed(3)}  ${pass ? '✓' : '✗'}`);
}
console.log(`\nmax|Δ|: source=${maxSrc.toExponential(3)} extract=${maxExt.toExponential(3)} forward=${maxFwd.toExponential(3)}`);
console.log(ok ? 'PASS ✓' : 'FAIL ✗');
if (!ok) process.exit(1);
