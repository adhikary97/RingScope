
export interface TopK { ids: number[]; sims: number[]; normSims: number[]; anchorIdx: number[] }

function cosineRow(emb: number[], anchors: number[][], normEmb: number): number[] {
  const A = anchors.length, D = emb.length;
  const out = new Array<number>(A);
  for (let a = 0; a < A; a++) {
    const anc = anchors[a];
    let dot = 0, na = 0;
    for (let d = 0; d < D; d++) { dot += emb[d] * anc[d]; na += anc[d] * anc[d]; }
    const den = normEmb * Math.sqrt(na);
    out[a] = den > 0 ? dot / den : 0;
  }
  return out;
}

export function classifySegments(embs: number[][], anchors: number[][], mapping: number[], topK = 3): TopK[] {
  const N = embs.length;
  const cos: number[][] = new Array(N);
  let globalMin = Infinity;
  for (let i = 0; i < N; i++) {
    let ne = 0; for (const v of embs[i]) ne += v * v; ne = Math.sqrt(ne);
    const row = cosineRow(embs[i], anchors, ne);
    cos[i] = row;
    for (const c of row) if (c < globalMin) globalMin = c;
  }
  const denom = 1 - globalMin;
  const res: TopK[] = new Array(N);
  for (let i = 0; i < N; i++) {
    const row = cos[i];

    const idx = [...row.keys()].sort((a, b) => (row[b] - row[a]) || (a - b)).slice(0, topK);
    res[i] = {
      ids: idx.map((a) => mapping[a]),
      sims: idx.map((a) => row[a]),
      normSims: idx.map((a) => (row[a] - globalMin) / denom),
      anchorIdx: idx,
    };
  }
  return res;
}
