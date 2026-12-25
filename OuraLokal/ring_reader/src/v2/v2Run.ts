
import type { RingRecord } from '../ouraFraming.ts';
import type { SleepSummary } from '../sleepnet.ts';
import { summarize } from '../sleepnet.ts';
import { buildV2Inputs } from './v2Input.ts';
import { hypnogramV2 } from './hypnoV2.ts';
import { makeClassifier } from './classifierV2.ts';
import type { IR, ClassifierV2 } from './classifierV2.ts';
import { loadIRWeb } from './irLoader.ts';
import { buildV2Scalars } from '../config/userProfile.ts';

export type V2Outcome =
  | { status: 'ok'; summary: SleepSummary; stages: number[]; timestampsMs: number[]; flagRerun: number }
  | { status: 'no-data'; message: string }
  | { status: 'error'; message: string };

let _cls: ClassifierV2 | null = null;
export function initClassifier(ir: IR): ClassifierV2 { _cls = makeClassifier(ir); return _cls; }

let _loading: Promise<ClassifierV2> | null = null;
export async function getClassifier(): Promise<ClassifierV2> {
  if (_cls) return _cls;
  if (!_loading) _loading = loadIRWeb().then((ir) => initClassifier(ir));
  return _loading;
}

export async function computeV2Sleep(records: RingRecord[], bedStartMs: number, bedEndMs: number, cls: ClassifierV2, scalars: number[] = buildV2Scalars(), onYield?: () => Promise<void>): Promise<V2Outcome> {
  const inp = buildV2Inputs(records, bedStartMs, bedEndMs, scalars);
  if (!inp) return { status: 'no-data', message: 'Zu wenig v2-Roh-Daten im Bettfenster.' };
  try {
    const { hyp, ref, grid, flagRerun } = await hypnogramV2(inp, cls, scalars, onYield);
    const stages = Int8Array.from(hyp, (ch) => Number(ch));

    const timestampsMs = Float64Array.from(grid, (t) => ref + (t + 30) * 1000);
    const summary = summarize({ stages, timestampsMs });
    return { status: 'ok', summary, stages: Array.from(stages), timestampsMs: Array.from(timestampsMs), flagRerun };
  } catch (e) {
    return { status: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}
