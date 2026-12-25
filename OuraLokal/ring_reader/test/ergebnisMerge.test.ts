
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeTagesStand } from '../src/computeAll.ts';

const D0 = '2020-02-28', D1 = '2020-03-01', D2 = '2020-03-02', D3 = '2020-03-03', D4 = '2020-03-04', D5 = '2020-03-05';
const prev = { [D1]: 'a', [D2]: 'b', [D3]: 'c', [D4]: 'd' };
const now = { [D2]: 'b2', [D3]: 'c', [D4]: 'd2', [D5]: 'e' };
test('ohne Fenster: geaendert = now≠prev, entfallen = prev∖now, dayFps = now', () => {
  const m = mergeTagesStand(prev, now, () => true);
  assert.deepEqual(m.geaendert.sort(), Object.keys(now).filter((k) => prev[k as keyof typeof prev] !== now[k as keyof typeof now]).sort());
  assert.deepEqual(m.entfallen.sort(), Object.keys(prev).filter((k) => !(k in now)).sort());
  assert.deepEqual(m.dayFps, now);
});
test('mit Fenster ab D3: Archiv-Tage werden getragen, nie gelöscht, nie als geändert gemeldet', () => {
  const owned = (d: string) => d >= D3;
  const m = mergeTagesStand(prev, { ...now, [D0]: 'x' }, owned);
  assert.deepEqual(m.geaendert.sort(), [D4, D5]);
  assert.deepEqual(m.entfallen, []);
  assert.equal(m.dayFps[D1], 'a'); assert.equal(m.dayFps[D2], 'b');
  assert.equal(m.dayFps[D5], 'e'); assert.ok(!(D0 in m.nowOwned));
  const m2 = mergeTagesStand(prev, { [D4]: 'd' }, owned);
  assert.deepEqual(m2.entfallen, [D3]);
  assert.ok(D1 in m2.dayFps && D2 in m2.dayFps);
});
