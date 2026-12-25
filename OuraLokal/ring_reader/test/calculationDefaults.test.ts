import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caloriesFromMet, runCalorieSelfTests } from '../src/calories.ts';
import { estimateRestfulness, ecoreSleepScoreFromNight } from '../src/ecoreSleepScore.ts';
import { readinessScoreEndToEnd } from '../src/ecoreReadinessScore.ts';
import { estimateStages, validStageTuning, type StageInput, type StageTuning } from '../src/ouraSleepStages.ts';
import { sleepScore } from '../src/ouraScores.ts';

test('MET energy has a resting reference and a common physical unit conversion', () => {
  const profile = { age: 35, sex: 0, weightKg: 80 };
  const rest = caloriesFromMet(new Array(60).fill(1), profile);
  assert.equal(rest.totalKcal, rest.bmrKcal);
  assert.equal(rest.activeKcal, 0);
  const activity = caloriesFromMet(new Array(60).fill(2), profile);
  assert.equal(activity.totalKcal - activity.bmrKcal, 84);
  assert.equal(activity.activeKcal, 42);
  assert.equal(activity.capturedMin, 60);
  assert.equal(runCalorieSelfTests().pass, true);
});

test('restfulness proxy preserves efficiency and never invents a missing value', () => {
  assert.equal(estimateRestfulness(80, 1, 10), 80);
  assert.equal(estimateRestfulness(80, 20, 120), 80);
  assert.equal(estimateRestfulness(120, null, null), 100);
  assert.equal(estimateRestfulness(null, null, null), null);
  assert.equal(estimateRestfulness(NaN, null, null), null);
  const n = { totalSleepH: 6, timeInBedH: 8, remH: 1, deepH: 1, latencyMin: 15,
    midSleepMin: 240, wakeCount: 1, wasoMin: 15, efficiencyPct: null };
  const score = ecoreSleepScoreFromNight(n, { age: 35 });
  assert.ok(score);
  assert.deepEqual(score.sub.slice(5, 8), [75, 75, 75]);
  assert.equal(score.restfulnessEstimated, true);
});

test('readiness uses the supplied local mean directly and the native SRI weight', () => {
  const basis = { age: 35, sleepScore: 70, sleepMinutes14d: [], eqDistance14d: [],
    prevEqDistance: null, prevVigorousMin: null, prevSedentaryMin: null,
    restingHr: null, tempC100: null, rhrTimeMin: null, hrvRmssdMs: null };
  const local = readinessScoreEndToEnd({ ...basis, personalMeans: { sleepScore: 70 } });
  assert.equal(local.contributors[0], 85);
  assert.equal(local.seedBaselines, false);
  const seeded = readinessScoreEndToEnd(basis);
  assert.equal(seeded.contributors[0], 60);
  assert.equal(seeded.seedBaselines, true);
  assert.equal(readinessScoreEndToEnd({ ...basis, sri: 1 }).score,
    readinessScoreEndToEnd({ ...basis, sri: 100 }).score);
});

const tuning: StageTuning = {
  deepThreshold: 100, remThreshold: 100,
  wDeepHr: 0, wDeepHrv: 0, wDeepMot: 0, wDeepEarly: 0,
  wRemHr: 0, wRemHrv: 0, wRemMot: 0, wRemLate: 0,
  minDeepMin: 1, minRemMin: 1, minLightMin: 1, minAwakeMin: 1,
  levelCounts: [0, 1, 2, 3], websterScale: 1, motionThresholds: [1, 2, 3],
};
const input: StageInput = {
  bedStartMs: 0, bedEndMs: 3600_000,
  motion: Array.from({ length: 120 }, (_, i) => ({ t: i * 30_000, v: 0 })),
  hr: [], hrv: [],
};

test('heuristic sleep staging requires explicit complete and finite local settings', () => {
  assert.equal(estimateStages(input), null);
  assert.equal(validStageTuning({} as StageTuning), false);
  assert.equal(validStageTuning({ ...tuning, deepThreshold: NaN }), false);
  assert.equal(validStageTuning({ ...tuning, motionThresholds: [3, 2] }), false);
  assert.equal(validStageTuning({ ...tuning, levelCounts: [0, 1, 2, Infinity] }), false);
  assert.equal(validStageTuning({ ...tuning, levelCounts: Array(4) as StageTuning['levelCounts'] }), false);
  assert.equal(validStageTuning({ ...tuning, motionThresholds: Array(1) }), false);
  const { motionThresholds: _boundaries, ...withoutBoundaries } = tuning;
  assert.equal(estimateStages(input, undefined, withoutBoundaries), null);
});

test('an explicitly configured sleep estimator still processes a procedural night', () => {
  const result = estimateStages(input, undefined, tuning);
  assert.ok(result);
  assert.equal(result.hypnogram, '2'.repeat(120));
  assert.equal(result.totalSleepH, 1);
  assert.equal(result.efficiencyPct, 100);
  assert.deepEqual(estimateStages(input, undefined, tuning), result);
});

test('partial sleep scoring uses native age curves and leaves an unknown age unfilled', () => {
  const night = { totalSleepH: 6, timeInBedH: 8, remH: 1, deepH: 1, latencyMin: 15,
    midSleepMin: 240, efficiencyPct: 75, wakeCount: 1, wasoMin: 15 };
  const full = ecoreSleepScoreFromNight(night, { age: 35 });
  assert.ok(full);
  const input = { ...night, ageYears: 35, stageSource: 'exact' as const,
    restlessness: null, restlessnessHistory: [] };
  const partial = sleepScore(input);
  for (const [key, index] of [['total_sleep', 0], ['rem', 1], ['deep', 2], ['efficiency', 3], ['latency', 4], ['timing', 6]] as const) {
    assert.equal(partial.contributors.find((c) => c.key === key)?.score, full.display[index]);
  }
  assert.equal(partial.partial, true);
  assert.equal(sleepScore({ ...input, ageYears: undefined }).contributors.find((c) => c.key === 'rem')?.score, null);
});
