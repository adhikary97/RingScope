import { fileURLToPath } from 'node:url';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anchorRecords } from '../src/ouraFraming.ts';
import { toRecord, fromHex, GLOBAL_TAGS } from '../src/ouraStore.ts';
import { computeStressFromRecords } from '../src/stressRun.ts';

const F = fileURLToPath(new URL('./golden/db_fixture.ndjson', import.meta.url));
const dayKey = (ms: number) => { const d = new Date(ms); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
test('Stress owned-Tage: Fenster ≡ Vollhistorie', () => {
  const rows = readFileSync(F, 'utf8').split('\n').filter(Boolean).map((z) => JSON.parse(z));
  const alle = anchorRecords(rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b))));
  const stressTags = new Set([0x46, 0x80, 0x5d]);
  const stressRecs = alle.filter((r) => stressTags.has(r.tag));
  const nights: Record<string, { sleep: { bedStartMs: number; bedEndMs: number } | null }> = {};
  for (const r of alle) if (r.tag === 0x76 && r.decoded && r.decoded['bedtime_start_ms'] != null) {
    nights[dayKey(r.decoded['bedtime_end_ms'] as number)] = { sleep: { bedStartMs: r.decoded['bedtime_start_ms'] as number, bedEndMs: r.decoded['bedtime_end_ms'] as number } };
  }
  const voll = computeStressFromRecords(stressRecs, nights);
  assert.equal(voll.status, 'ok');
  const newest = Math.max(...alle.filter((r) => r.tEventMs != null).map((r) => r.tEventMs as number));
  const lo = newest - 2 * 86_400_000;
  const fenster = stressRecs.filter((r) => GLOBAL_TAGS.has(r.tag) || (r.tEventMs != null && r.tEventMs >= lo - 30 * 3_600_000));
  const win = computeStressFromRecords(fenster, nights);
  assert.equal(win.status, 'ok');
  const owned = voll.days.filter((d) => new Date(`${d.date}T00:00:00`).getTime() - 30 * 3_600_000 >= lo - 30 * 3_600_000);
  console.log(`Tage voll ${voll.days.length}, owned geprüft ${owned.length}`);
  for (const d of owned) {
    const w = win.days.find((x) => x.date === d.date);
    assert.ok(w, `Tag ${d.date} fehlt im Fenster-Ergebnis`);
    assert.equal(JSON.stringify(w), JSON.stringify(d), `Tag ${d.date} weicht ab`);
  }
});
