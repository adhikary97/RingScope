
export const F_MIN = 50, F_MAX = 210, N_FREQ_BINS = 128;
export const SAMPLES_PER_MINUTE = 16;
export const DT = 60 / SAMPLES_PER_MINUTE;
export const MAX_LINE_SAMPLES = 300;
export const MINUTES_PER_WINDOW = 8;
export const WIN_LEN = SAMPLES_PER_MINUTE * MINUTES_PER_WINDOW;
export const FRAC_OVERLAP = 0.5;
export const ACTIVITY_OTHER = 65535;
export const ACTIVITIES = ['walking', 'running', 'cycling'] as const;
export const ACTIVITY_IDS: Record<string, number> = { walking: 14, running: 12, cycling: 5 };

export const T0 = 0, T1 = 1, F0 = 2, F1 = 3, P0 = 4;

export type Trace = number[];

export function lineAA(r0: number, c0: number, r1: number, c1: number, maxN: number):
  { rr: number[]; cc: number[]; vals: number[] } {
  const rr: number[] = [], cc: number[] = [], vals: number[] = [];
  const dc = Math.abs(c0 - c1), dr = Math.abs(r0 - r1);
  const signC = c0 < c1 ? 1 : -1, signR = r0 < r1 ? 1 : -1;
  const ed = dc + dr === 0 ? 1 : Math.sqrt(dc * dc + dr * dr);
  let r = r0, c = c0, err = dc - dr, n = 0;

  for (;;) {
    n++;
    cc.push(c); rr.push(r);
    vals.push(Math.abs(err - dc + dr) / ed);

    const e2 = err, c0i = c, r0i = r;
    if (2 * e2 >= -dc) {
      if (c === c1) break;
      if (e2 + dr < ed) { cc.push(c0i); rr.push(r0i + signR); vals.push(Math.abs(e2 + dr) / ed); }
      err -= dr; c += signC;
    }
    if (2 * e2 <= dr) {
      if (r === r1) break;
      if (dc - e2 < ed) { cc.push(c0i + signC); rr.push(r0i); vals.push(Math.abs(dc - e2) / ed); }
      err += dc; r += signR;
    }
    if (n >= maxN) break;
  }
  return { rr, cc, vals: vals.map((v) => 1 - v) };
}

export function encodeTraces(img: Float64Array, nc: number, traces: Trace[], maxN = MAX_LINE_SAMPLES): void {

  const nr = N_FREQ_BINS;
  const df = (F_MAX - F_MIN) / N_FREQ_BINS;
  for (const tr of traces) {
    const f0 = tr[F0], f1 = tr[F1];
    if (!Number.isFinite(f0) || !Number.isFinite(f1)) continue;
    const time0 = Math.floor(tr[T0] / DT + 0.5);
    const time1 = Math.floor(tr[T1] / DT + 0.5);
    const freq0 = Math.floor((f0 - F_MIN) / df + 0.5);
    const freq1 = Math.floor((f1 - F_MIN) / df + 0.5);
    const { rr, cc, vals } = lineAA(freq0, time0, freq1, time1, maxN);
    for (let i = 0; i < rr.length; i++) {
      const r = rr[i], c = cc[i];
      if (r < 0 || r >= nr || c < 0 || c >= nc) continue;
      img[r * nc + c] += vals[i] * tr[P0];
    }
  }
}

function linearResize(src: number[], n: number): number[] {
  if (!src.length || n <= 0) return new Array<number>(Math.max(0, n)).fill(NaN);
  if (src.length === 1 || n === 1) return new Array<number>(n).fill(src[0]);
  const out = new Array<number>(n);

  const scale = Math.fround((src.length - 1) / (n - 1));
  for (let i = 0; i < n; i++) {
    const p = i * scale;
    const lo = Math.floor(p), hi = Math.min(lo + 1, src.length - 1);
    out[i] = src[lo] + (src[hi] - src[lo]) * (p - lo);
  }
  return out;
}

export function interpolate(t: number[], v: number[], newT: number[]): number[] {
  if (!t.length || !newT.length) return newT.map(() => NaN);
  if (t.length === 1) return newT.map(() => v[0]);

  let tDiff = t[1] - t[0];
  if (!Number.isFinite(tDiff) || tDiff <= 0) tDiff = 1;

  const MAX_FUELL = 200_000;
  let t1 = t.slice(), v1 = v.slice();

  if (t[0] > newT[0]) {
    const add: number[] = [];
    for (let x = t[0] - tDiff; x > newT[0] - tDiff && add.length < MAX_FUELL; x -= tDiff) add.push(x);
    add.reverse();
    t1 = add.concat(t1); v1 = add.map(() => v[0]).concat(v1);
  }
  if (t1[t1.length - 1] < newT[newT.length - 1]) {
    const add: number[] = [];
    for (let x = t1[t1.length - 1] + tDiff; x < newT[newT.length - 1] + tDiff && add.length < MAX_FUELL; x += tDiff) add.push(x);
    const lastV = v1[v1.length - 1];
    t1 = t1.concat(add); v1 = v1.concat(add.map(() => lastV));
  }

  const lo = newT[0], hi = newT[newT.length - 1];
  const kept: number[] = [];
  for (let i = 0; i < t1.length; i++) if (t1[i] >= lo && t1[i] <= hi) kept.push(v1[i]);
  return kept.length ? linearResize(kept, newT.length) : newT.map(() => NaN);
}

