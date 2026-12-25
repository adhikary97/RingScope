import type { DayHead } from './types';

export const TR_WINDOW_DAYS = 90;
export const TR_MIN_N = 30;
export const TR_LO_PCT = 10;
export const TR_HI_PCT = 90;

export type ScoreKind = 'sleep' | 'readiness' | 'activity';
export type RangePosition = 'below' | 'inside' | 'above';

export interface TypicalRange {
  value: number | null;
  min: number; max: number;
  lo: number; hi: number;

  n: number;
  position: RangePosition | null;
}

function pctIdx(pct: number, n: number): number {
  return Math.min(Math.floor((pct / 100) * n), n - 1);
}

export function typicalRangeOf(values: number[], value: number | null): TypicalRange | null {
  const n = values.length;
  if (n < TR_MIN_N) return null;
  const s = values.slice().sort((a, b) => a - b);
  const lo = s[pctIdx(TR_LO_PCT, n)];
  const hi = s[pctIdx(TR_HI_PCT, n)];
  let position: RangePosition | null = null;
  if (value !== null) position = value < lo ? 'below' : value > hi ? 'above' : 'inside';
  return { value, min: s[0], max: s[n - 1], lo, hi, n, position };
}

function dayNum(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function windowValues(index: DayHead[], day: string, pick: (h: DayHead) => number | null): number[] {
  const end = dayNum(day), start = end - TR_WINDOW_DAYS;
  const out: number[] = [];
  for (const h of index) {
    const dn = dayNum(h.date);
    if (dn < start || dn > end) continue;
    const v = pick(h);
    if (v !== null && v !== undefined && Number.isFinite(v)) out.push(v);
  }
  return out;
}

const PICK: Record<ScoreKind, (h: DayHead) => number | null> = {
  sleep: (h) => h.sleep ?? null,
  readiness: (h) => h.readiness ?? null,
  activity: (h) => h.activity ?? null,
};

export function typicalRangeForDay(index: DayHead[], day: string, kind: ScoreKind): TypicalRange | null {
  const pick = PICK[kind];
  const vals = windowValues(index, day, pick);
  const head = index.find((h) => h.date === day);
  const value = head ? pick(head) : null;
  return typicalRangeOf(vals, value ?? null);
}

export function typicalRangesForDay(index: DayHead[], day: string): Record<ScoreKind, TypicalRange | null> {
  return {
    sleep: typicalRangeForDay(index, day, 'sleep'),
    readiness: typicalRangeForDay(index, day, 'readiness'),
    activity: typicalRangeForDay(index, day, 'activity'),
  };
}

const NAME: Record<ScoreKind, string> = { sleep: 'Dein Schlafwert', readiness: 'Deine Tagesform', activity: 'Dein Aktivitätswert' };

export function typicalRangeText(kind: ScoreKind, r: TypicalRange): { title: string; body: string } | null {
  if (!r.position) return null;
  const band = `${r.lo}–${r.hi}`;
  if (r.position === 'below') return { title: 'Etwas niedriger als sonst', body: `${NAME[kind]} liegt unter deinem üblichen Bereich (${band}).` };
  if (r.position === 'above') return { title: 'Etwas höher als sonst', body: `${NAME[kind]} liegt über deinem üblichen Bereich (${band}).` };
  return { title: 'Wie üblich', body: `${NAME[kind]} liegt in deinem üblichen Bereich (${band}).` };
}
