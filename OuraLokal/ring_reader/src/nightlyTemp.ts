import { nightlyTemperature } from './ouraAnalysis';
import type { RingRecord } from './ouraFraming';

export interface TempProbe { t: number; v: number }

export function temp46Proben(records: readonly RingRecord[]): TempProbe[] {
  const out: TempProbe[] = [];
  for (const r of records) {
    if (r.tag !== 0x46 || r.tEventMs == null) continue;
    const d = r.decoded;
    if (!d) continue;
    const v = (d['temps_c'] as number[] | undefined)?.[0];
    if (typeof v === 'number' && v > 20 && v < 45) out.push({ t: r.tEventMs, v });
  }
  out.sort((p, q) => p.t - q.t);
  return out;
}

export function hoechsteTemperatur(proben: readonly TempProbe[], s0: number, s1: number): number | null {
  if (!(s1 > s0)) return null;
  const nSlot = Math.ceil((s1 - s0) / 60_000); if (nSlot < 120 || nSlot > 1800) return null;
  const slots = new Array<number>(nSlot).fill(0); const belegt = new Array<boolean>(nSlot).fill(false);
  let lo = 0, hi = proben.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (proben[m].t < s0) lo = m + 1; else hi = m; }
  for (let i = lo; i < proben.length && proben[i].t < s1; i++) {
    const e = Math.floor((proben[i].t - s0) / 60_000);
    if (!belegt[e]) { slots[e] = Math.round(proben[i].v * 100); belegt[e] = true; }
  }
  return nightlyTemperature(slots);
}
