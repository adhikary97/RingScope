
import {
  BEHAVIOR_EMB, BEHAVIOR_EMB_COLS, CUSTOM_KEYS, CUSTOM_VALS, SOURCE_FLAGS,
  API_SOURCE_IDX, API_TARGET_IDX, USER_SOURCE_IDX, USER_TARGET_IDX,
  KNOWN_BEHAVIOR_IDS, BEHAVIOR_ID_BLACKLIST, SOURCE_ID_BLACKLIST,
  N_HISTORY_FEATURES, N_API_INPUTS,
} from './aadHistoryWeights';

export const PA_TIME_MINUTES = 0;
export const PA_DURATION = 1;
export const PA_DAY_IDXS = [2, 3, 4, 5] as const;
export const PA_BEHAVIOR_ID = 6;
export const PA_SOURCE_ID = 7;
export const PA_RING_MET_MEDIAN = 9;

const F_DURATION = 0;
const F_TOD_SIN = 1, F_TOD_COS = 2;
const F_DOY_SIN = 3, F_DOY_COS = 4;
const F_DOW_SIN = 5, F_DOW_COS = 6;
const F_DOM_SIN = 7, F_DOM_COS = 8;
const F_DAYS_DIFF = 9;
const F_SOURCE_A = 84, F_SOURCE_B = 85;

const TIME_OFFSET_H = 4;
const DOW_SHIFT = 0.1;

const KNOWN = new Set(KNOWN_BEHAVIOR_IDS);
const BID_BLACK = new Set(BEHAVIOR_ID_BLACKLIST);
const SRC_BLACK = new Set(SOURCE_ID_BLACKLIST);
const BID_ROW = new Map<number, number>();
for (let i = 0; i < CUSTOM_KEYS.length; i++) BID_ROW.set(CUSTOM_KEYS[i], CUSTOM_VALS[i]);

const schaltjahr = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const TAGE_MONAT = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function tageImMonat(monat: number, jahr: number): number {
  const m = Math.trunc(monat);
  if (m === 2) return schaltjahr(jahr) ? 29 : 28;
  return TAGE_MONAT[Math.min(11, Math.max(0, m - 1))];
}

function tageImJahr(jahr: number): number {
  return schaltjahr(jahr) ? 366 : 365;
}

function jahrestag(tag: number, monat: number, jahr: number): number {
  let s = 0;
  for (let m = 1; m < Math.trunc(monat); m++) s += tageImMonat(m, jahr);
  return s + Math.trunc(tag) - 1;
}

function tagesabstand(y1: number, m1: number, d1: number, y2: number, m2: number, d2: number): number {
  const doy1 = jahrestag(d1, m1, y1);
  const doy2 = jahrestag(d2, m2, y2);
  const dy = Math.trunc(y2) - Math.trunc(y1);
  if (dy === 0) return doy2 - doy1;
  if (dy > 0) {
    let s = tageImJahr(y1) - doy1;
    for (let y = Math.trunc(y1) + 1; y < Math.trunc(y2); y++) s += tageImJahr(y);
    return s + doy2;
  }

  let s = tageImJahr(y2) - doy2;
  for (let y = Math.trunc(y2) + 1; y < Math.trunc(y1); y++) s += tageImJahr(y);
  return -(s + doy1);
}

export interface PastActivity {

  day: string;

  startMinute: number;

  durationMin: number;

  behaviorId: number;

  sourceId: number;

  ringMetMedian: number;

  segmentFeatures?: readonly number[];
}

export function filterHistory(acts: readonly PastActivity[]): PastActivity[] {
  return acts.filter((a) => KNOWN.has(a.behaviorId)
    && !BID_BLACK.has(a.behaviorId)
    && !SRC_BLACK.has(a.sourceId)
    && a.ringMetMedian > 0.1);
}

