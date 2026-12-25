import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { buildMerged } from '../../ring_reader/src/aadPre.ts';
import { getTransitions, breakpointTimestamps } from '../../ring_reader/src/aadSeg.ts';
import { extractFeatures } from '../../ring_reader/src/aadFeatures.ts';
const D = fileURLToPath(new URL('../../ring_reader/test/golden/', import.meta.url));
const G=JSON.parse(readFileSync(D+'golden_aad_synth.json','utf8').replace(/\bNaN\b/g,'null'));
const nn=(v:any)=>v===null?NaN:v; const M=(a:any[][])=>a.map(r=>r.map(nn)); const V=(a:any[])=>a.map(nn);

const { merged, user1 } = buildMerged({met:M(G.met),stepmotion:M(G.stepmotion),motion:M(G.motion),temp:M(G.temp),hr:M(G.hr),user:V(G.user)});
const prob = V(G.seg_prob);
const bps = breakpointTimestamps(prob, merged);
const goldBpIdx=(G.seg_bp_idx as number[]).map(Math.round);
const bpsOk = bps.length===goldBpIdx.length && bps.every((v,i)=>v===merged[goldBpIdx[i]][0]);
console.log(`bps: ${bps.length} (golden ${goldBpIdx.length}) ${bpsOk?'✓':'✗'}`);
const feat = extractFeatures(bps, V(G.context), user1, merged);
const gf = M(G.features);
let mx=0; for(let i=0;i<gf.length;i++) for(let c=0;c<113;c++){const d=Math.abs(feat[i][c]-gf[i][c]); if(Number.isFinite(d))mx=Math.max(mx,d);}
console.log(`Kette pre→seg→features: N=${feat.length} (golden ${gf.length})  features max|Δ| = ${mx.toExponential(2)}`);
console.log(mx<1e-2 && bpsOk ? '✓ TS-Kette konsistent' : '✗ Abweichung');
