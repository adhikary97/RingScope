import { readFileSync } from 'node:fs';
import { buildMerged } from '../../ring_reader/src/aadPre.ts';

const G = JSON.parse(readFileSync(new URL('../../ring_reader/test/golden/golden_aad_synth.json', import.meta.url), 'utf8').replace(/\bNaN\b/g, 'null'));
const nn = (v: any) => (v === null ? NaN : v);
const M = (a: any[][]) => a.map((r) => r.map(nn));
const V = (a: any[]) => a.map(nn);

const { merged, user1 } = buildMerged({
  met: M(G.met), stepmotion: M(G.stepmotion), motion: M(G.motion), temp: M(G.temp), hr: M(G.hr), user: V(G.user),
});
const gm = M(G.merged), gu = V(G.user1);

console.log(`merged: unser T=${merged.length}  golden T=${gm.length}`);

let ud = 0; for (let i = 0; i < 14; i++) ud = Math.max(ud, Math.abs(user1[i] - gu[i]));
console.log(`user1 max|Δ| = ${ud.toExponential(2)}`);

if (merged.length !== gm.length) { console.log('!! T stimmt nicht — Abbruch Spaltenvergleich'); process.exit(1); }
const cols = 48;
let overall = 0; const perCol: number[] = new Array(cols).fill(0);
for (let i = 0; i < gm.length; i++) {
  for (let c = 0; c < cols; c++) {
    const a = merged[i][c], b = gm[i][c];
    const d = Math.abs(a - b);
    if (!Number.isNaN(d)) { perCol[c] = Math.max(perCol[c], d); overall = Math.max(overall, d); }
    else if (Number.isNaN(a) !== Number.isNaN(b)) { perCol[c] = Infinity; overall = Infinity; }
  }
}
console.log(`merged overall max|Δ| = ${overall}`);
const bad = perCol.map((d, c) => [c, d] as [number, number]).filter(([, d]) => d > 1e-3).sort((a, b) => b[1] - a[1]);
if (bad.length) { console.log('Spalten mit |Δ|>1e-3:'); for (const [c, d] of bad.slice(0, 20)) console.log(`   col ${c}: ${d}`); }
else console.log('✓ alle Spalten < 1e-3');
