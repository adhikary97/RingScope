import { registerPlugin } from '@capacitor/core';
import type { RingRecord } from './ouraFraming.ts';
import { extractSleepNetInput } from './sleepnetRun.ts';
import { SIGNAL_LEN, EVENT_LEN } from './sleepnet.ts';
import { buildBdiInput, computeBdiMetrics, BDI_HIGH_RES_CH, type BdiResult } from './bdi.ts';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }):
    Promise<{ outputs: Record<string, CoreMLTensor>; einheiten?: string; hinweis?: string }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');
export const CoreMLRunnerDirekt = CoreMLRunner;

const MODEL = 'sleepnet_bdi_net';
const MIN_IBI = 60;
const STAGING_LEN = 4 * EVENT_LEN;

export interface ExactBdiResult extends BdiResult {
  status: 'ok';
  source: 'oura-model';
}
export type ExactBdiOutcome =
  | ExactBdiResult
  | { status: 'unavailable'; message: string }
  | { status: 'no-data'; message: string };

export { findNightWindow } from './sleepnetRun.ts';

export async function computeExactBdi(records: RingRecord[], bedStartMs: number, bedEndMs: number, markiere?: (s: string) => void | Promise<void>): Promise<ExactBdiOutcome> {
  markiere?.('BDI-extract');
  const input = extractSleepNetInput(records, bedStartMs, bedEndMs);
  if (input.ibi.length < MIN_IBI) {
    return { status: 'no-data', message: `Zu wenig Roh-IBI im Bettfenster (${input.ibi.length} Schläge, ≥ ${MIN_IBI} nötig).` };
  }
  let mi;
  try {
    markiere?.('BDI-input-bau');
    mi = buildBdiInput({ bedStartMs, bedEndMs, ibi: input.ibi });
  } catch (e) {
    return { status: 'no-data', message: `Vorverarbeitung fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` };
  }
  try {
    await markiere?.('BDI-tensor-json');
    const hiArr = Array.from(mi.highRes);
    await markiere?.('BDI-coreml');

    const res = await CoreMLRunnerDirekt.run({
      model: MODEL,
      inputs: { high_res: { data: hiArr, shape: [1, SIGNAL_LEN, BDI_HIGH_RES_CH] } },
    });
    markiere?.('BDI-postproc');
    if (res.hinweis) console.warn('[CoreML]', MODEL, res.einheiten, res.hinweis);
    const staging = res.outputs['staging'];
    const apnea = res.outputs['apnea'];
    if (!staging || staging.data.length !== STAGING_LEN) {
      return { status: 'unavailable', message: 'Unerwartete Modell-Ausgabe (staging fehlt).' };
    }
    if (!apnea || apnea.data.length !== EVENT_LEN) {
      return { status: 'unavailable', message: 'Unerwartete Modell-Ausgabe (apnea fehlt).' };
    }

    let nichtNull = false;
    for (let i = 0; i < apnea.data.length; i++) if (apnea.data[i] !== 0) { nichtNull = true; break; }
    if (!nichtNull) {
      return { status: 'unavailable', message: 'Modell lieferte eine Null-Ausgabe (CoreML-Rechenpfad) — BDI für diese Nacht nicht bewertbar.' };
    }
    const result = computeBdiMetrics(Array.from(staging.data), Array.from(apnea.data), mi);
    return { status: 'ok', source: 'oura-model', ...result };
  } catch (e) {

    return { status: 'unavailable', message: `Natives CoreML-Plugin nicht verfügbar (läuft nur auf dem iPhone). ${e instanceof Error ? e.message : ''}`.trim() };
  }
}
