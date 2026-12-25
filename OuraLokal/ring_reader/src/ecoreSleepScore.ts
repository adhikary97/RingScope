
export const Y_ANCHORS: readonly number[] = [0, 25, 95, 100];

export const SLEEP_WEIGHTS: readonly number[] = [35, 10, 10, 10, 10, 5, 5, 5, 10];

export const SLEEP_BP_STATIC: Record<number, readonly number[]> = {
  3: [30, 60, 90, 95],
  4: [60, 28, 2, 0],
  5: [240, 128, 16, 0],
  6: [80, 50, 25, 15],
  7: [96, 48, 16, 0],
  8: [390, 240, 100, 90],
};

function pyRound(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff < 0.5) return f;
  if (diff > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

const clampInt = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

function uidivRound(num: number, den: number): number {
  const d = Math.max(den, 1);
  return Math.floor((num + Math.floor(d / 2)) / d);
}

export function sleepInitLimits(age: number): { 0: number[]; 1: number[]; 2: number[] } {
  const r4 = 0x1e6 - ((age * 0x1c5) >> 8);
  const r2 = Math.max(0x6d - ((age * 0x117) >> 8), 0x14);
  const r3 = Math.max(0x72 - ((age * 0x155) >> 9), 0x3c);
  return {
    0: [0, (0x80 + (r4 << 7)) >> 8, (r4 * 0x12e + 0x80) >> 8, (5 * r4 + 2) >> 2],
    1: [0, (r2 * 0x54 + 0x80) >> 8, (r2 * 0x12e + 0x80) >> 8, 0x96],
    2: [0, (r3 * 0x54 + 0x80) >> 8, (r3 * 0x131 + 0x80) >> 8, 0x96],
  };
}

function interp(xLo: number, xHi: number, yLo: number, yHi: number, x: number): number {
  if (xHi === xLo) return yLo;
  const r = yLo + ((x - xLo) * (yHi - yLo)) / (xHi - xLo);
  return Math.max(0, Math.min(100, r));
}

export function sleepTimingScore(flag: number, bedtime: number, midsleep: number): number {
  const narrow = flag >= 1 && flag <= 6;
  const s10 = narrow ? 30 : 45;
  const s4 = narrow ? -30 : -45;
  const s6 = narrow ? bedtime : 180;
  const s8 = s4 - 150;
  const mid = midsleep;
  const s12 = s6 + s8;
  if (!(s12 < mid)) {
    const s8b = s6 + (s8 - 130);
    if (!(s8b > mid)) return interp(s8b, s12, 0, 25, mid);
  }
  const s14 = s6 + s4;
  if (!(s14 < mid)) {
    if (!(s12 > mid)) return interp(s12, s14, 25, 100, mid);
  }
  const s8c = s6 + s10;
  if (!(s14 > mid)) {
    if (!(s8c < mid)) return interp(s14, s8c, 100, 100, mid);
  }
  const s14b = s10 + 150;
  const s12b = s6 + s14b;
  if (!(s8c > mid)) {
    if (!(s12b < mid)) return interp(s8c, s12b, 100, 25, mid);
  }
  if (s12b > mid) return 0;
  const s4d = s14b + 130;
  const s6d = s6 + s4d;
  if (s6d < mid) return 0;
  return interp(s12b, s6d, 25, 0, mid);
}

export function sleepTimingSubscore(flag: number, bedtime: number, midsleep: number): number {
  return pyRound(sleepTimingScore(flag, bedtime, midsleep));
}

export function sleepContributor(
  metric: number, breakpoints: readonly number[], y: readonly number[] = Y_ANCHORS,
): number {
  const pts = breakpoints.map((x, k) => ({ x, y: y[k] })).sort((a, b) => a.x - b.x);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let c: number;
  if (metric <= xs[0]) c = ys[0];
  else if (metric >= xs[xs.length - 1]) c = ys[ys.length - 1];
  else {
    c = ys[ys.length - 1];
    for (let k = 0; k < xs.length - 1; k++) {
      if (xs[k] <= metric && metric <= xs[k + 1]) {
        c = ys[k] + ((ys[k + 1] - ys[k]) * (metric - xs[k])) / (xs[k + 1] - xs[k]);
        break;
      }
    }
  }
  return clampInt(pyRound(c), 0, 100);
}

export function sleepMetricsFromEpochs(
  a: number, b: number, c: number, d: number, e: number,
  f: number, g: number, h: number, i: number, _j: number, _k: number,
): number[] {
  const m0 = ((b + 1) + c + d) >> 1;
  const m1 = (b + 1) >> 1;
  const m2 = (d + 1) >> 1;
  const fp = Math.max(m0, 60);
  const m3 = uidivRound(m0 * 100, Math.floor(a / 2));
  const m4 = Math.abs(((e + 1) >> 1) - 15);
  const m5 = uidivRound(f * 6720, fp);
  const m6 = uidivRound(g * 50, fp);
  const m7 = uidivRound(h * 6720, fp);
  const m8 = Math.abs(i - 90);
  return [m0, m1, m2, m3, m4, m5, m6, m7, m8];
}

export function sleepTotalFromSubscores(sub: number[]): { total: number; display: number[] } {
  let fp = 0;
  for (let i = 0; i < 9; i++) fp += SLEEP_WEIGHTS[i] * sub[i];
  const total = Math.floor((fp + 50) / 100);

  const merge = (c: number): number => (((3 + 2 * c) & 0xff) * 0xab) >> 10;
  const restful = merge(sub[5]) + merge(sub[6]) + merge(sub[7]);
  const disp = [sub[0], sub[1], sub[2], sub[3], sub[4], Math.min(100, restful), sub[8]];
  return { total, display: disp.map((c) => clampInt(c, 1, 100)) };
}

export interface EcoreSleepResult {

  score: number;

  sub: number[];

  display: number[];

  metrics: number[];

  restfulnessEstimated: boolean;
}

export interface EndToEndOpts {
  totalMin: number;
  remMin: number;
  deepMin: number;
  tibMin: number;
  latencyMin: number;
  midsleepMin: number;
  age: number;

  restfulnessSub?: [number, number, number];
  chronotypeFlag?: number;
  bedtime?: number;
}

export function sleepScoreEndToEnd(o: EndToEndOpts): EcoreSleepResult {
  const restfulnessSub = o.restfulnessSub ?? [70, 70, 70];
  const flag = o.chronotypeFlag ?? 0;
  const bedtime = o.bedtime ?? 0;
  const lightMin = Math.max(0, o.totalMin - o.remMin - o.deepMin);

  const a = o.tibMin * 2, b = o.remMin * 2, c = lightMin * 2, d = o.deepMin * 2, e = o.latencyMin * 2;
  const m = sleepMetricsFromEpochs(a, b, c, d, e, 0, 0, 0, 0, flag, 0);
  const L = sleepInitLimits(o.age);
  const sub = [
    sleepContributor(m[0], L[0]),
    sleepContributor(m[1], L[2]),
    sleepContributor(m[2], L[1]),
    sleepContributor(m[3], SLEEP_BP_STATIC[3]),
    sleepContributor(m[4], SLEEP_BP_STATIC[4]),
    restfulnessSub[0], restfulnessSub[1], restfulnessSub[2],
    sleepTimingSubscore(flag, bedtime, o.midsleepMin),
  ];
  const t = sleepTotalFromSubscores(sub);
  return { score: t.total, sub, display: t.display, metrics: m, restfulnessEstimated: true };
}

export function estimateRestfulness(
  efficiencyPct: number | null, _wakeCount: number | null, _wasoMin: number | null,
): number | null {
  return efficiencyPct != null && Number.isFinite(efficiencyPct)
    ? clampInt(pyRound(efficiencyPct), 1, 100) : null;
}

export interface EcoreNight {

  totalSleepH: number | null;

  timeInBedH: number | null;
  remH: number | null;
  deepH: number | null;
  latencyMin: number | null;

  midSleepMin: number | null;
  wakeCount: number | null;
  wasoMin: number | null;
  efficiencyPct: number | null;
}

export function ecoreSleepScoreFromNight(n: EcoreNight, opts: { age: number }): EcoreSleepResult | null {
  if (n.totalSleepH == null || n.timeInBedH == null || n.remH == null || n.deepH == null) return null;
  if (n.latencyMin == null || n.midSleepMin == null) return null;
  if (n.totalSleepH <= 0 || n.timeInBedH <= 0) return null;
  const efficiency = n.efficiencyPct ?? (100 * n.totalSleepH / n.timeInBedH);
  const restful = estimateRestfulness(efficiency, n.wakeCount, n.wasoMin);
  if (restful === null) return null;
  return sleepScoreEndToEnd({
    totalMin: Math.round(n.totalSleepH * 60),
    remMin: Math.round(n.remH * 60),
    deepMin: Math.round(n.deepH * 60),
    tibMin: Math.round(n.timeInBedH * 60),
    latencyMin: Math.round(n.latencyMin),
    midsleepMin: Math.round(n.midSleepMin),
    age: opts.age,
    restfulnessSub: [restful, restful, restful],
  });
}

export function ecoreSleepSelfTest(): number {
  return sleepScoreEndToEnd({
    totalMin: 420, remMin: 100, deepMin: 80, tibMin: 460,
    latencyMin: 12, midsleepMin: 500, age: 35, restfulnessSub: [70, 70, 70],
  }).score;
}
