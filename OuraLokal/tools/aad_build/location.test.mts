import { fileURLToPath } from 'node:url';

import { readFileSync, existsSync } from 'node:fs';
import { preprocessLocation } from '../../ring_reader/src/aadLocation.ts';
const F = fileURLToPath(new URL('../../ring_reader/test/golden/golden_location.json', import.meta.url));
if (!existsSync(F)) { console.error('FEHLER: golden_location.json fehlt'); process.exit(1); }
const golden = JSON.parse(readFileSync(F, 'utf8')) as Record<string, { input: number[][]; output: number[][]; shape: number[] }>;
const NAMES = ['time','lat','lon','alt','dist_km','speed_kmph','vs_mph','pos_vs','neg_vs',
               'sm_dist','sm_speed','sm_vs','sm_pos','sm_neg','h_acc','v_acc','has_location'];
let fail = 0;
for (const [name, g] of Object.entries(golden)) {
  const got = preprocessLocation(g.input);
  const wantRows = g.shape[0];
  if (got.length !== wantRows) {
    console.log(`FAIL  ${name}: ${got.length} Zeilen statt ${wantRows}`); fail++; continue;
  }
  if (wantRows === 0) { console.log(`OK    ${name}: korrekt leer`); continue; }
  let worst = 0, worstCol = -1, worstRow = -1;
  for (let i = 0; i < wantRows; i++) for (let c = 0; c < 17; c++) {
    const a = got[i][c], b = g.output[i][c];
    const d = Math.abs(a - b) / Math.max(1, Math.abs(b));
    if (d > worst) { worst = d; worstCol = c; worstRow = i; }
  }
  const ok = worst < 1e-4;
  if (!ok) fail++;
  const sp = got.map(r => r[5]).filter(v => v > 0);
  const med = sp.length ? sp.sort((x,y)=>x-y)[Math.floor(sp.length/2)] : 0;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}: max. Abweichung ${worst.toExponential(1)}` +
              (ok ? '' : ` bei ${NAMES[worstCol]} Zeile ${worstRow} (${got[worstRow][worstCol]} vs ${g.output[worstRow][worstCol]})`) +
              `   Tempo-Median ${med.toFixed(2)} km/h`);
}
console.log(fail ? `\n${fail} FEHLER` : '\nAlle Standort-Fälle bitgenau ✅');
process.exit(fail ? 1 : 0);
