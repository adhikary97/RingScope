
const N_FEATURES = 113;

const FEATURE_MAP: ReadonlyArray<readonly [number, number, number]> = [
  [0, 7, 0], [1, 9, 0],
  [20, 0, 1], [21, 4, 1], [22, 10, 1], [23, 3, 1], [24, 6, 1], [25, 5, 1],
  [26, 1, 4], [27, 3, 4],
  [28, 1, 5], [29, 3, 5], [30, 4, 5],
  [31, 0, 6], [32, 3, 6],
  [33, 5, 9], [34, 0, 9], [35, 3, 9], [36, 4, 9],
  [37, 0, 8], [38, 4, 8],
  [39, 0, 3], [40, 3, 3],
  [41, 0, 7], [42, 3, 7],
  [43, 12, 47], [44, 13, 47], [45, 14, 47], [46, 5, 47], [47, 0, 47], [48, 2, 47],
  [49, 0, 12], [50, 3, 12],
  [51, 0, 22],
  [52, 0, 13], [53, 3, 13],
  [54, 0, 23],
  [55, 0, 16], [56, 2, 16], [57, 3, 16],
  [58, 13, 26], [59, 14, 26],
  [60, 0, 28],
  [61, 0, 25], [62, 3, 25],
  [63, 0, 15], [64, 3, 15], [65, 4, 15],
  [66, 0, 14], [67, 4, 14], [68, 3, 14],
  [69, 0, 18], [70, 4, 18], [71, 2, 18], [72, 3, 18],
  [73, 0, 17], [74, 3, 17],
  [75, 0, 19], [76, 3, 19],
  [77, 0, 20], [78, 3, 20],
  [79, 6, 30], [80, 0, 30], [81, 5, 30], [82, 2, 30], [83, 3, 30],
  [84, 0, 46],
  [85, 0, 44], [86, 6, 44], [87, 5, 44],
  [88, 0, 45], [89, 6, 45],
  [90, 0, 40], [91, 10, 40], [92, 4, 40], [93, 2, 40], [94, 3, 40], [95, 13, 40], [96, 12, 40],
  [97, 7, 31], [98, 0, 31], [99, 8, 31],
  [100, 7, 32], [101, 0, 32], [102, 8, 32],
  [103, 7, 33], [104, 6, 33], [105, 0, 33], [106, 5, 33], [107, 8, 33],
  [108, 0, 41], [109, 0, 42], [110, 0, 43],
];

const USER_MAP: ReadonlyArray<readonly [number, number]> = [
  [10, 0], [11, 1], [12, 2], [13, 3], [14, 10], [15, 11], [16, 4], [17, 5], [18, 6], [19, 7],
];

const COL_DOY_SIN = 2, COL_DOY_COS = 3;
const COL_DOW_SIN = 4, COL_DOW_COS = 5;
const COL_DOM_SIN = 6, COL_DOM_COS = 7;
const COL_TOD_SIN = 8, COL_TOD_COS = 9;

const DAYS_IN_MONTH_COMMON = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const DAYS_IN_MONTH_LEAP = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function aggMean(v: number[]): number {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i];
  return s / v.length;
}

function aggMeanAbsolute(v: number[]): number {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += Math.abs(v[i]);
  return s / v.length;
}

function aggMeanDiff(v: number[]): number {

  let s = 0;
  for (let i = 1; i < v.length; i++) s += v[i] - v[i - 1];
  return s / (v.length - 1);
}

function aggMeanAbsoluteDiff(v: number[]): number {
  let s = 0;
  for (let i = 1; i < v.length; i++) s += Math.abs(v[i] - v[i - 1]);
  return s / (v.length - 1);
}

function aggStd(v: number[]): number {

  const n = v.length;
  if (n < 2) return NaN;
  let m = 0;
  for (let i = 0; i < n; i++) m += v[i];
  m /= n;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const d = v[i] - m;
    s += d * d;
  }
  return Math.sqrt(s / (n - 1));
}

function aggMax(v: number[]): number {
  let mx = -Infinity;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (Number.isNaN(x)) return NaN;
    if (x > mx) mx = x;
  }
  return mx;
}

function aggMin(v: number[]): number {
  let mn = Infinity;
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (Number.isNaN(x)) return NaN;
    if (x < mn) mn = x;
  }
  return mn;
}

function aggFirst(v: number[]): number {
  return v[0];
}

function aggLast(v: number[]): number {
  return v[v.length - 1];
}

function aggCount(v: number[]): number {

  return v.length;
}

function sortedCopyOrNaN(v: number[]): number[] | null {
  for (let i = 0; i < v.length; i++) if (Number.isNaN(v[i])) return null;
  const s = v.slice();
  s.sort((a, b) => a - b);
  return s;
}

function aggMedian(v: number[]): number {
  const s = sortedCopyOrNaN(v);
  if (s === null) return NaN;
  return s[Math.floor((s.length - 1) / 2)];
}

function quantileSorted(s: number[], p: number): number {
  const n = s.length;
  if (n === 1) return s[0];
  const rank = p * (n - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (rank - lo);
}

function aggQuantile(v: number[], p: number): number {
  const s = sortedCopyOrNaN(v);
  if (s === null) return NaN;
  return quantileSorted(s, p);
}

function aggSum(v: number[]): number {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i];
  return s;
}

