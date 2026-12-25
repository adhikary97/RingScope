import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { nightlyTemperature } from '../src/ouraAnalysis.ts';

let fails = 0;
function ok(cond: boolean, msg: string) { if (!cond) { fails++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); }
const G = fileURLToPath(new URL('./golden/', import.meta.url));

const nt = JSON.parse(readFileSync(G + 'nightly_temperature.json', 'utf8')) as { in: number[]; out: number }[];
let treffer = 0;
for (const g of nt) if ((nightlyTemperature(g.in) ?? 0) === g.out) treffer++;
ok(treffer === nt.length, `nightly_temperature_calculate: ${treffer}/${nt.length} Reihen bit-gleich mit dem Emulator`);

if (fails) { console.log(`FEHLER: ${fails}`); process.exit(1); } else console.log('temperatur: alle Tests grün');
