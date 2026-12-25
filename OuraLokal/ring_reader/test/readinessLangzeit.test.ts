
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readinessScoreEndToEnd, rcPrevDayActivity } from '../src/ecoreReadinessScore.ts';

const basis = { age: 35, sleepScore: null, sleepMinutes14d: [], eqDistance14d: [], restingHr: null, tempC100: null, rhrTimeMin: null, hrvRmssdMs: null } as const;
const lz = { eqMean: 450, eqDev: 250, vigMean: 3, vigDev: 2, sedMean: 590, sedDev: 100 };

test('c3 mit Langzeit-Baseline: ruhiger Vortag mit viel Sitzen → unter 85', () => {
  const r = readinessScoreEndToEnd({ ...basis, prevEqDistance: 200, prevVigorousMin: 0, prevSedentaryMin: 900, langzeit: lz });
  const erwartet = rcPrevDayActivity((200 - 450) / 250, (0 - 3) / 2, (900 - 590) / 100);
  assert.equal(r.contributors[2], erwartet);
  assert.ok(r.contributors[2] < 85, `c3 ${r.contributors[2]}`);
});
test('c3 mit Langzeit-Baseline: aktiver Vortag → deutlich unter 85', () => {
  const r = readinessScoreEndToEnd({ ...basis, prevEqDistance: 1400, prevVigorousMin: 10, prevSedentaryMin: 400, langzeit: lz });
  assert.ok(r.contributors[2] < 70, `c3 ${r.contributors[2]}`);
});
test('c3 ohne Langzeit-Baseline: Seed-Pfad unverändert', () => {
  const mit = readinessScoreEndToEnd({ ...basis, prevEqDistance: 450, prevVigorousMin: 3, prevSedentaryMin: 590 });
  assert.equal(mit.contributors[2], rcPrevDayActivity((450 - 1000) / 1000, (3 - 20) / 8, (590 - 480) / 200));
});
