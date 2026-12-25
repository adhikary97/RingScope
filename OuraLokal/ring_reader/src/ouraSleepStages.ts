
export const EPOCH_SEC = 30;

export const CODE = { deep: 0, light: 1, rem: 2, awake: 3 } as const;

export interface Sample { t: number; v: number }
export interface LevelSample { t: number; level: number }

export interface StageInput {
  bedStartMs: number;
  bedEndMs: number;
  motion: Sample[];
  hr: Sample[];
  hrv: Sample[];
  motionLevels?: LevelSample[];
  ageYears?: number;
}

export interface StageResult {
  epochSec: number;
  hypnogram: string;
  stagesH: { deep: number; light: number; rem: number; awake: number };
  timeInBedH: number;
  totalSleepH: number;
  efficiencyPct: number;
  latencyMin: number;
  wakeCount: number;
  wasoMin: number;

  confidence: number;
}

const quantile = (xs: number[], q: number): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return lo === hi ? s[lo] : s[lo] + (i - lo) * (s[hi] - s[lo]);
};

function toEpochs(samples: Sample[], t0: number, n: number, epochMs: number): (number | null)[] {
  const sum = new Float64Array(n);
  const cnt = new Int32Array(n);
  for (const s of samples) {
    const i = Math.floor((s.t - t0) / epochMs);
    if (i >= 0 && i < n) { sum[i] += s.v; cnt[i]++; }
  }
  const out: (number | null)[] = new Array(n);
  for (let i = 0; i < n; i++) out[i] = cnt[i] ? sum[i] / cnt[i] : null;
  return out;
}

function interpolate(xs: (number | null)[]): number[] | null {
  const known = xs.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  if (known.length < 2) return null;
  const out = new Array<number>(xs.length);
  for (let i = 0; i < xs.length; i++) {
    if (xs[i] !== null) { out[i] = xs[i]!; continue; }
    let lo = -1, hi = -1;
    for (const k of known) { if (k < i) lo = k; else { hi = k; break; } }
    if (lo < 0) out[i] = xs[hi]!;
    else if (hi < 0) out[i] = xs[lo]!;
    else out[i] = xs[lo]! + ((i - lo) / (hi - lo)) * (xs[hi]! - xs[lo]!);
  }
  return out;
}

function zscores(xs: number[]): number[] {
  const med = quantile(xs, 0.5);
  const mad = quantile(xs.map((x) => Math.abs(x - med)), 0.5);
  const sigma = Math.max(1.4826 * mad, 1e-9);
  return xs.map((x) => (x - med) / sigma);
}

const movingSum = (xs: number[], i: number, from: number, to: number): number => {
  let s = 0;
  for (let k = i + from; k <= i + to; k++) s += xs[Math.max(0, Math.min(xs.length - 1, k))];
  return s;
};

function enforceMinBouts(stages: number[], minLen: Record<number, number>): void {
  let i = 0;
  while (i < stages.length) {
    let j = i;
    while (j + 1 < stages.length && stages[j + 1] === stages[i]) j++;
    const len = j - i + 1;
    const need = minLen[stages[i]] ?? 1;
    if (len < need && (i > 0 || j < stages.length - 1)) {
      const left = i > 0 ? stages[i - 1] : null;
      const right = j < stages.length - 1 ? stages[j + 1] : null;
      const fill = left ?? right!;
      for (let k = i; k <= j; k++) stages[k] = fill;
      i = 0;
      continue;
    }
    i = j + 1;
  }
}

