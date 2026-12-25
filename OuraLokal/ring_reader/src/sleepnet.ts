
export const HIGH_RES_FS = 32 / 15;
export const HIGH_RES_STEP = 15 / 32;
export const LOW_RES_STEP = 30;
export const SIGNAL_LEN = 115200;
export const EVENT_LEN = 1800;
export const EPOCH_LEN = 32;
export const N_STAGES = 4;
export const STAGE = { deep: 1, light: 2, rem: 3, wake: 4 } as const;

const f32 = Math.fround;
const NaNv = Number.NaN;

export function roundHalfEven(x: number, decimals = 0): number {
  if (Number.isNaN(x)) return x;
  const m = 10 ** decimals;
  const y = x * m;
  const f = Math.floor(y);
  const diff = y - f;
  let r: number;
  if (diff < 0.5) r = f;
  else if (diff > 0.5) r = f + 1;
  else r = f % 2 === 0 ? f : f + 1;
  return r / m;
}

export interface IbiBeat { tMs: number; ibiMs: number; amp: number; valid: number }
export interface AcmSample { tMs: number; motion: number }
export interface TempSample { tMs: number; tempC: number }

export interface SleepNetInput {
  bedStartMs: number;
  bedEndMs: number;
  ibi: IbiBeat[];
  acm: AcmSample[];
  temp: TempSample[];
}

export interface ModelInput {

  highRes: Float32Array;

  lowRes: Float32Array;
  refMs: number;
  padLeft: number;
  eventLen: number;

  lowResTimestamps: Float64Array;
}

export function computeReferenceMs(bedStartMs: number, bedEndMs: number): number {
  const mid = Math.floor((bedStartMs + bedEndMs) / 2);
  return Math.floor(mid / 60000) * 60000;
}

const relS = (ms: number, refMs: number): number => f32(f32(ms - refMs) / 1000);

export function arange(start: number, end: number, step: number): Float64Array {
  const n = Math.max(0, Math.ceil((end - start) / step));
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = f32(start + i * step);
  return out;
}

export function interpolateWithGaps(
  desired: Float64Array,
  ts: number[] | Float64Array,
  val: number[] | Float64Array,
  thrGap: number,
): Float64Array {
  const out = new Float64Array(desired.length);

  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < ts.length; i++) {
    if (Number.isFinite(ts[i]) && Number.isFinite(val[i])) { xs.push(ts[i]); ys.push(val[i]); }
  }
  if (xs.length === 0) { out.fill(NaNv); return out; }
  const len = xs.length;
  let p = 0;
  for (let i = 0; i < desired.length; i++) {
    const d = desired[i];
    while (p < len && xs[p] <= d) p++;
    const low = p - 1;
    if (low < 0 || low >= len - 1) { out[i] = NaNv; continue; }
    const xl = xs[low], xh = xs[low + 1];
    if (xh - xl > thrGap && xl < d && d < xh) { out[i] = NaNv; continue; }
    const frac = (d - xl) / (xh - xl);
    out[i] = f32(ys[low] + frac * (ys[low + 1] - ys[low]));
  }
  return out;
}

export function standardScaleInPlace(x: Float64Array): void {
  let sum = 0, cnt = 0;
  for (let i = 0; i < x.length; i++) if (!Number.isNaN(x[i])) { sum += x[i]; cnt++; }
  if (cnt === 0) return;
  const mean = f32(sum / cnt);
  let v = 0;
  for (let i = 0; i < x.length; i++) if (!Number.isNaN(x[i])) { const d = x[i] - mean; v += d * d; }
  const std = f32(Math.sqrt(v / cnt));
  for (let i = 0; i < x.length; i++) x[i] = f32((x[i] - mean) / std);
}

const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

interface Channel { data: Float64Array }

function buildHighRes(ibi: IbiBeat[], refMs: number, highResTime: Float64Array): Channel[] {

  const rows = ibi
    .map((b) => ({ t: relS(b.tMs, refMs), ibi: f32(b.ibiMs), amp: f32(b.amp), valid: b.valid }));
  let run = -Infinity;
  for (const r of rows) { run = r.t > run ? r.t : run; r.t = run; }

  const tsIbi: number[] = [], vIbi: number[] = [], tsAmp: number[] = [], vAmp: number[] = [];
  for (const r of rows) {
    if (r.valid !== 1 || !(r.ibi < 2000)) continue;
    tsIbi.push(r.t); vIbi.push(r.ibi);
    tsAmp.push(r.t); vAmp.push(r.amp === 0 ? NaNv : r.amp);
  }

  const ibiInterp = interpolateWithGaps(highResTime, tsIbi, vIbi, 5);
  const ampInterp = interpolateWithGaps(highResTime, tsAmp, vAmp, 5);

  for (let i = 0; i < ibiInterp.length; i++) ibiInterp[i] = roundHalfEven(ibiInterp[i], 0);
  for (let i = 0; i < ampInterp.length; i++) ampInterp[i] = roundHalfEven(ampInterp[i], 0);
  const spo2 = new Float64Array(highResTime.length); spo2.fill(NaNv);

  for (let i = 0; i < ibiInterp.length; i++) {
    const c = clamp(ibiInterp[i], 300, 1875);
    ibiInterp[i] = Number.isNaN(ibiInterp[i]) ? NaNv : f32(60000 / c);
  }
  standardScaleInPlace(ibiInterp);
  for (let i = 0; i < ampInterp.length; i++) ampInterp[i] = Number.isNaN(ampInterp[i]) ? NaNv : clamp(ampInterp[i], 0, 5000);
  standardScaleInPlace(ampInterp);
  for (let i = 0; i < spo2.length; i++) spo2[i] = Number.isNaN(spo2[i]) ? NaNv : f32(2 * ((spo2[i] - 90) / 10) - 1);

  return [{ data: ibiInterp }, { data: ampInterp }, { data: spo2 }];
}

