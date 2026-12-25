
const SAT = 0x7eb6;

const MEAN_LOW: readonly number[] = [680, 3250, 320, 2400, 4000, 80, 2400, 26400, 3040];
const DEV_HIGH: readonly number[] = [80, 360, 40, 560, 10000, 240, 960, 400, 480];
const DEV_LOW: readonly number[] = [40, 200, 24, 400, 2000, 16, 720, 240, 240];

function decode(x: number): number {
  const u = x & 0xffff;
  if (u >= 0x8000) return SAT;
  return u < SAT ? u : SAT;
}

function truncDiv(r: number, D: number): number {
  const q = r / D;
  return q >= 0 ? Math.floor(q) : -Math.floor(-q);
}

export function baselineUpdate(
  meanRaw: number, devRaw: number, idx: number, value: number, count: number,
): [number, number] {
  const mean = decode(meanRaw);
  const dev = decode(devRaw);
  let s = value << 3;
  let delta = s - mean;

  if (count >= 4) {
    const d = dev;
    const one = d > 0 ? 1 : -1;
    const lim3 = (3 * d + one) >> 1;
    const lim5 = (5 * d + one) >> 1;
    const a = Math.abs(delta);
    if (a <= lim3) {

    } else if (a <= lim5) {
      s = s <= mean ? mean - lim3 : mean + lim3;
    } else {
      s = s <= mean ? mean - d : mean + d;
    }
    delta = s - mean;
  }

  let D: number, B: number;
  if (count < 4) { D = 2; B = 1; } else if (count < 15) { D = 8; B = 4; } else { D = 32; B = 16; }
  const r = delta + (delta > 0 ? B : -B);
  const newMeanRaw = mean + truncDiv(r, D);

  let Dd: number, Bd: number;
  if (count < 4) { Dd = 8; Bd = 4; } else if (count < 15) { Dd = 16; Bd = 8; } else { Dd = 64; Bd = 32; }
  const e = Math.abs(s - newMeanRaw) - dev;
  const rd = e + (e > 0 ? Bd : -Bd);
  const newDevRaw = dev + truncDiv(rd, Dd);

  let m = Math.max(MEAN_LOW[idx], Math.min(newMeanRaw, SAT));
  let v = count >= 4 ? Math.max(DEV_LOW[idx], Math.min(newDevRaw, DEV_HIGH[idx])) : newDevRaw;
  m = m < 0 ? 0 : Math.min(m, SAT);
  v = v < 0 ? 0 : Math.min(v, SAT);
  return [m, v];
}

export const BASELINE_SEED: readonly (readonly [number, number])[] = [
  [720, 80], [0, 360], [480, 160], [2880, 480], [8000, 8000],
  [160, 64], [3840, 1600], [29360, 400], [4400, 2000],
];

export interface BaselineState {
  meanRaw: number[]; devRaw: number[]; count: number[];
}

export function newBaselineState(age: number): BaselineState {
  const meanRaw = BASELINE_SEED.map((s) => s[0]);
  const devRaw = BASELINE_SEED.map((s) => s[1]);
  meanRaw[1] = Math.round((506 - 1.77 * age) * 8);
  return { meanRaw, devRaw, count: new Array(9).fill(0) };
}

export function stepBaseline(st: BaselineState, idx: number, value: number): void {
  const [m, v] = baselineUpdate(st.meanRaw[idx], st.devRaw[idx], idx, Math.round(value), st.count[idx]);
  st.meanRaw[idx] = m; st.devRaw[idx] = v; st.count[idx] += 1;
}

export const baselineMeanReal = (st: BaselineState, idx: number): number => st.meanRaw[idx] / 8;
export const baselineDevReal = (st: BaselineState, idx: number): number => st.devRaw[idx] / 8;
