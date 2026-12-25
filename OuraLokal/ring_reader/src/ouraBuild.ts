import { getUserProfile } from './config/userProfile';
import type { RingRecord } from './ouraFraming';
import { hoechsteTemperatur } from './nightlyTemp';
import { eqMetersProMinute, met10Von } from './ouraEqDistance';
import { newBaselineState, stepBaseline } from './ecoreBaseline';
import type { RingData, DayHead, EcoreActivityInputs } from './types';
import { computeSriByDay } from './sri';
import {
  rmssd, spo2Simple, SPO2_GEN4,
  vo2maxJackson, bmrSchofield, breathingRateFromHr, breathingRateZeroCross,
} from './ouraAnalysis';
import { caloriesFromMet, ACTIVE_MET_THRESHOLD } from './calories';
import { ACM_WINDOW_SEC, MOTION_LEVEL_SEC } from './ouraDecoders';
import { estimateStages, type Sample, type LevelSample, type StageResult, type StageTuning } from './ouraSleepStages';
import { computeAllScores, type AllScores } from './ouraScores';
import { minOf, maxOf } from './util';
import type { SleepSummary } from './sleepnet';

export interface Profile { age: number; sex: number; female: boolean; weightKg: number }

export const DEFAULT_PROFILE: Profile = {
  get age() { return getUserProfile().age; },
  get sex() { return getUserProfile().sex === 'M' ? 0 : 1; },
  get female() { return getUserProfile().sex === 'F'; },
  get weightKg() { return getUserProfile().weightKg; },
};

export interface ComputedInput {

  stageTuning?: StageTuning;

  nights?: Record<string, {
    sleep: SleepSummary | null;

    sleepV2?: SleepSummary | null;

    sleepSource?: 'cloud';
    nightlyC?: number;

    cloud?: { hrSleep: number | null; hrvMs: number | null; tempDevC: number | null; breathMin: number | null; score: number | null };
  } | undefined>;

  steps?: Record<string, number>;

  zielKcal?: number | null;

  ppgBursts?: Record<string, { session: number; tMs: number; cva: number | null; pwv: number | null; quality: number | null }>;

  activities?: {
    workouts?: Array<{ day?: string; activityId?: number; durationMin?: number; confirmed?: boolean; startMin?: number; endMin?: number }>;
  } | null;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sleepDayKey = (t: number) => dayKey(new Date(t + 6 * 3600_000));
const calDayKey = (t: number) => dayKey(new Date(t));
const minuteOfDay = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
const hhmm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

const pct = (xs: number[], p: number): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return pctSortiert(s, p);
};
const pctSortiert = (s: number[], p: number): number | null => {
  if (!s.length) return null;
  const i = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return Math.round(s[i] * 100) / 100;
};
const mean = (xs: number[]): number | null =>
  xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null;

function binSeries(ts: [number, number][], bw = 5, nd = 1): { m: number; v: number }[] {
  const buckets = new Map<number, number[]>();
  for (const [m, v] of ts) {
    const k = Math.floor(m / bw) * bw;
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(v);
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([m, vs]) => {
    const s = [...vs].sort((a, b) => a - b);
    const f = 10 ** nd;
    return { m, v: Math.round(s[Math.floor(s.length / 2)] * f) / f };
  });
}

interface Night {
  hr5: number[]; rmssdRing: number[]; rmssdTs: [number, number][]; bursts: number[][];
  tempCenti: number[]; tempTs: [number, number][]; spo2: number[]; pi: number[];
  spo2Ts: [number, number][]; nightLow: number[]; acm: number[]; bedtimes: { durH: number; wakeT: number }[];

  breaths: number[];

  ibiBeats: { t: number; ibi: number }[];

  motionEv: { t: number; sec: number }[];
  records: number;

  acmAbs: Sample[]; hrAbs: Sample[]; hrvAbs: Sample[]; levels: LevelSample[];

  hr5Abs: Sample[];
}
interface Cal {
  met: number[]; metActive: number; metSed: number; motion: number;

  records: number;

  hrWk: [number, number][];

  hr5: { t: number; v: number }[]; temp46: { t: number; v: number }[];
  hrTs: [number, number][]; allHr: number[]; motionHours: Set<number>;

  intensTs: [number, number][];

  states: { t: number; state: number }[];

  metByMin: Map<number, number>;
}

const WORN_STATES = new Set([3, 4, 5, 6]);
const CHARGING_STATE = 8;

function wearHours(states: { t: number; state: number }[]): { worn: number; charging: number } | null {
  if (states.length < 2) return null;
  const s = [...states].sort((a, b) => a.t - b.t);
  let worn = 0, charging = 0;
  for (let i = 0; i < s.length - 1; i++) {
    const dur = (s[i + 1].t - s[i].t) / 3600_000;
    if (dur <= 0 || dur > 12) continue;
    if (WORN_STATES.has(s[i].state)) worn += dur;
    else if (s[i].state === CHARGING_STATE) charging += dur;
  }
  return { worn: Math.round(worn * 100) / 100, charging: Math.round(charging * 100) / 100 };
}

const newNight = (): Night => ({
  hr5: [], rmssdRing: [], rmssdTs: [], bursts: [], tempCenti: [], tempTs: [],
  spo2: [], pi: [], spo2Ts: [], nightLow: [], acm: [], bedtimes: [], breaths: [], ibiBeats: [], motionEv: [], records: 0,
  acmAbs: [], hrAbs: [], hrvAbs: [], levels: [], hr5Abs: [],
});
const newCal = (): Cal => ({
  met: [], metActive: 0, metSed: 0, motion: 0, records: 0, hrWk: [], hr5: [], temp46: [], hrTs: [], allHr: [], intensTs: [],
  motionHours: new Set(), states: [], metByMin: new Map(),
});

const MET_SEDENTARY = 1.5;
const INACTIVITY_ALERT_MIN = 60;

function metDayFeatures(
  metByMin: Map<number, number>, asleep: (min: number) => boolean,
  thrMedium: number, thrHigh: number,
): {
  inactiveMin: number; minutesMedium: number; minutesHigh: number;
  metMinMedium: number; metMinHigh: number; alerts: number; covered: number;
} | null {
  if (!metByMin.size) return null;
  const mins: number[] = [];
  metByMin.forEach((_v, m) => mins.push(m));
  mins.sort((a, b) => a - b);

  let inactiveMin = 0, minutesMedium = 0, minutesHigh = 0;
  let metMinMedium = 0, metMinHigh = 0, alerts = 0;
  let run = 0, prev = -1;
  for (let i = 0; i < mins.length; i++) {
    const m = mins[i];
    const met = metByMin.get(m)!;
    if (asleep(m)) { run = 0; prev = m; continue; }
    if (met >= thrHigh) { minutesHigh++; metMinHigh += met - MET_SEDENTARY; }
    else if (met >= thrMedium) { minutesMedium++; metMinMedium += met - MET_SEDENTARY; }
    if (met < MET_SEDENTARY) {
      inactiveMin++;

      run = prev >= 0 && m === prev + 1 ? run + 1 : 1;
      if (run >= INACTIVITY_ALERT_MIN) { alerts++; run = 0; }
    } else run = 0;
    prev = m;
  }
  return {
    inactiveMin, minutesMedium, minutesHigh,
    metMinMedium: Math.round(metMinMedium), metMinHigh: Math.round(metMinHigh),
    alerts, covered: mins.length,
  };
}

