import type { RingRecord } from './ouraFraming';

export interface HistoryGap {

  startRt: number;

  endRt: number;
  hours: number;
}

export interface GapOptions {

  minHours?: number;

  maxHours?: number;

  withinHours?: number;

  max?: number;

  nowRt?: number;

  endMaxHours?: number;
}

const H = 36_000;

export function findHistoryGaps(records: RingRecord[], opts: GapOptions = {}): HistoryGap[] {
  const minH = opts.minHours ?? 1.5;
  const maxH = opts.maxHours ?? 72;
  const withinH = opts.withinHours ?? 24 * 10;
  const max = opts.max ?? 3;

  const rts = Array.from(new Set(
    records.map((r) => r.ringTime).filter((x) => Number.isFinite(x) && x > 0),
  )).sort((a, b) => a - b);
  if (rts.length < 100) return [];

  const newest = rts[rts.length - 1];
  const out: HistoryGap[] = [];
  for (let i = 1; i < rts.length; i++) {
    const a = rts[i - 1], b = rts[i];
    const d = b - a;
    if (d < minH * H || d > maxH * H) continue;
    if (newest - a > withinH * H) continue;
    out.push({ startRt: a, endRt: b, hours: d / H });
  }

  if (opts.nowRt && opts.nowRt > newest) {
    const endMaxH = opts.endMaxHours ?? 24 * 10;
    const d = opts.nowRt - newest;
    if (d >= minH * H && d <= endMaxH * H) out.push({ startRt: newest, endRt: opts.nowRt, hours: d / H });
  }

  return out.sort((x, y) => y.startRt - x.startRt).slice(0, max);
}

export function estimateNowRt(records: RingRecord[]): number | undefined {
  let besterRt = 0, besterMs = 0;
  for (const r of records) {
    if (r.tEventMs == null || !Number.isFinite(r.ringTime)) continue;
    if (r.tEventMs > besterMs) { besterMs = r.tEventMs; besterRt = r.ringTime; }
  }
  if (!besterMs) return undefined;
  return besterRt + Math.round((Date.now() - besterMs) / 100);
}

export function gapKey(g: HistoryGap): string {
  return `${Math.round(g.startRt / 600)}-${Math.round(g.endRt / 600)}`;
}
