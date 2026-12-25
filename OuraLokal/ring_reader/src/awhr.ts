
export const AWHR_RATE_S = 10;
export const AWHR_SM_COLS = 11;
export const AWHR_FEATURES = 13;

export const AWHR_SCALE: readonly number[] = [
  1.0031452178955078, 1.5506279468536377, 0.04063223674893379, 1.0039153099060059,
  1.0078612565994263, 1.3437248468399048, 1.0238558053970337, 0.2945508062839508,
  0.00012625305680558085, 0.00012730744492728263, 1.3326226472854614,
  1.2445549964904785, 0.005602241028100252,
];
export const AWHR_MIN: readonly number[] = [
  -0.0031380606815218925, 0, 0, 0, 0, 0, 0, 0,
  -0.0011994041269645095, -0.0007383832125924528, -0.06196695566177368,
  -0.05376477912068367, -0.19831933081150055,
];

export interface AwhrHr { t: number; quality: number; bpm: number }
export interface AwhrSm { t: number; v: number[] }

export interface AwhrInput {

  x: Float32Array;

  timestamps: number[];
  rows: number;
}

const floorBin = (t: number): number => Math.floor(t / AWHR_RATE_S) * AWHR_RATE_S;

export function buildAwhrInput(hr: AwhrHr[], sm: AwhrSm[]): AwhrInput | null {
  if (!hr.length || !sm.length) return null;

  const qSum = new Map<number, number>(), qN = new Map<number, number>();
  const bSum = new Map<number, number>(), bN = new Map<number, number>();
  for (const s of hr) {
    const b = floorBin(s.t);
    if (Number.isFinite(s.quality)) { qSum.set(b, (qSum.get(b) ?? 0) + s.quality); qN.set(b, (qN.get(b) ?? 0) + 1); }
    if (Number.isFinite(s.bpm)) { bSum.set(b, (bSum.get(b) ?? 0) + s.bpm); bN.set(b, (bN.get(b) ?? 0) + 1); }
  }

  const smByBin = new Map<number, number[]>();
  for (const s of sm) {
    if (s.v.length < AWHR_SM_COLS) continue;
    const b = floorBin(s.t);

    if (!smByBin.has(b)) smByBin.set(b, s.v);
  }

  const bins: number[] = [];
  qSum.forEach((_v, b) => bins.push(b));
  for (const b of bN.keys()) if (!qSum.has(b)) bins.push(b);
  bins.sort((a, b) => a - b);
  if (!bins.length) return null;

  const rows = bins.length;
  const x = new Float32Array(rows * AWHR_FEATURES);
  for (let i = 0; i < rows; i++) {
    const b = bins[i];
    const o = i * AWHR_FEATURES;
    const nq = qN.get(b) ?? 0, nb = bN.get(b) ?? 0;
    const raw = new Array<number>(AWHR_FEATURES).fill(Number.NaN);
    raw[0] = nq ? (qSum.get(b) as number) / nq : Number.NaN;
    const v = smByBin.get(b);
    if (v) for (let c = 0; c < AWHR_SM_COLS; c++) raw[1 + c] = v[c];
    raw[AWHR_FEATURES - 1] = nb ? (bSum.get(b) as number) / nb : Number.NaN;
    for (let c = 0; c < AWHR_FEATURES; c++) {
      const s = raw[c] * AWHR_SCALE[c] + AWHR_MIN[c];
      x[o + c] = Number.isFinite(s) ? s : -1;
    }
  }
  return { x, timestamps: bins, rows };
}

export function mergeImputedHr(
  real: { t: number; bpm: number }[], timestamps: number[], imputed: Float32Array,
  maxGapS = 1800,
): { t: number; bpm: number; imputed: boolean }[] {
  const haveBin = new Set<number>();
  for (const r of real) if (Number.isFinite(r.bpm)) haveBin.add(floorBin(r.t));
  const out: { t: number; bpm: number; imputed: boolean }[] = [];
  for (const r of real) if (Number.isFinite(r.bpm)) out.push({ t: r.t, bpm: r.bpm, imputed: false });

  const n = Math.min(timestamps.length, imputed.length);
  let runStart = -1;
  for (let i = 0; i <= n; i++) {
    const missing = i < n && !haveBin.has(timestamps[i]);
    if (missing && runStart < 0) runStart = i;
    if (!missing && runStart >= 0) {
      const lenS = (timestamps[i - 1] - timestamps[runStart]) + AWHR_RATE_S;
      if (lenS <= maxGapS) {
        for (let j = runStart; j < i; j++) {
          const v = imputed[j];
          if (Number.isFinite(v) && v >= 40 && v <= 230) out.push({ t: timestamps[j], bpm: v, imputed: true });
        }
      }
      runStart = -1;
    }
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}