function positiveRemainder(x: number, m: number): number { return ((x % m) + m) % m; }

function fillMotionWithZeros(ts: number[], val: number[]): { ts: number[]; val: number[] } {

  const counts = new Map<number, number>();
  let mode = 0, best = -1;
  for (const t of ts) {
    const r = positiveRemainder(t, 30);
    const c = (counts.get(r) ?? 0) + 1; counts.set(r, c);
    if (c > best) { best = c; mode = r; }
  }
  const newDtBase = ts.map((t) => t - positiveRemainder(t, 30) + mode);
  let newStart = newDtBase[0];
  let newEnd = newDtBase[newDtBase.length - 1];
  if (newEnd < ts[ts.length - 1]) newEnd += 30;
  const grid = arange(newStart, newEnd + 1, 30);
  const outVal = new Array<number>(grid.length).fill(0);
  for (let i = 0; i < grid.length; i++) {
    const g = grid[i];
    let bestIdx = 0, bestDist = Infinity;
    for (let j = 0; j < ts.length; j++) { const d = Math.abs(g - ts[j]); if (d < bestDist) { bestDist = d; bestIdx = j; } }
    if (bestDist <= 15) outVal[i] = val[bestIdx];
  }
  return { ts: Array.from(grid, (x) => f32(x)), val: outVal };
}

function padZerosToBedtime(ts: number[], val: number[], lrt: Float64Array): { ts: number[]; val: number[] } {
  let outTs = ts.slice(), outVal = val.slice();
  const bs = lrt[0], be = lrt[lrt.length - 1];
  if (bs < outTs[0]) {
    const left = arange(bs, outTs[0], 30);
    outTs = [...Array.from(left, (x) => f32(x)), ...outTs];
    outVal = [...new Array<number>(left.length).fill(0), ...outVal];
  }

  const be1 = lrt.length > 1 ? lrt[1] : be;
  if (be1 > ts[ts.length - 1]) {
    const right = arange(ts[ts.length - 1], be, 30);
    outTs = [...outTs, ...Array.from(right, (x) => f32(x + 30))];
    outVal = [...outVal, ...new Array<number>(right.length).fill(0)];
  }
  return { ts: outTs, val: outVal };
}

function buildLowRes(acm: AcmSample[], refMs: number, lowResTime: Float64Array): Float64Array {

  const rows = acm
    .map((s) => ({ t: f32(relS(s.tMs, refMs) - 30), m: f32(s.motion) }))
    .sort((a, b) => a.t - b.t);
  let ts = rows.map((r) => r.t);
  let val = rows.map((r) => r.m);
  if (ts.length === 0) { const z = new Float64Array(lowResTime.length); z.fill(NaNv); return z; }

  const filled = fillMotionWithZeros(ts, val);
  const padded = padZerosToBedtime(filled.ts, filled.val, lowResTime);
  const acmRes = interpolateWithGaps(lowResTime, padded.ts, padded.val, 60);
  for (let i = 0; i < acmRes.length; i++) acmRes[i] = roundHalfEven(acmRes[i], 3);

  for (let i = 0; i < acmRes.length; i++) acmRes[i] = Number.isNaN(acmRes[i]) ? NaNv : f32(2 * (acmRes[i] / 10) - 1);
  return acmRes;
}

export function cropOrPad(src: Float64Array, padLeft: number, padRight: number, expected: number): Float64Array {
  let s = src, pl = padLeft, pr = padRight;
  if (pl < 0) { s = s.subarray(-pl); pl = 0; }
  if (pr < 0) { s = s.subarray(0, s.length + pr); pr = 0; }
  const out = new Float64Array(expected);
  for (let i = 0; i < s.length; i++) { const v = s[i]; out[pl + i] = Number.isNaN(v) ? 0 : v; }
  return out;
}

