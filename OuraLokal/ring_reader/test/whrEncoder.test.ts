import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { buildUnetInputs, bildWert, type Trace } from '../src/whr.ts';
const F = fileURLToPath(new URL('./golden/golden_whr_encoder.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: Referenz fehlt'); process.exit(1); }
const g = JSON.parse(readFileSync(F, 'utf8'));
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'OK  ' : 'FAIL'}  ${m}`); if (!c) fail++; };

const out = buildUnetInputs(g.ppg as Trace[][], g.acc as Trace[][], g.acm_t, g.acm_v, 65535, g.demo);
if (!out) { console.log('FAIL  keine Ausgabe'); process.exit(1); }

const wantImg = g.images as number[][][];
ok(out.ppgEbene.length === wantImg.length * wantImg[0].length, `Ebenengröße ${out.ppgEbene.length} (Soll ${wantImg.length * wantImg[0].length})`);
ok(out.nc === wantImg[0].length, `Bildspalten ${out.nc} (Soll ${wantImg[0].length})`);

let worst = 0, wr = -1, wc = -1, wch = -1, nz = 0;
for (let r = 0; r < wantImg.length; r++)
  for (let c = 0; c < wantImg[0].length; c++)
    for (let ch = 0; ch < 2; ch++) {
      const a = bildWert(out, r, c, ch), b = wantImg[r][c][ch];
      if (b !== 0) nz++;
      const d = Math.abs(a - b) / Math.max(1e-3, Math.abs(b));
      if (d > worst) { worst = d; wr = r; wc = c; wch = ch; }
    }
ok(worst < 1e-4, `Bild: max. rel. Abweichung ${worst.toExponential(1)}` +
   (worst >= 1e-4 ? ` bei Bin ${wr}, Spalte ${wc}, Kanal ${wch} (${bildWert(out, wr, wc, wch)} vs ${wantImg[wr][wc][wch]})` : ` über ${nz} belegte Zellen`));

const ATOL = 0.01, RTOL = 1e-4;
let schlimmst = 0, nbad = 0;
for (let i = 0; i < g.vectors.length; i++) {
  const d = Math.abs(out.vectors[i] - g.vectors[i]);
  const grenze = ATOL + RTOL * Math.abs(g.vectors[i]);
  if (d > grenze) nbad++;
  schlimmst = Math.max(schlimmst, d - grenze);
}
ok(nbad === 0, `Bewegungsvektor: ${nbad} Werte über der Toleranz (atol 0,01 + rtol 1e-4), Überschuss ${schlimmst.toExponential(1)}`);

const ws = Math.max(...out.scalars.map((v, i) => Math.abs(v - g.scalars[i])));
ok(ws < 1e-6, `Skalare: max. Abweichung ${ws.toExponential(1)}  [${out.scalars.join(', ')}]`);

console.log(fail ? `\n${fail} FEHLER` : '\nEncoder stimmt mit dem Original überein ✅');
process.exit(fail ? 1 : 0);
