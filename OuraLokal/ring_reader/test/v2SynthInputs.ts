
import { readFileSync } from 'node:fs';
import { computeValidityAll } from '../src/v2/v2Input.ts';
import type { Inputs, Tensor } from '../src/v2/featuresV2.ts';

export interface SynthNight {
  seed: number; bedtime_ms: [number, number]; scalars: number[];
  ibi: { t: number[]; v: [number, number][] }; acm: { t: number[]; mad: number[][] }; temp: { t: number[]; c: number[] };
}
const t1 = (data: Float64Array): Tensor => ({ data, shape: [data.length] });

export function loadSynthNight(path: string): SynthNight {
  return JSON.parse(readFileSync(path, 'utf8')) as SynthNight;
}

export function inputsFromSynth(n: SynthNight): Inputs {
  const [bs, be] = n.bedtime_ms;
  const LO = bs - 45 * 60_000, HI = be + 15 * 60_000;
  const acm = n.acm.t.map((t, i) => ({ t, v: n.acm.mad[i] })).filter((x) => x.t >= LO && x.t <= HI);
  const ibi = n.ibi.t.map((t, i) => ({ t, ms: n.ibi.v[i][0], amp: n.ibi.v[i][1] })).filter((x) => x.t >= LO && x.t <= HI);
  const temp = n.temp.t.map((t, i) => ({ t, c: n.temp.c[i] })).filter((x) => x.t >= LO && x.t <= HI);
  const valid = computeValidityAll(ibi);
  const acmV = new Float64Array(acm.length * 6); acm.forEach((x, i) => { for (let c = 0; c < 6; c++) acmV[i * 6 + c] = x.v[c]; });
  const ibiV = new Float64Array(ibi.length * 3); ibi.forEach((x, i) => { ibiV[i * 3] = x.ms; ibiV[i * 3 + 1] = x.amp; ibiV[i * 3 + 2] = valid[i]; });
  return {
    acm_v: { data: acmV, shape: [acm.length, 6] }, acm_t: t1(Float64Array.from(acm, (x) => x.t)),
    ibi_v: { data: ibiV, shape: [ibi.length, 3] }, ibi_t: t1(Float64Array.from(ibi, (x) => x.t)),
    tmp_v: t1(Float64Array.from(temp, (x) => x.c)), tmp_t: t1(Float64Array.from(temp, (x) => x.t)),
    scal: t1(Float64Array.from(n.scalars)), bed: t1(Float64Array.of(bs, be)),
  };
}
