import { fileURLToPath } from 'node:url';

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeAny } from '../src/ouraDecodersExt.ts';
import { anchorRecords, type RingRecord } from '../src/ouraFraming.ts';
import { findNightWindow } from '../src/sleepnetRun.ts';
import { buildV2Inputs } from '../src/v2/v2Input.ts';
import { hypnogramV2 } from '../src/v2/hypnoV2.ts';
import { makeClassifier } from '../src/v2/classifierV2.ts';
import { unpackIR } from '../src/v2/irPack.ts';

const HIST = process.env.HIST ?? fileURLToPath(new URL('../../examples/sample_history/sample.ndjson', import.meta.url));
const hb = (h: string) => Uint8Array.from((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));
const raw: RingRecord[] = readFileSync(HIST, 'utf8').trim().split('\n').map((l) => {
  const r = JSON.parse(l); const b = hb(r.b);
  return { tag: r.t, name: '', ringTime: r.rt, body: b, decoded: decodeAny(r.t, b), tEventMs: null };
});
const recs = anchorRecords(raw);

const gz = gunzipSync(readFileSync(fileURLToPath(new URL('../public/v2ir.bin.gz', import.meta.url))));
const cls = makeClassifier(unpackIR(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.length)));

const cnt = (h: string, d: string) => { let n = 0; for (const c of h) if (c === d) n++; return n; };
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const DAYS = process.env.DAYS ? process.env.DAYS.split(',') : [...new Set(recs.filter((r) => r.tEventMs != null).map((r) => dayOf(r.tEventMs as number)))].sort();
for (const day of DAYS) {
  const win = findNightWindow(recs, day);
  if (!win) { console.log(`${day}: keine Bettzeit gefunden`); continue; }
  const inp = buildV2Inputs(recs, win.bedStartMs, win.bedEndMs);
  if (!inp) { console.log(`${day}: zu wenig v2-Daten`); continue; }
  const { hyp, flagRerun } = await hypnogramV2(inp, cls);
  const deep = cnt(hyp, '1') * 0.5, rem = cnt(hyp, '3') * 0.5, tst = (cnt(hyp, '1') + cnt(hyp, '2') + cnt(hyp, '3')) * 0.5;
  console.log(`${day}: v2 rechnet -> Tief ${deep} min · REM ${rem} min · Gesamt ${tst} min · ${hyp.length} Epochen${flagRerun ? ' (rerun)' : ''}`);
}
console.log('\n>>> Die App-Kette (Records -> App-Decoder -> buildV2Inputs -> v2 DSP+Klassifikator) rechnet v2 rein in JS/TS, kein CoreML.');
