import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { vo2maxUkk6MinWalk } from '../src/ouraAnalysis.ts';
let fails = 0;
function ok(cond: boolean, msg: string) { if (!cond) { fails++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); }
const G = fileURLToPath(new URL('./golden/', import.meta.url));
const gold = JSON.parse(readFileSync(G + 'vo2max_ukk.json', 'utf8')) as { age: number; weight: number; gender: number; distance: number; height: number; hr: number; out: number }[];
let treffer = 0; const bad: string[] = [];
for (const g of gold) { const v = vo2maxUkk6MinWalk(g.age, g.weight, g.gender, g.distance, g.height, g.hr); if (Math.abs(v - g.out) < 1e-4) treffer++; else bad.push(`${JSON.stringify(g)} → ${v}`); }
ok(treffer === gold.length, `vo2max_ukk_6min_walk: ${treffer}/${gold.length} Punkte gleich (float32-Toleranz 1e-4)` + (bad.length ? ' ' + bad[0] : ''));
ok(vo2maxUkk6MinWalk(30, 70, 0, 600, 175, 120) === 0, 'Geschlechtscode 0 → 0');
ok(vo2maxUkk6MinWalk(80, 150, 1, 100, 160, 200) === 0, 'nie negativ');
if (fails) { console.log(`FEHLER: ${fails}`); process.exit(1); } else console.log('vo2maxUkk: alle Tests grün');
