import { registerPlugin } from '@capacitor/core';
import type { RingRecord } from './ouraFraming.ts';
import { CvaPpgDecoder } from './ouraDecodersExt.ts';
import {
  preprocess, predict, qualityCode,
  SEGMENT_LEN, BASE_BLOCK, SAMPLING_RATE,
  type Demographics, type CvaPrediction,
} from './cva.ts';
import { getUserProfile } from './config/userProfile.ts';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }):
    Promise<{ outputs: Record<string, CoreMLTensor> }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');

const MODEL = 'cva_ppgt_net';
const EMB_DIM = 128;

export const DEMOGRAPHICS: Demographics = {
  get sex() { return getUserProfile().sex === 'M' ? 'male' : 'female'; },
  get ageYears() { return getUserProfile().age; },
  get heightM() { return getUserProfile().heightM; },
  get weightKg() { return getUserProfile().weightKg; },
};

export interface PpgBurst {
  session: number;
  samples: number[];
  durationS: number;
  rateHz: number;
  tEventMs: number;
}

export interface ExactCvaResult extends CvaPrediction {
  status: 'ok';
  source: 'oura-model';
  hr: number; snr: number; maxMin: number; accepted: number;
  quality: 1 | 2 | 3;
  usedSamples: number;
  burstDurationS: number;
  burstRateHz: number;
  measuredAtMs: number;
  demographics: Demographics;
}
export type ExactCvaOutcome =
  | ExactCvaResult
  | { status: 'unavailable'; message: string }
  | { status: 'no-data'; message: string };

export function reconstructPpgBursts(records: RingRecord[]): PpgBurst[] {
  const bySession = new Map<number, RingRecord[]>();
  for (const r of records) {
    if (r.tag !== 0x81) continue;
    const sess = r.ringTime >>> 16;
    (bySession.get(sess) ?? bySession.set(sess, []).get(sess)!).push(r);
  }
  const bursts: PpgBurst[] = [];
  for (const [session, recs] of bySession) {

    recs.sort((a, b) => (a.ringTime & 0xffff) - (b.ringTime & 0xffff));
    const dec = new CvaPpgDecoder();
    const samples: number[] = [];
    let tMin = Infinity, tMax = -Infinity;
    for (const r of recs) {
      const s = dec.feed(r.body).samples;
      for (const v of s) samples.push(v);
      if (r.tEventMs !== null) { if (r.tEventMs < tMin) tMin = r.tEventMs; if (r.tEventMs > tMax) tMax = r.tEventMs; }
    }
    if (samples.length === 0) continue;
    const durationS = tMax > tMin ? (tMax - tMin) / 1000 : 0;
    const rateHz = durationS > 0 ? samples.length / durationS : 0;
    bursts.push({ session, samples, durationS, rateHz, tEventMs: tMin });
  }

  const usable = bursts.filter((b) =>
    b.samples.length >= BASE_BLOCK + 1 && b.rateHz >= 0.5 * SAMPLING_RATE && b.rateHz <= 3 * SAMPLING_RATE);

  usable.sort((a, b) => b.samples.length - a.samples.length || b.tEventMs - a.tEventMs);
  return usable;
}

export async function computeExactCva(
  records: RingRecord[],
  demo: Demographics = DEMOGRAPHICS,
): Promise<ExactCvaOutcome> {
  const bursts = reconstructPpgBursts(records);
  if (bursts.length === 0) {
    return {
      status: 'no-data',
      message: 'Kein 50-Hz-PPG-Mess-Burst in der Historie gefunden. Der Ring streamt Roh-PPG (0x81) '
        + 'nur während einer aktiven Messung (~20–30 s). Für CVA eine Ring-Messung auslösen und neu syncen.',
    };
  }
  const burst = bursts[0];

  const seg = burst.samples.slice(0, Math.min(SEGMENT_LEN, burst.samples.length));

  let pre;
  try {
    pre = preprocess(seg);
  } catch (e) {
    return { status: 'no-data', message: `PPG-Vorverarbeitung fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` };
  }

  const pulseSlice = Array.from(pre.pulse.subarray(0, BASE_BLOCK));

  try {
    const res = await CoreMLRunner.run({
      model: MODEL,
      inputs: { pulses: { data: pulseSlice, shape: [1, BASE_BLOCK] } },
    });
    const emb = res.outputs['embeddings'];
    if (!emb || emb.data.length !== EMB_DIM) {
      return { status: 'unavailable', message: 'Unerwartete Modell-Ausgabe (embeddings fehlt).' };
    }
    const pred = predict(emb.data, demo);
    return {
      status: 'ok', source: 'oura-model', ...pred,
      hr: pre.hr, snr: pre.snr, maxMin: pre.maxMin, accepted: pre.accepted,
      quality: qualityCode(pre.accepted, pred.genderMatch),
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
