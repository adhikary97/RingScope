
import { USER_PROFILE_PLACEHOLDER } from './config/userProfile.ts';

export const READINESS_W_NORMAL: readonly number[] =
  [0.15, 0.25, 0.10, 0.10, 0.15, 0.10, 0.00, 0.15, 0.00];
export const READINESS_W_TEMP: readonly number[] =
  [0.12, 0.20, 0.07, 0.07, 0.14, 0.04, 0.22, 0.14, 0.00];
export const READINESS_SLOT2W: readonly number[] = [0, 1, 2, 3, 4, 6, 5, 7, 8];
export const AF_WEIGHT_FACTORS: readonly number[] =
  [0.02, 0.05, 0.08, 0.11, 0.15, 0.18, 0.22, 0.30, 0.38, 0.48, 0.55, 0.63, 0.71, 0.72];

export const RECOVERY_BASELINE_SEED: readonly (readonly [number, number])[] = [
  [720, 80],
  [0, 360],
  [480, 160],
  [2880, 480],
  [8000, 8000],
  [160, 64],
  [3840, 1600],
  [29360, 400],
  [4400, 2000],
];

export const READINESS_LABELS: readonly string[] = [
  'Vorige Nacht', 'Schlaf-Balance', 'Vortags-Aktivität', 'Aktivitäts-Balance',
  'Ruhepuls', 'Körpertemperatur', 'Erholungsindex', 'HRV-Balance', 'Schlaf-Regelmäßigkeit',
];

function pyRound(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff < 0.5) return f;
  if (diff > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

export const baselineReal = (raw: number): number => raw * 0.125;

export interface Baselines { mean: number[]; dev: number[] }

export function recoveryDefaultBaselines(age: number): Baselines {
  const mean: number[] = []; const dev: number[] = [];
  for (let i = 0; i < 9; i++) {
    mean.push(baselineReal(RECOVERY_BASELINE_SEED[i][0]));
    dev.push(baselineReal(RECOVERY_BASELINE_SEED[i][1]));
  }
  mean[1] = 506 - 1.77 * age;
  return { mean, dev };
}

const zOf = (value: number, mean: number, dev: number): number =>
  dev === 0 ? 0 : (value - mean) / dev;

const clampContrib = (x: number): number => Math.max(1, Math.min(100, pyRound(x)));

export function afWeightedMean(values: number[]): number {
  let num = 0, den = 0;
  const n = Math.min(values.length, 14);
  const off = 14 - n;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (v < 1) continue;
    const w = AF_WEIGHT_FACTORS[off + i];
    num += v * w;
    den += w;
  }
  return den > 0 ? num / den : 0;
}

export const rcPreviousNight = (sleepScore: number, mean: number, dev: number): number =>
  clampContrib(85 + 12.5 * zOf(sleepScore, mean, dev));

export const rcSleepBalance = (sleepTime14d: number[], mean: number, dev: number): number =>
  clampContrib(85 + 15 * zOf(afWeightedMean(sleepTime14d), mean, dev));

export const rcPrevDayActivity = (zEq: number, zVig: number, zSed: number): number =>
  clampContrib(85 - 6 * (zEq + zVig + zSed));

export function rcActivityBalance(value: number, mean: number): number {
  if (mean === 0) return 0;
  return clampContrib(100 - 60 * Math.abs((value - mean) / mean + 0.25));
}

export function rcRestingHr(rhr: number, mean: number, dev: number): number {
  const z = zOf(rhr, mean, dev);
  return clampContrib(z > -1 ? 87.5 - 30 * z : 116 + 16 * z);
}

export function rcTemperature(tempC100: number, meanRaw: number, devRaw: number): number {
  const dev = (devRaw * 0.125) / 100;
  if (dev === 0) return 0;
  const temp = tempC100 / 100;
  if (temp === 0 || temp >= 43) return 0;
  const mean = (meanRaw * 0.125) / 100;
  const z = (temp - mean) / dev;
  let score: number;
  if (z > 0.15) score = 105 - 25 * z;
  else if (z < -0.5) score = 105 + 10 * z;
  else score = 100;
  return clampContrib(score);
}

