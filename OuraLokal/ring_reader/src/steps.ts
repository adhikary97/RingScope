import { STEPS_WEIGHTS, type EligLayer } from './stepsWeights.ts';

interface DecSetting {
  bits: number; low: number; high: number; encodeZero: boolean;
  transform: string | null; inverseTransform: string | null;
}
const DEC: Record<string, DecSetting> = {
  sum_accel_mg_std:                   { bits: 10, low: 0, high: 8000,        encodeZero: false, transform: 'log_transform', inverseTransform: 'log_itransform' },
  y_accel_std_ratio:                  { bits: 8,  low: 0, high: 0.85,        encodeZero: false, transform: null, inverseTransform: null },
  z_accel_std_ratio:                  { bits: 8,  low: 0, high: 0.85,        encodeZero: false, transform: null, inverseTransform: null },
  total_amplitude_mg:                 { bits: 9,  low: 0, high: 8000,        encodeZero: false, transform: 'log_transform', inverseTransform: 'log_itransform' },
  stride_frequency:                   { bits: 9,  low: 0.68, high: 3.4,      encodeZero: true,  transform: null, inverseTransform: null },
  stride_amplitude_frac:              { bits: 9,  low: 0, high: 1.0,         encodeZero: false, transform: 'sqrt', inverseTransform: 'square' },
  first_non_locomotor_frequency:      { bits: 7,  low: 0, high: 24.8046875,  encodeZero: false, transform: null, inverseTransform: null },
  first_non_locomotor_amplitude_frac: { bits: 8,  low: 0, high: 0.65,        encodeZero: false, transform: 'sqrt', inverseTransform: 'square' },
  gait_amplitude_frac:                { bits: 8,  low: 0, high: 0.75,        encodeZero: false, transform: 'sqrt', inverseTransform: 'square' },
  frequency_bin_high_frac:            { bits: 8,  low: 0, high: 1.0,         encodeZero: false, transform: null, inverseTransform: null },
  frequency_bin_mid_frac:             { bits: 8,  low: 0, high: 1.0,         encodeZero: false, transform: null, inverseTransform: null },
};

const FFT_KEYS = ['total_amplitude_mg', 'stride_frequency', 'stride_amplitude_frac',
  'first_non_locomotor_frequency', 'first_non_locomotor_amplitude_frac',
  'gait_amplitude_frac', 'frequency_bin_high_frac', 'frequency_bin_mid_frac'] as const;

const COL_KEYS: string[] = ['sum_accel_mg_std', 'y_accel_std_ratio', 'z_accel_std_ratio',
  ...FFT_KEYS, ...FFT_KEYS, ...FFT_KEYS];

function tf(name: string, x: number): number {
  switch (name) {
    case 'log_transform':  return Math.log10(x + 1);
    case 'log_itransform': return Math.pow(10, x) - 1;
    case 'sqrt':           return Math.sqrt(x);
    case 'square':         return x * x;
    default:               return x;
  }
}
function decodeColumn(code: number, s: DecSetting): number {
  const zeroMask = code > 0 ? 1 : 0;
  let avail = Math.pow(2, s.bits);
  let c = code;
  if (s.encodeZero) { avail -= 1; c = Math.max(code - 1, 0); }
  let lo = s.low, hi = s.high;
  if (s.transform) { lo = tf(s.transform, s.low); hi = tf(s.transform, s.high); }
  let val = (c / avail) * (hi - lo) + lo;
  if (s.inverseTransform) val = tf(s.inverseTransform, val);
  if (s.encodeZero) val *= zeroMask;
  return val;
}

const bit = (x: number, k: number): number => (x >> k) & 1;
export function extractStepCodes(e: ArrayLike<number>, f: ArrayLike<number>): number[] {
  const c = new Array<number>(27);

  c[0] = (f[10] << 2) | (f[13] & 3);
  c[1] = f[11];
  c[2] = f[12];

  c[3] = (e[0] << 1) | (e[3] >> 7);
  c[4] = (e[1] << 1) | bit(f[13], 7);
  c[5] = (e[2] << 1) | bit(f[13], 6);
  c[6] = e[3] & 0x7f;
  c[7] = e[4];
  c[8] = e[5];
  c[9] = e[6];
  c[10] = e[7];

  c[11] = (e[8] << 1) | (e[11] >> 7);
  c[12] = (e[9] << 1) | bit(f[13], 5);
  c[13] = (e[10] << 1) | bit(f[13], 4);
  c[14] = e[11] & 0x7f;
  c[15] = e[12];
  c[16] = e[13];
  c[17] = f[0];
  c[18] = f[1];

  c[19] = (f[2] << 1) | (f[5] >> 7);
  c[20] = (f[3] << 1) | bit(f[13], 3);
  c[21] = (f[4] << 1) | bit(f[13], 2);
  c[22] = f[5] & 0x7f;
  c[23] = f[6];
  c[24] = f[7];
  c[25] = f[8];
  c[26] = f[9];
  return c;
}

