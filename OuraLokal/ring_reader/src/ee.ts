import { EE_IDX_HR, EE_IDX_NO_HR, EE_TRENDS_DEFAULT } from './eeFeatures';

export interface EeInputs {
  demographic: [number, number, number, number, number];
  activityMet: [number, number, number];
  durationMin: number;
  motion: number[][];
  stepMotion: number[][];
  hrBpm: number[];
  temperature: number[];
  trends?: number[];
}

function mean(a: number[]): number { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

function stdUnbiased(a: number[], m: number): number {
  const n = a.length;
  if (n < 2) return NaN;
  let s = 0; for (let i = 0; i < n; i++) { const d = a[i] - m; s += d * d; }
  return Math.sqrt(s / (n - 1));
}

function meanAbsDiff(a: number[]): number {
  const n = a.length;
  if (n < 2) return NaN;
  let s = 0; for (let i = 1; i < n; i++) s += Math.abs(a[i] - a[i - 1]);
  return s / (n - 1);
}

function quantileLinear(sorted: number[], q: number): number {
  const n = sorted.length;
  if (n === 0) return NaN;
  if (n === 1) return sorted[0];
  const pos = q * (n - 1);
  const lo = Math.floor(pos), hi = Math.ceil(pos), frac = pos - lo;
  return sorted[lo] + frac * (sorted[hi] - sorted[lo]);
}

function colStats(col: number[]): number[] {
  const m = mean(col);
  const sorted = col.slice().sort((x, y) => x - y);
  return [m, stdUnbiased(col, m), meanAbsDiff(col),
    quantileLinear(sorted, 0.05), quantileLinear(sorted, 0.25), quantileLinear(sorted, 0.5),
    quantileLinear(sorted, 0.75), quantileLinear(sorted, 0.95)];
}

function blockStats(rows: number[][], nCols: number): number[] {
  const out: number[] = [];
  for (let c = 0; c < nCols; c++) {
    const col = new Array<number>(rows.length);
    for (let i = 0; i < rows.length; i++) col[i] = rows[i][c];
    out.push(...colStats(col));
  }
  return out;
}

const maxHrTanaka = (age: number): number => 208 - 0.7 * age;

function schofield(age: number, weight: number, gender: 0 | 1): number {
  const br = [1.5, 6.5, 14, 24, 45, 500];
  const mult = [[58.317, 20.315, 13.384, 14.818, 8.126, 9.082], [59.512, 22.706, 17.686, 15.057, 11.472, 11.711]];
  const bias = [[-31.1, 485.9, 692.6, 486.6, 845.6, 658.5], [-30.4, 504.3, 658.2, 692.2, 873.1, 587.7]];
  let up = 0; while (up < br.length && !(br[up] > age)) up++;
  if (age < 1.5) up = 0;
  const lo = age < 1.5 ? 0 : up - 1;
  const lb = mult[gender][lo] * weight + bias[gender][lo];
  if (up === lo) return lb;
  const ub = mult[gender][up] * weight + bias[gender][up];
  return lb + (ub - lb) * ((age - br[lo]) / (br[up] - br[lo]));
}

export function bmrPerMinute(sex: number, age: number, weight: number): number {
  const ohM = (sex + 1) / 2, ohW = (sex - 1) / -2;
  const bmrDay = schofield(age, weight, 1) * ohM + schofield(age, weight, 0) * ohW;
  return bmrDay / 24 / 60;
}

export function hasEnoughMotion(motionRows: number, stepRows: number, durationMin: number): boolean {
  return motionRows / durationMin > 1.5 && stepRows / durationMin > 5;
}
export function hasEnoughHr(hrRows: number, durationMin: number): boolean {
  return hrRows / durationMin > 5;
}

export function flattenFeatures(inp: EeInputs, withHr: boolean): number[] {
  const [sex, heightM, age, weight, ring] = inp.demographic;
  const ohM = (sex + 1) / 2, ohW = (sex - 1) / -2;
  const feat: number[] = [ohM, ohW, heightM, age, weight, ring, bmrPerMinute(sex, age, weight),
    inp.durationMin, inp.activityMet[0], inp.activityMet[1], inp.activityMet[2]];

  if (withHr) {
    const maxHr = maxHrTanaka(age);
    const bottom = [0.5, 0.6, 0.7, 0.8, 0.9], top = [0.6, 0.7, 0.8, 0.9, 1000];
    const zones = [0, 0, 0, 0, 0];
    for (const bpm of inp.hrBpm) {
      const r = bpm / maxHr;
      for (let z = 0; z < 5; z++) if (r >= bottom[z] && r < top[z]) zones[z]++;
    }
    feat.push(maxHr);
    for (let z = 0; z < 5; z++) feat.push(zones[z] / inp.hrBpm.length);
  }

  const trends = inp.trends && inp.trends.length === 15 ? inp.trends : EE_TRENDS_DEFAULT;
  for (let i = 0; i < 15; i++) feat.push(Number.isNaN(trends[i]) ? EE_TRENDS_DEFAULT[i] : trends[i]);

  feat.push(...blockStats(inp.motion, 8));
  feat.push(...blockStats(inp.stepMotion, 11));
  if (withHr) feat.push(...colStats(inp.hrBpm));
  return feat;
}

export function extractFeatures(source: number[], withHr: boolean): number[] {
  const idx = withHr ? EE_IDX_HR : EE_IDX_NO_HR;
  return idx.map((i) => source[i]);
}

export function eeNetInput(inp: EeInputs, withHr: boolean): Float32Array {
  return new Float32Array(extractFeatures(flattenFeatures(inp, withHr), withHr));
}

export interface EeResult {
  kcal: number;
  met: number;
  mode: number;
}

export function eePostProcess(netOut: number, durationMin: number, sex: number, age: number, weight: number): EeResult {
  const bmrPm = bmrPerMinute(sex, age, weight);
  return { kcal: netOut * durationMin, met: netOut / bmrPm + 1.5, mode: 0 };
}

export function eeClosedForm(inp: EeInputs, intensity: number): EeResult {
  const [sex, , age, weight] = inp.demographic;
  const bmrPm = bmrPerMinute(sex, age, weight);
  const met = intensity === 0 ? inp.activityMet[0] : intensity === 2 ? inp.activityMet[2] : inp.activityMet[1];
  return { kcal: Math.max(0, inp.durationMin * (met - 1.5) * bmrPm), met, mode: 3 };
}
