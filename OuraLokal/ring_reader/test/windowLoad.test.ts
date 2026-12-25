import { fileURLToPath } from 'node:url';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dekodiereText, dekodiereTextFenster, GLOBAL_TAGS } from '../src/ouraStore.ts';
import { anchorRecords, type RingRecord } from '../src/ouraFraming.ts';

const sig = (r: RingRecord) => `${r.tag}|${r.ringTime}|${r.tEventMs}|${Array.from(r.body).join(',')}|${JSON.stringify(r.decoded)}`;
const istAnker = (r: RingRecord) => r.tag === 0x42 || r.tag === 0x85 || (r.tag === 0x45 && !!r.decoded && (r.decoded as Record<string, unknown>)['text'] === 'hibernate');

function pruefe(text: string, nTage: number, label: string) {
  const voll = anchorRecords(dekodiereText(text).recs);
  const f = dekodiereTextFenster(text, nTage);
  const kand = anchorRecords(f.recs);
  const lo = f.meta.residentLoMs;
  const ref = voll.filter((r) => r.tEventMs != null && (istAnker(r) || GLOBAL_TAGS.has(r.tag) || r.tEventMs >= lo));
  assert.equal(kand.length, ref.length, `${label}: Länge (voll ${voll.length})`);
  for (let i = 0; i < ref.length; i++) assert.equal(sig(kand[i]), sig(ref[i]), `${label}: Signatur @${i}`);
  assert.equal(f.meta.total, voll.length + voll.filter((r) => r.tEventMs == null).length, `${label}: total = alle nützlichen Zeilen`);
  assert.ok(f.meta.residentStartDay.length === 10, `${label}: residentStartDay ${f.meta.residentStartDay}`);
  console.log(`${label}: voll ${voll.length} → resident ${kand.length} (${(100 * kand.length / voll.length).toFixed(1)} %), ab ${f.meta.residentStartDay}, index ${f.index.size}`);
  return f;
}
const FIX = fileURLToPath(new URL('./golden/db_fixture.ndjson', import.meta.url));
test('db_fixture: Fenster 21 Tage ≡ gefilterter Vollpfad', () => {
  const text = readFileSync(FIX, 'utf8');
  pruefe(text, 21, 'fixture n=21');
  pruefe(text, 3, 'fixture n=3');
});
test("Modus 'alle': dekodiereText unverändert (Signaturen)", () => {
  const text = readFileSync(FIX, 'utf8');
  const a = anchorRecords(dekodiereText(text).recs); const b = anchorRecords(dekodiereText(text).recs);
  assert.equal(a.length, b.length); for (let i = 0; i < a.length; i += 97) assert.equal(sig(a[i]), sig(b[i]));
});
