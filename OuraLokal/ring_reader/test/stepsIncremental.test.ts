import { fileURLToPath } from 'node:url';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anchorRecords } from '../src/ouraFraming.ts';
import { toRecord, fromHex } from '../src/ouraStore.ts';
import { computeStepsFromRecords } from '../src/stepsRun.ts';
const F = fileURLToPath(new URL('./golden/db_fixture.ndjson', import.meta.url));
test('tagesweise mit Folgetag-Kontext ≡ Voll-Lauf', () => {
  const rows = readFileSync(F, 'utf8').split('\n').filter(Boolean).map((z) => JSON.parse(z));
  const alle = anchorRecords(rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b)))).filter((r) => r.tEventMs != null);
  const voll = computeStepsFromRecords(alle); assert.equal(voll.status, 'ok');
  const TAG = 86400_000, RAND = 30 * 60_000;
  let n = 0;
  for (const d of voll.days) {
    const d0 = new Date(`${d.date}T00:00:00`).getTime(), d1 = d0 + TAG;
    const s = computeStepsFromRecords(alle.filter((r) => r.tEventMs! >= d0 - RAND && r.tEventMs! < d1 + TAG));
    const e = s.status === 'ok' ? s.days.find((x) => x.date === d.date)?.steps ?? 0 : 0;
    assert.equal(e, d.steps, `Tag ${d.date}`); n++;
  }
  console.log(`Tage geprüft: ${n}`);
  assert.ok(n > 0);
});