export const rcRecoveryIndex = (rhrTimeMin: number, mean: number, dev: number): number =>
  clampContrib(85 + 15 * zOf(rhrTimeMin, mean, dev));

export function rcHrvBalance(rmssdMs: number, mean: number, dev: number): number {
  return rcHrvBalanceLog(Math.log2(rmssdMs) * 100, mean, dev);
}
export function rcHrvBalanceLog(log2x100: number, mean: number, dev: number): number {
  const z = zOf(log2x100, mean, dev);
  let score: number;
  if (z <= 0) score = 85 + 42.5 * z;
  else if (z <= 1) score = 85 + 16 * z;
  else score = 117 - 16 * z;
  return clampContrib(score);
}

export function readinessCombine(c: number[], weights: readonly number[]): number {
  let num = 0, den = 0;
  for (let slot = 0; slot < 9; slot++) {
    const v = c[slot];
    if (v < 1) continue;
    const w = weights[READINESS_SLOT2W[slot]];
    num += v * w;
    den += w;
  }
  if (den <= 0) return 0;
  return Math.min(100, pyRound(num / den));
}

export function readinessCompress(score: number): number {
  if (score >= 81) return pyRound(80 + (score - 80) / 5);
  if (score <= 19) return pyRound(20 - (20 - score) * 0.5);
  return score;
}

export interface EcoreReadinessResult {

  score: number;
  passNormal: number;
  passTemp: number | null;

  twoPass: boolean;

  contributors: number[];
}

export function readinessTotal(
  c: number[],
  wNormal: readonly number[] = READINESS_W_NORMAL,
  wTemp: readonly number[] = READINESS_W_TEMP,
): EcoreReadinessResult {
  const p1 = readinessCombine(c, wNormal);
  const tempContrib = c[5];
  if (tempContrib >= 1 && tempContrib <= 74) {
    const p2 = readinessCompress(readinessCombine(c, wTemp));
    return { score: Math.min(p1, p2), passNormal: p1, passTemp: p2, twoPass: true, contributors: c };
  }
  return { score: p1, passNormal: p1, passTemp: null, twoPass: false, contributors: c };
}

export interface EcoreRecoveryInput {

  age: number;

  sleepScore: number | null;

  sleepMinutes14d: number[];

  eqDistance14d: number[];

  prevEqDistance: number | null;

  prevVigorousMin: number | null;

  prevSedentaryMin: number | null;

  restingHr: number | null;

  tempC100: number | null;

  rhrTimeMin: number | null;

  hrvRmssdMs: number | null;

  hrvTrendLog2x100?: number | null;

  langzeit?: { eqMean: number; eqDev: number; vigMean: number; vigDev: number; sedMean: number; sedDev: number } | null;

  personalMeans?: {
    sleepScore?: number;
    restingHr?: number;
    rhrTimeMin?: number;
    hrvLog2x100?: number;
  };

  personalDevs?: {
    restingHr?: number;
  };

  baselines?: { meanRaw: number[]; devRaw: number[] };

  sri?: number | null;
}

export interface EcoreReadinessFull extends EcoreReadinessResult {

  baselines: Baselines;

  seedBaselines: boolean;
}

