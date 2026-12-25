import type { RingRecord } from './ouraFraming';
import { motionColsFromBody, buildStepmotionRows, type StepPair } from './steps';
import type { AadRawInputs } from './aadPre';

export interface AadDay extends AadRawInputs {
  day: string;
  context: number[];
}

const midnightMs = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const minuteOf = (ms: number) => (ms - midnightMs(ms)) / 60000;
const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function pairs0x7e7f(recs: RingRecord[]): StepPair[] {
  const fByRt = new Map<number, RingRecord>();
  for (const r of recs) if (r.tag === 0x7f && r.body.length >= 14) fByRt.set(r.ringTime, r);
  const verbraucht = new Set<number>();
  const out: StepPair[] = [];
  for (const r of recs) {
    if (r.tag !== 0x7e || r.body.length < 14 || r.tEventMs == null) continue;
    let rt = r.ringTime + 1;
    let f = verbraucht.has(rt) ? undefined : fByRt.get(rt);
    if (!f) { rt = r.ringTime; f = verbraucht.has(rt) ? undefined : fByRt.get(rt); }
    if (f) { verbraucht.add(rt); out.push({ tEventMs: r.tEventMs, e: r.body, f: f.body }); }
  }
  out.sort((a, b) => a.tEventMs - b.tEventMs);

  const gleich = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  const einmalig: StepPair[] = [];
  let zuletzt: StepPair | null = null;
  for (const p of out) {
    if (zuletzt && p.tEventMs - zuletzt.tEventMs < 25_000 && gleich(p.e, zuletzt.e) && gleich(p.f, zuletzt.f)) continue;
    einmalig.push(p); zuletzt = p;
  }
  return einmalig;
}

function buildDay(day: string, recs: RingRecord[], user: number[],
  extraHr?: { tMs: number; bpm: number }[]): AadDay {
  const R = recs.filter((r) => r.tEventMs != null).sort((a, b) => a.tEventMs! - b.tEventMs!);

  const metByMin = new Map<number, number>();
  for (const r of R) {
    if (r.tag !== 0x50 || !r.decoded) continue;
    const met = (r.decoded['met'] as number[]) ?? [];
    for (let i = 0; i < met.length; i++)
      metByMin.set(Math.round(minuteOf(r.tEventMs! - (met.length - 1 - i) * 60000)), met[i]);
  }
  const metArr = [...metByMin.entries()].sort((a, b) => a[0] - b[0]).map(([m, v]) => [m, v]);

  const motion: number[][] = [];
  for (const r of R) if (r.tag === 0x47 && r.body.length >= 4) motion.push([minuteOf(r.tEventMs!), ...motionColsFromBody(r.body)]);
  motion.sort((a, b) => a[0] - b[0]);

  const stepmotion = buildStepmotionRows(pairs0x7e7f(R))
    .map((r) => [minuteOf(r.tEndMs), ...r.f]).sort((a, b) => a[0] - b[0]);

  const temp: number[][] = [];
  for (const r of R) {
    if (r.tag !== 0x46) continue;
    const d = r.decoded;
    if (!d) continue;
    const t = (d['temps_c'] as number[]) ?? [];
    if (t.length) temp.push([minuteOf(r.tEventMs!), t.reduce((a, b) => a + b, 0) / t.length]);
  }
  temp.sort((a, b) => a[0] - b[0]);

  const hr: number[][] = [];
  for (const r of R) {
    if ((r.tag !== 0x60 && r.tag !== 0x80) || !r.decoded) continue;
    const h = (r.decoded['hr_bpm'] as number[]) ?? [];
    if (!h.length) continue;
    const s = [...h].sort((a, b) => a - b);
    hr.push([minuteOf(r.tEventMs!), s[s.length >> 1]]);
  }

  if (extraHr) for (const e of extraHr) hr.push([minuteOf(e.tMs), e.bpm]);
  hr.sort((a, b) => a[0] - b[0]);

  const d0 = new Date(midnightMs(R[0].tEventMs!));
  const context = [d0.getFullYear(), d0.getMonth() + 1, d0.getDate(), (d0.getDay() + 6) % 7];
  return { day, context, user, met: metArr, motion, stepmotion, temp, hr };
}

export function buildAadDays(records: RingRecord[], user: number[],
  extraHr?: { tMs: number; bpm: number }[],

  locByDay?: Record<string, number[][]>): AadDay[] {
  const byDay = new Map<string, RingRecord[]>();
  for (const r of records) {
    if (r.tEventMs == null) continue;
    const k = dayKey(r.tEventMs);
    const arr = byDay.get(k); if (arr) arr.push(r); else byDay.set(k, [r]);
  }

  const extraByDay = new Map<string, { tMs: number; bpm: number }[]>();
  if (extraHr) for (const e of extraHr) {
    const k = dayKey(e.tMs);
    const a = extraByDay.get(k); if (a) a.push(e); else extraByDay.set(k, [e]);
  }
  const days: AadDay[] = [];
  for (const k of [...byDay.keys()].sort()) {
    const d = buildDay(k, byDay.get(k)!, user, extraByDay.get(k));
    const loc = locByDay?.[k];
    if (loc?.length) d.location = loc;
    if (d.met.length >= 10 && d.hr.length > 0) days.push(d);
  }
  return days;
}
