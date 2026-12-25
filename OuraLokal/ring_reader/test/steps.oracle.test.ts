import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { computeSteps, extractStepCodes, motionColsFromBody, type StepPair, type MotionSample } from '../src/steps.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

interface Golden {
  pairs: { t: number; e: number[]; f: number[] }[];
  motion: { t: number; body: number[] }[];
  codes: number[][];
  steps: number[];
  total: number;
  daily: Record<string, number>;
}

function run(): boolean {
  const g: Golden = JSON.parse(readFileSync(`${SCR}/steps_golden.json`, 'utf8'));

  let codeMax = 0;
  for (let i = 0; i < g.pairs.length; i++) {
    const c = extractStepCodes(g.pairs[i].e, g.pairs[i].f);
    for (let j = 0; j < 27; j++) codeMax = Math.max(codeMax, Math.abs(c[j] - g.codes[i][j]));
  }

  const pairs: StepPair[] = g.pairs.map((p) => ({ tEventMs: p.t, e: p.e, f: p.f }));
  const motion: MotionSample[] = g.motion.map((m) => ({ tEventMs: m.t, cols: motionColsFromBody(m.body) }));
  const res = computeSteps(pairs, motion);

  let stepMax = 0;
  for (let i = 0; i < g.steps.length; i++) stepMax = Math.max(stepMax, Math.abs(res.rows[i].steps - g.steps[i]));
  const totalDiff = Math.abs(res.totalSteps - g.total);

  console.log(`\n=== Schritte (steps_motion_decoder + step_counter) — ${g.pairs.length} Fenster ===`);
  console.log(`  Codes 27  max|Δ| = ${codeMax}              (Ziel 0, ganzzahlig)`);
  console.log(`  Schritte/Zeile  max|Δ| = ${stepMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log(`  Tagessumme  TS=${res.totalSteps.toFixed(2)}  PY=${g.total.toFixed(2)}  Δ=${totalDiff.toExponential(3)}`);
  console.log('  Tage (TS):', Object.entries(res.daily).map(([d, s]) => `${d}=${Math.round(s)}`).join('  '));

  const pass = codeMax === 0 && stepMax < 1e-3 && totalDiff < 1e-2;
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if (run()) { console.log('\nSTEPS-TEST BESTANDEN'); process.exit(0); }
  console.log('\nSTEPS-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
