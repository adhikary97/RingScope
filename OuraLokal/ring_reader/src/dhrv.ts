import {
  DHRV_MEANS, DHRV_STDS,
  DHRV_FC1_W, DHRV_FC1_B, DHRV_FC2_W, DHRV_FC2_B,
  DHRV_FC3_W, DHRV_FC3_B, DHRV_FC4_W, DHRV_FC4_B,
} from './dhrvWeights';

export const DHRV_MET_ACTIVE_LIMIT = 1.8;
export const DHRV_MET_STD15_LIMIT = 3.3;
export const DHRV_TEMP_MIN = 24, DHRV_TEMP_MAX = 40;

function mean(xs: number[]): number {
  if (!xs.length) return Number.NaN;
  let s = 0; for (let i = 0; i < xs.length; i++) s += xs[i];
  return s / xs.length;
}
function stdSample(xs: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const m = mean(xs);
  let ss = 0; for (let i = 0; i < n; i++) { const d = xs[i] - m; ss += d * d; }
  return Math.sqrt(ss / (n - 1));
}

function linRelu(x: number[], w: readonly number[][], b: readonly number[], relu: boolean): number[] {
  const out = new Array<number>(w.length);
  for (let o = 0; o < w.length; o++) {
    let acc = b[o];
    const row = w[o];
    for (let i = 0; i < row.length; i++) acc += row[i] * x[i];
    out[o] = relu ? (acc > 0 ? acc : 0) : acc;
  }
  return out;
}

export interface DhrvBin {

  tempSkin: number[];

  met: number[];

  hr: number[];
}
export interface DhrvBaselines { dhrv: number; hr: number; temp: number }

function hrMinMedMax(hr: number[]): [number, number, number] {
  if (hr.length >= 3) return [hr[0], hr[1], hr[2]];
  if (hr.length === 2) return [hr[0], hr[0], hr[1]];
  return [hr[0], hr[0], hr[0]];
}

export function imputeDhrv(bin: DhrvBin, base: DhrvBaselines): number | null {
  const { tempSkin, met, hr } = bin;
  if (!tempSkin.length || !met.length || !hr.length) return null;
  if (tempSkin.length > 30 || met.length > 60 || hr.length > 3) return null;
  const tempLast = tempSkin[tempSkin.length - 1];
  if (!(tempLast >= DHRV_TEMP_MIN && tempLast <= DHRV_TEMP_MAX)) return null;
  const metLast = met[met.length - 1];
  if (metLast > DHRV_MET_ACTIVE_LIMIT) return null;
  const metStd15 = stdSample(met.slice(-15));
  if (metStd15 >= DHRV_MET_STD15_LIMIT) return null;

  const [hrMin, hrMed, hrMax] = hrMinMedMax(hr);
  const feats = [
    hrMed / base.hr, hrMin / base.hr, hrMax / base.hr,
    tempLast / base.temp, stdSample(tempSkin), mean(tempSkin) / base.temp,
    metStd15, mean(met), base.dhrv, base.hr,
  ];

  const x = feats.map((v, i) => (v - DHRV_MEANS[i]) / DHRV_STDS[i]);
  let h = linRelu(x, DHRV_FC1_W, DHRV_FC1_B, true);
  h = linRelu(h, DHRV_FC2_W, DHRV_FC2_B, true);
  h = linRelu(h, DHRV_FC3_W, DHRV_FC3_B, true);
  const pred = linRelu(h, DHRV_FC4_W, DHRV_FC4_B, false)[0];
  return pred > 0 ? pred : null;
}
