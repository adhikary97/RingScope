import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { lineAA } from '../src/whr.ts';
const g = JSON.parse(readFileSync(fileURLToPath(new URL('./golden/golden_lineaa.json', import.meta.url)),'utf8'));
let fail=0;
for (const c of g) {
  const [r0,c0,r1,c1]=c.in;
  const got=lineAA(r0,c0,r1,c1,300);
  const same = got.rr.length===c.rr.length &&
    got.rr.every((v:number,i:number)=>v===c.rr[i]) &&
    got.cc.every((v:number,i:number)=>v===c.cc[i]) &&
    got.vals.every((v:number,i:number)=>Math.abs(v-c.vals[i])<1e-6);
  if(!same){
    fail++;
    console.log(`FAIL (${c.in.join(',')}): ${got.rr.length} Punkte statt ${c.rr.length}`);
    console.log(`   meine rr: ${got.rr.slice(0,10).join(',')}`);
    console.log(`   Referenz: ${c.rr.slice(0,10).join(',')}`);
    console.log(`   meine cc: ${got.cc.slice(0,10).join(',')}`);
    console.log(`   Referenz: ${c.cc.slice(0,10).join(',')}`);
  } else console.log(`OK   (${c.in.join(',')}): ${got.rr.length} Punkte`);
}
console.log(fail?`\n${fail} FEHLER`:'\nline_aa identisch ✅');

const capped = lineAA(0, 0, 999, 0, 300);
if (capped.rr.length !== 300 || capped.rr[299] !== 299 || capped.cc.some(c => c !== 0) || capped.vals.some(v => v !== 1)) {
  throw new Error('lineAA vertical-line iteration cap violated');
}
const one = lineAA(0, 0, 999, 0, 1);
if (one.rr.length !== 1) throw new Error('lineAA single-iteration limit violated');
process.exit(fail?1:0);