function motionThresholds(motion: number[], reference: LevelSample[] | undefined,
  epochT: number[]): number[] | null {
  if (reference?.length) {

    const byLevel: number[][] = [[], [], [], []];
    for (let i = 0; i < motion.length; i++) {
      const ref = reference.find((l) => Math.abs(l.t - epochT[i]) < 15_000);
      if (ref && ref.level >= 0 && ref.level <= 3) byLevel[ref.level].push(motion[i]);
    }
    const med = byLevel.map((xs) => (xs.length >= 5 ? quantile(xs, 0.5) : NaN));
    const th: number[] = [];
    for (let i = 0; i < 3; i++) {
      const g = Math.sqrt(med[i] * med[i + 1]);
      if (Number.isFinite(g) && g > 0 && (!th.length || g > th[th.length - 1])) th.push(g);
    }
    if (th.length) return th;
  }
  return null;
}

function toCounts(motion: number[], thresholds: number[], counts: number[]): number[] {
  return motion.map((m) => counts[Math.min(3, thresholds.filter((t) => m > t).length)]);
}

function coleKripke(counts30: number[], websterScale: number): boolean[] {

  const perMin = Math.max(1, Math.round(60 / EPOCH_SEC));
  const nMin = Math.ceil(counts30.length / perMin);
  const cMin = new Array<number>(nMin).fill(0);
  for (let i = 0; i < counts30.length; i++) cMin[Math.floor(i / perMin)] += counts30[i];

  const asleepMin = cMin.map((_, i) => {
    const d = 0.001 * (
      106 * cMin[Math.max(0, i - 4)] + 54 * cMin[Math.max(0, i - 3)] +
      58 * cMin[Math.max(0, i - 2)] + 76 * cMin[Math.max(0, i - 1)] +
      230 * cMin[i] +
      74 * cMin[Math.min(nMin - 1, i + 1)] + 67 * cMin[Math.min(nMin - 1, i + 2)]
    );
    return d < 1.0;
  });

  const orig = [...asleepMin];
  let wakeRun = 0;
  for (let i = 0; i < nMin; i++) {
    if (!orig[i]) { wakeRun++; continue; }
    const base = wakeRun >= 15 ? 4 : wakeRun >= 10 ? 3 : wakeRun >= 4 ? 1 : 0;
    const rescore = Math.round(base * websterScale);
    for (let k = 0; k < rescore && i + k < nMin; k++) asleepMin[i + k] = false;
    wakeRun = 0;
  }

  return counts30.map((_, i) => asleepMin[Math.floor(i / perMin)]);
}

export interface StageTuning {

  deepThreshold: number;
  remThreshold: number;

  wDeepHr: number; wDeepHrv: number; wDeepMot: number; wDeepEarly: number;

  wRemHr: number; wRemHrv: number; wRemMot: number; wRemLate: number;

  minDeepMin: number; minRemMin: number; minLightMin: number; minAwakeMin: number;

  levelCounts: [number, number, number, number];

  websterScale: number;

  motionThresholds?: number[];
}

export function validStageTuning(value: StageTuning | undefined): value is StageTuning {
  if (!value) return false;
  const fields: (keyof StageTuning)[] = [
    'deepThreshold', 'remThreshold', 'wDeepHr', 'wDeepHrv', 'wDeepMot', 'wDeepEarly',
    'wRemHr', 'wRemHrv', 'wRemMot', 'wRemLate', 'minDeepMin', 'minRemMin',
    'minLightMin', 'minAwakeMin', 'websterScale',
  ];
  if (!fields.every((key) => typeof value[key] === 'number' && Number.isFinite(value[key]))) return false;
  if ([value.minDeepMin, value.minRemMin, value.minLightMin, value.minAwakeMin, value.websterScale].some((v) => v < 0)) return false;
  if (!Array.isArray(value.levelCounts) || value.levelCounts.length !== 4 ||
      !Array.from(value.levelCounts).every((v) => Number.isFinite(v) && v >= 0)) return false;
  if (value.motionThresholds !== undefined && (!Array.isArray(value.motionThresholds) ||
      value.motionThresholds.length < 1 || value.motionThresholds.length > 3 ||
      !Array.from(value.motionThresholds).every((v, i, xs) => Number.isFinite(v) && v > 0 && (i === 0 || v > xs[i - 1])))) return false;
  return true;
}