function applyAgg(funcId: number, v: number[]): number {
  switch (funcId) {
    case 0: return aggMean(v);
    case 1: return aggMeanAbsolute(v);
    case 2: return aggMeanDiff(v);
    case 3: return aggMeanAbsoluteDiff(v);
    case 4: return aggStd(v);
    case 5: return aggMax(v);
    case 6: return aggMin(v);
    case 7: return aggFirst(v);
    case 8: return aggLast(v);
    case 9: return aggCount(v);
    case 10: return aggMedian(v);
    case 11: return aggQuantile(v, 0.1);
    case 12: return aggQuantile(v, 0.25);
    case 13: return aggQuantile(v, 0.75);
    case 14: return aggQuantile(v, 0.9);
    case 15: return aggSum(v);
    default: throw new Error(`Unknown function id: ${funcId}`);
  }
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(month: number, year: number): number {
  const table = isLeapYear(year) ? DAYS_IN_MONTH_LEAP : DAYS_IN_MONTH_COMMON;
  return table[month - 1];
}

function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

function dayOfYear(day: number, month: number, year: number): number {
  const table = isLeapYear(year) ? DAYS_IN_MONTH_LEAP : DAYS_IN_MONTH_COMMON;
  let s = 0;
  for (let i = 0; i < month - 1; i++) s += table[i];
  return s + day - 1;
}

function searchsortedLeft(time: number[], value: number): number {
  let lo = 0;
  let hi = time.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (time[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function extractFeatures(
  breakpointsTimestamps: number[],
  context: number[],
  user1: number[],
  merged: number[][],
): number[][] {
  const T = merged.length;

  const time = new Array<number>(T);
  for (let i = 0; i < T; i++) time[i] = merged[i][0];

  let bp = breakpointsTimestamps.slice();
  if (bp.length > 0 && bp[0] === time[0]) bp = bp.slice(1);
  if (bp.length > 0 && T > 0 && bp[bp.length - 1] === time[T - 1]) bp = bp.slice(0, -1);

  for (let i = 0; i < bp.length; i++) bp[i] = Math.trunc(bp[i]);

  const bounds: number[] = [0];
  for (let i = 0; i < bp.length; i++) bounds.push(searchsortedLeft(time, bp[i]));
  bounds.push(T);
  const N = bounds.length - 1;

  const features: number[][] = new Array(N);
  for (let s = 0; s < N; s++) {
    features[s] = new Array<number>(N_FEATURES).fill(NaN);
  }

  const scratch: number[] = [];
  for (let s = 0; s < N; s++) {
    let lo = bounds[s];
    let hi = bounds[s + 1];

    if (lo > T) lo = T;
    if (hi > T) hi = T;
    if (hi < lo) hi = lo;
    const len = hi - lo;
    if (len === 0) continue;
    const row = features[s];
    for (let e = 0; e < FEATURE_MAP.length; e++) {
      const featCol = FEATURE_MAP[e][0];
      const funcId = FEATURE_MAP[e][1];
      const mcol = FEATURE_MAP[e][2];
      scratch.length = len;
      for (let r = 0; r < len; r++) scratch[r] = merged[lo + r][mcol];
      row[featCol] = applyAgg(funcId, scratch);
    }
  }

  const year = context[0];
  const month = context[1];
  const day = context[2];
  const weekday = context[3];

  const dowAngle = ((weekday + 0.1) * 2 * Math.PI) / 7;
  const dowSin = Math.sin(dowAngle);
  const dowCos = Math.cos(dowAngle);

  const domAngle = (day * 2 * Math.PI) / daysInMonth(month, year);
  const domSin = Math.sin(domAngle);
  const domCos = Math.cos(domAngle);

  const doyAngle = (dayOfYear(day, month, year) * 2 * Math.PI) / daysInYear(year);
  const doySin = Math.sin(doyAngle);
  const doyCos = Math.cos(doyAngle);

  for (let s = 0; s < N; s++) {
    const row = features[s];
    row[COL_DOW_SIN] = dowSin;
    row[COL_DOW_COS] = dowCos;
    row[COL_DOM_SIN] = domSin;
    row[COL_DOM_COS] = domCos;
    row[COL_DOY_SIN] = doySin;
    row[COL_DOY_COS] = doyCos;

    const todMinutes = row[0] + 4 * 60;
    const todAngle = (todMinutes * 2 * Math.PI) / 1440;
    row[COL_TOD_SIN] = Math.sin(todAngle);
    row[COL_TOD_COS] = Math.cos(todAngle);

  }

  for (let s = 0; s < N; s++) {
    const row = features[s];
    for (let u = 0; u < USER_MAP.length; u++) {
      row[USER_MAP[u][0]] = user1[USER_MAP[u][1]];
    }
  }

  for (let s = 0; s < N; s++) {
    const row = features[s];
    for (let c = 0; c < N_FEATURES; c++) {
      if (!Number.isFinite(row[c])) row[c] = 0;
    }
  }

  return features;
}
