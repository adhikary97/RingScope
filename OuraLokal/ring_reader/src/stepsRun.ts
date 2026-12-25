import type { RingRecord } from './ouraFraming.ts';
import { computeSteps, motionColsFromBody, type StepPair, type MotionSample } from './steps.ts';

export interface StepsDay { date: string; steps: number }
export interface StepsResultOk {
  status: 'ok';
  source: 'oura-model';
  days: StepsDay[];
  totalSteps: number;
  windows: number;

  windowsByDay: Record<string, number>;
  motionEvents: number;

  duplikate: number;
}
export type StepsOutcome =
  | StepsResultOk
  | { status: 'no-data'; message: string };

const TAG_FEATURE_ONE = 0x7e;
const TAG_FEATURE_TWO = 0x7f;
const TAG_MOTION = 0x47;

export function computeStepsFromRecords(records: RingRecord[]): StepsOutcome {

  const twoByRt = new Map<number, RingRecord>();
  let nOne = 0;
  for (const r of records) {
    if (r.tag === TAG_FEATURE_TWO) twoByRt.set(r.ringTime, r);
    else if (r.tag === TAG_FEATURE_ONE) nOne++;
  }
  if (nOne === 0) {
    return {
      status: 'no-data',
      message: 'Keine Schritt-Feature-Records (0x7e/0x7f) in der Historie. Der Ring sendet sie nur '
        + 'bei Bewegung — nach etwas Gehen erneut syncen.',
    };
  }

  const verbraucht = new Set<number>();
  const pairs: StepPair[] = [];
  for (const r of records) {
    if (r.tag !== TAG_FEATURE_ONE || r.tEventMs === null) continue;
    if (r.body.length !== 14) continue;
    let rt = r.ringTime + 1;
    let two = verbraucht.has(rt) ? undefined : twoByRt.get(rt);
    if (!two || two.body.length !== 14) {
      rt = r.ringTime;
      two = verbraucht.has(rt) ? undefined : twoByRt.get(rt);
    }
    if (!two || two.body.length !== 14) continue;
    verbraucht.add(rt);
    pairs.push({ tEventMs: r.tEventMs, e: r.body, f: two.body });
  }
  if (pairs.length === 0) {
    return { status: 'no-data', message: 'Schritt-Records vorhanden, aber keine vollständigen 0x7e/0x7f-Paare mit Zeitanker.' };
  }
  pairs.sort((a, b) => a.tEventMs - b.tEventMs);

  const gleich = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  const einmalig: StepPair[] = [];
  let zuletzt: StepPair | null = null;
  for (const p of pairs) {
    if (zuletzt && p.tEventMs - zuletzt.tEventMs < 25_000 && gleich(p.e, zuletzt.e) && gleich(p.f, zuletzt.f)) continue;
    einmalig.push(p); zuletzt = p;
  }
  const duplikate = pairs.length - einmalig.length;

  const motion: MotionSample[] = [];
  for (const r of records) {
    if (r.tag !== TAG_MOTION || r.tEventMs === null || r.body.length < 4) continue;
    motion.push({ tEventMs: r.tEventMs, cols: motionColsFromBody(r.body) });
  }
  motion.sort((a, b) => a.tEventMs - b.tEventMs);

  const res = computeSteps(einmalig, motion);
  const days: StepsDay[] = Object.entries(res.daily)
    .map(([date, steps]) => ({ date, steps: Math.round(steps) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const windowsByDay: Record<string, number> = {};
  for (const p of einmalig) {
    const d = new Date(p.tEventMs);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    windowsByDay[k] = (windowsByDay[k] ?? 0) + 1;
  }

  return {
    status: 'ok', source: 'oura-model',
    days, totalSteps: Math.round(res.totalSteps),
    windows: einmalig.length, windowsByDay, motionEvents: motion.length,
    duplikate,
  };
}
