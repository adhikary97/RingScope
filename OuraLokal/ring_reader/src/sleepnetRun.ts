import type { RingRecord } from './ouraFraming';
import { CoreMLRunnerDirekt } from './bdiRun';
import {
  buildModelInput, postprocessStaging, summarize,
  SIGNAL_LEN, EVENT_LEN, N_STAGES,
  type SleepNetInput, type SleepSummary,
} from './sleepnet';

const MODEL = 'sleepnet_moonstone_net';

export interface ExactSleepResult {
  status: 'ok';
  summary: SleepSummary;

  stages: number[];

  timestampsMs: number[];
  source: 'oura-model';
}
export type ExactSleepOutcome =
  | ExactSleepResult
  | { status: 'unavailable'; message: string }
  | { status: 'no-data'; message: string };

const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const sleepDayKey = (t: number) => dayKey(t + 6 * 3600_000);

export const MIN_MAIN_SLEEP_MS = 3 * 3600_000;

export function findNightWindow(records: RingRecord[], targetDayKey: string): { bedStartMs: number; bedEndMs: number } | null {
  let best: { bedStartMs: number; bedEndMs: number } | null = null;
  for (const r of records) {
    if (r.tag !== 0x76 || !r.decoded) continue;
    const s = r.decoded['bedtime_start_ms'] as number | undefined;
    const e = r.decoded['bedtime_end_ms'] as number | undefined;
    if (s === undefined || e === undefined || !(e > s)) continue;
    if ((e - s) < MIN_MAIN_SLEEP_MS) continue;
    if (sleepDayKey(e) !== targetDayKey) continue;
    if (!best || (e - s) > (best.bedEndMs - best.bedStartMs)) best = { bedStartMs: s, bedEndMs: e };
  }
  return best;
}

export function extractSleepNetInput(records: RingRecord[], bedStartMs: number, bedEndMs: number): SleepNetInput {
  const LO = bedStartMs - 45 * 60_000;
  const HI = bedEndMs + 15 * 60_000;
  const inRange = (t: number) => t >= LO && t <= HI;

  const ibi: SleepNetInput['ibi'] = [];

  const motionEvents: { t: number; sec: number }[] = [];

  const temp: SleepNetInput['temp'] = [];

  const acmGrid: number[] = [];

  for (const r of records) {
    const t = r.tEventMs;
    if (t === null) continue;
    const d = r.decoded as Record<string, unknown> | null;
    if (!d) continue;
    if (r.tag === 0x60) {
      const ibis = (d['ibi_ms'] as number[]) ?? [];
      const amps = (d['amplitude'] as number[]) ?? [];

      let suf = 0;
      const times = new Array<number>(ibis.length);
      for (let j = ibis.length - 1; j >= 0; j--) { times[j] = t - suf; suf += ibis[j]; }
      for (let j = 0; j < ibis.length; j++) {
        if (!inRange(times[j])) continue;
        ibi.push({ tMs: times[j], ibiMs: ibis[j], amp: amps[j] ?? 0, valid: 1 });
      }
    } else if (r.tag === 0x47) {
      const sec = (d['motion_seconds'] as number) ?? 0;
      if (inRange(t)) motionEvents.push({ t, sec });
    } else if (r.tag === 0x72) {
      if (inRange(t)) acmGrid.push(t);
    } else if (r.tag === 0x75) {
      const temps = (d['temps_c'] as number[]) ?? [];
      const interval = (d['sample_interval_s'] as number) ?? 30;
      const n = temps.length;
      for (let i = 0; i < n; i++) {
        const ts = t - (n - 1 - i) * interval * 1000;
        if (inRange(ts) && temps[i] != null) temp.push({ tMs: ts, tempC: temps[i] });
      }
    }
  }

  motionEvents.sort((a, b) => a.t - b.t);
  const mt = motionEvents.map((m) => m.t);
  const acm: SleepNetInput['acm'] = acmGrid.sort((a, b) => a - b).map((g) => {
    let mx = 0, found = false;

    for (let i = 0; i < mt.length; i++) {
      if (mt[i] < g - 15_000) continue;
      if (mt[i] > g + 15_000) break;
      found = true; if (motionEvents[i].sec > mx) mx = motionEvents[i].sec;
    }
    return { tMs: g, motion: found ? Math.min(mx, 30) : 0 };
  });

  temp.sort((a, b) => a.tMs - b.tMs);

  return { bedStartMs, bedEndMs, ibi, acm, temp };
}

export async function computeExactSleep(records: RingRecord[], bedStartMs: number, bedEndMs: number, markiere?: (s: string) => void | Promise<void>): Promise<ExactSleepOutcome> {
  markiere?.('SleepNet-extract');
  const input = extractSleepNetInput(records, bedStartMs, bedEndMs);
  if (input.ibi.length < 100) {
    return { status: 'no-data', message: `Zu wenig Roh-IBI im Bettfenster (${input.ibi.length} Schläge).` };
  }
  let mi;
  try {
    markiere?.('SleepNet-input-bau');
    mi = buildModelInput(input);
  } catch (e) {
    return { status: 'no-data', message: `Vorverarbeitung fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` };
  }
  try {

    await markiere?.('SleepNet-tensor-json');
    const hi = Array.from(mi.highRes);
    const lo = Array.from(mi.lowRes);
    await markiere?.('SleepNet-coreml');
    const res = await CoreMLRunnerDirekt.run({
      model: MODEL,
      inputs: {
        high_res: { data: hi, shape: [1, SIGNAL_LEN, 3] },
        low_res: { data: lo, shape: [1, EVENT_LEN, 1] },
      },
    });
    markiere?.('SleepNet-postproc');
    if (res.hinweis) console.warn('[CoreML]', MODEL, res.einheiten, res.hinweis);
    const staging = res.outputs['staging'];
    if (!staging || staging.data.length !== N_STAGES * EVENT_LEN) {
      return { status: 'unavailable', message: 'Unerwartete Modell-Ausgabe (staging fehlt).' };
    }
    const hyp = postprocessStaging(staging.data, mi);
    const summary = summarize(hyp);
    return {
      status: 'ok', summary,
      stages: Array.from(hyp.stages),
      timestampsMs: Array.from(hyp.timestampsMs),
      source: 'oura-model',
    };
  } catch (e) {

    return { status: 'unavailable', message: `Natives CoreML-Plugin nicht verfügbar (läuft nur auf dem iPhone). ${e instanceof Error ? e.message : ''}`.trim() };
  }
}
