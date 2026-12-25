
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyIndex, dedupGegenIndex, dedupNeueRecords, toRecord } from '../src/ouraStore.ts';
import type { RingRecord } from '../src/ouraFraming.ts';

let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const body = (n: number) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (rnd() * 256) | 0; return b; };
const rec = (tag: number, rt: number, b: Uint8Array): RingRecord => toRecord(tag, rt, b);
const bodyHash = (b: Uint8Array) => { let h = 0x811c9dc5; for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193); } return h >>> 0; };
function indexAus(existing: RingRecord[]): KeyIndex { const ix = new KeyIndex(existing.length); for (const r of existing) ix.add(r.tag, r.ringTime, r.body.length, bodyHash(r.body)); return ix; }
const sig = (r: RingRecord) => `${r.tag}|${r.ringTime}|${Array.from(r.body).join(',')}`;
function gleich(a: RingRecord[], b: RingRecord[], m: string) { assert.equal(a.length, b.length, m + ' Länge'); for (let i = 0; i < a.length; i++) assert.equal(a[i], b[i], m + ` Identität @${i}`); }

test('exakter Wiederhol-Batch → 0 behalten; Intra-Batch-Duplikate → erstes Vorkommen, gleiche Reihenfolge', () => {
  const existing: RingRecord[] = []; for (let i = 0; i < 3000; i++) existing.push(rec(0x60 + (i % 3), 1000 + i, body(14)));
  const batch: RingRecord[] = []; for (let i = 0; i < 400; i++) batch.push(rec(0x47, 5000 + i, body(5)));
  const dup = [...batch].sort(() => rnd() - 0.5).concat(batch.slice(0, 50));
  gleich(dedupGegenIndex(indexAus(existing), existing.slice(0, 500)), dedupNeueRecords(existing, existing.slice(0, 500)), 'Wiederholung');
  gleich(dedupGegenIndex(indexAus(existing), dup), dedupNeueRecords(existing, dup), 'Intra-Batch');
});
test('Ballast: 0x43 verworfen, 0x61 nur mit battery_pct; gleiche tag/rt mit anderem Body → beide', () => {
  const existing: RingRecord[] = [rec(0x50, 10, body(30))];
  const b1 = body(9), b2 = body(9);
  const batch = [rec(0x43, 11, body(4)), rec(0x50, 12, b1), rec(0x50, 12, b2), rec(0x50, 12, b1)];
  gleich(dedupGegenIndex(indexAus(existing), batch), dedupNeueRecords(existing, batch), 'Ballast/Body');
  assert.equal(dedupGegenIndex(indexAus(existing), batch).length, 2);
});
test('LazyRec-Wale: decoded-Getter wird beim Dedup nie angefasst', () => {
  const r = rec(0x60, 77, body(14)); let hits = 0;
  Object.defineProperty(r, 'decoded', { get() { hits++; return null; } });
  dedupGegenIndex(new KeyIndex(), [r]); assert.equal(hits, 0);
});
test('exotische Schlüssel (rt 0, 2^32−1, 1.5, −1, len 0/240) — Fallback identisch', () => {
  const existing = [rec(0x50, 0, body(0)), rec(0x50, 0xffffffff, body(240)), rec(0x50, 1.5, body(3)), rec(0x50, -1, body(3))];
  const batch = existing.map((r) => rec(r.tag, r.ringTime, r.body)).concat([rec(0x50, 1.5, body(3)), rec(0x77, 2, body(300))]);
  gleich(dedupGegenIndex(indexAus(existing), batch), dedupNeueRecords(existing, batch), 'exotisch');
  const ix = indexAus(existing); assert.equal(ix.size, 4);
});
test('Rehash aus winziger Kapazität verliert nichts; size == Set(recKeys).size', () => {
  const ix = new KeyIndex(4); const recs: RingRecord[] = [];
  for (let i = 0; i < 50_000; i++) recs.push(rec(0x60 + (i % 5), i, body(6)));
  for (const r of recs) ix.add(r.tag, r.ringTime, r.body.length, bodyHash(r.body));
  for (const r of recs) assert.ok(ix.has(r.tag, r.ringTime, r.body.length, bodyHash(r.body)));
  const keys = new Set(recs.map((r) => `${r.tag}|${r.ringTime}|${r.body.length}|${bodyHash(r.body)}`));
  assert.equal(ix.size, keys.size);
  assert.ok(!ix.has(0x60, 999_999, 6, 1));
});
test('Fuzz 120 × 1500: dedupGegenIndex ≡ dedupNeueRecords', () => {
  for (let run = 0; run < 120; run++) {
    const pool: RingRecord[] = []; for (let i = 0; i < 400; i++) pool.push(rec([0x60, 0x50, 0x47, 0x43, 0x61][(rnd() * 5) | 0], (rnd() * 300) | 0, body((rnd() * 20) | 0)));
    const existing = pool.slice(0, 200), batch: RingRecord[] = [];
    for (let i = 0; i < 1500; i++) { const p = pool[(rnd() * pool.length) | 0]; batch.push(rnd() < 0.5 ? p : rec(p.tag, p.ringTime, p.body)); }
    gleich(dedupGegenIndex(indexAus(existing), batch), dedupNeueRecords(existing, batch), `fuzz ${run}`);
  }
});
