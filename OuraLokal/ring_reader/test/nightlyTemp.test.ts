import { fileURLToPath } from 'node:url';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { anchorRecords } from '../src/ouraFraming.ts';
import { toRecord, fromHex } from '../src/ouraStore.ts';
import { hoechsteTemperatur, temp46Proben } from '../src/nightlyTemp.ts';
const F = fileURLToPath(new URL('./golden/db_fixture.ndjson', import.meta.url));
const M = 6 * 3_600_000;
test('Schnitt vs alle Records: identische Höchsttemperatur je Nacht', () => {
  const rows = readFileSync(F, 'utf8').split('\n').filter(Boolean).map((z) => JSON.parse(z));
  const alle = anchorRecords(rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b))));
  const proben = temp46Proben(alle);
  let n = 0, mitWert = 0;
  for (const r of alle) if (r.tag === 0x76 && r.decoded && r.decoded['bedtime_start_ms'] != null) {
    const s0 = r.decoded['bedtime_start_ms'] as number, s1 = r.decoded['bedtime_end_ms'] as number;
    const slice = alle.filter((x) => x.tEventMs != null && x.tEventMs >= s0 - M && x.tEventMs < s1 + M);
    const a = hoechsteTemperatur(proben, s0, s1), b = hoechsteTemperatur(temp46Proben(slice), s0, s1);
    assert.equal(a, b, `Nacht ${new Date(s0).toISOString()}`); n++; if (a != null) mitWert++;
  }
  console.log(`Nächte geprüft: ${n}, mit Wert: ${mitWert}`);
  assert.ok(n > 0);
});
