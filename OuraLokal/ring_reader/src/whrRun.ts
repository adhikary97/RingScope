import type { RingRecord } from './ouraFraming';
import {
  buildUnetInputs, makeWindows, fensterBild, mergeWindows, resultTimes,
  ACTIVITY_OTHER, N_FREQ_BINS, WIN_LEN, DT, type Trace,
} from './whr';

import { runModellB64 } from './coremlBridge';
const MODEL = 'whr_unet';

export const MIN_SQ = 0.4;

export interface WhrPoint { tMs: number; bpm: number; sq: number }
export type WhrOutcome =
  | { status: 'ok'; points: WhrPoint[]; usedWindows: number; totalPoints: number }
  | { status: 'unavailable'; message: string }
  | { status: 'no-data'; message: string };

interface TraceWindow { tMs: number; ppg: Trace[]; acc: Trace[] }

const WINDOW_S = 12;

export function collectTraceWindows(records: RingRecord[]): TraceWindow[] {

  const roh = records
    .filter((r) => r.tag === 0x73 && r.tEventMs != null && r.body.length >= 5
      && (r.body[1] === 0x00 || r.body[1] === 0x01))
    .sort((a, b) => (a.tEventMs! - b.tEventMs!) || (a.ringTime - b.ringTime));
  if (!roh.length) return [];

  const fertig = sammleGruppen(roh);
  const ppgG = fertig.filter((g) => g.flag === 0x00).sort((a, b) => a.tMs - b.tMs);
  const accG = fertig.filter((g) => g.flag === 0x01).sort((a, b) => a.tMs - b.tMs);
  if (!ppgG.length || !accG.length) return [];

  const MAX_VERSATZ_MS = WINDOW_S * 1000;
  const out: TraceWindow[] = [];
  const t0 = Math.min(ppgG[0].tMs, accG[0].tMs);
  let j = 0;
  for (const p of ppgG) {
    while (j + 1 < accG.length && Math.abs(accG[j + 1].tMs - p.tMs) < Math.abs(accG[j].tMs - p.tMs)) j++;
    const a = accG[j];
    if (Math.abs(a.tMs - p.tMs) > MAX_VERSATZ_MS) continue;
    const s = (p.tMs - t0) / 1000;
    const mk = (t: number[][]): Trace[] => t.map(([f0, f1, amp]) => [s, s + WINDOW_S, f0, f1, amp, 0]);
    out.push({ tMs: p.tMs, ppg: mk(p.tripel), acc: mk(a.tripel) });
  }
  return out;
}

function sammleGruppen(roh: RingRecord[]): { tMs: number; flag: number; tripel: number[][] }[] {
  const tri = (r: RingRecord): number[][] => {
    const o: number[][] = [];
    for (let i = 2; i + 3 <= r.body.length; i += 3) o.push([r.body[i], r.body[i + 1], r.body[i + 2]]);
    return o;
  };
  const fertig: { tMs: number; flag: number; tripel: number[][] }[] = [];
  const offen = new Map<number, { tMs: number; flag: number; tripel: number[][]; letzter: number }>();
  for (const r of roh) {
    const zaehler = r.body[0], flag = r.body[1];
    const t = tri(r);
    const g = offen.get(flag);
    if (g && (g.letzter + 1) % 256 === zaehler && g.tripel.length + t.length <= 5) {
      g.tripel.push(...t); g.letzter = zaehler;
      if (g.tripel.length === 5) { fertig.push(g); offen.delete(flag); }
    } else {
      const neu = { tMs: r.tEventMs!, flag, tripel: t, letzter: zaehler };
      if (neu.tripel.length === 5) fertig.push(neu); else offen.set(flag, neu);
    }
  }
  return fertig;
}

export function collectAcm(records: RingRecord[], t0Ms: number): { t: number[]; v: number[] } {
  const t: number[] = [], v: number[] = [];
  const rs = records.filter((r) => r.tag === 0x74 && r.tEventMs != null)
    .sort((a, b) => a.tEventMs! - b.tEventMs!);
  for (const r of rs) {
    const base = (r.tEventMs! - t0Ms) / 1000;
    for (let i = 0; i < r.body.length; i++) { t.push(base + i); v.push(r.body[i]); }
  }
  return { t, v };
}

export async function runWhr(
  records: RingRecord[], demographics: number[], activityId = ACTIVITY_OTHER,
  minSq = MIN_SQ,

  opts: { cpuNur?: boolean } = {},

  markiere?: (s: string) => void | Promise<void>,
): Promise<WhrOutcome> {
  await markiere?.('whr-traces');
  const wins = collectTraceWindows(records);
  if (wins.length < 2) return { status: 'no-data', message: 'keine ehr-Spuren (0x73) in der Historie' };

  const t0Ms = wins[0].tMs;
  const acm = collectAcm(records, t0Ms);

  await markiere?.(`whr-bild (${wins.length} spuren)`);
  const inp = buildUnetInputs(wins.map((w) => w.ppg), wins.map((w) => w.acc), acm.t, acm.v,
                              activityId, demographics);
  if (!inp) return { status: 'no-data', message: 'Spuren ergeben kein auswertbares Bild' };

  await markiere?.('whr-windows');
  const { windows, totalLen, origLen } = makeWindows(inp);
  const results: { start: number; hr: Float32Array; sqLogit: Float32Array }[] = [];
  try {
    let erstes = true;
    let idx = 0;
    for (const w of windows) {

      if (!erstes) await new Promise<void>((r) => setTimeout(r, 0));
      erstes = false;
      void markiere?.(`whr-coreml ${++idx}/${windows.length}`);

      const image = fensterBild(inp, w.start, origLen);
      const outputs = await runModellB64(MODEL, {
        image: { data: image, shape: [1, 2, N_FREQ_BINS, WIN_LEN] },
        vectors: { data: w.vectors, shape: [1, 1, WIN_LEN] },
        scalars: { data: inp.scalars, shape: [1, inp.scalars.length] },
      }, { cpu: opts.cpuNur === true });

      const o = outputs.out ?? outputs.o0 ?? Object.values(outputs)[0];
      const d = o.data;
      results.push({
        start: w.start,
        hr: d.slice(0, WIN_LEN),
        sqLogit: d.slice(WIN_LEN, 2 * WIN_LEN),
      });
    }
  } catch (e) {
    return { status: 'unavailable', message: e instanceof Error ? e.message : String(e) };
  }

  const { hr, sq } = mergeWindows(totalLen, results);
  const times = resultTimes(totalLen);
  const points: WhrPoint[] = [];
  for (let i = 0; i < totalLen; i++) {
    if (!Number.isFinite(hr[i]) || !Number.isFinite(sq[i])) continue;
    if (sq[i] <= minSq) continue;
    if (hr[i] < 30 || hr[i] > 220) continue;
    points.push({ tMs: t0Ms + times[i] * 1000, bpm: hr[i], sq: sq[i] });
  }
  return { status: 'ok', points, usedWindows: windows.length, totalPoints: totalLen };
}

export const columnSeconds = DT;
