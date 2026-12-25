
export const SDS = {
  scaledLevelLimit: 0.4,
  targetLevelLimit: 0.5,
  ringMetLimit: 1.8,
} as const;

const STRESS_SAT_LIMITS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 90, 120];
const STRESS_SAT_VALUES = [12, 13, 15, 16, 18, 20, 22, 24, 25, 27, 28, 29, 30, 31, 33, 34];
const STRESS_SAT_DEFAULT = 35;

const RECOVERY_SAT_LIMITS = [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 95, 110, 120];
const RECOVERY_SAT_VALUES = [18, 19, 21, 24, 26, 27, 30, 32, 34, 35, 37, 38, 39, 42, 44, 45];
const RECOVERY_SAT_DEFAULT = 46;

export function neutralZoneHalfWidth(nightHrvBaseline: number): number {
  if (nightHrvBaseline < 40) return 2;
  if (nightHrvBaseline < 75) return 3;
  return 4;
}

export function stressSaturation(nightHrvBaseline: number): number {
  for (let i = 0; i < STRESS_SAT_LIMITS.length; i++) {
    if (nightHrvBaseline < STRESS_SAT_LIMITS[i]) return -STRESS_SAT_VALUES[i];
  }
  return -STRESS_SAT_DEFAULT;
}

export function recoverySaturation(nightHrvBaseline: number): number {
  for (let i = 0; i < RECOVERY_SAT_LIMITS.length; i++) {
    if (nightHrvBaseline < RECOVERY_SAT_LIMITS[i]) return RECOVERY_SAT_VALUES[i];
  }
  return RECOVERY_SAT_DEFAULT;
}

function stressScaler(intensity: number, stressSat: number, recoverySat: number): number {
  if (intensity < stressSat) return -1;
  if (intensity < 0) return -intensity / stressSat;
  if (intensity > recoverySat) return 1;
  return intensity / recoverySat;
}

function equalizeScaledLevels(x: number): number {
  const lvl = SDS.scaledLevelLimit;
  const tgt = SDS.targetLevelLimit;
  if (x <= lvl && x >= -lvl) return x * (tgt / lvl);
  const k = tgt / (1 - lvl);
  return Math.sign(x) * (Math.abs(x) * k + (1 - k));
}

export interface DaytimeSensingResult {

  intensity: number;
  intensityStressThreshold: number;
  intensityRecoveryThreshold: number;
  intensityStressSaturation: number;
  intensityRecoverySaturation: number;

  dsa: number;
  scaledStressThreshold: number;
  scaledRecoveryThreshold: number;
}

export function daytimeSensing(
  dhrvValue: number, dhrvBaseline: number, nightHrvBaseline: number,
): DaytimeSensingResult {
  const intensity = dhrvValue - dhrvBaseline;
  const recThr = neutralZoneHalfWidth(nightHrvBaseline);
  const stressThr = -recThr;
  const stressSat = stressSaturation(nightHrvBaseline);
  const recSat = recoverySaturation(nightHrvBaseline);

  const dsa = equalizeScaledLevels(stressScaler(intensity, stressSat, recSat));

  const scaledStressThreshold = equalizeScaledLevels((stressThr * -1) / stressSat);
  const scaledRecoveryThreshold = equalizeScaledLevels(recThr / recSat);

  return {
    intensity,
    intensityStressThreshold: stressThr,
    intensityRecoveryThreshold: recThr,
    intensityStressSaturation: stressSat,
    intensityRecoverySaturation: recSat,
    dsa,
    scaledStressThreshold,
    scaledRecoveryThreshold,
  };
}

export const ASTD = {
  binWidthMinutes: 15,
  extremeStressThreshold: 0.5,
  relaxedThreshold: 0.4,
  N: 4,
  binWidthMs: 900_000,
  minWindowDeltaMs: 3_300_000,
  maxWindowDeltaMs: 3_900_000,
  rule: 1,
  borderlineCountRule: 0,
  borderlineMinFullyCount: 1,
  allowedMergeGapMs: 1_800_000,
  minNBins: 4,
} as const;

export type StressEventType = -1 | 1;

export interface StressEvent {
  type: StressEventType;
  startMs: number;
  endMs: number;
  durationMin: number;
}

export interface AstdResult {
  nStressed: number;
  nRestored: number;
  totalStressedMin: number;
  totalRestoredMin: number;
  events: StressEvent[];
}

interface Classified {
  isFinite: boolean[];
  isFullyStressed: boolean[];
  isBorderlineStressed: boolean[];
  isFullyRestored: boolean[];
  isBorderlineRestored: boolean[];
}