export interface UnetInputs {

  ppgEbene: Float64Array;
  accEbene: Float64Array;

  nc: number;

  vectors: number[];

  scalars: number[];

  t: number[];
}

export function bildWert(inp: UnetInputs, r: number, c: number, ch: number): number {
  return (ch === 0 ? inp.ppgEbene : inp.accEbene)[r * inp.nc + c];
}

export function encodeActivity(activityId: number, demographics: number[]): number[] {
  const act = !Number.isFinite(activityId) || activityId === ACTIVITY_OTHER ? 0 : Math.trunc(activityId);
  return [...ACTIVITIES.map((a) => (ACTIVITY_IDS[a] === act ? 1 : 0)), ...demographics];
}

export function buildUnetInputs(
  ppg: Trace[][], acc: Trace[][], acmTimeline: number[], acmResults: number[],
  activityId: number, demographics: number[],
): UnetInputs | null {
  if (!ppg.length) return null;
  const last = ppg[ppg.length - 1];
  const totalLen = last[last.length - 1][T1];
  const nc = Math.ceil(totalLen / DT);
  if (!Number.isFinite(nc) || nc <= 0) return null;

  const ppgEbene = new Float64Array(N_FREQ_BINS * nc);
  const accEbene = new Float64Array(N_FREQ_BINS * nc);
  for (const w of ppg) encodeTraces(ppgEbene, nc, w);
  for (const w of acc) encodeTraces(accEbene, nc, w);

  const t = Array.from({ length: nc }, (_, i) => (i + 0.5) * DT);
  const vectors = acmTimeline.length ? interpolate(acmTimeline, acmResults, t) : t.map(() => 0);

  return { ppgEbene, accEbene, nc, vectors, scalars: encodeActivity(activityId, demographics), t };
}

export interface Window { start: number; vectors: Float32Array }

export function fensterBild(inp: UnetInputs, start: number, origLen: number): Float32Array {
  const at = (r: number, c: number, ch: number) =>
    (c < origLen ? (ch === 0 ? inp.ppgEbene : inp.accEbene)[r * origLen + c] : 0);
  const image = new Float32Array(2 * N_FREQ_BINS * WIN_LEN);
  for (let ch = 0; ch < 2; ch++)
    for (let r = 0; r < N_FREQ_BINS; r++)
      for (let c = 0; c < WIN_LEN; c++)
        image[(ch * N_FREQ_BINS + r) * WIN_LEN + c] = at(r, start + c, ch);
  return image;
}

export function makeWindows(inp: UnetInputs): { windows: Window[]; totalLen: number; origLen: number } {
  const origLen = inp.nc;
  const totalLen = Math.max(origLen, WIN_LEN);
  const skip = Math.trunc((1 - FRAC_OVERLAP) * WIN_LEN);
  const nWin = Math.ceil((totalLen - WIN_LEN) / skip) + 1;

  const windows: Window[] = [];
  let start = -skip;
  for (let w = 0; w < nWin; w++) {
    start += skip;
    let stop = start + WIN_LEN;
    if (stop > totalLen) { start = totalLen - WIN_LEN; stop = totalLen; }
    const vectors = new Float32Array(WIN_LEN);
    for (let c = 0; c < WIN_LEN; c++) vectors[c] = start + c < origLen ? inp.vectors[start + c] : 0;
    windows.push({ start, vectors });
  }
  return { windows, totalLen, origLen };
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export const OVERLAP_WEIGHT = 0.9;

export function mergeWindows(totalLen: number, results: { start: number; hr: Float32Array; sqLogit: Float32Array }[]):
  { hr: number[]; sq: number[] } {
  const hr = new Array<number>(totalLen).fill(NaN);
  const sq = new Array<number>(totalLen).fill(NaN);
  for (const r of results) {

    const ovlp: number[] = [];
    for (let i = 0; i < WIN_LEN; i++) {
      const k = r.start + i;
      if (k >= 0 && k < totalLen && !Number.isNaN(hr[k])) ovlp.push(i);
    }
    const n = ovlp.length;
    const wAt = (j: number) => (n <= 1 ? OVERLAP_WEIGHT
      : OVERLAP_WEIGHT + ((1 - 2 * OVERLAP_WEIGHT) * j) / (n - 1));
    const pos = new Map<number, number>();
    ovlp.forEach((i, j) => pos.set(i, j));

    for (let i = 0; i < WIN_LEN; i++) {
      const k = r.start + i;
      if (k < 0 || k >= totalLen) continue;
      const newHr = r.hr[i], newSq = sigmoid(r.sqLogit[i]);
      const j = pos.get(i);
      if (j === undefined) { hr[k] = newHr; sq[k] = newSq; continue; }
      const w = wAt(j);
      hr[k] = hr[k] * w + newHr * (1 - w);
      sq[k] = sq[k] * w + newSq * (1 - w);
    }
  }
  return { hr, sq };
}

export const resultTimes = (n: number) => Array.from({ length: n }, (_, i) => i * DT);