const OUT_COLS = 11;
function decodeWindowRows(codes: number[]): number[][] {
  const dec = new Array<number>(27);
  for (let j = 0; j < 27; j++) dec[j] = decodeColumn(codes[j], DEC[COL_KEYS[j]]);
  const rows: number[][] = [];
  for (let s = 0; s < 3; s++) {
    const row = new Array<number>(OUT_COLS);
    row[0] = dec[0]; row[1] = dec[1]; row[2] = dec[2];
    const base = 3 + s * 8;
    for (let k = 0; k < 8; k++) row[3 + k] = dec[base + k];
    rows.push(row);
  }
  return rows;
}

function rowTimestamps(windowTs: number[]): number[] {
  const n = windowTs.length;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let diff: number;
    if (n > 1) {
      diff = i === 0 ? windowTs[1] - windowTs[0] : windowTs[i] - windowTs[i - 1];
      if (diff > 34500 || diff < 25500) diff = 30000;
    } else diff = 30000;
    const delta = Math.floor(diff / 3);
    out.push(windowTs[i] - 2 * delta, windowTs[i] - delta, windowTs[i]);
  }
  return out;
}

const PERM = [6, 7, 9, 10, 8, 5, 4, 0, 3, 1, 2];
export interface MotionSample { tEventMs: number; cols: number[] }

function mergeFeatures(
  stepRows: number[][], rowTs: number[], motion: MotionSample[],
): number[][] {
  const { shift_stepmotion, shift_motion, max_delta_ms } = STEPS_WEIGHTS.merge;
  const M = stepRows.length;
  const merged: number[][] = [];
  let cur = 0;
  for (let i = 0; i < M; i++) {
    const row = new Array<number>(19).fill(NaN);
    for (let k = 0; k < 11; k++) row[k] = stepRows[i][PERM[k]];

    const tl = rowTs[i] + shift_stepmotion;
    let best = -1, bestD = Infinity;
    for (let j = cur; j < motion.length; j++) {
      const d = Math.abs(tl - (motion[j].tEventMs + shift_motion));
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best >= 0 && bestD <= max_delta_ms) {
      for (let k = 0; k < 8; k++) row[11 + k] = motion[best].cols[k];
      cur = best;
    }
    merged.push(row);
  }
  return merged;
}

function eligibility(merged19: number[]): number {
  let x = merged19.slice();
  const defs = STEPS_WEIGHTS.defaults;
  for (let i = 0; i < x.length; i++) if (Number.isNaN(x[i])) x[i] = defs[i];
  for (const L of STEPS_WEIGHTS.layers as EligLayer[]) {
    if (L.t === 'bn') {
      const o = new Array<number>(x.length);
      for (let i = 0; i < x.length; i++) o[i] = (x[i] - L.m[i]) / Math.sqrt(L.v[i] + L.eps) * L.w[i] + L.b[i];
      x = o;
    } else if (L.t === 'linear') {
      const o = new Array<number>(L.W.length);
      for (let r = 0; r < L.W.length; r++) {
        let acc = L.b[r]; const wr = L.W[r];
        for (let c = 0; c < wr.length; c++) acc += wr[c] * x[c];
        o[r] = acc;
      }
      x = o;
    } else if (L.t === 'leaky') {
      for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] *= L.slope;
    } else if (L.t === 'sigmoid') {
      for (let i = 0; i < x.length; i++) x[i] = 1 / (1 + Math.exp(-x[i]));
    }
  }
  return x[0];
}

