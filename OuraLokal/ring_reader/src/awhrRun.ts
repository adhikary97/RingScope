import { registerPlugin } from '@capacitor/core';
import type { RingRecord } from './ouraFraming';
import { buildStepmotionRows } from './steps';

import { pairs0x7e7f } from './aadInputs';
import {
  buildAwhrInput, mergeImputedHr, AWHR_FEATURES, AWHR_SM_COLS,
  type AwhrHr, type AwhrSm,
} from './awhr';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }):
    Promise<{ outputs: Record<string, CoreMLTensor> }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');
const MODEL = 'awhr_impute';

export interface ImputedHr { t: number; bpm: number; imputed: boolean }
export type AwhrOutcome =
  | { status: 'ok'; hr: ImputedHr[]; imputedCount: number }
  | { status: 'no-data'; message: string }
  | { status: 'unavailable'; message: string };

function extractHr(records: RingRecord[]): AwhrHr[] {
  const out: AwhrHr[] = [];
  for (const r of records) {
    if ((r.tag !== 0x60 && r.tag !== 0x80) || r.tEventMs === null || !r.decoded) continue;
    const d = r.decoded as Record<string, unknown>;
    const hr = d.hr_bpm as number[] | undefined;
    if (!hr || !hr.length) continue;
    const s = [...hr].sort((a, b) => a - b);
    const bpm = s[s.length >> 1];
    let quality = 1;
    const q = d.quality as number[] | undefined;
    if (q && q.length) {
      let good = 0;
      for (const v of q) if (v <= 1) good++;
      quality = good / q.length;
    }
    out.push({ t: Math.round(r.tEventMs / 1000), quality, bpm });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

function extractStepmotion(records: RingRecord[]): AwhrSm[] {
  return buildStepmotionRows(pairs0x7e7f(records))
    .map((r) => ({ t: Math.round(r.tEndMs / 1000), v: Array.from(r.f) }))
    .filter((r) => r.v.length >= AWHR_SM_COLS);
}

export async function imputeWorkoutHr(
  records: RingRecord[], maxGapS = 1800,
): Promise<AwhrOutcome> {
  const hr = extractHr(records);
  const sm = extractStepmotion(records);
  if (!hr.length || !sm.length) {
    return { status: 'no-data', message: `Zu wenig Roh-Daten (HF ${hr.length}, Stepmotion ${sm.length}).` };
  }
  const inp = buildAwhrInput(hr, sm);
  if (!inp) return { status: 'no-data', message: 'Kein Rasterpunkt aus HF/Stepmotion gebildet.' };
  try {

    const MAXROWS = 8640;
    const out = new Float32Array(inp.rows).fill(Number.NaN);
    let i = 0;
    let ersterChunk = true;
    while (i < inp.rows) {
      const day0 = Math.floor(inp.timestamps[i] / 86400);
      let j = i + 1;
      while (j < inp.rows && (j - i) < MAXROWS && Math.floor(inp.timestamps[j] / 86400) === day0) j++;
      const rows = j - i;
      if (rows >= 8) {

        if (!ersterChunk) await new Promise<void>((r) => setTimeout(r, 0));
        ersterChunk = false;

        let daten: number[] | null = Array.from(inp.x.subarray(i * AWHR_FEATURES, j * AWHR_FEATURES));
        const res = await CoreMLRunner.run({
          model: MODEL,
          inputs: { x: { data: daten, shape: [1, rows, AWHR_FEATURES] } },
        });
        daten = null;
        const o = res.outputs['whr'] ?? Object.values(res.outputs)[0];
        if (o && o.data.length >= rows) for (let k = 0; k < rows; k++) out[i + k] = o.data[k];
      }
      i = j;
    }
    const merged = mergeImputedHr(hr, inp.timestamps, out, maxGapS);
    let n = 0;
    for (const m of merged) if (m.imputed) n++;
    return { status: 'ok', hr: merged, imputedCount: n };
  } catch (e) {
    return {
      status: 'unavailable',
      message: `Natives CoreML-Plugin nicht verfügbar (läuft nur auf dem iPhone). ${e instanceof Error ? e.message : ''}`.trim(),
    };
  }
}