export const RHR_TIME_DEBUG: { sink?: (info: { bedStartMs: number; bedEndMs: number; buckets: { b: number; mean: number; n: number }[] }) => void } = {};

export function restingHrTimeMin(hr: Sample[], bedStartMs: number, bedEndMs: number): number | null {
  const buckets = new Map<number, { s: number; n: number }>();
  for (const p of hr) {
    if (p.t < bedStartMs || p.t > bedEndMs) continue;
    const b = Math.floor(p.t / 300_000);
    const e = buckets.get(b) ?? buckets.set(b, { s: 0, n: 0 }).get(b)!;
    e.s += p.v; e.n++;
  }
  if (buckets.size < 12) return null;
  const bs: number[] = [];
  buckets.forEach((_v, b) => bs.push(b));
  bs.sort((a, b) => a - b);
  const mean = (b: number): number => { const e = buckets.get(b)!; return Math.round(e.s / e.n); };
  if (RHR_TIME_DEBUG.sink) RHR_TIME_DEBUG.sink({ bedStartMs, bedEndMs, buckets: bs.map((b) => ({ b, mean: buckets.get(b)!.s / buckets.get(b)!.n, n: buckets.get(b)!.n })) });
  let minHr = Infinity;
  for (const b of bs) { const m = mean(b); if (m < minHr) minHr = m; }
  const REACHED_MARGIN = 3;
  let stab = bs[0];
  for (const b of bs) { if (mean(b) <= minHr + REACHED_MARGIN) { stab = b; break; } }
  return Math.max(0, Math.round((bedEndMs - stab * 300_000) / 60_000));
}

export interface TagesdokMemo {
  fps: Record<string, string>;
  docs: Record<string, RingData>;
  heads: Record<string, DayHead>;
}

