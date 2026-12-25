
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readinessScoreEndToEnd, rcPreviousNight, rcHrvBalanceLog, afWeightedMean, recoveryDefaultBaselines } from '../src/ecoreReadinessScore.ts';
import { newBaselineState, stepBaseline, baselineMeanReal } from '../src/ecoreBaseline.ts';

const basis = { age: 35, sleepMinutes14d: [], eqDistance14d: [], prevEqDistance: null, prevVigorousMin: null, prevSedentaryMin: null, restingHr: null, tempC100: null, rhrTimeMin: null, hrvRmssdMs: null } as const;

test('sleep-score baseline retains the decoded native lower bound of 680 eighths', () => {
  const st = newBaselineState(35);
  for (let i = 0; i < 50; i++) stepBaseline(st, 0, 60);
  assert.equal(st.meanRaw[0], 680);
  assert.equal(baselineMeanReal(st, 0), 85);
});

test('c1 nutzt die übergebene Baseline idx 0 (Mittel 80, dev 6): Schlafscore 68 → 60', () => {
  const st = newBaselineState(35); st.meanRaw[0] = 640; st.devRaw[0] = 48;
  const r = readinessScoreEndToEnd({ ...basis, sleepScore: 68, baselines: { meanRaw: [...st.meanRaw], devRaw: [...st.devRaw] } });
  assert.equal(r.contributors[0], rcPreviousNight(68, 80, 6));
  assert.equal(r.contributors[0], 60);
});

test('c1 ohne Baselines: alter Seed-Pfad (90/10)', () => {
  const r = readinessScoreEndToEnd({ ...basis, sleepScore: 68 });
  const B = recoveryDefaultBaselines(35);
  assert.equal(r.contributors[0], rcPreviousNight(68, B.mean[0], B.dev[0]));
});

test('c8 nutzt den 14-Tage-Trend gegen Baseline idx 8, sonst Einzelnacht', () => {
  const st = newBaselineState(35); st.meanRaw[8] = 4480; st.devRaw[8] = 240;
  const trend = afWeightedMean([555, 560, 565, 550, 558, 562, 570, 548]);
  const mit = readinessScoreEndToEnd({ ...basis, hrvRmssdMs: 60, hrvTrendLog2x100: trend, baselines: { meanRaw: [...st.meanRaw], devRaw: [...st.devRaw] } });
  assert.equal(mit.contributors[7], rcHrvBalanceLog(trend, 560, 30));
  const ohne = readinessScoreEndToEnd({ ...basis, hrvRmssdMs: 60, baselines: { meanRaw: [...st.meanRaw], devRaw: [...st.devRaw] } });
  assert.notEqual(ohne.contributors[7], 0);
  assert.notEqual(mit.contributors[7], ohne.contributors[7]);
});