export function buildHistory(
  acts: readonly PastActivity[], today: string, user: readonly number[],
): { rows: number; data: Float32Array } {
  const gefiltert = filterHistory(acts);
  const H = gefiltert.length;
  const W = N_HISTORY_FEATURES + BEHAVIOR_EMB_COLS;
  const data = new Float32Array(H * W);
  if (!H) return { rows: 0, data };

  const [ty, tm, td] = today.split('-').map(Number);

  for (let i = 0; i < H; i++) {
    const a = gefiltert[i];
    const o = i * W;
    const [y, mo, d] = a.day.split('-').map(Number);
    const wochentag = new Date(y, mo - 1, d).getDay();
    const weekday = (wochentag + 6) % 7;

    data[o + F_DURATION] = a.durationMin;

    const tod = a.startMinute + TIME_OFFSET_H * 60;
    const aTod = (tod * 2 * Math.PI) / 1440;
    data[o + F_TOD_SIN] = Math.sin(aTod);
    data[o + F_TOD_COS] = Math.cos(aTod);

    const doy = jahrestag(d, mo, y);
    const aDoy = (doy * 2 * Math.PI) / tageImJahr(y);
    data[o + F_DOY_SIN] = Math.sin(aDoy);
    data[o + F_DOY_COS] = Math.cos(aDoy);

    const aDow = ((weekday + DOW_SHIFT) * 2 * Math.PI) / 7;
    data[o + F_DOW_SIN] = Math.sin(aDow);
    data[o + F_DOW_COS] = Math.cos(aDow);

    const aDom = (d * 2 * Math.PI) / tageImMonat(mo, y);
    data[o + F_DOM_SIN] = Math.sin(aDom);
    data[o + F_DOM_COS] = Math.cos(aDom);

    data[o + F_DAYS_DIFF] = tagesabstand(y, mo, d, ty, tm, td);

    for (let k = 0; k < USER_TARGET_IDX.length; k++) {
      const v = user[USER_SOURCE_IDX[k]];
      data[o + USER_TARGET_IDX[k]] = Number.isFinite(v) ? v : 0;
    }

    const pa = new Array<number>(N_API_INPUTS).fill(Number.NaN);
    pa[PA_DURATION] = a.durationMin;
    pa[PA_RING_MET_MEDIAN] = a.ringMetMedian;
    if (a.segmentFeatures) {
      for (let k = 0; k < a.segmentFeatures.length && 8 + k < N_API_INPUTS; k++) {
        const v = a.segmentFeatures[k];

        if (8 + k === PA_RING_MET_MEDIAN) continue;
        pa[8 + k] = v;
      }
    }
    for (let k = 0; k < API_SOURCE_IDX.length; k++) {
      const v = pa[API_SOURCE_IDX[k]];
      data[o + API_TARGET_IDX[k]] = Number.isFinite(v) ? v : 0;
    }

    const sf = SOURCE_FLAGS[String(a.sourceId)];
    if (sf) { data[o + F_SOURCE_A] = sf[0]; data[o + F_SOURCE_B] = sf[1]; }

    const zeile = BID_ROW.get(a.behaviorId) ?? 0;
    const q0 = zeile * BEHAVIOR_EMB_COLS;
    for (let c = 0; c < BEHAVIOR_EMB_COLS; c++) {
      data[o + N_HISTORY_FEATURES + c] = BEHAVIOR_EMB[q0 + c];
    }
  }
  return { rows: H, data };
}

export const HISTORY_WIDTH = N_HISTORY_FEATURES + BEHAVIOR_EMB_COLS;

export const SOURCE_CONFIRMED = 4;

export function istGleichesWorkout(
  a: { day: string; startMin: number }, b: { day: string; startMin: number }, tolMin = 20,
): boolean {
  return a.day === b.day && Math.abs(a.startMin - b.startMin) <= tolMin;
}

export function confirmedZuPast(
  c: { day: string; startMin: number; durationMin: number; behaviorId: number; ringMet: number },
): PastActivity {
  return {
    day: c.day, startMinute: c.startMin, durationMin: c.durationMin,
    behaviorId: c.behaviorId, sourceId: SOURCE_CONFIRMED,

    ringMetMedian: c.ringMet > 0.1 ? c.ringMet : 4.0,
  };
}

export const AUTO_SURFACE_HIDDEN_IDS: readonly number[] = [14, 21];

export function istAutoVerstecktesGehen(
  w: { day: string; startMin: number; activityId: number },
  confirmed: readonly { day: string; startMin: number }[],
): boolean {
  if (!AUTO_SURFACE_HIDDEN_IDS.includes(w.activityId)) return false;
  return !confirmed.some((c) => istGleichesWorkout(c, w));
}
