
import type { RingRecord } from '../ouraFraming.ts';
import type { Inputs, Tensor } from './featuresV2.ts';
import { buildV2Scalars } from '../config/userProfile.ts';

const V_LO = 400, V_HI = 2000, V_AMP = 20, V_DELTA = 200;

export function computeValidityAll(beats: { t: number; ms: number; amp: number }[]): number[] {
  const n = beats.length; const v = new Array<number>(n).fill(1);
  for (let i = 0; i < n; i++) if (!(beats[i].ms >= V_LO && beats[i].ms <= V_HI)) v[i] = 0;
  for (let i = 0; i < n; i++) if (beats[i].amp < V_AMP) v[i] = 0;
  const idx = [...Array(n).keys()].sort((a, b) => beats[a].t - beats[b].t);
  for (let k = 1; k < idx.length; k++) if (Math.abs(beats[idx[k]].ms - beats[idx[k - 1]].ms) > V_DELTA) v[idx[k]] = 0;
  return v;
}

const t1 = (data: Float64Array): Tensor => ({ data, shape: [data.length] });

export function buildV2Inputs(records: RingRecord[], bedStartMs: number, bedEndMs: number, scalars: number[] = buildV2Scalars()): Inputs | null {
  const LO = bedStartMs - 45 * 60_000, HI = bedEndMs + 15 * 60_000;
  const inR = (t: number) => t >= LO && t <= HI;
  const acm: { t: number; v: number[] }[] = [];
  const ibi: { t: number; ms: number; amp: number }[] = [];
  const temp: { t: number; c: number }[] = [];
  for (const r of records) {
    const t = r.tEventMs; if (t === null || t === undefined || !r.decoded) continue;
    const d = r.decoded as Record<string, unknown>;
    if (r.tag === 0x72) {
      const mad = d['acm_mad'] as number[] | undefined;
      if (mad && mad.length === 6 && inR(t)) acm.push({ t, v: [mad[5], mad[4], mad[3], mad[2], mad[1], mad[0]] });
    } else if (r.tag === 0x60) {
      const ibis = (d['ibi_ms'] as number[]) ?? []; const amps = (d['amplitude'] as number[]) ?? [];
      let suf = 0; const times = new Array<number>(ibis.length);
      for (let j = ibis.length - 1; j >= 0; j--) { times[j] = t - suf; suf += ibis[j]; }
      for (let j = 0; j < ibis.length; j++) if (inR(times[j])) ibi.push({ t: times[j], ms: ibis[j], amp: amps[j] ?? 0 });
    } else if (r.tag === 0x75) {
      const temps = (d['temps_c'] as number[]) ?? []; const iv = (d['sample_interval_s'] as number) ?? 30; const n = temps.length;
      for (let i = 0; i < n; i++) { const ts = t - (n - 1 - i) * iv * 1000; if (inR(ts) && temps[i] != null) temp.push({ t: ts, c: temps[i] }); }
    }
  }
  acm.sort((a, b) => a.t - b.t); temp.sort((a, b) => a.t - b.t);
  if (acm.length === 0 || ibi.length < 100 || temp.length === 0) return null;
  const valid = computeValidityAll(ibi);
  const acmV = new Float64Array(acm.length * 6); acm.forEach((x, i) => { for (let c = 0; c < 6; c++) acmV[i * 6 + c] = x.v[c]; });
  const ibiV = new Float64Array(ibi.length * 3); ibi.forEach((x, i) => { ibiV[i * 3] = x.ms; ibiV[i * 3 + 1] = x.amp; ibiV[i * 3 + 2] = valid[i]; });
  return {
    acm_v: { data: acmV, shape: [acm.length, 6] }, acm_t: t1(Float64Array.from(acm, (x) => x.t)),
    ibi_v: { data: ibiV, shape: [ibi.length, 3] }, ibi_t: t1(Float64Array.from(ibi, (x) => x.t)),
    tmp_v: t1(Float64Array.from(temp, (x) => x.c)), tmp_t: t1(Float64Array.from(temp, (x) => x.t)),
    scal: t1(Float64Array.from(scalars)), bed: t1(Float64Array.of(bedStartMs, bedEndMs)),
  };
}
