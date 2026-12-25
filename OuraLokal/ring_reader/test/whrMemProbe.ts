import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { decodeAny } from '../src/ouraDecodersExt.ts';
import { anchorRecords, type RingRecord } from '../src/ouraFraming.ts';
import { collectTraceWindows, collectAcm } from '../src/whrRun.ts';
import { buildUnetInputs, makeWindows, fensterBild, ACTIVITY_OTHER, N_FREQ_BINS, WIN_LEN } from '../src/whr.ts';
import { buildWhrDemo } from '../src/config/userProfile.ts';

const HIST = process.env.HIST ?? fileURLToPath(new URL('../../examples/sample_history/sample.ndjson', import.meta.url));
if (!existsSync(HIST)) { console.log(`ÜBERSPRUNGEN: Historie fehlt (${HIST}) — HIST=<pfad> setzen`); process.exit(0); }
const hb = (h: string) => Uint8Array.from((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const raw: RingRecord[] = readFileSync(HIST, 'utf8').trim().split('\n').map((l) => {
  const r = JSON.parse(l); const b = hb(r.b);
  return { tag: r.t, name: '', ringTime: r.rt, body: b, decoded: decodeAny(r.t, b), tEventMs: null };
});
const recs = anchorRecords(raw);

const byDay = new Map<string, RingRecord[]>();
for (const r of recs) {
  if (r.tEventMs == null) continue;
  const d = new Date(r.tEventMs).toISOString().slice(0, 10);
  (byDay.get(d) ?? byDay.set(d, []).get(d)!).push(r);
}
let bestDay = '', bestN = 0;
for (const [d, rs] of byDay) {
  const n = rs.filter((r) => r.tag === 0x73).length;
  if (n > bestN) { bestN = n; bestDay = d; }
}
console.log(`Breitester whr-Tag: ${bestDay}  (${bestN} 0x73-Records, ${byDay.get(bestDay)!.length} Records gesamt)`);

const dayRecs = byDay.get(bestDay)!;
const DEMO = buildWhrDemo();
const wins = collectTraceWindows(dayRecs);
console.log(`Spur-Fenster: ${wins.length}`);
const acm = collectAcm(dayRecs, wins[0].tMs);
const inp = buildUnetInputs(wins.map((w) => w.ppg), wins.map((w) => w.acc), acm.t, acm.v, ACTIVITY_OTHER, DEMO)!;

const planesBytes = inp.ppgEbene.byteLength + inp.accEbene.byteLength;
const { windows, origLen } = makeWindows(inp);
const imageBytes = 2 * N_FREQ_BINS * WIN_LEN * 4;
const MB = (b: number) => (b / 1048576).toFixed(1);

console.log(`\nEbenen (Float64, ppg+acc):  ${MB(planesBytes)} MB   (origLen=${origLen} Spalten)`);
console.log(`Fenster:                    ${windows.length}`);
console.log(`1 Fensterbild (Float32):    ${(imageBytes / 1024).toFixed(0)} KB`);
console.log(`\n── whr-Speicherspitze (nur diese Strukturen) ──`);
console.log(`ALT  Ebenen + ${windows.length}×Bild:  ${MB(planesBytes + windows.length * imageBytes)} MB`);
console.log(`NEU  Ebenen + 1×Bild:       ${MB(planesBytes + imageBytes)} MB`);
console.log(`Ersparnis:                  ${MB((windows.length - 1) * imageBytes)} MB  (${windows.length - 1} Bilder nicht mehr gehalten)`);

if (global.gc) {
  global.gc();
  const base = process.memoryUsage().heapUsed;
  const alle = windows.map((w) => fensterBild(inp, w.start, origLen));
  const withAll = process.memoryUsage().heapUsed - base;
  void alle.length;
  console.log(`\nGemessener Heap-Zuwachs für alle ${windows.length} Bilder: ${MB(withAll)} MB (validiert die Rechnung)`);
} else {
  console.log('\n(kein --expose-gc → nur analytische Rechnung oben)');
}
