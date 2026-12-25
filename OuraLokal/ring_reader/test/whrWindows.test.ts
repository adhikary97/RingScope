import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { buildUnetInputs, makeWindows, fensterBild, mergeWindows, type Trace } from '../src/whr.ts';
const E = fileURLToPath(new URL('./golden/golden_whr_encoder.json', import.meta.url)), W = fileURLToPath(new URL('./golden/golden_whr_windows.json', import.meta.url));
if (!existsSync(E) || !existsSync(W)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const ge = JSON.parse(readFileSync(E,'utf8')), gw = JSON.parse(readFileSync(W,'utf8'));
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c?'OK  ':'FAIL'}  ${m}`); if(!c) fail++; };

const inp = buildUnetInputs(ge.ppg as Trace[][], ge.acc as Trace[][], ge.acm_t, ge.acm_v, 65535, ge.demo)!;
const { windows, totalLen, origLen } = makeWindows(inp);

ok(totalLen === gw.totalLen, `Gesamtlänge ${totalLen} (Soll ${gw.totalLen})`);
ok(windows.length === gw.starts.length, `Fensterzahl ${windows.length} (Soll ${gw.starts.length})`);
const gotStarts = windows.map(w => w.start);
ok(JSON.stringify(gotStarts) === JSON.stringify(gw.starts),
   `Fensterstarts [${gotStarts.join(', ')}] (Soll [${gw.starts.join(', ')}])`);

const W0 = 128;
let wImg = 0;
const img0 = fensterBild(inp, windows[0].start, origLen);
for (let ch=0; ch<2; ch++) for (let r=0;r<128;r++) for (let c=0;c<W0;c++) {
  const mine = img0[(ch*128+r)*W0+c];
  const ref = ge.images[r][gw.starts[0]+c][ch];
  wImg = Math.max(wImg, Math.abs(mine-ref));
}
ok(wImg < 1e-3, `Fensterinhalt: max. Abweichung ${wImg.toExponential(1)}`);

const res = gw.starts.map((s: number, i: number) => ({
  start: s,
  hr: Float32Array.from(gw.perWindow[i].hr),
  sqLogit: Float32Array.from(gw.perWindow[i].sq.map((v: number) => Math.log(v/(1-v)))),
}));
const { hr, sq } = mergeWindows(totalLen, res);
let wHr = 0, wSq = 0, n = 0;
for (let i=0;i<totalLen;i++) {
  if (gw.hr[i] == null) continue;
  n++;
  wHr = Math.max(wHr, Math.abs(hr[i]-gw.hr[i]));
  wSq = Math.max(wSq, Math.abs(sq[i]-gw.sq[i]));
}
ok(n === totalLen, `alle ${totalLen} Punkte belegt (Referenz: ${n})`);
ok(wHr < 1e-3, `Herzfrequenz nach Zusammenführung: max. Abweichung ${wHr.toExponential(1)} bpm`);
ok(wSq < 1e-4, `Signalgüte: max. Abweichung ${wSq.toExponential(1)}`);

console.log(fail ? `\n${fail} FEHLER` : '\nFensterung und Zusammenführung stimmen ✅');
process.exit(fail?1:0);
