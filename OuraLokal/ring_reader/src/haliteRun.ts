import { registerPlugin } from '@capacitor/core';
import type { RingRecord } from './ouraFraming.ts';
import { reconstructPpgBursts, DEMOGRAPHICS } from './cvaRun.ts';
import {
  bandpass, scoreFromEmbedding, PPG_LEN, EMB_DIM,
  type Demographics, type HaliteResult,
} from './halite.ts';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }):
    Promise<{ outputs: Record<string, CoreMLTensor> }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');

const MODEL = 'halite_pulsenet';

export interface ExactHaliteResult extends HaliteResult {
  status: 'ok';
  source: 'oura-model';
  usedSamples: number;
  burstDurationS: number;
  burstRateHz: number;
  measuredAtMs: number;
  demographics: Demographics;
}
export type ExactHaliteOutcome =
  | ExactHaliteResult
  | { status: 'unavailable'; message: string }
  | { status: 'no-data'; message: string };

export async function computeExactHalite(
  records: RingRecord[],
  demo: Demographics = DEMOGRAPHICS,
): Promise<ExactHaliteOutcome> {
  const bursts = reconstructPpgBursts(records);
  const burst = bursts.find((b) => b.samples.length >= PPG_LEN);
  if (!burst) {
    return {
      status: 'no-data',
      message: 'Kein 50-Hz-PPG-Mess-Burst (≥ 1500 Samples ≈ 30 s) in der Historie gefunden. Der Ring '
        + 'streamt Roh-PPG (0x81) nur während einer aktiven Messung. Für Halite eine Ring-Messung auslösen und neu syncen.',
    };
  }

  const seg = Array.prototype.slice.call(burst.samples, 0, PPG_LEN) as number[];

  let filt: Float64Array;
  try {
    filt = bandpass(seg);
  } catch (e) {
    return { status: 'no-data', message: `PPG-Bandpass fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` };
  }

  try {
    const res = await CoreMLRunner.run({
      model: MODEL,
      inputs: { ppg_filt: { data: Array.from(filt), shape: [1, 1, PPG_LEN] } },
    });
    const emb = res.outputs['embeddings'];
    if (!emb || emb.data.length !== EMB_DIM) {
      return { status: 'unavailable', message: 'Unerwartete Modell-Ausgabe (embeddings fehlt).' };
    }
    const r = scoreFromEmbedding(emb.data, demo);
    return {
      status: 'ok', source: 'oura-model', ...r,
      usedSamples: seg.length,
      burstDurationS: burst.durationS,
      burstRateHz: burst.rateHz,
      measuredAtMs: burst.tEventMs,
      demographics: demo,
    };
  } catch (e) {

    return { status: 'unavailable', message: `Natives CoreML-Plugin nicht verfügbar (läuft nur auf dem iPhone). ${e instanceof Error ? e.message : ''}`.trim() };
  }
}
