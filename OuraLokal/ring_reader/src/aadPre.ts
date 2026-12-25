import { preprocessLocation } from './aadLocation';
import { linearInterpolate, forwardFill, backwardFill } from './aadFills';

function bankersRound(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

export { linearInterpolate, forwardFill, backwardFill } from './aadFills';

const U_DEFAULT = [36, 0, 1.73, 75.11, 57, 3.8, 36.5, 0.3, 41, 1.3, 72, 30.6, 34, 41];
const U_MIN = [5, -1, 1, 20, 25, 0.5, 20, 0.05, 5, 0.5, 30, 15, 5, 5];
const U_MAX = [120, 1, 2.5, 300, 120, 30, 42, 2, 250, 20, 150, 42, 250, 250];
export function userPreprocess(user: number[]): number[] {
  const out = new Array<number>(14);
  for (let i = 0; i < 14; i++) {
    let v = user[i];
    if (Number.isNaN(v) || v < U_MIN[i] || v > U_MAX[i]) v = NaN;
    out[i] = Number.isNaN(v) ? U_DEFAULT[i] : v;
  }
  return out;
}

export function stepMotionPreprocess(rows: number[][]): number[][] {
  const SG_MG = 100, SG_FRAC = 0.2, FNL_MG = 25, FNL_FRAC = 0.03;
  return rows.map((r) => {
    const gaf = r[5], saf = r[6], fnlAmpFrac = r[2], totalMg = r[9];
    const fbh = r[3], fbm = r[4], strFreq = r[7], fnlFreq = r[1];
    const gaitMg = gaf * totalMg, strideMg = saf * totalMg, fnlAmpMg = fnlAmpFrac * totalMg;
    const fbhMg = fbh * totalMg, fbmMg = fbm * totalMg;
    const strideFreqTh = (strideMg + gaitMg >= SG_MG && saf + gaf >= SG_FRAC) ? strFreq : 0;
    const strideAbove = strideFreqTh > 0 ? 1 : 0;
    const fnlFreqTh = (fnlAmpMg >= FNL_MG && fnlAmpFrac >= FNL_FRAC) ? fnlFreq : 0;
    const fnlAbove = !Number.isNaN(fnlFreqTh) ? 1 : 0;
    return [...r, fnlAmpMg, fbhMg, fbmMg, gaitMg, strideMg, strideFreqTh, fnlFreqTh, strideAbove, fnlAbove];
  });
}

export function aggregateAndAlign(
  baseTimes: number[], tensor: number[][], roundTo: number, ceil: boolean,
  shift: boolean, sumIdx: number[] | null,
): number[][] {
  const T = baseTimes.length;
  const C = tensor.length ? tensor[0].length - 1 : 0;
  if (tensor.length === 0) return baseTimes.map(() => new Array<number>(C).fill(NaN));
  const bt0 = baseTimes[0], btLast = baseTimes[T - 1];
  const meanSet = sumIdx ? new Set(sumIdx) : null;

  const f = Math.fround;
  const times: number[] = [], vals: number[][] = [];
  for (const r of tensor) {
    let t = f(r[0]);
    if (shift) t = f(t + 1);
    if (roundTo > 0) t = f(bankersRound(f(t / roundTo)) * roundTo);
    if (ceil) t = Math.ceil(t);
    if (t >= bt0 && t <= btLast) { times.push(t); vals.push(r.slice(1)); }
  }

  const uniq = [...new Set(times)].sort((a, b) => a - b);
  const uidx = new Map<number, number>(); uniq.forEach((t, i) => uidx.set(t, i));
  const U = uniq.length;
  const agg: number[][] = Array.from({ length: U }, () => new Array<number>(C).fill(0));
  const counts = new Array<number>(U).fill(0);
  for (let k = 0; k < times.length; k++) {
    const ui = uidx.get(times[k])!;
    counts[ui]++;
    const v = vals[k];
    for (let c = 0; c < C; c++) agg[ui][c] += v[c];
  }
  for (let u = 0; u < U; u++)
    for (let c = 0; c < C; c++)
      if (!meanSet || meanSet.has(c)) agg[u][c] /= counts[u];

  const out: number[][] = Array.from({ length: T }, () => new Array<number>(C).fill(NaN));
  for (let i = 0; i < T; i++) {
    const ui = uidx.get(baseTimes[i]);
    if (ui !== undefined) out[i] = agg[ui].slice();
  }
  return out;
}

function col0(a: number[][]): number[] { return a.map((r) => r[0]); }
function getLastValidTime(met: number[][], motion: number[][], hr: number[][], sm: number[][], temp: number[][]): number {
  if (!met.length || !motion.length || !hr.length || !sm.length || !temp.length) return 0;
  const lastMotion = Math.ceil(motion[motion.length - 1][0]);
  const wear: number[] = [];
  for (const r of met) if (r[1] > 0.2 && r[0] <= lastMotion) wear.push(r[0]);
  if (wear.length < 10) return 0;
  const lastMet = wear[wear.length - 1];
  const lastHr = Math.ceil(hr[hr.length - 1][0]) + 5;
  const lastSm = Math.ceil(sm[sm.length - 1][0]);
  const lastTemp = Math.ceil(temp[temp.length - 1][0]);
  return Math.min(lastMet, lastMotion, lastHr, lastSm, lastTemp);
}

const sortByT = (a: number[][]) => [...a].sort((x, y) => x[0] - y[0]);
const truncate = (a: number[][], t: number) => a.filter((r) => r[0] <= t);

const DEFAULT0 = [3, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25];
const INTERP_FFILL_BFILL = [1, 4, 5, 6, 30, 47];
const FFILL_BFILL = [2, 31, 32, 33, 44, 45];
const FINAL: [number, number][] = [[4, 0], [5, 0], [6, 0], [19, 0.34], [20, 0.32], [30, 28.0], [47, 80.0]];

function colOf(m: number[][], c: number): number[] { return m.map((r) => r[c]); }
function setCol(m: number[][], c: number, v: number[]): void { for (let i = 0; i < m.length; i++) m[i][c] = v[i]; }

function fillnaMerged(merged: number[][]): number[][] {
  for (const c of DEFAULT0) for (const r of merged) if (Number.isNaN(r[c])) r[c] = 0;
  for (const c of INTERP_FFILL_BFILL) setCol(merged, c, backwardFill(forwardFill(linearInterpolate(colOf(merged, c)))));
  for (const c of FFILL_BFILL) setCol(merged, c, backwardFill(forwardFill(colOf(merged, c))));
  for (const [c, v] of FINAL) for (const r of merged) if (Number.isNaN(r[c])) r[c] = v;
  for (const r of merged) for (let c = 0; c < r.length; c++) if (Number.isNaN(r[c])) r[c] = 0;
  return merged;
}

export interface AadRawInputs {
  met: number[][]; stepmotion: number[][]; motion: number[][]; temp: number[][]; hr: number[][]; user: number[];

  location?: number[][];
}

export function buildMerged(inp: AadRawInputs): { merged: number[][]; user1: number[]; baseTimes: number[] } {
  const user1 = userPreprocess(inp.user);

  let met = sortByT(inp.met).map((r) => r.slice());
  const metVals = backwardFill(forwardFill(linearInterpolate(met.map((r) => r[1]))));
  for (let i = 0; i < met.length; i++) met[i][1] = metVals[i];
  let motion = sortByT(inp.motion), hr = sortByT(inp.hr), sm = sortByT(inp.stepmotion), temp = sortByT(inp.temp);

  const lvt = getLastValidTime(met, motion, hr, sm, temp);
  met = truncate(met, lvt); motion = truncate(motion, lvt); hr = truncate(hr, lvt);
  sm = truncate(sm, lvt); temp = truncate(temp, lvt);

  const sm21 = stepMotionPreprocess(sm);
  const baseTimes = col0(met);

  const motionA = aggregateAndAlign(baseTimes, motion, 0.5, true, false, [0, 2, 3, 4, 5]);
  const smA = aggregateAndAlign(baseTimes, sm21, 1 / 12, true, false, null);
  const tempA = aggregateAndAlign(baseTimes, temp, 1.0, false, false, null);
  const hrA = aggregateAndAlign(baseTimes, hr, -1, true, false, null);

  const NO_LOC = new Array<number>(16).fill(NaN);
  const locOut = inp.location?.length ? preprocessLocation(inp.location) : [];
  const locA = locOut.length
    ? aggregateAndAlign(baseTimes, locOut, -1, false, false, null)
    : baseTimes.map(() => NO_LOC);

  const T = baseTimes.length;
  const merged: number[][] = [];
  for (let i = 0; i < T; i++) {
    const row = [
      met[i][0], met[i][1],
      ...motionA[i],
      ...smA[i],
      tempA[i][0],
      ...locA[i],
      hrA[i][0],
    ];
    merged.push(row);
  }
  fillnaMerged(merged);
  return { merged, user1, baseTimes };
}