function classify(dsa: number[]): Classified {
  const ex = ASTD.extremeStressThreshold, rx = ASTD.relaxedThreshold;
  const isFinite: boolean[] = [];
  const isFullyStressed: boolean[] = [];
  const isBorderlineStressed: boolean[] = [];
  const isFullyRestored: boolean[] = [];
  const isBorderlineRestored: boolean[] = [];
  for (let i = 0; i < dsa.length; i++) {
    const v = dsa[i];
    isFinite.push(!Number.isNaN(v));
    isFullyStressed.push(v <= -ex);
    isBorderlineStressed.push(v > -ex && v <= -rx);
    isFullyRestored.push(v >= ex);
    isBorderlineRestored.push(v >= rx && v < ex);
  }
  return { isFinite, isFullyStressed, isBorderlineStressed, isFullyRestored, isBorderlineRestored };
}

function sumTrue(a: boolean[], lo: number, hi: number): number {
  let n = 0;
  for (let i = lo; i < hi; i++) if (a[i]) n++;
  return n;
}

function acceptWindow(
  isFinite: boolean[], isFully: boolean[], isBorderline: boolean[], lo: number, hi: number,
): boolean {
  const nFinite = sumTrue(isFinite, lo, hi);
  const nFully = sumTrue(isFully, lo, hi);
  const nBorderline = sumTrue(isBorderline, lo, hi);
  const nNan = ASTD.N - nFinite;
  const nOther = nFinite - nFully - nBorderline;

  const borderlineOk = nFully >= ASTD.borderlineMinFullyCount;

  return nOther === 0 && nNan <= 1 && nFully > 0 && borderlineOk;
}

interface RawEvent { type: StressEventType; startMs: number; endMs: number }

function collectPass(
  type: StressEventType, timestampsMs: number[],
  isFinite: boolean[], isFully: boolean[], isBorderline: boolean[],
): RawEvent[] {
  const out: RawEvent[] = [];
  const n = timestampsMs.length;
  const N = ASTD.N;
  if (n < N) return out;
  for (let s = 0; s <= n - N; s++) {
    const jLast = s + N - 1;
    if (!isFinite[s] || !isFinite[jLast]) continue;
    const firstTs = timestampsMs[s];
    const lastTs = timestampsMs[jLast];
    const coveredMs = (lastTs - firstTs) + ASTD.binWidthMs;
    if (coveredMs < ASTD.minWindowDeltaMs) continue;
    if (coveredMs > ASTD.maxWindowDeltaMs) continue;
    if (!acceptWindow(isFinite, isFully, isBorderline, s, jLast + 1)) continue;
    out.push({ type, startMs: firstTs, endMs: lastTs });
  }
  return out;
}

function segment(timestampsMs: number[], c: Classified): RawEvent[] {
  const stressed = collectPass(-1, timestampsMs, c.isFinite, c.isFullyStressed, c.isBorderlineStressed);
  const restored = collectPass(1, timestampsMs, c.isFinite, c.isFullyRestored, c.isBorderlineRestored);
  const all = stressed.concat(restored);
  if (all.length === 0) return [];

  all.sort((a, b) => a.startMs - b.startMs);

  const merged: RawEvent[] = [];
  for (const ev of all) {
    const last = merged.length ? merged[merged.length - 1] : null;
    if (last && last.type === ev.type) {
      const rawGap = ev.startMs - last.endMs;
      if (rawGap <= ASTD.allowedMergeGapMs) {
        if (ev.endMs > last.endMs) last.endMs = ev.endMs;
        continue;
      }
    }
    merged.push({ type: ev.type, startMs: ev.startMs, endMs: ev.endMs });
  }
  return merged;
}

export function astdEventDetection(dsaValues: number[], timestampsMs: number[]): AstdResult {
  const c = classify(dsaValues);
  const raw = segment(timestampsMs, c);
  const bw = ASTD.binWidthMinutes;

  const events: StressEvent[] = raw.map((e) => ({
    type: e.type,
    startMs: e.startMs,
    endMs: e.endMs,
    durationMin: (e.endMs - e.startMs) / 60000 + bw,
  }));

  let nStressed = 0, nRestored = 0, totalStressedMin = 0, totalRestoredMin = 0;
  for (const e of events) {
    if (e.type === -1) { nStressed++; totalStressedMin += e.durationMin; }
    else { nRestored++; totalRestoredMin += e.durationMin; }
  }
  return { nStressed, nRestored, totalStressedMin, totalRestoredMin, events };
}

export function binPassesGate(
  ringMet: number, dhrvValue: number, dhrvBaseline: number, nightHrvBaseline: number,
): boolean {
  if (!(ringMet <= SDS.ringMetLimit)) return false;
  if (!(dhrvValue > 0)) return false;
  if (!(dhrvBaseline > 0)) return false;
  if (!(nightHrvBaseline > 0)) return false;
  return true;
}