export function readinessScoreEndToEnd(inp: EcoreRecoveryInput): EcoreReadinessFull {
  const B = recoveryDefaultBaselines(inp.age);
  const pm = inp.personalMeans ?? {};
  const localOrSeed = (value: number | undefined, seed: number): number =>
    value != null && Number.isFinite(value) ? value : seed;
  const bl = inp.baselines;
  const mSleep = localOrSeed(pm.sleepScore, B.mean[0]);
  const mRhr = localOrSeed(pm.restingHr, B.mean[2]);
  const mRhrTime = localOrSeed(pm.rhrTimeMin, B.mean[3]);
  const mHrv = localOrSeed(pm.hrvLog2x100, B.mean[8]);

  const c1 = inp.sleepScore == null ? 0
    : rcPreviousNight(inp.sleepScore, bl ? bl.meanRaw[0] / 8 : mSleep, bl ? Math.max(bl.devRaw[0] / 8, 1) : B.dev[0]);
  const c2 = inp.sleepMinutes14d.length ? rcSleepBalance(inp.sleepMinutes14d, B.mean[1], B.dev[1]) : 0;

  let c3 = 0;
  if (inp.prevEqDistance != null && inp.prevVigorousMin != null && inp.prevSedentaryMin != null) {

    const lz = inp.langzeit;
    const mVig = lz ? lz.vigMean : bl ? bl.meanRaw[5] / 8 : B.mean[5];
    const dVig = lz ? lz.vigDev : bl ? bl.devRaw[5] / 8 : B.dev[5];
    c3 = rcPrevDayActivity(
      zOf(inp.prevEqDistance, lz ? lz.eqMean : B.mean[4], lz ? lz.eqDev : B.dev[4]),
      zOf(inp.prevVigorousMin, mVig, dVig),
      zOf(inp.prevSedentaryMin, lz ? lz.sedMean : B.mean[6], lz ? lz.sedDev : B.dev[6]),
    );
  }
  const c4 = inp.eqDistance14d.length ? rcActivityBalance(afWeightedMean(inp.eqDistance14d), B.mean[4]) : 0;

  const hasPersRhr = inp.personalDevs?.restingHr != null && pm.restingHr != null;
  const mRhrC5 = bl ? bl.meanRaw[2] / 8 : hasPersRhr ? pm.restingHr! : mRhr;
  const devRhrC5 = bl ? bl.devRaw[2] / 8 : hasPersRhr ? inp.personalDevs!.restingHr! : B.dev[2];
  const c5 = inp.restingHr == null ? 0 : rcRestingHr(inp.restingHr, mRhrC5, devRhrC5);

  const c6 = inp.tempC100 == null ? 0
    : rcTemperature(inp.tempC100, bl ? bl.meanRaw[7] : RECOVERY_BASELINE_SEED[7][0], bl ? bl.devRaw[7] : RECOVERY_BASELINE_SEED[7][1]);
  const c7 = inp.rhrTimeMin == null ? 0 : rcRecoveryIndex(inp.rhrTimeMin, mRhrTime, B.dev[3]);

  const c8 = bl && inp.hrvTrendLog2x100 != null && Number.isFinite(inp.hrvTrendLog2x100)
    ? rcHrvBalanceLog(inp.hrvTrendLog2x100, bl.meanRaw[8] / 8, Math.max(bl.devRaw[8] / 8, 1))
    : inp.hrvRmssdMs == null || inp.hrvRmssdMs <= 0 ? 0
      : rcHrvBalance(inp.hrvRmssdMs, mHrv, B.dev[8]);

  const c9 = inp.sri != null && inp.sri >= 1 ? Math.max(1, Math.min(100, Math.round(inp.sri))) : 0;

  const r = readinessTotal([c1, c2, c3, c4, c5, c6, c7, c8, c9], READINESS_W_NORMAL);
  return { ...r, baselines: B, seedBaselines: !bl && !Object.values(pm).some((v) => v != null && Number.isFinite(v)) };
}

export function ecoreReadinessSelfTest(): number {
  const B = recoveryDefaultBaselines(USER_PROFILE_PLACEHOLDER.age);
  const s14: number[] = [];
  for (let i = 0; i < 14; i++) s14.push(400);
  const c = [
    rcPreviousNight(70, B.mean[0], B.dev[0]),
    rcSleepBalance(s14, B.mean[1], B.dev[1]),
    rcPrevDayActivity(0.3, 0.4, -0.2),
    rcActivityBalance(1150, 1000),
    rcRestingHr(USER_PROFILE_PLACEHOLDER.restingHr, B.mean[2], B.dev[2]),
    rcTemperature(3670, 29360, 400),
    rcRecoveryIndex(370, B.mean[3], B.dev[3]),
    rcHrvBalance(USER_PROFILE_PLACEHOLDER.hrvMs, B.mean[8], B.dev[8]),
    0,
  ];
  return readinessTotal(c).score;
}
