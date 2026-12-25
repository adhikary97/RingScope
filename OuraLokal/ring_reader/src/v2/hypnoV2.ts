
import { buildFeatures, classifierInput, adjustToBedtime, bedtimeRel } from './featuresV2.ts';
import type { Inputs } from './featuresV2.ts';
import type { ClassifierV2 } from './classifierV2.ts';
import { buildV2Scalars } from '../config/userProfile.ts';

function argmax4(p: Float64Array, off: number): number { let m = 0; for (let c = 1; c < 4; c++) if (p[off + c] > p[off + m]) m = c; return m; }

function smoothPredictions(proba: Float64Array): Int32Array {
  const n = proba.length / 4; const pred = new Int32Array(n);
  for (let i = 0; i < n; i++) pred[i] = argmax4(proba, i * 4);
  const w = [0.5, 1, 0.5];
  for (let i = 0; i < n; i++) {
    const s = [proba[i * 4], proba[i * 4 + 1], proba[i * 4 + 2], proba[i * 4 + 3]].sort((a, b) => a - b);
    if (!((s[3] - s[2]) < 0.2)) continue;
    if (i < 1 || i >= n - 1) continue;
    if (argmax4(proba, i * 4) === 3) continue;
    const avg = [0, 0, 0, 0];
    for (let k = -1; k <= 1; k++) { const ww = w[k + 1]; for (let c = 0; c < 4; c++) avg[c] += ww * proba[(i + k) * 4 + c]; }
    let am = 0; for (let c = 1; c < 4; c++) if (avg[c] > avg[am]) am = c; pred[i] = am;
  }
  return Int32Array.from(pred, v => v + 1);
}
function checkBeginEndWake(labels: Int32Array, ts: number[], rerunWake = 30, padWake = 10): [number, number] | null {
  const n = labels.length; const asleep = new Uint8Array(n); let any = 0;
  for (let i = 0; i < n; i++) { asleep[i] = labels[i] < 4 ? 1 : 0; any |= asleep[i]; }
  if (!any) return null;
  let ns = 0; while (ns < n && !asleep[ns]) ns++;
  let ne = 0; while (ne < n && !asleep[n - 1 - ne]) ne++;
  if (ns < rerunWake * 2 && ne < rerunWake * 2) return null;
  const ns0 = Math.max(ns - padWake * 2, 0), ne0 = Math.max(ne - padWake * 2, 0);
  return [ts[ns0], ts[n - 1 - ne0]];
}
async function runClassify(cls: ClassifierV2, feats: Float64Array[], onYield?: () => Promise<void>): Promise<Float64Array> {
  const n = feats.length; const out = new Float64Array(n * 4);
  for (let r = 0; r < n; r++) {

    const p = cls.classify(feats[r]); for (let c = 0; c < 4; c++) out[r * 4 + c] = p[c];
    if (onYield && (r & 127) === 127) await onYield();
  }
  return out;
}

export interface HypnoResult { hyp: string; flagRerun: number; ref: number; grid: number[]; }

export async function hypnogramV2(inp: Inputs, cls: ClassifierV2, scalars: number[] = buildV2Scalars(), onYield?: () => Promise<void>): Promise<HypnoResult> {
  let bf = buildFeatures(inp, scalars);
  let combined = bf.combined; let ref = bf.ref;
  if (onYield) await onYield();
  let ci = classifierInput(combined);
  let probs = await runClassify(cls, ci, onYield);
  const raw = new Int32Array(probs.length / 4); for (let i = 0; i < raw.length; i++) raw[i] = argmax4(probs, i * 4) + 1;
  const ts0 = combined.map((r) => r[0]);
  let flagRerun = 0;
  const crop = checkBeginEndWake(raw, ts0);
  if (crop) { flagRerun = 1; bf = buildFeatures(inp, scalars, crop); combined = bf.combined; ref = bf.ref; ci = classifierInput(combined); if (onYield) await onYield(); probs = await runClassify(cls, ci, onYield); }
  const labels = smoothPredictions(probs);
  const bedRel = bedtimeRel(inp, ref);
  const stages = combined.map((r, i) => Float64Array.of(r[0], labels[i]));
  const { joined, grid } = adjustToBedtime(stages, bedRel);
  let hyp = ''; for (const r of joined) { let v = r[1]; if (v !== v) v = 4; hyp += String(Math.round(v)); }
  return { hyp, flagRerun, ref, grid };
}