export function buildDays(
  records: RingRecord[],
  profile: Profile = DEFAULT_PROFILE,
  computed: ComputedInput = {},
  memo?: TagesdokMemo | null,

  fenster?: { von: string; bis?: string },
): { days: Record<string, RingData>; index: DayHead[]; scores: Record<string, AllScores>; memoNeu: TagesdokMemo } {
  const tagBesessen = (k: string): boolean => !fenster || (k >= fenster.von && (!fenster.bis || k <= fenster.bis));

  const nights = new Map<string, Night>();
  const cals = new Map<string, Cal>();

  const bedWindows: { s: number; e: number }[] = [];

  const b76ProTag = new Map<string, number>();

  const alerts56 = new Map<string, number>();

  const metRaw = new Map<string, Uint8Array>();
  const metRawLast = new Map<string, number>();
  let battery: { pct: number | null; mv: number | null; t: number } = { pct: null, mv: null, t: -1 };

  const batteryAll: { t: number; pct: number }[] = [];
  const sessionsAll: { t: number; f: number; s: number }[] = [];
  const getN = (k: string) => nights.get(k) ?? nights.set(k, newNight()).get(k)!;
  const getC = (k: string) => cals.get(k) ?? cals.set(k, newCal()).get(k)!;

  for (const r of records) {
    const d = r.decoded as Record<string, unknown> | null;
    if (r.tag === 0x61 && d && typeof d.battery_pct === 'number') {
      const t = r.tEventMs ?? 0;
      if (t > battery.t) battery = { pct: d.battery_pct as number, mv: (d.battery_mv as number) ?? null, t };
      if (r.tEventMs !== null) batteryAll.push({ t: r.tEventMs, pct: d.battery_pct as number });
    }
    if (r.tag === 0x6c && r.tEventMs !== null && d && typeof d.feature_id === 'number' && typeof d.session_status === 'number') {
      sessionsAll.push({ t: r.tEventMs, f: d.feature_id as number, s: d.session_status as number });
    }

    if (r.tag === 0x74 && r.tEventMs !== null && r.body.length >= 2) {
      const b = r.body, n = b.length >> 1; const cI = getC(calDayKey(r.tEventMs));
      for (let i = 0; i < n; i++) { const ti = r.tEventMs - (n - 1 - i) * 2000; const dd = new Date(ti); cI.intensTs.push([dd.getHours() * 60 + dd.getMinutes() + dd.getSeconds() / 60, b[2 * i] | (b[2 * i + 1] << 8)]); }
    }
    if (r.tag === 0x50 && r.tEventMs !== null && r.body.length > 1) {
      const n = r.body.length - 1;
      for (let i = 0; i < n; i++) {
        const tm = r.tEventMs - (n - i) * 60_000;
        const kA = dayKey(new Date(tm - 4 * 3600_000));
        const [y, mo, da] = kA.split('-').map(Number);
        const m = Math.floor((tm - new Date(y, mo - 1, da, 4, 0).getTime()) / 60_000);
        if (m < 0 || m >= 1440) continue;
        const arr = metRaw.get(kA) ?? metRaw.set(kA, new Uint8Array(1440)).get(kA)!;
        arr[m] = r.body[1 + i];
        if (m > (metRawLast.get(kA) ?? -1)) metRawLast.set(kA, m);
      }
    }
    if (r.tag === 0x56 && r.tEventMs !== null && r.body.length === 1 && r.body[0] === 1) {
      const kA = dayKey(new Date(r.tEventMs - 4 * 3600_000));
      alerts56.set(kA, (alerts56.get(kA) ?? 0) + 1);
    }
    const t = r.tEventMs;
    if (t === null || !d) continue;
    const N = getN(sleepDayKey(t)); const C = getC(calDayKey(t)); N.records++; C.records++;
    const mod = minuteOfDay(t);

    if (r.tag === 0x5d) {
      const hrs = (d.hr_bpm as number[]) ?? [];
      const rms = (d.rmssd_ms as number[]) ?? [];
      hrs.forEach((h) => { if (h > 0) N.hr5.push(h); });

      const stepMs = 5 * 60_000;
      rms.forEach((x, i) => {
        if (x <= 0) return;
        N.rmssdRing.push(x); N.rmssdTs.push([mod, x]);
        N.hrvAbs.push({ t: t - (rms.length - 1 - i) * stepMs, v: x });
      });
      hrs.forEach((h, i) => {
        if (h > 0) {
          const ht = t - (hrs.length - 1 - i) * stepMs;
          N.hrAbs.push({ t: ht, v: h });
          N.hr5Abs.push({ t: ht, v: h });
        }
      });
    } else if (r.tag === 0x60) {
      const burst: number[] = [];
      const ibis = (d.ibi_ms as number[]) ?? [];

      const total = ibis.reduce((a, b) => a + b, 0);
      let off = -total;
      ibis.forEach((ibi) => {
        off += ibi;
        if (ibi < 300 || ibi > 2000) return;
        N.ibiBeats.push({ t: t + off, ibi });
        const hr = 60000 / ibi;
        if (hr <= 150) {
          C.allHr.push(hr); C.hrTs.push([mod, hr]); N.hrAbs.push({ t: t + off, v: hr }); C.hrWk.push([mod, hr]);
          if (hr <= 60) N.nightLow.push(hr);
        }
        burst.push(ibi);
      });
      const m = burst.length ? burst.reduce((a, b) => a + b, 0) / burst.length : 0;
      if (burst.length >= 4 && minOf(burst) >= 600 && m >= 1000) N.bursts.push(burst);
    } else if (r.tag === 0x80) {
      { const hs = ((d.hr_bpm as number[]) ?? []).filter((h) => h >= 30); if (hs.length) C.hr5.push({ t, v: hs.reduce((a, b) => a + b, 0) / hs.length }); }
      (d.hr_bpm as number[])?.forEach((h) => {
        if (h >= 30) C.hrWk.push([mod, h]);
        if (h >= 30 && h <= 150) {
          C.allHr.push(h); C.hrTs.push([mod, h]); N.hrAbs.push({ t, v: h });
          if (h <= 60) N.nightLow.push(h);
        }
      });
    } else if (r.tag === 0x6f) {
      (d.spo2_percent as number[])?.forEach((s) => { if (s >= 70 && s <= 100) N.spo2.push(s); });
    } else if (r.tag === 0x72) {

      const m = d.acm_motion as number | undefined;
      if (typeof m === 'number') {
        N.acm.push(m);
        N.acmAbs.push({ t: t - (ACM_WINDOW_SEC * 1000) / 2, v: m });
      }
    } else if (r.tag === 0x6b) {

      const lv = (d.motion_levels as number[]) ?? [];
      lv.forEach((v, i) => {
        const tv = t - (lv.length - i - 0.5) * MOTION_LEVEL_SEC * 1000;
        getN(sleepDayKey(tv)).levels.push({ t: tv, level: v });
        if (v > 0) getC(calDayKey(tv)).motionHours.add(new Date(tv).getHours());
      });
    } else if (r.tag === 0x46) {
      { const v = (d.temps_c as number[])?.[0]; if (typeof v === 'number' && v > 20 && v < 45) C.temp46.push({ t, v }); }
    } else if (r.tag === 0x75) {
      (d.temps_c as number[])?.forEach((v) => {
        if (v > 20 && v < 45) { N.tempCenti.push(Math.round(v * 100)); N.tempTs.push([mod, v]); }
      });
    } else if (r.tag === 0x6a) {
      const br = d.breath as number | undefined;
      if (typeof br === 'number' && br >= 4 && br <= 45) N.breaths.push(br);
    } else if (r.tag === 0x76) {

      const s = d.bedtime_start_ms as number | undefined;
      const e = d.bedtime_end_ms as number | undefined;
      const h = d.duration_hours as number;
      if (s !== undefined && e !== undefined && e > s) {
        const dur = (e - s) / 3600_000;

        if (dur > 0 && dur < 16) {
          getN(sleepDayKey(e)).bedtimes.push({ durH: dur, wakeT: e });
          b76ProTag.set(sleepDayKey(e), (b76ProTag.get(sleepDayKey(e)) ?? 0) + 1);
          bedWindows.push({ s, e });
        }
      } else if (h > 0 && h < 16) {
        N.bedtimes.push({ durH: h, wakeT: t });
        bedWindows.push({ s: t - h * 3600_000, e: t });
      }
    } else if (r.tag === 0x8b) {
      const vals: number[] = [];
      (d.r as number[])?.forEach((rv) => {
        if (rv > 0) vals.push(Math.max(70, Math.min(100, spo2Simple(rv, ...SPO2_GEN4))));
      });
      (d.perfusion_index as number[])?.forEach((p) => N.pi.push(p));
      if (vals.length) { N.spo2.push(...vals); N.spo2Ts.push([mod, mean(vals)!]); }
    } else if (r.tag === 0x50) {

      const met = (d.met as number[]) ?? [];
      met.forEach((m2, i) => {
        C.met.push(m2);
        if (m2 >= 3) C.metActive++; else if (m2 < 1.5) C.metSed++;
        const tb = t - (met.length - i - 0.5) * 60_000;
        getC(calDayKey(tb)).metByMin.set(Math.floor(tb / 60_000), m2);
      });
    } else if (r.tag === 0x45 || r.tag === 0x53) {
      const st = d.state as number | undefined;
      if (typeof st === 'number') C.states.push({ t, state: st });
    } else if (r.tag === 0x47) {
      C.motion++;
      if ((d.motion_seconds as number) > 0) C.motionHours.add(new Date(t).getHours());
      N.motionEv.push({ t, sec: (d.motion_seconds as number) ?? 0 });
    }
  }

  batteryAll.sort((a, b) => a.t - b.t);
  sessionsAll.sort((a, b) => a.t - b.t);
  const SESSION_FEATURE: Record<number, string> = { 1: 'Ruhepuls', 2: 'Messfenster (HF)', 3: 'Tages-HF', 4: 'Workout-HF', 5: 'SpO₂', 6: 'Fingererkennung', 7: 'Dyse', 8: 'Gefäßalter (PPG)', 9: 'Rohdaten', 10: 'Datenqualität', 11: 'Tap-to-Tag', 12: 'Schritte', 13: 'Flip-to-Factory' };
  const SESSION_ABBRUCH: Record<number, string> = { 4: 'zu viel Bewegung', 5: 'Akku zu niedrig', 6: 'Firmware-Update', 7: 'unerwarteter Fehler', 8: 'Ring lädt', 10: 'keine Bewegung', 11: 'Ring nicht am Finger' };
  const sessionsImFenster = (s0: number, e0: number) => {
    const je = new Map<number, { starts: number; ends: number; abbr: Map<number, number> }>();
    let lo = 0, hi = sessionsAll.length; const von = s0 - 3600_000;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sessionsAll[m].t < von) lo = m + 1; else hi = m; }
    for (let i = lo; i < sessionsAll.length && sessionsAll[i].t <= e0; i++) {
      const x = sessionsAll[i]; const g = je.get(x.f) ?? { starts: 0, ends: 0, abbr: new Map<number, number>() }; je.set(x.f, g);
      if (x.s === 0 || x.s === 1 || x.s === 12) g.starts++;
      else if (x.s === 2 || x.s === 3 || x.s === 9) g.ends++;
      else if (SESSION_ABBRUCH[x.s]) g.abbr.set(x.s, (g.abbr.get(x.s) ?? 0) + 1);
    }
    const out = [...je].map(([f, g]) => ({ feature: f, name: SESSION_FEATURE[f] ?? `Feature ${f}`, starts: g.starts, ends: g.ends, abbrueche: [...g.abbr].sort((a, b) => b[1] - a[1]).map(([s, n]) => ({ grund: SESSION_ABBRUCH[s], n })) }));
    return out.length ? out.sort((a, b) => a.feature - b.feature) : null;
  };
  const akkuVor = (t: number): number | null => {
    let lo = 0, hi = batteryAll.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (batteryAll[m].t <= t) lo = m + 1; else hi = m; }
    const b = batteryAll[lo - 1]; return b && t - b.t <= 12 * 3600_000 ? Math.round(b.pct) : null;
  };
  const nightlyC = new Map<string, number>();

  const nachtHr = new Map<string, number>();

  const temp46Alle: { t: number; v: number }[] = [];
  for (const c of cals.values()) for (const x of c.temp46) temp46Alle.push(x);
  temp46Alle.sort((p, q) => p.t - q.t);

  for (const k of [...nights.keys()].sort()) {
    const cn = computed.nights?.[k];
    const exN = cn?.sleep;
    const nt = cn?.nightlyC ?? (exN ? hoechsteTemperatur(temp46Alle, exN.bedStartMs, exN.bedEndMs) : null);
    if (nt != null && nt > 0) nightlyC.set(k, nt);
  }

  const tempDev = new Map<string, number>();
  const tempZ = new Map<string, number>();
  const tempTrend = new Map<string, number>();
  const tempBase = newBaselineState(profile.age);
  const hoechsteHist: number[] = [];
  const devHist: (number | null)[] = [];
  for (const [k, cur] of [...nightlyC].sort()) {
    const base = Math.trunc(tempBase.meanRaw[7] / 8);
    const gueltig = cur <= 4200 && cur >= base - 200;
    let curTrend: number | null = null;
    if (gueltig) {
      tempDev.set(k, (cur - base) / 100);
      const devReal = tempBase.devRaw[7] / 8;
      if (devReal > 0) tempZ.set(k, Math.round(((cur - tempBase.meanRaw[7] / 8) / devReal) * 100) / 100);
      const H = [...hoechsteHist.slice(-89), cur].sort((a, b) => a - b);
      let f = 0; while (f < H.length && H[f] === 0) f++;
      const nv = H.length - f;
      if (nv > 0) curTrend = cur - H[f + Math.floor((30 * nv) / 100)];
    }
    const d1 = devHist.length >= 1 ? devHist[devHist.length - 1] : null;
    const d2 = devHist.length >= 2 ? devHist[devHist.length - 2] : null;
    const W = (d2 !== null ? 2 : 0) + (d1 !== null ? 4 : 0) + (curTrend !== null ? 4 : 0);
    if (W >= 6) {
      const num = 2 * (d2 ?? 0) + 4 * (d1 ?? 0) + 4 * (curTrend ?? 0) + (W >> 1);
      tempTrend.set(k, Math.trunc(num / W) / 100);
    }
    devHist.push(gueltig ? cur - base : null);
    hoechsteHist.push(cur);
    stepBaseline(tempBase, 7, cur);
  }

  const VO2MAX = Math.round(vo2maxJackson(profile.age, profile.female, profile.weightKg) * 10) / 10;
  const BMR = Math.round(bmrSchofield(profile.age, profile.sex, profile.weightKg));

  for (const key of Object.keys(computed.nights ?? {})) {
    const sl = computed.nights?.[key]?.sleep;
    if (sl) bedWindows.push({ s: sl.bedStartMs, e: sl.bedEndMs });
  }
  const asleepMin = new Set<number>();
  for (const w of bedWindows) {
    const a = Math.floor(w.s / 60_000); const b = Math.floor(w.e / 60_000);
    if (b - a > 16 * 60) continue;
    for (let m = a; m <= b; m++) asleepMin.add(m);
  }
  const isAsleep = (m: number) => asleepMin.has(m);

  const MET_MEDIUM = 4.0;
  const MET_HIGH = 7.0;

  const DAILY_TARGET_KCAL = Math.round(BMR * 0.35);

  const keys = [...new Set([...nights.keys(), ...cals.keys()])].sort().filter((k) => {
    if (!tagBesessen(k)) return false;
    const N = nights.get(k) ?? newNight(); const C = cals.get(k) ?? newCal();
    return N.bedtimes.length > 0 || N.rmssdRing.length >= 5 || C.met.length > 0 || C.motion >= 20;
  });

  const archivKeys = fenster && memo ? Object.keys(memo.docs).filter((k) => !tagBesessen(k) && !!memo.heads[k]).sort() : [];
  const alleKeys = archivKeys.length ? [...new Set([...archivKeys, ...keys])].sort() : keys;

  const days: Record<string, RingData> = {};
  const index: DayHead[] = [];
  const nightlySorted = [...nightlyC.keys()].sort();

  const metAlle = new Map<number, number>();
  cals.forEach((c) => c.metByMin.forEach((v, m) => metAlle.set(m, v)));

  const MAX_HR = Math.trunc(208 - profile.age * 0.7);
  const zoneVon = (hr: number): number => {
    const g = [0.5, 0.6, 0.7, 0.8, 0.9].map((f) => Math.trunc(f * MAX_HR));
    if (hr < g[0]) return 0; if (hr < g[1]) return 1; if (hr < g[2]) return 2; if (hr < g[3]) return 3; if (hr < g[4]) return 4; return 5;
  };
  const tagNach = (k: string): string => { const [y, m, d] = k.split('-').map(Number); const x = new Date(y, m - 1, d + 1); return dayKey(x); };
  const tagVor = (k: string, n: number): string => { const [y, m, d] = k.split('-').map(Number); const x = new Date(y, m - 1, d - n); return dayKey(x); };

  const tagFp = (k: string): string => {
    const N = nights.get(k) ?? newNight(); const C = cals.get(k) ?? newCal();
    const n = computed.nights?.[k] as {
      fp?: string; v?: number; sleepSource?: string;
      sleep?: unknown; sleepV2?: unknown; cloud?: unknown;
    } | undefined;
    const wk = (computed.activities?.workouts ?? [])
      .filter((w) => w.day === k)
      .map((w) => `${w.activityId ?? ''}:${(w as { startMin?: number }).startMin ?? ''}:${w.durationMin ?? ''}:${w.confirmed ? 1 : 0}`)
      .join(',');
    const trend = nightlySorted.filter((x) => x <= k).slice(-14).map((x) => nightlyC.get(x)).join(',');
    return [
      'm11', C.records, N.records, C.temp46.length, C.hr5.length, Object.keys(computed.ppgBursts ?? {}).length, computed.zielKcal ?? 0,
      [1, 2, 3, 4, 5, 6].map((i) => (computed.nights?.[tagVor(k, i)] as { fp?: string } | undefined)?.fp ?? '').join('|'),
      b76ProTag.get(k) ?? 0, alerts56.get(k) ?? 0,
      cals.get(tagNach(k))?.records ?? 0, b76ProTag.get(tagNach(k)) ?? 0,
      (computed.nights?.[tagNach(k)] as { fp?: string } | undefined)?.fp ?? '',
      n?.fp ?? '', n?.v ?? '', n?.sleepSource ?? '', n?.sleep ? 1 : 0, n?.sleepV2 ? 1 : 0,
      n?.cloud ? JSON.stringify(n.cloud) : '',
      computed.stageTuning ? JSON.stringify(computed.stageTuning) : '',
      computed.steps?.[k] ?? '',
      wk, tempDev.get(k) ?? '', tempZ.get(k) ?? '', trend,
    ].join('|');
  };

  const memoNeu: TagesdokMemo = { fps: {}, docs: {}, heads: {} };

  for (const k of alleKeys) {
    if (!tagBesessen(k)) {

      const doc = memo!.docs[k]; const head = memo!.heads[k];
      doc.device.battery_pct = battery.pct; doc.device.battery_mv = battery.mv;
      head.battery_pct = battery.pct;
      if (head.nachtHrMean != null && head.nachtHrMean > 0) nachtHr.set(k, head.nachtHrMean);
      days[k] = doc; index.push(head);
      memoNeu.fps[k] = memo!.fps[k]; memoNeu.docs[k] = doc; memoNeu.heads[k] = head;
      continue;
    }
    const fp = tagFp(k);
    memoNeu.fps[k] = fp;
    const alt = memo && memo.fps[k] === fp ? memo : null;
    if (alt && alt.docs[k] && alt.heads[k]) {

      const doc = alt.docs[k]; const head = alt.heads[k];
      doc.device.battery_pct = battery.pct; doc.device.battery_mv = battery.mv;
      head.battery_pct = battery.pct;

      if (head.nachtHrMean != null && head.nachtHrMean > 0) nachtHr.set(k, head.nachtHrMean);
      days[k] = doc; index.push(head);
      memoNeu.docs[k] = doc; memoNeu.heads[k] = head;
      continue;
    }
    const N = nights.get(k) ?? newNight(); const C = cals.get(k) ?? newCal();
    const allHr = C.allHr;

    const allHrSortiert = [...allHr].sort((a, b) => a - b);

    const klasse5 = (() => {
      const [y, mo, da] = k.split('-').map(Number);
      const startMin = Math.floor(new Date(y, mo - 1, da, 4, 0).getTime() / 60_000) + 1;
      let out = ''; let irgendwas = false;
      for (let sIdx = 0; sIdx < 288; sIdx++) {
        let sum = 0, n = 0, alleNonWear = true, inBed = false;
        for (let i = 0; i < 5; i++) {
          const m = startMin + sIdx * 5 + i;
          const v = metAlle.get(m);
          if (v === undefined) continue;
          n++; sum += v; if (v > 0.15) alleNonWear = false; if (isAsleep(m)) inBed = true;
        }
        if (!n) { out += '0'; continue; }
        irgendwas = true;
        if (alleNonWear) { out += '0'; continue; }
        if (inBed) { out += '1'; continue; }
        const mean = sum / n;
        out += mean < 1.05 ? '1' : mean < 1.6 ? '2' : mean < 4 ? '3' : mean < 7 ? '4' : '5';
      }
      return irgendwas ? out : null;
    })();

    const bewegung30 = (() => {
      const exN = computed.nights?.[k]?.sleep;
      if (!exN || !N.motionEv.length) return null;
      const s0 = exN.bedStartMs, e0 = exN.bedEndMs;
      if (!(e0 > s0)) return null;
      const n = Math.min(1920, Math.ceil((e0 - s0) / 30_000));
      const maxSec = new Int16Array(n).fill(-1);
      for (const ev of N.motionEv) {
        if (ev.t < s0 || ev.t >= e0) continue;
        const i = Math.floor((ev.t - s0) / 30_000);
        if (i >= 0 && i < n && ev.sec > maxSec[i]) maxSec[i] = ev.sec;
      }
      let out = '';
      for (let i = 0; i < n; i++) { const v = maxSec[i]; out += v <= 0 ? '1' : v <= 9 ? '2' : v <= 23 ? '3' : '4'; }
      return out;
    })();

    const naps = (() => {
      const exN = computed.nights?.[k]?.sleep;

      const kand = bedWindows.filter((w) => w.e > w.s && (w.e - w.s) >= 15 * 60_000 && (w.e - w.s) < 4 * 3600_000 && sleepDayKey(w.e) === k)
        .sort((a, b) => a.s - b.s);
      const merged: { s: number; e: number }[] = [];
      for (const w of kand) {
        const last = merged[merged.length - 1];
        if (last && w.s <= last.e) { last.e = Math.max(last.e, w.e); last.s = Math.min(last.s, w.s); } else merged.push({ s: w.s, e: w.e });
      }
      const haupt = exN ? { s: exN.bedStartMs, e: exN.bedEndMs } : null;
      const out = merged.filter((w) => !haupt || w.e <= haupt.s || w.s >= haupt.e)
        .map((w) => ({ start: hhmm(w.s), end: hhmm(w.e), min: Math.round((w.e - w.s) / 60_000) }));
      return out.length ? out : null;
    })();

    const zonenMin = [0, 0, 0, 0, 0, 0]; let ohneHf = 0;
    const workoutHr: { startMin: number; endMin: number; hr: (number | null)[] }[] = [];
    {
      const wks = (computed.activities?.workouts ?? []).filter((w) => w.day === k && w.startMin != null && w.endMin != null);
      if (wks.length && C.hrWk.length) {
        const proMin = new Map<number, number[]>();
        for (const [m, h] of C.hrWk) (proMin.get(m) ?? proMin.set(m, []).get(m)!).push(h);
        const hfAt = (m: number): number | null => {
          for (const dlt of [0, -1, 1, -2, 2]) {
            const xs = proMin.get(m + dlt);
            if (xs && xs.length) { let sm = 0; for (const x of xs) sm += x; return sm / xs.length; }
          }
          return null;
        };
        for (const w of wks) {
          const a = Math.max(0, w.startMin!), b = Math.min(1440, w.endMin!);
          const reihe: (number | null)[] = [];
          for (let m = a; m < b; m++) { const h = hfAt(m); reihe.push(h === null ? null : Math.round(h)); if (h === null) ohneHf++; else zonenMin[zoneVon(h)]++; }
          workoutHr.push({ startMin: w.startMin!, endMin: w.endMin!, hr: reihe });
        }
      } else if (wks.length) {
        for (const w of wks) ohneHf += Math.max(0, Math.min(1440, w.endMin!) - Math.max(0, w.startMin!));
      }
    }

    let rhr: number | null = null;
    if (N.hr5.length) {
      const med5 = pct(N.hr5, 50) ?? 0;
      let valid = N.hr5.filter((v) => v >= 0.72 * med5);
      if (!valid.length) valid = N.hr5.slice();
      let cand = minOf(valid);
      const near = (x: number, rel: number) =>
        N.hr5.filter((v) => Math.abs(v - x) <= rel * x).length;
      for (let guard = 0; guard < 4 && cand < 42; guard++) {
        const twins = near(2 * cand, 0.15);
        const lows = near(cand, 0.15);
        if (twins >= 2 && twins >= lows) {
          const above = valid.filter((v) => v >= 1.4 * cand);
          if (!above.length) break;
          valid = above; cand = minOf(above);
        } else break;
      }
      rhr = Math.round(cand * 10) / 10;
    } else {
      rhr = pct(N.nightLow, 10);
    }
    const sleepHr = mean(N.hr5);
    if (sleepHr != null && sleepHr > 0) nachtHr.set(k, sleepHr);
    const dayMed = pctSortiert(allHrSortiert, 50);
    const hrDip = dayMed !== null && rhr !== null ? Math.round((dayMed - rhr) * 10) / 10 : null;

    let breathAvg: number | null = null, breathMin: number | null = null;
    let breathMax: number | null = null, breathSrc: 'sensor' | 'estimated' | null = null;
    if (N.breaths.length >= 3) {
      breathAvg = Math.round(mean(N.breaths)! * 10) / 10;
      breathMin = Math.round(minOf(N.breaths) * 10) / 10;
      breathMax = Math.round(maxOf(N.breaths) * 10) / 10;
      breathSrc = 'sensor';
    } else {
      const zc = breathingRateZeroCross(N.ibiBeats);
      if (zc !== null) {

        breathAvg = Math.round(zc * 10) / 10; breathSrc = 'estimated';
      } else {
        const est = breathingRateFromHr(N.hrAbs);

        if (est !== null) { breathAvg = Math.round(est * 10) / 10; breathSrc = 'estimated'; }
      }
    }

    const rmssdR = mean(N.rmssdRing);
    const burstR = N.bursts.map((b) => rmssd(b)).filter((x): x is number => x !== null);
    const rmssdIbi = burstR.length
      ? Math.round([...burstR].sort((a, b) => a - b)[Math.floor(burstR.length / 2)] * 10) / 10 : null;

    let hrvSlope: number | null = null;
    if (N.rmssdTs.length >= 6) {
      const nrel = (m: number) => (m < 720 ? m : m - 1440);
      const ts = [...N.rmssdTs].sort((a, b) => nrel(a[0]) - nrel(b[0]));
      const half = Math.floor(ts.length / 2);
      const f = mean(ts.slice(0, half).map((x) => x[1]))!;
      const s = mean(ts.slice(half).map((x) => x[1]))!;
      hrvSlope = Math.round((s - f) * 10) / 10;
    }

    const nc = nightlyC.get(k);
    const skinTemp = nc !== undefined ? Math.round(nc) / 100 : null;
    const tdev = tempDev.get(k) ?? null;

    const cvaNacht = (() => {
      const b = Object.values(computed.ppgBursts ?? {}).filter((x) => x.cva != null && x.tMs > 0 && sleepDayKey(x.tMs) === k)
        .sort((p, q) => (p.quality ?? 9) - (q.quality ?? 9) || q.tMs - p.tMs);
      return b.length ? { cva: Math.round(b[0].cva! * 10) / 10, pwv: b[0].pwv != null ? Math.round(b[0].pwv * 100) / 100 : null, n: b.length, quality: b[0].quality } : null;
    })();

    const nachtFenster = (() => { const x = computed.nights?.[k]?.sleep; if (x && x.bedEndMs > x.bedStartMs) return { s: x.bedStartMs, e: x.bedEndMs }; const b = N.bedtimes.filter((x) => x.durH >= 1).sort((p, q) => q.durH - p.durH)[0]; return b ? { s: b.wakeT - b.durH * 3600_000, e: b.wakeT } : null; })();

    let totalH: number | null = null; let bed: string | null = null; let wake: string | null = null;
    let stages: StageResult | null = null;

    const nightRec = computed.nights?.[k];
    const v2Used = nightRec?.sleepV2 != null;
    const ex = nightRec?.sleepV2 ?? nightRec?.sleep ?? null;

    const cloudSrc = computed.nights?.[k]?.sleepSource === 'cloud';
    const cloudX = cloudSrc ? computed.nights?.[k]?.cloud ?? null : null;

    const realBeds = N.bedtimes.filter((b) => b.durH >= 3);

    if (!ex && !cloudSrc && realBeds.length === 0 && allHr.length === 0) continue;
    if (realBeds.length) {
      const main = realBeds.reduce((a, b) => (b.durH > a.durH ? b : a));
      totalH = Math.round(main.durH * 100) / 100;
      wake = hhmm(main.wakeT); bed = hhmm(main.wakeT - main.durH * 3600_000);

      if (!ex) {
        stages = estimateStages({
          bedStartMs: main.wakeT - main.durH * 3600_000,
          bedEndMs: main.wakeT,
          motion: N.acmAbs,
          hr: N.hrAbs,
          hrv: N.hrvAbs,
          motionLevels: N.levels,
          ageYears: profile.age,
        }, undefined, computed.stageTuning);
      }
    }
    if (ex) {

      totalH = ex.timeInBedH;
      bed = hhmm(ex.bedStartMs); wake = hhmm(ex.bedEndMs);
    }

    const night = ex ? {
      stagesH: ex.stagesH, hypnogram: ex.hypnogram, totalSleepH: ex.totalSleepH,
      efficiencyPct: ex.efficiencyPct, latencyMin: ex.latencyMin, wakeCount: ex.wakeCount,
      wasoMin: ex.wasoMin, epochSec: ex.epochSec, confidence: null as number | null,
    } : stages ? {
      stagesH: stages.stagesH, hypnogram: stages.hypnogram, totalSleepH: stages.totalSleepH,
      efficiencyPct: stages.efficiencyPct, latencyMin: stages.latencyMin, wakeCount: stages.wakeCount,
      wasoMin: stages.wasoMin, epochSec: stages.epochSec, confidence: stages.confidence as number | null,
    } : null;

    const nSp = N.spo2.length;
    const spo2Avg = nSp ? Math.round(mean(N.spo2.map((s) => Math.max(85, s)))! * 10) / 10 : null;
    const spo2Nadir = nSp >= 20 ? Math.round(minOf(N.spo2) * 10) / 10 : null;
    const below90 = nSp >= 20 ? Math.round((N.spo2.filter((s) => s < 90).length / nSp) * 1000) / 10 : null;
    const piAvg = N.pi.length ? Math.round(mean(N.pi)! * 10000) / 10000 : null;

    const wear = wearHours(C.states);

    const metVals: number[] = [];
    C.metByMin.forEach((m) => metVals.push(m));
    const active = metVals.length ? metVals.filter((m) => m >= 3).length : null;
    const sed = metVals.length ? metVals.filter((m) => m < ACTIVE_MET_THRESHOLD).length : null;

    const cal = metVals.length ? caloriesFromMet(metVals, profile) : null;
    const activeKcal = cal?.activeKcal ?? null;

    const feat = metDayFeatures(C.metByMin, isAsleep, MET_MEDIUM, MET_HIGH);

    const metMedGated = feat?.metMinMedium ?? 0;
    const metHighGated = feat?.metMinHigh ?? 0;
    const ecoreAct: EcoreActivityInputs | undefined = feat && activeKcal !== null ? {
      target_progress: activeKcal,
      daily_target: DAILY_TARGET_KCAL,
      inactive_minutes: feat.inactiveMin,
      met_min_medium: metMedGated,
      met_min_high: metHighGated,
      inactivity_alerts: alerts56.get(k) ?? 0,

      target_reference: 0,
      minutes_medium: feat.minutesMedium,
      minutes_high: feat.minutesHigh,
      goal_met_flag: 0,
      coverage: Math.round((feat.covered / 1440) * 1000) / 1000,
      approx: ['Ruhetag-Referenz benötigt Aktivitätsmotor'],
    } : undefined;

    const steps = computed.steps?.[k] ?? null;

    const eqDist8m = (() => {
      const [y, mo, da] = k.split('-').map(Number);
      const startMin = Math.floor(new Date(y, mo - 1, da, 4, 0).getTime() / 60_000) + 1;
      let meter = 0, n = 0;
      for (let m = startMin; m < startMin + 1440; m++) { const v = metAlle.get(m); if (v === undefined) continue; n++; meter += eqMetersProMinute(met10Von(v)); }
      return n ? Math.round(meter / 8) : null;
    })();
    let rhrTime: number | null = null;
    if (ex) {
      rhrTime = restingHrTimeMin(N.hrAbs, ex.bedStartMs, ex.bedEndMs);
    } else if (realBeds.length) {
      const main = realBeds.reduce((a, b) => (b.durH > a.durH ? b : a));
      rhrTime = restingHrTimeMin(N.hrAbs, main.wakeT - main.durH * 3600_000, main.wakeT);
    }

    const parts: number[] = [];
    if (rmssdR !== null) parts.push(Math.max(0, Math.min(100, 35 + (rmssdR - 20) * 1.1)));
    if (rhr !== null) parts.push(Math.max(0, Math.min(100, 100 - (rhr - 40) * 2.2)));
    if (spo2Avg !== null) parts.push(Math.max(0, Math.min(100, (spo2Avg - 90) * 10)));
    if (tdev !== null) parts.push(Math.max(0, Math.min(100, 100 - Math.abs(tdev) * 40)));
    const recovery = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : null;

    const erholsamMin = (() => {
      const fenster = [0, 1, 2, 3, 4, 5, 6].map((i) => tagVor(k, i));
      const hrN = fenster.map((d) => nachtHr.get(d)).filter((x): x is number => x != null && x > 0);
      const tpN = fenster.map((d) => nightlyC.get(d)).filter((x): x is number => x != null && x > 0);
      if (!hrN.length || !tpN.length || !C.hr5.length || !C.temp46.length) return null;
      const avgHr = Math.trunc((hrN.reduce((a, b) => a + b, 0) / hrN.length) * 100) / 100;
      const avgTemp = Math.trunc(tpN.reduce((a, b) => a + b, 0) / tpN.length) / 100;
      const tempJeMinute = new Map<number, number>();
      for (const x of C.temp46) tempJeMinute.set(Math.floor(x.t / 60_000), x.v);

      const slots = new Map<number, number[]>();
      for (const { t: ht, v: hr } of C.hr5) { const sl = Math.floor(ht / 300_000); (slots.get(sl) ?? slots.set(sl, []).get(sl)!).push(hr); }
      let min = 0, gemessen = 0;
      for (const [sl, hs] of slots) {
        const minute = sl * 5;
        if (asleepMin.has(minute) || asleepMin.has(minute + 4)) continue;
        let tp: number | undefined;
        for (let m = minute; m < minute + 5 && tp == null; m++) tp = tempJeMinute.get(m);
        if (tp == null) continue;
        const hr = hs.reduce((a, b) => a + b, 0) / hs.length;
        gemessen += 5;
        if (hr - avgHr <= 6 && avgTemp - tp <= 3) min += 5;
      }
      return gemessen ? min : null;
    })();

    const doc: RingData = {
      generated_at: new Date().toISOString(),
      is_mock: false,
      date: k,
      record_count: N.records,
      device: { battery_pct: battery.pct, battery_mv: battery.mv, firmware: 'unbekannt' },
      readiness: { score: null, resting_hr_bpm: rhr ?? cloudX?.hrSleep ?? null, hrv_rmssd_ms: rmssdR ?? cloudX?.hrvMs ?? null, temp_deviation_c: tdev ?? cloudX?.tempDevC ?? null, temp_trend_c: tempTrend.get(k) ?? null },
      sleep: {
        score: null, total_h: totalH,

        stages_h: night
          ? { deep: night.stagesH.deep, rem: night.stagesH.rem, light: night.stagesH.light, awake: night.stagesH.awake }
          : { deep: 0, rem: 0, light: 0, awake: 0 },
        stages_exact: !!ex && !cloudSrc,
        stage_source: cloudSrc ? 'cloud' : ex ? 'exact' : night ? 'estimated' : 'none',

        stage_v2: v2Used,
        stage_confidence: night?.confidence ?? null,
        epoch_sec: night?.epochSec ?? null,
        hypnogram: night?.hypnogram ?? null,
        movement_30s: bewegung30,
        midpoint: (() => { const exN = computed.nights?.[k]?.sleep; if (!exN || !(exN.bedEndMs > exN.bedStartMs)) return null; return hhmm((exN.bedStartMs + exN.bedEndMs) / 2); })(),
        highest_temp_c: nightlyC.has(k) ? Math.round(nightlyC.get(k)!) / 100 : null,
        naps,
        sessions: nachtFenster ? sessionsImFenster(nachtFenster.s, nachtFenster.e) : null,
        battery_bed_pct: nachtFenster ? akkuVor(nachtFenster.s) : null,
        battery_wake_pct: nachtFenster ? akkuVor(nachtFenster.e) : null,
        total_sleep_h: night?.totalSleepH ?? null,
        efficiency: night?.efficiencyPct ?? null,
        latency_min: night?.latencyMin ?? null,
        wake_count: night?.wakeCount ?? null,
        waso_min: night?.wasoMin ?? null,
        hr_bpm: sleepHr ?? cloudX?.hrSleep ?? null, breath_per_min: breathAvg ?? cloudX?.breathMin ?? null,
        breath_min_per_min: breathMin, breath_max_per_min: breathMax, breath_source: breathSrc,
        skin_temp_c: skinTemp,
        spo2_pct: spo2Avg, bedtime: bed, wake_time: wake,
      },
      activity: {
        restorative_min: erholsamMin,
        score: null, active_min: active, sedentary_min: sed,
        motion_events: C.motion || null,
        met_peak: C.met.length ? Math.round(maxOf(C.met) * 10) / 10 : null,
        moving_hours: C.motionHours.size || null,

        intensity: (() => {
          const bins = new Array(48).fill(0), n = new Array(48).fill(0);
          C.metByMin.forEach((met, absMin) => {
            const dt = new Date(absMin * 60_000);
            const b = Math.floor((dt.getHours() * 60 + dt.getMinutes()) / 30);
            if (b >= 0 && b < 48) { bins[b] += met; n[b]++; }
          });
          let any = false;
          for (let i = 0; i < 48; i++) { if (n[i]) { bins[i] = Math.round((bins[i] / n[i]) * 10) / 10; any = true; } }
          return any ? bins : null;
        })(),
        ecore_inputs: ecoreAct,
        actinfo: metRaw.has(k) ? (() => {
          const [y, mo, da] = k.split('-').map(Number);
          const t0 = new Date(y, mo - 1, da, 4, 0).getTime();
          return {
            met: Array.from(metRaw.get(k)!), lastMin: metRawLast.get(k) ?? -1, alerts: alerts56.get(k) ?? 0,
            sleeps: bedWindows.filter((w) => w.e > t0 - 12 * 3600_000 && w.s < t0 + 36 * 3600_000).map((w) => ({ s: w.s, e: w.e })),
          };
        })() : null,
        class_5_min: klasse5,
        hr_zone_min: zonenMin,
        workout_min_no_hr: ohneHf,
        max_hr: MAX_HR,
        workout_hr: workoutHr.length ? workoutHr : null,
      },
      hr: { resting: rhr, median: dayMed, p90: pctSortiert(allHrSortiert, 90), max: pctSortiert(allHrSortiert, 99) },
      insights: {
        wear_hours: wear?.worn ?? null, charging_hours: wear?.charging ?? null,
        recovery_index: recovery, hrv_rmssd_ibi_ms: rmssdIbi, hrv_recovery_slope_ms: hrvSlope,
        nocturnal_hr_dip_bpm: hrDip, spo2_nadir_pct: spo2Nadir, spo2_time_below_90_pct: below90,
        perfusion_index: piAvg, temp_z_score: tempZ.get(k) ?? null,
        cva_years: cvaNacht?.cva ?? null, pwv_ms: cvaNacht?.pwv ?? null, cva_n: cvaNacht?.n ?? null, cva_quality: cvaNacht?.quality ?? null,
        restlessness: N.acm.length ? Math.round(mean(N.acm)! * 1000) / 1000 : null,
        vo2max: VO2MAX, bmr_kcal: BMR, active_kcal: activeKcal,
        total_kcal: cal?.totalKcal ?? null, calorie_coverage: cal?.coverage ?? null,

        steps,
        eq_distance_8m: eqDist8m,
        rhr_time_min: rhrTime,
      },
      temperature_trend_c: nightlySorted.filter((x) => x <= k).slice(-14).map((x) => Math.round(nightlyC.get(x)!) / 100),
      hrv_trend_ms: N.rmssdRing.slice(0, 60),
      series: {
        hr: binSeries(C.hrTs, 5, 0),
        intensity: C.intensTs.length ? binSeries(C.intensTs, 1, 0) : undefined,

        hrNight: binSeries(N.hr5Abs.map((e) => [minuteOfDay(e.t), e.v] as [number, number]), 5, 0),
        spo2: binSeries(N.spo2Ts, 10, 1),
        skin_temp: binSeries(N.tempTs, 5, 2),
        hrv: binSeries(N.rmssdTs, 5, 0),
      },
    };
    days[k] = doc;
    const head: DayHead = {
      nachtHrMean: sleepHr != null && sleepHr > 0 ? sleepHr : undefined,
      date: k, readiness: null, sleep: null, activity: null,
      total_sleep_h: night?.totalSleepH ?? totalH,
      hrv_ms: rmssdR, resting_hr: rhr, hr_max: doc.hr.max, skin_temp_c: skinTemp,
      temp_dev_c: tdev, spo2_pct: spo2Avg, battery_pct: battery.pct, records: N.records,
    };
    index.push(head);
    memoNeu.docs[k] = doc; memoNeu.heads[k] = head;
  }

  const scores = computeAllScores(days, index, {
    zielKcal: computed.zielKcal ?? null,
    bmrKcal: BMR, age: profile.age, female: profile.female, weightKg: profile.weightKg,
    sriByDay: computeSriByDay(computed.nights),
  });

  return { days, index, scores, memoNeu };
}
