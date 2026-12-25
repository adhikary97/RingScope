import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { classifySegments } from '../../ring_reader/src/aadClassify.ts';
const D = fileURLToPath(new URL('../../ring_reader/test/golden/', import.meta.url));
const G = JSON.parse(readFileSync(D+'golden_aad_synth.json','utf8').replace(/\bNaN\b/g,'null'));
const A = JSON.parse(readFileSync(D+'aad_anchors.json','utf8'));
const raw = G.raw_segments as number[][];
const embs = raw.map(r=>r.slice(6));
const seg = G.segments as number[][];
const S = seg.length;
const tk = classifySegments(embs, A.target_embeddings, A.activity_id_mapping, 3);
let idOk=0, simRawMax=0, simNormMax=0;
for(let i=0;i<S;i++){
  const gid=[seg[i][7],seg[i][9],seg[i][11]], gsim=[seg[i][8],seg[i][10],seg[i][12]];
  const same = tk[i].ids.every((v,j)=>v===gid[j]);
  if(same) idOk++;
  for(let j=0;j<3;j++){ simRawMax=Math.max(simRawMax,Math.abs(tk[i].sims[j]-gsim[j])); simNormMax=Math.max(simNormMax,Math.abs(tk[i].normSims[j]-gsim[j])); }
}
console.log(`IDs Top-3 exakt: ${idOk}/${S}`);
console.log(`sim(roh) max|Δ| vs segments = ${simRawMax.toExponential(2)}`);
console.log(`sim(norm) max|Δ| vs segments = ${simNormMax.toExponential(2)}`);
console.log('Segment0 got ids', tk[0].ids, 'golden', [seg[0][7],seg[0][9],seg[0][11]]);
