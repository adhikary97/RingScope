import { test } from 'node:test';
import assert from 'node:assert/strict';
import { widgetDatenAus } from '../src/widgetBridge.ts';

test('widgetDatenAus nimmt den jüngsten Tag mit Score und rundet', () => {
  const index = [
    { date: '2020-01-01', readiness: 80.4, sleep: 72, activity: 60, hrv_ms: 55.4, resting_hr: 60 },
    { date: '2020-01-02', readiness: null, sleep: null, activity: null, hrv_ms: null, resting_hr: null },
  ] as any;
  const days = { '2020-01-01': { insights: { steps: 3902.4 } } } as any;
  const w = widgetDatenAus(index, days, 123);
  assert.ok(w);
  assert.equal(w!.tagesform, 80);
  assert.equal(w!.hrv, 55);
  assert.equal(w!.schritte, 3902);
  assert.equal(w!.standMs, 123);
  assert.equal(widgetDatenAus([], {}), null);
});
