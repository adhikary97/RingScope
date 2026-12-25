
const THRESHOLDS = [0.9, 0.8, 0.4, 0.2];
const DISTANCES = [2, 3, 5, 10];
const PROMINENCE = 0.25;
const WLEN = 5;

function findBase(vals: number[]): number {
  if (vals.length < 2) return vals[0];
  let base = vals[0];
  for (let k = 1; k < vals.length; k++) {
    if (vals[k] > base) break;
    base = vals[k];
  }
  return base;
}
function prominenceBase(vals: number[], xPeak: number): number {
  if (vals.length === 0) return 0;
  return (xPeak - findBase(vals)) / xPeak;
}

function selectByPeakDistance(peaks: number[], priority: number[], distance: number): number[] {
  const d = Math.ceil(distance);
  const n = peaks.length;
  const keep = new Array<boolean>(n).fill(true);
  const order = [...Array(n).keys()].sort((a, b) => priority[a] - priority[b]);
  for (let i = n - 1; i >= 0; i--) {
    const j = order[i];
    if (!keep[j]) continue;
    let k = j - 1;
    while (k >= 0 && peaks[j] - peaks[k] < d) { keep[k] = false; k--; }
    k = j + 1;
    while (k < n && peaks[k] - peaks[j] < d) { keep[k] = false; k++; }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(peaks[i]);
  return out;
}

function findPeaks(x: number[], height: number, distance: number, prominence: number, wlen: number): number[] {
  const T = x.length;
  if (T < 3) return [];

  let peaks: number[] = [];
  for (let i = 1; i < T - 1; i++) if (x[i] > x[i - 1] && x[i] > x[i + 1]) peaks.push(i);

  peaks = peaks.filter((i) => x[i] > height);

  const half = wlen;
  peaks = peaks.filter((i) => {
    const start = Math.max(0, i - half), end = Math.min(T, i + half + 1);
    const leftVals: number[] = []; for (let k = i - 1; k >= start; k--) leftVals.push(x[k]);
    const rightVals: number[] = []; for (let k = i + 1; k < end; k++) rightVals.push(x[k]);
    const lp = prominenceBase(leftVals, x[i]);
    const rp = prominenceBase(rightVals, x[i]);
    return Math.max(lp, rp) >= prominence;
  });

  if (peaks.length > 1) peaks = selectByPeakDistance(peaks, peaks.map((i) => x[i]), distance);
  return peaks;
}

function distanceForHighestThresholdSatisfied(v: number): number {
  let best = -1, dist = DISTANCES[DISTANCES.length - 1];
  for (let k = 0; k < THRESHOLDS.length; k++) if (THRESHOLDS[k] <= v && THRESHOLDS[k] > best) { best = THRESHOLDS[k]; dist = DISTANCES[k]; }
  return dist;
}
function postProcessPeaks(x: number[], peaks: number[]): number[] {
  const kept = [peaks[0]];
  for (let i = 1; i < peaks.length; i++) {
    const cand = peaks[i], candVal = x[cand];
    const last = kept[kept.length - 1], lastVal = x[last];
    const selVal = Math.min(lastVal, candVal);
    const relDist = distanceForHighestThresholdSatisfied(selVal);
    if (cand - last >= relDist) kept.push(cand);
    else if (candVal > lastVal) kept[kept.length - 1] = cand;
  }
  return kept;
}

export function getTransitions(prob: number[]): number[] {
  let peaks = findPeaks(prob, 0.2, 2, PROMINENCE, WLEN);
  if (THRESHOLDS.length > 1 && peaks.length > 1) peaks = postProcessPeaks(prob, peaks);
  if (peaks.length > 0 && peaks[0] > 2) peaks = [0, ...peaks];
  return peaks;
}

export function breakpointTimestamps(prob: number[], merged: number[][]): number[] {
  return getTransitions(prob).map((i) => merged[i][0]);
}
