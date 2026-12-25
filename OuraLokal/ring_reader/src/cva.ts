import {
  CVA_MALE, CVA_FEMALE, CVA_GENDER_HEAD, PWV_MAP_RESOLUTION,
  type CvaHead, type CvaSexWeights,
} from './cvaWeights.ts';

export const SAMPLING_RATE = 50;
export const SEGMENT_LEN = 1500;
export const PULSE_LEN = SEGMENT_LEN - 1;
export const BASE_BLOCK = 1024;
const JUMP_LIMIT = 2000;
const TREND1_LEN = 100, TREND2_LEN = 150, SMOOTH_MEDIAN_LEN = 3, SMOOTH_LEN = 3;
const PEAK_SEARCH_WIDTH = 60;
const VOCAB_SIZE = 128;
const STD_LIMIT = 20.36, MEAN_LOWER = 52.35, MEAN_UPPER = 79.81;

const CVA_LOWER = 14, CVA_UPPER = 100;
const PWV_LOWER = 4, PWV_UPPER = 20;
const SBP_LOWER = 50, SBP_UPPER = 200;
const DBP_LOWER = 40, DBP_UPPER = 110;
const CALIBRATION_FACTOR = 0.55;

const AGE_LOWER = 14, AGE_UPPER = 100;
const WEIGHT_LOWER = 30, WEIGHT_UPPER = 160;
const HEIGHT_LOWER = 1.3, HEIGHT_UPPER = 2.4;

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

function roundHalfEven(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff < 0.5) return f;
  if (diff > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

function reflectPad(x: Float64Array, p: number): Float64Array {
  const n = x.length;
  const out = new Float64Array(n + 2 * p);
  for (let i = 0; i < p; i++) out[i] = x[p - i];
  for (let i = 0; i < n; i++) out[p + i] = x[i];
  for (let i = 0; i < p; i++) out[p + n + i] = x[n - 2 - i];
  return out;
}

function movingAverage(data: Float64Array, type: 'mean' | 'median', win: number): Float64Array {
  const p = Math.floor(win / 2);
  const padded = reflectPad(data, p);
  const n = padded.length - win + 1;
  const out = new Float64Array(n);
  if (type === 'mean') {
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < win; j++) s += padded[i + j];
      out[i] = s / win;
    }
  } else {
    const w = new Float64Array(win);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < win; j++) w[j] = padded[i + j];
      w.sort((a, b) => a - b);

      out[i] = w[(win - 1) >> 1];
    }
  }
  return out;
}

function findPeaks(dataIn: Float64Array): number[] {
  const n = dataIn.length;

  const data0 = new Float64Array(n);
  const last = dataIn[n - 1];
  for (let i = 0; i < n; i++) data0[i] = dataIn[i] - (n > 1 ? (last * i) / (n - 1) : 0);

  const isLocalMax = new Uint8Array(n);
  for (let i = 1; i < n - 1; i++) {
    if (data0[i - 1] < data0[i] && data0[i + 1] < data0[i]) isLocalMax[i] = 1;
  }

  const K = PEAK_SEARCH_WIDTH, P = K >> 1;
  const outLen = n + 2 * P - K + 1;
  const seen = new Uint8Array(n);
  for (let o = 0; o < outLen; o++) {
    const lo = o - P, hi = lo + K;
    let best = -1; let bestV = -Infinity;
    for (let j = lo; j < hi; j++) {
      if (j < 0 || j >= n) continue;
      if (data0[j] > bestV) { bestV = data0[j]; best = j; }
    }
    if (best >= 0) seen[best] = 1;
  }
  const peaks: number[] = [];
  for (let i = 0; i < n; i++) if (seen[i] && isLocalMax[i]) peaks.push(i);
  return peaks;
}

function l2(x: Float64Array): number {
  let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s);
}

export interface PreResult {
  pulse: Float64Array;
  meanDc: number; maxMin: number; accepted: number; snr: number; hr: number;
}

