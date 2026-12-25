import { registerPlugin } from '@capacitor/core';
import type { RingRecord } from './ouraFraming';
import { buildAadDays, type AadDay } from './aadInputs';
import { getLocationRows, trackedDays } from './ouraLocation';
import { buildMerged } from './aadPre';
import { breakpointTimestamps } from './aadSeg';
import { extractFeatures } from './aadFeatures';
import { postProcess } from './aadPost';
import { AAD_ANCHORS, AAD_ACTIVITY_IDS } from './aadAnchors';
import { buildHistory, HISTORY_WIDTH, type PastActivity } from './aadHistory';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }): Promise<{ outputs: Record<string, CoreMLTensor> }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');

export const ACTIVITY_NAME_DE: Record<number, string> = {
  1: 'Badminton', 2: 'Boxen', 3: 'Skilanglauf', 4: 'Cross-Training', 5: 'Radfahren',
  6: 'Tanzen', 7: 'Crosstrainer', 8: 'Krafttraining', 9: 'Hockey', 10: 'Pilates',
  11: 'Rudern', 12: 'Laufen', 13: 'Schwimmen', 14: 'Gehen', 15: 'Yoga', 16: 'Golf',
  17: 'Tennis', 18: 'Klettern', 19: 'Ski alpin', 20: 'Snowboard', 21: 'Wandern',
  22: 'Reiten', 23: 'Volleyball', 24: 'Basketball', 25: 'American Football', 26: 'Fußball',
  27: 'Baseball', 28: 'Core-Training', 29: 'Cricket', 30: 'HIIT', 31: 'Tauchen',
  32: 'Fitnesskurs', 33: 'Floorball', 34: 'Gymnastik', 35: 'Handball', 36: 'Hausarbeit',
  37: 'Eislaufen', 38: 'Seilspringen', 39: 'Kampfsport', 40: 'Beweglichkeit', 41: 'Mountainbiken',
  42: 'Nordic Walking', 43: 'Orientierungslauf', 44: 'Paddelsport', 45: 'Pickleball', 46: 'Inlineskaten',
  47: 'Squash', 48: 'Treppentraining', 49: 'Dehnen', 50: 'Surfen', 51: 'Wassergymnastik',
  52: 'Gartenarbeit', 53: 'Padel', 54: 'Pesäpallo', 55: 'Bogenschießen', 56: 'Bowling',
  57: 'Frisbeesport', 58: 'Lacrosse', 59: 'Rugby', 60: 'Softball', 61: 'Racquetball',
  62: 'Tischtennis', 63: 'Angeln', 64: 'Jagen', 65: 'Segeln', 66: 'Ringen',
  67: 'Kettlebell', 68: 'Kitesurfen', 69: 'Skateboarden', 70: 'Kite-Ski', 71: 'Rollski',
  72: 'Schneeschuhwandern', 73: 'Windsurfen', 74: 'Tai-Chi', 75: 'Trampolin', 76: 'Hula-Hoop',
  77: 'Musikinstrument', 78: 'Motorsport', 79: 'Ausdauertraining', 80: 'Virtual Reality', 81: 'Barre',
  65535: 'Aktivität', 65536: 'Nickerchen', 65537: 'Schlaf',
  71201: 'Essen', 71227: 'Entspannung', 71239: 'Transport',
};
export const activityName = (id: number): string => ACTIVITY_NAME_DE[id] ?? 'Aktivität';

export interface DetectedWorkout {
  day: string;
  startMin: number;
  endMin: number;
  durationMin: number;
  probability: number;
  activityId: number;
  activityName: string;
  confidence: number;
  top: { id: number; name: string; confidence: number }[];
  startMs: number; endMs: number;

  ringMet: number;
}

const BLACKLIST = new Set([-1]);

function flat(t: CoreMLTensor): number[] { return t.data; }

async function runSegmentation(merged: number[][]): Promise<number[]> {
  const T = merged.length, C = 48;
  const data = new Array<number>(T * C);
  for (let i = 0; i < T; i++) for (let c = 0; c < C; c++) data[i * C + c] = merged[i][c];
  const res = await CoreMLRunner.run({ model: 'aad_segmentation', inputs: { merged: { data, shape: [T, C] } } });
  return flat(res.outputs.prob ?? Object.values(res.outputs)[0]);
}

