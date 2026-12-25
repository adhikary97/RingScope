import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { anchorRecords, type RingRecord } from '../src/ouraFraming.ts';
import { toRecord, fromHex } from '../src/ouraStore.ts';
import { fensterAusRows, SLICE_MARGIN_MS, GROB_RAND_MS, type RohRow } from '../src/ouraDbCore.ts';

const F = fileURLToPath(new URL('./golden/db_fixture.ndjson', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Fixtur fehlt'); process.exit(1); }

let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'OK  ' : 'FAIL'}  ${m}`); if (!c) fail++; };

const rows: RohRow[] = readFileSync(F, 'utf8').split('\n').filter(Boolean).map((z) => JSON.parse(z));
const alle = anchorRecords(rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b))));

const gAnchor = (await import('../src/ouraFraming.ts')).buildAnchor(rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b))));
const stored = rows.map((r) => ({ row: r, tems: gAnchor.toUtcMs(r.rt) }));
const anchorRows = rows.filter((r) => r.t === 0x42 || r.t === 0x85);

function lowerBound(recs: RingRecord[], t: number): number {
  let lo = 0, hi = recs.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if ((recs[m].tEventMs ?? Infinity) < t) lo = m + 1; else hi = m; }
  return lo;
}
const windowSlice = (recs: RingRecord[], a: number, b: number) =>
  recs.slice(lowerBound(recs, a - SLICE_MARGIN_MS), lowerBound(recs, b + SLICE_MARGIN_MS));
const sig = (r: RingRecord) => `${r.tag}|${r.ringTime}|${r.tEventMs}|${Array.from(r.body).join(',')}|${JSON.stringify(r.decoded)}`;

const naechte: { s: number; e: number }[] = [];
for (const r of alle) if (r.tag === 0x76 && r.decoded && r.decoded['bedtime_start_ms'] != null) {
  naechte.push({ s: r.decoded['bedtime_start_ms'] as number, e: r.decoded['bedtime_end_ms'] as number });
}
ok(naechte.length > 0, `${naechte.length} Nacht-Fenster in der Fixtur`);

let identisch = 0;
for (const n of naechte) {
  const ref = windowSlice(alle, n.s, n.e);
  const lo = n.s - SLICE_MARGIN_MS - GROB_RAND_MS, hi = n.e + SLICE_MARGIN_MS + GROB_RAND_MS;
  const grob = stored.filter((x) => x.tems != null && x.tems >= lo && x.tems <= hi).map((x) => x.row);
  const cand = fensterAusRows(grob, anchorRows, n.s, n.e);
  let gleich = ref.length === cand.length;
  for (let i = 0; gleich && i < ref.length; i++) if (sig(ref[i]) !== sig(cand[i])) gleich = false;
  if (gleich) identisch++;
  else ok(false, `Fenster ${new Date(n.s).toISOString().slice(0, 10)}: ref ${ref.length} vs db ${cand.length}`);
}
ok(identisch === naechte.length, `${identisch}/${naechte.length} Fenster byte-identisch (DB-Leser == Voll-Array)`);

console.log(fail ? `\n${fail} FEHLER` : '\nDB-Fensterleser stimmt byte-genau mit dem Voll-Array-Pfad überein ✅');
process.exit(fail ? 1 : 0);
