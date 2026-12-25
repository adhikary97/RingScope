
import { linearInterpolate, forwardFill, backwardFill } from './aadFills';
import { minOf, maxOf } from './util';

export const MIN_HORIZONTAL_ACCURACY = 65.0;
export const MIN_VERTICAL_ACCURACY = 100.0;
export const MAX_SPEED_KMPH = 200.0;
export const MAX_VERTICAL_SPEED_MPH = 100000.0;
export const DELTA_MINUTES = 1.0;

export const SHIFT_BY_MINUTES: number = 1.0;
export const SPEED_MAX_DELTA_MINUTES = 30.0;

export const LOC_TIME = 0, LOC_LAT = 1, LOC_LON = 2, LOC_HACC = 3, LOC_ALT = 4, LOC_VACC = 5;

export function haversineConsecutive(lat: number[], lon: number[]): number[] {
  const n = lat.length;
  const out: number[] = [];
  const R = 6371.009;
  for (let i = 0; i + 1 < n; i++) {
    const dLat = ((lat[i + 1] - lat[i]) * Math.PI) / 180;
    const dLon = ((lon[i + 1] - lon[i]) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat[i]) * Math.cos(lat[i + 1]) * Math.sin(dLon / 2) ** 2;
    out.push(R * 2 * Math.asin(Math.sqrt(a)));
  }
  return out;
}

export function computeSpeed(distances: number[], times: number[], maxDeltaTime = 1_000_000): number[] {
  const n = times.length;
  if (distances.length !== n - 1) throw new Error('distances muss Länge N-1 haben, times Länge N');
  const speeds = new Array<number>(n).fill(0);
  if (distances.length === 0) return speeds;

  const dt: number[] = [], valid: boolean[] = [];
  for (let i = 0; i + 1 < n; i++) { dt.push(times[i + 1] - times[i]); valid.push(times[i + 1] - times[i] <= maxDeltaTime); }

  if (valid[0]) speeds[0] = distances[0] / dt[0];
  if (valid[n - 2]) speeds[n - 1] = distances[n - 2] / dt[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const prevOk = valid[i - 1] ? 1 : 0, nextOk = valid[i] ? 1 : 0;
    const prev = prevOk ? distances[i - 1] / dt[i - 1] : 0;
    const next = nextOk ? distances[i] / dt[i] : 0;
    speeds[i] = (prev + next) / Math.max(1, prevOk + nextOk);
  }
  return speeds;
}

function bucketMean(rows: number[][], srcTimes: number[], outTime: number[], nCols: number): { agg: number[][]; counts: number[][] } {
  const agg: number[][] = [], counts: number[][] = [];
  for (let i = 0; i < outTime.length; i++) { agg.push(new Array(nCols).fill(0)); counts.push(new Array(nCols).fill(0)); }
  for (let r = 0; r < rows.length; r++) {

    let b = -1;
    for (let i = 0; i < outTime.length; i++) { if (srcTimes[r] >= outTime[i]) b = i; else break; }
    if (b < 0) b = 0;
    for (let c = 0; c < nCols; c++) {
      const v = rows[r][c];

      if (Number.isFinite(v)) { agg[b][c] = Math.fround(agg[b][c] + v); counts[b][c] += 1; }
    }
  }
  for (let i = 0; i < outTime.length; i++)
    for (let c = 0; c < nCols; c++) agg[i][c] = counts[i][c] > 0 ? Math.fround(agg[i][c] / counts[i][c]) : NaN;
  return { agg, counts };
}

const colOf = (m: number[][], c: number) => m.map((r) => r[c]);
const fill3 = (a: number[]) => backwardFill(forwardFill(linearInterpolate(a)));

const f32 = (a: number[]) => a.map(Math.fround);