export function preprocess(seg: ArrayLike<number>): PreResult {
  const L = seg.length;
  let meanDc = 0; for (let i = 0; i < L; i++) meanDc += seg[i]; meanDc /= L;

  const diff = new Float64Array(L - 1);
  for (let i = 0; i < L - 1; i++) {
    const dv = seg[i + 1] - seg[i];
    diff[i] = Math.abs(dv) > JUMP_LIMIT ? 0 : dv;
  }
  const x = new Float64Array(L - 1);
  let acc = 0; for (let i = 0; i < L - 1; i++) { acc += diff[i]; x[i] = acc; }

  const trend1 = movingAverage(x, 'mean', TREND1_LEN);
  const trend2 = movingAverage(trend1, 'mean', TREND2_LEN);
  const detr = new Float64Array(L - 1);
  for (let i = 0; i < L - 1; i++) detr[i] = x[i] - trend2[i + 1];

  const filt = movingAverage(movingAverage(detr, 'median', SMOOTH_MEDIAN_LEN), 'mean', SMOOTH_LEN);

  const noise = new Float64Array(L - 1);
  for (let i = 0; i < L - 1; i++) noise[i] = detr[i] - filt[i];
  const snr = 20 * Math.log10(l2(filt) / l2(noise));

  const negFilt = new Float64Array(L - 1);
  for (let i = 0; i < L - 1; i++) negFilt[i] = -filt[i];
  let foots = findPeaks(negFilt);
  foots = foots.slice(1, foots.length - 1);
  const gaps: number[] = [];
  for (let i = 1; i < foots.length; i++) gaps.push((foots[i] - foots[i - 1]) / SAMPLING_RATE);
  gaps.sort((a, b) => a - b);
  const medGap = gaps.length === 0 ? NaN
    : gaps.length % 2 ? gaps[(gaps.length - 1) >> 1]
    : (gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2;
  const hr = 60 / medGap;

  let mx = -Infinity, mn = Infinity;
  for (let i = 0; i < L - 1; i++) { if (filt[i] > mx) mx = filt[i]; if (filt[i] < mn) mn = filt[i]; }
  const maxMin = mx - mn;
  const pulse = new Float64Array(L - 1);
  const nt = new Float64Array(L - 1);
  for (let i = 0; i < L - 1; i++) {
    const norm01 = (filt[i] - mn) / (maxMin + 1e-8);
    nt[i] = roundHalfEven(norm01 * (VOCAB_SIZE - 1));
    pulse[i] = nt[i] / VOCAB_SIZE;
  }

  let meanN = 0; for (let i = 0; i < nt.length; i++) meanN += nt[i]; meanN /= nt.length;
  let varN = 0; for (let i = 0; i < nt.length; i++) { const dd = nt[i] - meanN; varN += dd * dd; }
  const stdN = Math.sqrt(varN / (nt.length - 1));
  const accepted = (meanN < MEAN_LOWER || meanN > MEAN_UPPER || stdN < STD_LIMIT) ? 0 : 1;
  return { pulse, meanDc, maxMin, accepted, snr, hr };
}

function linHead(x: ArrayLike<number>, h: CvaHead): number {
  let s = h.b[0];
  const w = h.w;
  for (let i = 0; i < w.length; i++) s += x[i] * w[i];
  return s;
}

export interface Demographics {
  sex: 'male' | 'female';
  ageYears: number;
  heightM: number;
  weightKg: number;
}

export interface CvaPrediction {
  cva: number;
  cvaUncalibrated: number;
  pwv: number;
  sbp: number; dbp: number;
  genderMatch: number;
}

export function predict(emb: ArrayLike<number>, demo: Demographics): CvaPrediction {
  const W: CvaSexWeights = demo.sex === 'male' ? CVA_MALE : CVA_FEMALE;
  const ageN = clamp(demo.ageYears, AGE_LOWER, AGE_UPPER);
  const weightN = clamp(demo.weightKg, WEIGHT_LOWER, WEIGHT_UPPER);
  const heightN = clamp(demo.heightM, HEIGHT_LOWER, HEIGHT_UPPER);
  const bmi = weightN / (heightN * heightN);

  const agePred = linHead(emb, W.age);
  const bmiPred = linHead(emb, W.bmi);
  const weightPred = linHead(emb, W.weight);
  const sbpHh = linHead(emb, W.sbpHh);
  const dbpHh = linHead(emb, W.dbpHh);

  const E = emb.length;
  const pwvIn = new Float64Array(E + 3);
  const sbpIn = new Float64Array(E + 3);
  const dbpIn = new Float64Array(E + 4);
  for (let i = 0; i < E; i++) { pwvIn[i] = emb[i]; sbpIn[i] = emb[i]; dbpIn[i] = emb[i]; }
  pwvIn[E] = bmi - bmiPred; pwvIn[E + 1] = (ageN * agePred) / 100; pwvIn[E + 2] = (weightN * weightPred) / 100;
  sbpIn[E] = sbpHh - dbpHh; sbpIn[E + 1] = bmiPred; sbpIn[E + 2] = (weightN * weightPred) / 100;
  dbpIn[E] = sbpHh - dbpHh; dbpIn[E + 1] = (bmi * bmiPred) / 100; dbpIn[E + 2] = bmi - bmiPred; dbpIn[E + 3] = (weightN * weightPred) / 100;

  let pwv = linHead(pwvIn, W.pwv);
  let sbp = linHead(sbpIn, W.sbp);
  let dbp = linHead(dbpIn, W.dbp);

  let idx = roundHalfEven((pwv - W.pwvBase) / PWV_MAP_RESOLUTION);
  idx = clamp(idx, 0, W.pwvTableSize - 1);
  const cvaUncal = W.lut[idx];

  const va = cvaUncal - ageN;
  const dir = va < 0 ? -1 : va > 0 ? 1 : 0;
  let cva = cvaUncal - Math.abs(va) * CALIBRATION_FACTOR * dir;

  const gLogit = linHead(emb, CVA_GENDER_HEAD);
  const predGender = 1 / (1 + Math.exp(-gLogit)) > 0.5 ? 1 : 0;

  const genderRemap = demo.sex === 'male' ? 0 : 1;
  const genderMatch = predGender === genderRemap ? 1 : 0;

  cva = clamp(cva, CVA_LOWER, CVA_UPPER);
  pwv = clamp(pwv, PWV_LOWER, PWV_UPPER);
  sbp = clamp(sbp, SBP_LOWER, SBP_UPPER);
  dbp = clamp(dbp, DBP_LOWER, DBP_UPPER);
  return { cva, cvaUncalibrated: cvaUncal, pwv, sbp, dbp, genderMatch };
}

export function qualityCode(accepted: number, genderMatch: number): 1 | 2 | 3 {
  const dailyQuality = accepted * genderMatch;
  if (dailyQuality <= 0) return 3;
  if (dailyQuality < 1) return 2;
  return 1;
}
