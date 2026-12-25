
export const NIGHT_MIN_SLEEP_S = 14400;

export function gaussianWeights(n: number): number[] {
  const w = new Array<number>(n);
  if (n <= 0) return w;
  const std = n / 2.5;
  const mid = (n - 1) / 2;
  const denom = 2 * std * std;
  for (let i = 0; i < n; i++) {
    const d = i - mid;
    w[i] = Math.exp(-(d * d) / denom);
  }
  return w;
}

export function weightedAverage(medians: number[]): number {
  if (!medians.length) return Number.NaN;
  const w = gaussianWeights(medians.length);
  let num = 0, den = 0;
  for (let i = 0; i < medians.length; i++) { num += medians[i] * w[i]; den += w[i]; }
  return den === 0 ? Number.NaN : num / den;
}

function torchMedian(xs: number[]): number {
  if (!xs.length) return Number.NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}

export interface NightRow {

  totalSleepS: number;

  lowestHr: number;

  highestTempC: number;

  averageHrv: number;
}

export function nightHrvBaseline(nights: NightRow[]): number {
  const ok: number[] = [];
  for (const n of nights) {
    if (!(n.totalSleepS >= NIGHT_MIN_SLEEP_S)) continue;
    if (!(n.lowestHr >= 30 && n.lowestHr <= 200)) continue;
    if (!(n.highestTempC >= 28 && n.highestTempC <= 40)) continue;
    if (!(n.averageHrv >= 5 && n.averageHrv <= 150)) continue;
    ok.push(n.averageHrv);
  }
  return torchMedian(ok);
}

export interface ShortTermBaselines {
  dhrv: number;
  skinTemp: number;
  hrMin: number;
  nightHrv: number;
}

export function shortTermBaselines(
  dhrvMedians: number[], skinTempMedians: number[], hrMinMedians: number[],
  nights: NightRow[],
): ShortTermBaselines {
  return {
    dhrv: weightedAverage(dhrvMedians),
    skinTemp: weightedAverage(skinTempMedians),
    hrMin: weightedAverage(hrMinMedians),
    nightHrv: nightHrvBaseline(nights),
  };
}
