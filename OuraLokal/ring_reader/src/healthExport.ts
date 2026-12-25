import { registerPlugin } from '@capacitor/core';
import type { DayHead, RingData } from './types';
import { workoutKey, type ComputedStore, type StoredWorkout } from './ouraStore';

export interface HkSample { kind: string; start: number; end: number; value?: number; category?: number; syncId: string; syncVersion?: number; workoutType?: number; kcal?: number }
interface HealthKitExportPlugin {
  available(): Promise<{ available: boolean }>;
  requestAuthorization(): Promise<{ granted: boolean; dialog?: boolean; reason?: string }>;
  saveSamples(o: { samples: HkSample[] }): Promise<{ saved: number; skipped: number }>;
  readSteps(o: { vonMs: number; bisMs: number }): Promise<{ samples: HkStepSample[]; anzahl: number }>;
  pedometerSteps(o: { vonMs?: number; bisMs?: number; bucketMin?: number }): Promise<PedometerErgebnis>;
}
export interface PedometerErgebnis { verfuegbar: boolean; status: number; buckets: Array<{ s: number; e: number; n: number; dist: number }>; fehler: string }
export interface HkStepSample { s: number; e: number; n: number; src: string; name: string; dev: string; model: string }
export const HealthKitExport = registerPlugin<HealthKitExportPlugin>('HealthKitExport');

const SLEEP_CAT: Record<string, number> = { '1': 4, '2': 3, '3': 5, '4': 2 };

const WORKOUT_TYPE: Record<string, number> = { gehen: 52, walking: 52, laufen: 37, running: 37, radfahren: 13, cycling: 13, schwimmen: 46, swimming: 46, kraft: 20, krafttraining: 20, strength: 20, yoga: 57, wandern: 24, hiking: 24 };
export const SYNC_VERSION = 1;

const tagStartMs = (k: string, stunde: number) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, stunde, 0, 0).getTime(); };

export function baueHealthSamples(index: DayHead[], days: Record<string, RingData>, computed: ComputedStore, verworfen: Set<string>): HkSample[] {
  const out: HkSample[] = [];
  for (const h of index) {
    const d = days[h.date]; const n = computed.nights[h.date];
    const sl = n?.sleepV2 ?? n?.sleep;
    if (sl?.hypnogram && sl.bedStartMs && sl.bedEndMs) {
      out.push({ kind: 'sleep', start: sl.bedStartMs, end: sl.bedEndMs, category: 0, syncId: `ring-reader.inbed.${h.date}`, syncVersion: SYNC_VERSION });
      const ep = (sl.epochSec || 30) * 1000; const hyp = sl.hypnogram;
      let i = 0;
      while (i < hyp.length) {
        let j = i; while (j < hyp.length && hyp[j] === hyp[i]) j++;
        const cat = SLEEP_CAT[hyp[i]];
        if (cat != null) out.push({ kind: 'sleep', start: sl.bedStartMs + i * ep, end: sl.bedStartMs + j * ep, category: cat, syncId: `ring-reader.stage.${h.date}.${i}`, syncVersion: SYNC_VERSION });
        i = j;
      }
      if (h.resting_hr != null) out.push({ kind: 'restingHeartRate', start: sl.bedEndMs - 60_000, end: sl.bedEndMs, value: Math.round(h.resting_hr), syncId: `ring-reader.rhr.${h.date}`, syncVersion: SYNC_VERSION });
      if (d?.sleep.breath_per_min != null) out.push({ kind: 'respiratoryRate', start: sl.bedStartMs, end: sl.bedEndMs, value: d.sleep.breath_per_min, syncId: `ring-reader.breath.${h.date}`, syncVersion: SYNC_VERSION });
      if (d?.sleep.spo2_pct != null) out.push({ kind: 'oxygenSaturation', start: sl.bedStartMs, end: sl.bedEndMs, value: d.sleep.spo2_pct, syncId: `ring-reader.spo2.${h.date}`, syncVersion: SYNC_VERSION });
      if (d?.sleep.hr_bpm != null) out.push({ kind: 'heartRate', start: sl.bedStartMs, end: sl.bedEndMs, value: d.sleep.hr_bpm, syncId: `ring-reader.sleephr.${h.date}`, syncVersion: SYNC_VERSION });
    }
    const steps = d?.insights?.steps; const akcal = d?.insights?.active_kcal;
    const s0 = tagStartMs(h.date, 4), e0 = s0 + 24 * 3600_000;
    if (steps != null && steps > 0) out.push({ kind: 'steps', start: s0, end: e0, value: Math.round(steps), syncId: `ring-reader.steps.${h.date}`, syncVersion: SYNC_VERSION });
    if (akcal != null && akcal > 0) out.push({ kind: 'activeEnergy', start: s0, end: e0, value: Math.round(akcal), syncId: `ring-reader.akcal.${h.date}`, syncVersion: SYNC_VERSION });
  }
  for (const w of (computed.activities?.workouts ?? []) as StoredWorkout[]) {
    if (verworfen.has(workoutKey(w))) continue;
    const typ = WORKOUT_TYPE[w.activityName.toLowerCase()] ?? 3000;
    out.push({ kind: 'workout', start: w.startMs, end: w.endMs, workoutType: typ, kcal: w.kcal ?? undefined, syncId: `ring-reader.workout.${w.day}.${w.startMin}`, syncVersion: SYNC_VERSION });
  }
  return out;
}

export async function exportiereNachHealth(samples: HkSample[], fortschritt?: (s: string) => void): Promise<{ ok: boolean; saved: number; skipped: number; message: string }> {
  try {
    const av = await HealthKitExport.available();
    if (!av.available) return { ok: false, saved: 0, skipped: 0, message: 'Apple Health ist auf diesem Gerät nicht verfügbar.' };
    const auth = await HealthKitExport.requestAuthorization();
    if (!auth.granted) return { ok: false, saved: 0, skipped: 0, message: 'Keine Schreibberechtigung für Apple Health (Einstellungen → Health → Datenzugriff).' };
    let saved = 0, skipped = 0;
    const B = 400;
    for (let i = 0; i < samples.length; i += B) {
      fortschritt?.(`Apple Health: ${Math.min(i + B, samples.length)} / ${samples.length} Werte …`);
      const r = await HealthKitExport.saveSamples({ samples: samples.slice(i, i + B) });
      saved += r.saved; skipped += r.skipped;
    }
    return { ok: true, saved, skipped, message: `${saved.toLocaleString('de-DE')} Werte in Apple Health geschrieben${skipped ? `, ${skipped} übersprungen` : ''}.` };
  } catch (e) {
    return { ok: false, saved: 0, skipped: 0, message: `Health-Export fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export async function leseHealthSchritte(vonMs: number, bisMs: number): Promise<{ samples: HkStepSample[]; anzahl: number }> {
  return HealthKitExport.readSteps({ vonMs, bisMs });
}

export async function lesePedometerSchritte(o: { vonMs?: number; bisMs?: number; bucketMin?: number } = {}): Promise<PedometerErgebnis> {
  return HealthKitExport.pedometerSteps(o);
}
