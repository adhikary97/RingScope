import {
  femaleAndMaleAgeGroups, otherAgeGroups, rhrWeights, vo2maxWeights,
  femalePercentiles, malePercentiles, otherPercentiles, vo2maxThresholds,
  metWeights, MIN_MET_VALUE, HIGH_OTS_THRESHOLD,
} from './trainingStressWeights';

export const WINDOW_MIN = 720;
export const MIN_VALID_IN_WINDOW = 360;
export const USE_MET_INTENSITY = true, MET_GAMMA = 1.0, MET_M = 8.0;

export type Sex = -1 | 0 | 1;

export interface TrainingStressResult {

  ots: number[];

  tMs: number[];

  highLow: number[];
}

export function ageGroupIndex(age: number, sex: Sex): number {
  if (sex === 0) {
    const a = Math.min(60, Math.max(20, age));
    const grp = Math.floor(a / 10) * 10;
    return Math.max(0, otherAgeGroups.indexOf(grp as never));
  }
  const a = Math.min(80, age);
  const grp = Math.floor(a / 10) * 10;
  return Math.max(0, femaleAndMaleAgeGroups.indexOf(grp as never));
}

export function rhrCategory(age: number, sex: Sex, rhr: number): number {
  const gi = ageGroupIndex(age, sex);
  const table = sex === -1 ? femalePercentiles : sex === 1 ? malePercentiles : otherPercentiles;
  const row = table[Math.min(gi, table.length - 1)] as readonly number[];
  let best = 0, bestD = Infinity;
  for (let i = 0; i < row.length; i++) {
    const d = Math.abs(row[i] - rhr);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

export function vo2maxCategory(vo2max: number, age: number, sex: Sex): number {
  if (!Number.isFinite(vo2max)) return NaN;
  const s = sex === -1 ? 0 : 1;
  const yrs = Math.trunc(age);
  for (const row of vo2maxThresholds as readonly (readonly number[])[]) {
    if (Math.trunc(row[0]) !== s) continue;
    if (yrs < Math.trunc(row[1]) || yrs > Math.trunc(row[2])) continue;
    const [, , , lowFair, fairHigh, highPeak] = row;
    if (vo2max < lowFair) return 0;
    if (vo2max < fairHigh) return 1;
    if (vo2max < highPeak) return 2;
    return 3;
  }
  return NaN;
}

export function metIntensityWeight(met: number, gamma = MET_GAMMA, M = MET_M): number {
  const c = Math.min(10, Math.max(1, met));
  return Math.pow((c - 1) / 9, gamma) * (M - 1) + 1;
}

export function trainingStress(
  mets: number[], startMs: number, age: number, sex: Sex, rhr: number,
  readiness: number, vo2max = NaN,
): TrainingStressResult | null {
  if (mets.length < WINDOW_MIN) return null;

  const clean = mets.map((v) => (v < MIN_MET_VALUE ? NaN : v));
  const startSec = Math.floor(startMs / 1000);
  const times: number[] = [];
  for (let i = 0; i < mets.length; i++) times.push(startSec + i * 60);

  const wSum = (metWeights as readonly number[]).reduce((a, b) => a + b, 0);
  const rc = rhrCategory(age, sex, rhr);
  const vc = vo2maxCategory(vo2max, age, sex);
  const scale = Number.isNaN(vc) ? rhrWeights[rc] : vo2maxWeights[vc];

  const nWin = clean.length - WINDOW_MIN + 1;
  const otsAll = new Array<number>(nWin);
  for (let w = 0; w < nWin; w++) {
    let sum = 0, valid = 0;
    for (let i = 0; i < WINDOW_MIN; i++) {
      const v = clean[w + i];
      if (Number.isNaN(v)) continue;
      valid++;
      const iw = USE_MET_INTENSITY ? metIntensityWeight(v) : 1;
      sum += v * iw * metWeights[i];
    }
    let o = sum / wSum;
    if (valid < MIN_VALID_IN_WINDOW) o = NaN;
    else o = Math.max(0.9, o * scale);
    otsAll[w] = o;
  }

  const tsAll = times.slice(WINDOW_MIN - 1);
  const thr = readiness < 60 ? HIGH_OTS_THRESHOLD * 0.9 : HIGH_OTS_THRESHOLD;
  const ots: number[] = [], tMs: number[] = [], highLow: number[] = [];
  for (let i = 0; i < otsAll.length; i++) {
    if (!(tsAll[i] > startSec)) continue;
    ots.push(otsAll[i]);
    tMs.push(tsAll[i] * 1000);
    highLow.push(Number.isNaN(otsAll[i]) ? NaN : otsAll[i] > thr ? 1 : 0);
  }
  return { ots, tMs, highLow };
}