export function buildModelInput(inp: SleepNetInput): ModelInput {
  const refMs = computeReferenceMs(inp.bedStartMs, inp.bedEndMs);
  const bsRel = relS(inp.bedStartMs, refMs);
  const beRel = relS(inp.bedEndMs, refMs);
  const highResTime = arange(bsRel, beRel - 1e-9, HIGH_RES_STEP);
  const lowResTime = arange(bsRel, beRel - 1e-9, LOW_RES_STEP);

  const hrCh = buildHighRes(inp.ibi, refMs, highResTime);
  const lrCh = buildLowRes(inp.acm, refMs, lowResTime);

  const signalLen = highResTime.length;
  const eventLen = lowResTime.length;
  const paddingSignals = SIGNAL_LEN - signalLen;
  const isSignalOdd = signalLen % 2;
  const isEventOdd = eventLen % 2;
  const hrPadLeft = Math.floor(paddingSignals / 2) + isSignalOdd + EPOCH_LEN * isEventOdd;
  const hrPadRight = Math.floor(paddingSignals / 2) - EPOCH_LEN * isEventOdd;
  const paddingEvent = EVENT_LEN - eventLen;
  const lrPadLeft = isEventOdd + Math.floor(paddingEvent / 2);
  const lrPadRight = Math.floor(paddingEvent / 2);

  const padded = hrCh.map((c) => cropOrPad(c.data, hrPadLeft, hrPadRight, SIGNAL_LEN));
  const highRes = new Float32Array(SIGNAL_LEN * 3);
  for (let t = 0; t < SIGNAL_LEN; t++) { highRes[t * 3] = padded[0][t]; highRes[t * 3 + 1] = padded[1][t]; highRes[t * 3 + 2] = padded[2][t]; }

  const lowResPadded = cropOrPad(lrCh, lrPadLeft, lrPadRight, EVENT_LEN);
  const lowRes = Float32Array.from(lowResPadded);

  let realLrt = lowResTime;
  let padLeftEff = lrPadLeft;
  if (lrPadLeft < 0) { realLrt = realLrt.subarray(-lrPadLeft); padLeftEff = 0; }
  if (lrPadRight < 0) realLrt = realLrt.subarray(0, realLrt.length + lrPadRight);

  return {
    highRes, lowRes, refMs,
    padLeft: padLeftEff, eventLen: realLrt.length,
    lowResTimestamps: Float64Array.from(realLrt),
  };
}

export interface Hypnogram {

  stages: Int8Array;

  timestampsMs: Float64Array;
}

export function postprocessStaging(staging: Float32Array | number[], mi: ModelInput): Hypnogram {
  const { padLeft, eventLen, refMs, lowResTimestamps } = mi;
  const stages = new Int8Array(eventLen);
  for (let e = 0; e < eventLen; e++) {
    const col = padLeft + e;

    let bestK = 0, bestV = -Infinity;
    for (let k = 0; k < N_STAGES; k++) {
      const v = staging[k * EVENT_LEN + col];
      if (v > bestV) { bestV = v; bestK = k; }
    }
    stages[e] = (bestK + 1) as number;
  }

  const timestampsMs = new Float64Array(eventLen);
  for (let e = 0; e < eventLen; e++) {
    const relEnd = lowResTimestamps[e] + 30;
    timestampsMs[e] = Math.round(relEnd * 1000) + refMs;
  }
  return { stages, timestampsMs };
}

export interface SleepSummary {
  epochSec: number;

  hypnogram: string;
  stagesH: { deep: number; light: number; rem: number; awake: number };
  timeInBedH: number;
  totalSleepH: number;
  efficiencyPct: number;
  latencyMin: number;
  wakeCount: number;
  wasoMin: number;
  bedStartMs: number;
  bedEndMs: number;
}

export function summarize(h: Hypnogram): SleepSummary {
  const n = h.stages.length;
  const cnt = { deep: 0, light: 0, rem: 0, awake: 0 };
  const codes = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const s = h.stages[i];
    codes[i] = s;
    if (s === STAGE.deep) cnt.deep++;
    else if (s === STAGE.light) cnt.light++;
    else if (s === STAGE.rem) cnt.rem++;
    else cnt.awake++;
  }
  const hrs = (ep: number) => Math.round((ep * 30 / 3600) * 100) / 100;
  const sleepEp = cnt.deep + cnt.light + cnt.rem;
  const W = STAGE.wake;

  let onset = 0; while (onset < n && codes[onset] === W) onset++;
  let offset = n - 1; while (offset > onset && codes[offset] === W) offset--;
  let wakeCount = 0, waso = 0;
  for (let i = onset; i <= offset; i++) {
    if (codes[i] !== W) continue;
    waso++;
    if (i > 0 && codes[i - 1] !== W) wakeCount++;
  }
  return {
    epochSec: 30,
    hypnogram: codes.join(''),
    stagesH: { deep: hrs(cnt.deep), light: hrs(cnt.light), rem: hrs(cnt.rem), awake: hrs(cnt.awake) },
    timeInBedH: hrs(n),
    totalSleepH: hrs(sleepEp),
    efficiencyPct: n ? Math.round((sleepEp / n) * 1000) / 10 : 0,
    latencyMin: Math.round((onset * 30) / 60),
    wakeCount,
    wasoMin: Math.round((waso * 30) / 60),
    bedStartMs: h.timestampsMs.length ? h.timestampsMs[0] - 30000 : 0,
    bedEndMs: h.timestampsMs.length ? h.timestampsMs[h.timestampsMs.length - 1] : 0,
  };
}