const AAD_MIN_SEGMENTS = 12;
async function runPredictor(
  features: number[][], hist?: { rows: number; data: Float32Array },
): Promise<number[][]> {
  const N = features.length, F = 113;
  const M = Math.max(N, AAD_MIN_SEGMENTS);
  const data = new Array<number>(M * F);
  for (let i = 0; i < M; i++) {
    const src = features[Math.min(i, N - 1)];
    for (let c = 0; c < F; c++) data[i * F + c] = src[c];
  }

  const res = hist && hist.rows > 0
    ? await CoreMLRunner.run({
      model: 'aad_predictor_hist',
      inputs: {
        feat: { data, shape: [1, M, F] },
        hist: { data: Array.from(hist.data), shape: [1, hist.rows, HISTORY_WIDTH] },
      },
    })
    : await CoreMLRunner.run({ model: 'aad_predictor', inputs: { feat: { data, shape: [1, M, F] } } });
  const out = flat(res.outputs.raw ?? Object.values(res.outputs)[0]);
  const rows: number[][] = new Array(N);
  for (let i = 0; i < N; i++) rows[i] = out.slice(i * 262, (i + 1) * 262);
  return rows;
}

function dayMinToMs(day: string, minute: number): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime() + minute * 60000;
}

async function detectDay(d: AadDay, historie?: readonly PastActivity[]): Promise<DetectedWorkout[]> {
  const { merged, user1 } = buildMerged(d);
  if (merged.length < 10) return [];

  const frueher = historie?.filter((a) => a.day < d.day) ?? [];
  const hist = frueher.length ? buildHistory(frueher, d.day, user1) : undefined;
  const prob = await runSegmentation(merged);
  const bps = breakpointTimestamps(prob, merged);
  const features = extractFeatures(bps, d.context, user1, merged);
  if (features.length < 1) return [];
  const raw = await runPredictor(features, hist);
  const ringMet = features.map((f) => f[20]);
  const speeds = features.map((f) => f[95]);
  const hasLoc = features.map((f) => f[84]);
  const { workouts } = postProcess(raw, ringMet, speeds, hasLoc, AAD_ANCHORS, AAD_ACTIVITY_IDS);

  const segFenster = features.map((f) => [f[0], f[0] + f[1] - 1] as const);
  const metMedian = (start: number, end: number): number => {
    const v: number[] = [];
    for (let i = 0; i < segFenster.length; i++) {
      const [s0, e0] = segFenster[i];
      if (e0 >= start && s0 <= end && Number.isFinite(ringMet[i])) v.push(ringMet[i]);
    }
    if (!v.length) return 0;
    v.sort((a, b) => a - b);
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };

  const out: DetectedWorkout[] = [];
  for (const w of workouts) {
    const start = w[0], end = w[1], prob2 = w[2];
    const top: { id: number; name: string; confidence: number }[] = [];
    for (let j = 0; j < 3; j++) { const id = w[3 + 2 * j], conf = w[4 + 2 * j]; if (id !== undefined) top.push({ id, name: activityName(id), confidence: conf }); }
    const primary = top.find((t) => !BLACKLIST.has(t.id)) ?? top[0];
    out.push({
      day: d.day, startMin: start, endMin: end, durationMin: Math.max(0, end - start + 1),
      probability: prob2, activityId: primary?.id ?? 65535, activityName: activityName(primary?.id ?? 65535),
      confidence: primary?.confidence ?? 0, top, ringMet: metMedian(start, end),
      startMs: dayMinToMs(d.day, start), endMs: dayMinToMs(d.day, end),
    });
  }
  return out;
}

export interface AadDiag {

  histEintraege: number;

  histTage: number;

  histFehler: number;

  locTage: number;
}

export async function detectActivities(records: RingRecord[], user: number[],
  extraHr?: { tMs: number; bpm: number }[],
  vorbestaetigt?: readonly PastActivity[], diag?: AadDiag,

  locVorab?: Record<string, number[][]>): Promise<DetectedWorkout[]> {
  const historie: readonly PastActivity[] = vorbestaetigt ?? [];
  if (diag) diag.histEintraege = historie.length;

  let locByDay: Record<string, number[][]> | undefined = locVorab;
  if (locByDay === undefined) try {
    const days = await trackedDays();
    if (days.length) {
      locByDay = {};
      for (const { day } of days) {
        const rows = await getLocationRows(day);
        if (rows.length) locByDay[day] = rows;
      }
    }
  } catch { locByDay = undefined; }
  if (diag) diag.locTage = locByDay ? Object.keys(locByDay).length : 0;

  const days = buildAadDays(records, user, extraHr, locByDay);
  const all: DetectedWorkout[] = [];
  for (const d of days) {

    const mitHistorie = historie.some((a) => a.day < d.day);
    let gefunden: DetectedWorkout[] = [];
    try {
      gefunden = await detectDay(d, historie);
      if (diag && mitHistorie) diag.histTage++;
    } catch {

      if (mitHistorie) {
        try { gefunden = await detectDay(d); if (diag) diag.histFehler++; }
        catch {  }
      }
    }
    all.push(...gefunden);
  }
  return all.sort((a, b) => a.startMs - b.startMs);
}

export async function aadAvailable(): Promise<boolean> {
  try { await CoreMLRunner.run({ model: 'aad_segmentation', inputs: { merged: { data: new Array(48 * 12).fill(0), shape: [12, 48] } } }); return true; }
  catch { return false; }
}
