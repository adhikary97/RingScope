import {
  HAL_TREES, HAL_ROOT_NODES, HAL_ROOT_BIASES, HAL_TREE_INDICES, HAL_LEAF_NODES,
  HAL_NODES, HAL_BIASES, HAL_LOGREG_W, HAL_LOGREG_B, HAL_THRESHOLDS,
  HAL_MALE_AGES, HAL_FEMALE_AGES, HAL_MALE_THRESHOLDS, HAL_FEMALE_THRESHOLDS,
} from './haliteWeights.ts';

export const SAMPLING_RATE = 50;
export const PPG_LEN = 1500;
export const EMB_DIM = 256;
export const N_FEATURES = 13;
const JUMP_LIMIT = 5000;
const NAN_PLACEHOLDER = -999;

const SEX_MALE = 1, SEX_FEMALE = 0;
const AGE_LOWER = 5, AGE_UPPER = 140;
const HEIGHT_LOWER = 0.5, HEIGHT_UPPER = 3;
const WEIGHT_LOWER = 10, WEIGHT_UPPER = 250;

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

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

export function bandpass(seg: ArrayLike<number>): Float64Array {
  const L = seg.length;

  const diff = new Float64Array(L);
  diff[0] = 0;
  for (let i = 1; i < L; i++) {
    const dv = seg[i] - seg[i - 1];
    diff[i] = Math.abs(dv) > JUMP_LIMIT ? 0 : dv;
  }

  const xs = new Float64Array(L);
  let acc = 0;
  for (let i = 0; i < L; i++) { acc += diff[i]; xs[i] = acc; }

  const trend = movingAverage(xs, 'mean', 100);
  const trend0 = movingAverage(trend, 'mean', 150);
  const detr = new Float64Array(L);
  for (let i = 0; i < L; i++) detr[i] = xs[i] - trend0[i + 1];

  return movingAverage(movingAverage(detr, 'median', 3), 'mean', 3);
}

export function embeddingToScore(emb: ArrayLike<number>): number {
  let s = HAL_LOGREG_B;
  for (let i = 0; i < HAL_LOGREG_W.length; i++) s += emb[i] * HAL_LOGREG_W[i];
  return sigmoid(s);
}

export function gbdtRaw(x: ArrayLike<number>): number {
  const prev = new Int32Array(HAL_TREES);

  for (let t = 0; t < HAL_TREES; t++) {
    prev[t] = (x[HAL_ROOT_NODES[t]] <= HAL_ROOT_BIASES[t] ? 1 : 0) + HAL_TREE_INDICES[t];
  }

  for (let l = 0; l < 5; l++) {
    const nodesL = HAL_NODES[l];
    const biasesL = HAL_BIASES[l];
    for (let t = 0; t < HAL_TREES; t++) {
      const p = prev[t];
      const feat = nodesL[p];
      prev[t] = p * 2 + (x[feat] <= biasesL[p] ? 1 : 0);
    }
  }

  let s = 0;
  for (let t = 0; t < HAL_TREES; t++) s += HAL_LEAF_NODES[prev[t]];
  return sigmoid(s);
}

function interpolateThresholds(age: number, sex: number): [number, number] {
  const male = sex === 1;
  const ages = male ? HAL_MALE_AGES : HAL_FEMALE_AGES;
  const thr = male ? HAL_MALE_THRESHOLDS : HAL_FEMALE_THRESHOLDS;

  let a1 = 0;
  while (a1 < ages.length && ages[a1] <= age) a1++;
  const a0 = a1 - 1;
  const row = (k: number): [number, number] => [thr[k * 2], thr[k * 2 + 1]];
  if (a1 === 0) return row(0);
  if (a1 >= ages.length) return row(ages.length - 1);

  const [l1, l2] = row(a0);
  const [u1, u2] = row(a1);
  const span = ages[a1] - ages[a0];
  const wU = age - ages[a0], wL = ages[a1] - age;
  return [(l1 * wL + u1 * wU) / span, (l2 * wL + u2 * wU) / span];
}

export function calibrateScore(raw: number, age: number, sex: number): number {
  const [t1, t2] = interpolateThresholds(age, sex);
  const [f1, f2] = HAL_THRESHOLDS;
  if (raw <= t1) return (f1 * raw) / t1;
  if (raw <= t2) return f1 + (f2 - f1) * ((raw - t1) / (t2 - t1));
  return f2 + (1 - f2) * ((raw - t2) / (1 - t2));
}

export function riskLevel(calibrated: number): 0 | 0.5 | 1 {
  const [t1, t2] = HAL_THRESHOLDS;
  if (calibrated < t1) return 0;
  if (calibrated < t2) return 0.5;
  return 1;
}

export interface Demographics {
  sex: 'male' | 'female';
  ageYears: number;
  heightM: number;
  weightKg: number;
}

export function buildFeatures(demo: Demographics, ppgScore: number): number[] {
  const sex = demo.sex === 'male' ? SEX_MALE : SEX_FEMALE;
  const age = clamp(demo.ageYears, AGE_LOWER, AGE_UPPER);
  const height = clamp(demo.heightM, HEIGHT_LOWER, HEIGHT_UPPER);
  const weight = clamp(demo.weightKg, WEIGHT_LOWER, WEIGHT_UPPER);
  const bmi = weight / (height * height);
  return [
    sex, age, height, bmi, NAN_PLACEHOLDER, NAN_PLACEHOLDER, NAN_PLACEHOLDER, NAN_PLACEHOLDER,
    NAN_PLACEHOLDER, NAN_PLACEHOLDER, NAN_PLACEHOLDER, NAN_PLACEHOLDER,
    ppgScore,
  ];
}

export interface HaliteResult {
  ppgScore: number;
  rawScore: number;
  calibrated: number;
  riskLevel: 0 | 0.5 | 1;
}

export function scoreFromEmbedding(emb: ArrayLike<number>, demo: Demographics): HaliteResult {
  const ppgScore = embeddingToScore(emb);
  const feats = buildFeatures(demo, ppgScore);
  const rawScore = gbdtRaw(feats);
  const sex = demo.sex === 'male' ? SEX_MALE : SEX_FEMALE;
  const calibrated = calibrateScore(rawScore, clamp(demo.ageYears, AGE_LOWER, AGE_UPPER), sex);
  return { ppgScore, rawScore, calibrated, riskLevel: riskLevel(calibrated) };
}
