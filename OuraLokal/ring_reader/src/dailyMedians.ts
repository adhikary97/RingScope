import { maxOf } from './util';

export const MIN_HRV_ACCURACY = 20;
export const MAX_QUIET_MET = 1.8;
export const MASK_WINDOW_S = 60;

export interface DailyMediansInput {

  hrv: number[]; hrvAccuracy: number[]; hrvTimestamps: number[];

  hrMin: number[];

  skinTemp: number[]; skinTempTimestamps: number[];

  met: number[]; metTimestamps: number[];

  sleepTimestamps: number[];
}

export interface DailyMediansResult {
  dhrvMedian: number;
  hrMinMedian: number;
  skinTempMedian: number;

  hrvQualityCount: number;
  skinQualityCount: number;
}

export function numpyMedian(values: number[]): number {
  const v = values.filter(Number.isFinite);
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const lowerMedian = (arr: number[]) => arr[Math.floor((arr.length - 1) / 2)];
  const mitMax = [...s, maxOf(s)].sort((a, b) => a - b);
  return (lowerMedian(mitMax) + lowerMedian(s)) / 2;
}

function maskAfter(triggers: number[], targets: number[], windowS = MASK_WINDOW_S): boolean[] {
  const mask = new Array<boolean>(targets.length).fill(false);
  const f = Math.fround;
  for (const t of triggers) {
    const von = f(t), bis = f(f(t) + windowS);
    for (let i = 0; i < targets.length; i++)
      if (!mask[i]) { const x = f(targets[i]); if (x >= von && x <= bis) mask[i] = true; }
  }
  return mask;
}

function sleepMask(sleepTimestamps: number[], targets: number[]): boolean[] {
  const mask = new Array<boolean>(targets.length).fill(false);
  const f = Math.fround;
  for (let p = 0; p + 1 < sleepTimestamps.length; p += 2) {
    const start = f(sleepTimestamps[p]), end = f(sleepTimestamps[p + 1]);
    for (let i = 0; i < targets.length; i++)
      if (!mask[i]) { const x = f(targets[i]); if (x >= start && x <= end) mask[i] = true; }
  }
  return mask;
}

export function dailyMedians(inp: DailyMediansInput): DailyMediansResult {
  const schlechteGuete = inp.hrvAccuracy.map((a) => a < MIN_HRV_ACCURACY);
  const bewegungsZeiten = inp.metTimestamps.filter((_, i) => inp.met[i] > MAX_QUIET_MET);

  const metMaskHrv = maskAfter(bewegungsZeiten, inp.hrvTimestamps);
  const schlafMaskHrv = sleepMask(inp.sleepTimestamps, inp.hrvTimestamps);
  const gutHrv = inp.hrvTimestamps.map((_, i) => !(metMaskHrv[i] || schlafMaskHrv[i] || schlechteGuete[i]));
  const hrvQualityCount = gutHrv.filter(Boolean).length;

  const schlechteGueteZeiten = inp.hrvTimestamps.filter((_, i) => schlechteGuete[i]);
  const metMaskTemp = maskAfter(bewegungsZeiten, inp.skinTempTimestamps);
  const schlafMaskTemp = sleepMask(inp.sleepTimestamps, inp.skinTempTimestamps);
  const gueteMaskTemp = maskAfter(schlechteGueteZeiten, inp.skinTempTimestamps);
  const gutTemp = inp.skinTempTimestamps.map((_, i) => !(metMaskTemp[i] || schlafMaskTemp[i] || gueteMaskTemp[i]));
  const skinQualityCount = gutTemp.filter(Boolean).length;

  return {
    dhrvMedian: numpyMedian(inp.hrv.filter((_, i) => gutHrv[i])),
    hrMinMedian: numpyMedian(inp.hrMin.filter((_, i) => gutHrv[i])),
    skinTempMedian: numpyMedian(inp.skinTemp.filter((_, i) => gutTemp[i])),
    hrvQualityCount,
    skinQualityCount,
  };
}