export function estimateStages(inp: StageInput, trace?: (m: string) => void,
  tuning?: StageTuning): StageResult | null {
  const say = trace ?? (() => {});
  if (!validStageTuning(tuning)) { say('Explicit local sleep-estimator tuning is required.'); return null; }
  const epochMs = EPOCH_SEC * 1000;
  const t0 = inp.bedStartMs;
  const n = Math.floor((inp.bedEndMs - t0) / epochMs);
  if (n < 60) { say(`zu kurz: ${n} Epochen`); return null; }

  const motionRaw = toEpochs(inp.motion, t0, n, epochMs);
  const motion = interpolate(motionRaw);
  if (!motion) { say('keine Bewegungsdaten im Bettfenster'); return null; }

  const covMotion = motionRaw.filter((v) => v !== null).length / n;

  const epochT = Array.from({ length: n }, (_, i) => t0 + (i + 0.5) * epochMs);
  const TC = tuning;
  const thresholds = tuning.motionThresholds ?? motionThresholds(motion, inp.motionLevels, epochT);
  if (!thresholds) { say('Motion-level reference data or explicit thresholds are required.'); return null; }
  const asleep = coleKripke(toCounts(motion, thresholds, TC.levelCounts), TC.websterScale);

  const needRun = Math.round((10 * 60) / EPOCH_SEC);
  let onset = -1;
  for (let i = 0; i + needRun <= n; i++) {
    let ok = true;
    for (let k = 0; k < needRun; k++) if (!asleep[i + k]) { ok = false; break; }
    if (ok) { onset = i; break; }
  }
  if (onset < 0) {
    say(`kein Einschlafen erkannt — Schlafepochen ${asleep.filter(Boolean).length}/${n}, Schwellen ${thresholds.map((x) => x.toFixed(3)).join('/')}`);
    return null;
  }

  let offset = n - 1;
  while (offset > onset && !asleep[offset]) offset--;

  const stages = new Array<number>(n).fill(CODE.awake);

  const hrRaw = toEpochs(inp.hr, t0, n, epochMs);
  const hrvRaw = toEpochs(inp.hrv, t0, n, epochMs);
  const covHr = hrRaw.filter((v) => v !== null).length / n;
  const covHrv = hrvRaw.filter((v) => v !== null).length / n;
  const hr = interpolate(hrRaw);
  const hrv = interpolate(hrvRaw);

  const sleepIdx: number[] = [];
  for (let i = onset; i <= offset; i++) if (asleep[i]) sleepIdx.push(i);

  if (!sleepIdx.length) { say('keine Schlafepochen'); return null; }

  if (hr || hrv) {
    const zHr = hr ? zscores(sleepIdx.map((i) => hr[i])) : null;
    const zHrv = hrv ? zscores(sleepIdx.map((i) => hrv[i])) : null;
    const zMot = zscores(sleepIdx.map((i) => movingSum(motion, i, -2, 2) / 5));

    const span = Math.max(1, sleepIdx[sleepIdx.length - 1] - sleepIdx[0]);
    const remLatency = Math.round((60 * 60) / EPOCH_SEC);

    const deepAff: number[] = [];
    const remAff: number[] = [];
    for (let k = 0; k < sleepIdx.length; k++) {
      const i = sleepIdx[k];
      const frac = (i - sleepIdx[0]) / span;
      const h = zHr ? zHr[k] : 0;
      const v = zHrv ? zHrv[k] : 0;
      const m = zMot[k];

      const T0 = tuning;

      deepAff.push(T0.wDeepHr * h + T0.wDeepHrv * v + T0.wDeepMot * m + T0.wDeepEarly * (1 - frac));

      const gate = i - sleepIdx[0] < remLatency ? -99 : 0;
      remAff.push(T0.wRemHr * h + T0.wRemHrv * v + T0.wRemMot * m + T0.wRemLate * frac + gate);
    }

    const smooth = (xs: number[], half: number): number[] =>
      xs.map((_, i) => {
        let s = 0, c = 0;
        for (let k = Math.max(0, i - half); k <= Math.min(xs.length - 1, i + half); k++) { s += xs[k]; c++; }
        return s / c;
      });
    const halfWin = Math.round((2 * 60) / EPOCH_SEC);
    const deepS = smooth(deepAff, halfWin);
    const remS = smooth(remAff, halfWin);
    deepAff.splice(0, deepAff.length, ...deepS);
    remAff.splice(0, remAff.length, ...remS);

    const T = tuning;
    const isDeep = new Set<number>();
    const isRem = new Set<number>();
    for (let k = 0; k < sleepIdx.length; k++) {
      const dOver = deepAff[k] - T.deepThreshold;
      const rOver = remAff[k] - T.remThreshold;
      if (dOver <= 0 && rOver <= 0) continue;
      if (dOver > rOver) isDeep.add(k); else isRem.add(k);
    }

    for (let k = 0; k < sleepIdx.length; k++) {
      stages[sleepIdx[k]] = isDeep.has(k) ? CODE.deep : isRem.has(k) ? CODE.rem : CODE.light;
    }
  } else {
    for (const i of sleepIdx) stages[i] = CODE.light;
  }

  const TT = tuning;
  const perMin = 60 / EPOCH_SEC;
  enforceMinBouts(stages, {
    [CODE.deep]: Math.round(TT.minDeepMin * perMin), [CODE.rem]: Math.round(TT.minRemMin * perMin),
    [CODE.light]: Math.round(TT.minLightMin * perMin), [CODE.awake]: Math.max(1, Math.round(TT.minAwakeMin * perMin)),
  });

  const cnt = { deep: 0, light: 0, rem: 0, awake: 0 };
  for (const s of stages) {
    if (s === CODE.deep) cnt.deep++;
    else if (s === CODE.light) cnt.light++;
    else if (s === CODE.rem) cnt.rem++;
    else cnt.awake++;
  }
  const h = (epochs: number) => Math.round((epochs * EPOCH_SEC / 3600) * 100) / 100;
  const sleepEpochs = cnt.deep + cnt.light + cnt.rem;
  const timeInBedH = h(n);

  let wakeCount = 0, waso = 0;
  for (let i = onset; i <= offset; i++) {
    if (stages[i] !== CODE.awake) continue;
    waso++;
    if (stages[i - 1] !== CODE.awake) wakeCount++;
  }

  return {
    epochSec: EPOCH_SEC,

    hypnogram: stages.map((s) => s + 1).join(''),
    stagesH: { deep: h(cnt.deep), light: h(cnt.light), rem: h(cnt.rem), awake: h(cnt.awake) },
    timeInBedH,
    totalSleepH: h(sleepEpochs),
    efficiencyPct: Math.round((sleepEpochs / n) * 1000) / 10,
    latencyMin: Math.round((onset * EPOCH_SEC) / 60),
    wakeCount,
    wasoMin: Math.round((waso * EPOCH_SEC) / 60),
    confidence: Math.round(Math.min(1, 0.45 * covMotion + 0.35 * covHr + 0.20 * covHrv) * 100) / 100,
  };
}

export function hypnogramBlocks(hypnogram: string, epochSec = EPOCH_SEC):
  { stage: number; startMin: number; durMin: number }[] {
  const out: { stage: number; startMin: number; durMin: number }[] = [];
  let i = 0;
  while (i < hypnogram.length) {
    let j = i;
    while (j + 1 < hypnogram.length && hypnogram[j + 1] === hypnogram[i]) j++;
    out.push({
      stage: Number(hypnogram[i]),
      startMin: (i * epochSec) / 60,
      durMin: ((j - i + 1) * epochSec) / 60,
    });
    i = j + 1;
  }
  return out;
}
