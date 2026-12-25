import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  istGleichesWorkout, confirmedZuPast, filterHistory, buildHistory, SOURCE_CONFIRMED,
} from '../src/aadHistory.ts';

test('istGleichesWorkout: Toleranzfenster statt exakter Minute', () => {
  const a = { day: '2020-03-01', startMin: 929 };
  assert.ok(istGleichesWorkout(a, { day: '2020-03-01', startMin: 929 }), 'exakt');
  assert.ok(istGleichesWorkout(a, { day: '2020-03-01', startMin: 917 }), '12 min verschoben (Neuberechnung)');
  assert.ok(!istGleichesWorkout(a, { day: '2020-03-01', startMin: 960 }), '31 min entfernt = andere Aktivität');
  assert.ok(!istGleichesWorkout(a, { day: '2020-03-02', startMin: 929 }), 'anderer Tag');
});

test('confirmedZuPast: bestätigte Fahrt wird zur gültigen Historie-Zeile', () => {
  const c = { day: '2020-03-01', startMin: 929, durationMin: 62, behaviorId: 5, ringMet: 4.5 };
  const p = confirmedZuPast(c);
  assert.equal(p.sourceId, SOURCE_CONFIRMED, 'source_id 4 = vom Nutzer bestätigt');
  assert.equal(p.behaviorId, 5);
  assert.equal(p.startMinute, 929);
  assert.equal(filterHistory([p]).length, 1, 'übersteht alle Modell-Filter');

  const { rows, data } = buildHistory([p], '2020-03-01', new Array(14).fill(0));
  assert.equal(rows, 1);
  assert.equal(data.length, 345);
});

test('confirmedZuPast: fehlender MET wird nicht zum Nichttrage-Ausschluss', () => {
  const p = confirmedZuPast({ day: '2020-03-01', startMin: 929, durationMin: 62, behaviorId: 5, ringMet: 0 });
  assert.ok(p.ringMetMedian > 0.1, 'Ersatz-MET statt verlorener Bestätigung');
  assert.equal(filterHistory([p]).length, 1);
});
