import { readFileSync } from 'node:fs';
import { getTransitions } from '../../ring_reader/src/aadSeg.ts';
const G = JSON.parse(readFileSync(new URL('../../ring_reader/test/golden/golden_aad_synth.json', import.meta.url), 'utf8').replace(/\bNaN\b/g,'null'));
const prob = G.seg_prob as number[];
const gold = (G.seg_bp_idx as number[]).map((x)=>Math.round(x));
const got = getTransitions(prob);
console.log('golden bp:', gold.length, 'got:', got.length);
const same = got.length===gold.length && got.every((v,i)=>v===gold[i]);
console.log(same ? '✓ Breakpoints identisch' : '✗ Unterschied');
if(!same){
  console.log('golden:', gold.slice(0,60).join(','));
  console.log('got   :', got.slice(0,60).join(','));
}