function stepsForRow(merged19: number[], elig: number): number {
  const sc = STEPS_WEIGHTS.sc;
  let sf = merged19[sc.stride_frequency_index];
  const strideFrac = merged19[sc.stride_amplitude_frac_index];
  const gaitFrac = merged19[sc.gait_amplitude_frac_index];
  const sgFrac = strideFrac + gaitFrac;
  const sgMg = merged19[sc.total_amplitude_mg_index] * sgFrac;
  const strideSafe = Math.max(strideFrac, 1e-6);
  const gsr = gaitFrac / strideSafe;
  const fHigh = sc.max_stride_frequency_to_correct, rHigh = sc.max_gait_stride_ratio_to_correct;
  const fLow = sc.max_start_stride_frequency_to_correct, rLow = sc.max_start_gait_stride_ratio_to_correct;
  const denom = Math.max(fHigh - fLow, 1e-9);
  const slope = (rHigh - rLow) / denom;
  const rLine = rLow + slope * (sf - fLow);
  const case1 = sf <= fLow && gsr <= rLow;
  const case3 = sf > fLow && sf <= fHigh && gsr <= rLine;
  const ampOk = sgFrac > sc.min_stride_gait_amplitude_frac_to_correct && sgMg > sc.min_stride_gait_amplitude_mg_to_correct;
  const probaOk = elig >= sc.min_step_eligibility_probability_to_correct;
  if ((case1 || case3) && ampOk && probaOk) sf *= 2;
  if (sgFrac < sc.min_stride_gait_amplitude_frac || sgMg < sc.min_stride_gait_amplitude_mg) sf = 0;
  let steps = sf * sc.seconds_per_batch;
  if (steps < sc.min_steps) steps = 0;
  return steps;
}

function multiplier(elig: number): number {
  const { beta, tau, x0, x1 } = STEPS_WEIGHTS.mult;
  const sig = (z: number) => 1 / (1 + Math.exp(-Math.exp(beta) * (z - tau)));
  const f0 = sig(x0), f1 = sig(x1);
  const m = (sig(elig) - f0) / (f1 - f0);
  return Math.min(1, Math.max(0, m));
}

const ACTIVITY_DAY_START_H = 4;

function dayKey(ms: number): string {
  const d = new Date(ms - ACTIVITY_DAY_START_H * 3600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface StepPair { tEventMs: number; e: ArrayLike<number>; f: ArrayLike<number> }
export interface StepRowResult { tEndMs: number; steps: number }
export interface StepsResult {
  rows: StepRowResult[];
  totalSteps: number;
  daily: Record<string, number>;
}

export function computeSteps(pairs: StepPair[], motion: MotionSample[]): StepsResult {
  if (pairs.length === 0) return { rows: [], totalSteps: 0, daily: {} };
  const windowTs = pairs.map((p) => p.tEventMs);
  const rowTs = rowTimestamps(windowTs);

  const stepRows: number[][] = [];
  for (const p of pairs) {
    const codes = extractStepCodes(p.e, p.f);
    for (const r of decodeWindowRows(codes)) stepRows.push(r);
  }
  const merged = mergeFeatures(stepRows, rowTs, motion);
  const rows: StepRowResult[] = [];
  let total = 0;
  const daily: Record<string, number> = {};
  for (let i = 0; i < merged.length; i++) {
    const elig = eligibility(merged[i]);
    const s = stepsForRow(merged[i], elig) * multiplier(elig);
    rows.push({ tEndMs: rowTs[i], steps: s });
    if (Number.isFinite(s) && s > 0) {
      total += s;
      daily[dayKey(rowTs[i])] = (daily[dayKey(rowTs[i])] ?? 0) + s;
    }
  }
  return { rows, totalSteps: total, daily };
}

export function motionColsFromBody(b: ArrayLike<number>): number[] {
  const i8 = (v: number) => (v << 24) >> 24;
  const orientation = b[0] >> 5;
  const motionSeconds = b[0] & 0x1f;
  const x = i8(b[1]) * 8, y = i8(b[2]) * 8, z = i8(b[3]) * 8;
  const regular = b.length > 4 ? (b[4] >> 7) : 0;
  const lowInt = b.length > 4 ? (b[4] & 0x3f) : 0;
  const highInt = b.length > 5 ? (b[5] & 0x3f) : 0;
  return [orientation, motionSeconds, x, y, z, regular, lowInt, highInt];
}

export interface StepmotionRow { tEndMs: number; f: number[] }
export function buildStepmotionRows(pairs: StepPair[]): StepmotionRow[] {
  if (pairs.length === 0) return [];
  const rowTs = rowTimestamps(pairs.map((p) => p.tEventMs));
  const out: StepmotionRow[] = [];
  let idx = 0;
  for (const p of pairs) {
    const codes = extractStepCodes(p.e, p.f);
    for (const r of decodeWindowRows(codes)) {
      out.push({ tEndMs: rowTs[idx], f: PERM.map((j) => r[j]) });
      idx++;
    }
  }
  return out;
}