export function preprocessLocation(input: number[][]): number[][] {
  if (!input.length) return [];

  const loc = input.map((r) => r.slice());
  if (SHIFT_BY_MINUTES !== 0) for (const r of loc) r[LOC_TIME] += SHIFT_BY_MINUTES;

  const times = colOf(loc, LOC_TIME);

  const startMinute = Math.floor(minOf(times) / DELTA_MINUTES) * DELTA_MINUTES;
  const endMinute = (Math.floor(maxOf(times) / DELTA_MINUTES) + 1) * DELTA_MINUTES;

  const filt = loc.filter((r) => r[LOC_HACC] < MIN_HORIZONTAL_ACCURACY)
                  .filter((r) => r[LOC_VACC] < MIN_VERTICAL_ACCURACY)
                  .sort((a, b) => a[LOC_TIME] - b[LOC_TIME]);

  if (filt.length * 6 < 2) return [];

  const fLat = f32(colOf(filt, LOC_LAT)), fLon = f32(colOf(filt, LOC_LON));
  const fAlt = f32(colOf(filt, LOC_ALT)), fT = f32(colOf(filt, LOC_TIME));
  const tHours = f32(fT.map((t) => t / 60));

  const distances = f32(haversineConsecutive(fLat, fLon));
  let speed = f32(computeSpeed(distances, tHours, SPEED_MAX_DELTA_MINUTES / 60));
  const vDist: number[] = [];
  for (let i = 0; i + 1 < fAlt.length; i++) vDist.push(fAlt[i + 1] - fAlt[i]);
  let vSpeed = computeSpeed(vDist, tHours, 0.5);

  speed = speed.map((s) => (s > MAX_SPEED_KMPH ? NaN : s));
  const vsHigh = vSpeed.map((v) => Math.abs(v) > MAX_VERTICAL_SPEED_MPH);
  const posVs = vSpeed.map((v, i) => (vsHigh[i] ? NaN : v <= 0 ? 0 : v));
  const negVs = vSpeed.map((v, i) => (vsHigh[i] ? NaN : v >= 0 ? 0 : v));
  vSpeed = vSpeed.map((v, i) => (vsHigh[i] ? NaN : v));

  const dist0 = distances.concat([NaN]);
  const mergedLoc = filt.map((_, i) => [fLat[i], fLon[i], fAlt[i], dist0[i], speed[i], vSpeed[i], posVs[i], negVs[i]]);

  const outTime: number[] = [];
  for (let t = startMinute; t < endMinute; t += DELTA_MINUTES) outTime.push(t);
  if (!outTime.length) return [];

  const accRows = loc.map((r) => [r[LOC_HACC], r[LOC_VACC]]);
  const accAgg = bucketMean(accRows, colOf(loc, LOC_TIME), outTime, 2).agg;
  const acc0 = backwardFill(forwardFill(colOf(accAgg, 0)));
  const acc1 = backwardFill(forwardFill(colOf(accAgg, 1)));

  const { agg, counts } = bucketMean(mergedLoc, fT, outTime, 8);
  const hasLocation = counts.map((c) => (c[0] > 0 ? 1 : 0));
  const gridded: number[][] = [];
  for (let c = 0; c < 8; c++) gridded.push(f32(fill3(colOf(agg, c))));

  const gLat = gridded[0], gLon = gridded[1], gAlt = gridded[2];
  const sDist = f32(haversineConsecutive(gLat, gLon));
  const outHours = f32(outTime.map((t) => t / 60));
  let sSpeed = f32(computeSpeed(sDist, outHours, 1_000_000));
  const sVDist: number[] = [];
  for (let i = 0; i + 1 < gAlt.length; i++) sVDist.push(gAlt[i + 1] - gAlt[i]);
  let sVSpeed = computeSpeed(sVDist, outHours, 1_000_000);
  const sHigh = sVSpeed.map((v) => Math.abs(v) > MAX_VERTICAL_SPEED_MPH);
  const sPos = sVSpeed.map((v, i) => (sHigh[i] ? NaN : v <= 0 ? 0 : v));
  const sNeg = sVSpeed.map((v, i) => (sHigh[i] ? NaN : v >= 0 ? 0 : v));
  sSpeed = sSpeed.map((s) => (s > MAX_SPEED_KMPH ? NaN : s));
  sVSpeed = sVSpeed.map((v, i) => (sHigh[i] ? NaN : v));
  const sDist0 = sDist.concat([NaN]);

  const out: number[][] = [];
  for (let i = 0; i < outTime.length; i++) {
    const row = [outTime[i], gridded[0][i], gridded[1][i], gridded[2][i], gridded[3][i], gridded[4][i],
                 gridded[5][i], gridded[6][i], gridded[7][i],
                 sDist0[i], sSpeed[i], sVSpeed[i], sPos[i], sNeg[i], acc0[i], acc1[i], hasLocation[i]];
    out.push(row.map((v) => (Number.isFinite(v) ? v : 0)));
  }
  return out;
}
