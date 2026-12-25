import { stressResilience, type ResilienceResult } from './stressResilience';
import type { ComputedStress, ComputedNight } from './ouraStore';

export interface DayContributors {
  sleepScore: number | null;
  hrvBalance: number | null;
  recoveryIndex: number | null;
  restingHeartRate: number | null;
}

export interface ResilienceStatus {

  result: ResilienceResult | null;

  date: string | null;

  usableDays: number;

  trend: { date: string; level: number }[];
}

const STRESS_LIM = -0.5, RECOVERY_LIM = 0.5, SAT_STRESS = -2, SAT_RECOVERY = 2;
const nz = (v: number | null | undefined): number => (v == null || !Number.isFinite(v) ? Number.NaN : v);

function dsaSeries(date: string, day: { curve: { m: number; v: number }[] }): { stress: number[]; stressMs: number[] } {
  const dayStartMs = new Date(date + 'T00:00:00').getTime();
  const stress: number[] = [], stressMs: number[] = [];
  for (const c of day.curve) { stress.push(c.v); stressMs.push(dayStartMs + c.m * 60_000); }
  return { stress, stressMs };
}

function dayInput(
  date: string, stress: ComputedStress, nights: Record<string, ComputedNight | undefined>,
  contribs: (d: string) => DayContributors,
) {
  const day = stress.days[date];
  if (!day || !day.curve.length) return null;
  const sl = nights[date]?.sleep;
  const c = contribs(date);
  const { stress: s, stressMs } = dsaSeries(date, day);
  return {
    sleepStartMs: sl ? [sl.bedStartMs] : [],
    sleepEndMs: sl ? [sl.bedEndMs] : [],
    sleepScore: nz(c.sleepScore), hrvBalance: nz(c.hrvBalance),
    recoveryIndex: nz(c.recoveryIndex), restingHeartRate: nz(c.restingHeartRate),
    stress: s, stressMs,
    stressLim: STRESS_LIM, recoveryLim: RECOVERY_LIM, satStress: SAT_STRESS, satRecovery: SAT_RECOVERY,

    dailyStressList: [] as number[], dailyRestorativeList: [] as number[], dailySleepRecoveryList: [] as number[],
  };
}

export function computeResilience(
  stress: ComputedStress | null,
  nights: Record<string, ComputedNight | undefined>,
  contribs: (date: string) => DayContributors,
): ResilienceStatus {
  const empty: ResilienceStatus = { result: null, date: null, usableDays: 0, trend: [] };
  if (!stress) return empty;

  const dates = Object.keys(stress.days).filter((d) => stress.days[d]?.curve.length).sort();
  if (!dates.length) return empty;

  const daily = new Map<string, { s: number; r: number; sr: number } | null>();
  for (const d of dates) {
    const inp = dayInput(d, stress, nights, contribs);
    if (!inp) { daily.set(d, null); continue; }
    const r = stressResilience({ ...inp, dailyStressList: new Array(13).fill(Number.NaN), dailyRestorativeList: new Array(13).fill(Number.NaN), dailySleepRecoveryList: new Array(13).fill(Number.NaN) });
    daily.set(d, r ? { s: r.dailyStress, r: r.dailyRestorative, sr: r.dailySleepRecovery } : null);
  }
  const usableDays = [...daily.values()].filter((v) => v != null).length;

  const trend: { date: string; level: number }[] = [];
  let latest: { date: string; result: ResilienceResult } | null = null;
  for (let i = 0; i < dates.length; i++) {
    const d = dates[i];
    const inp = dayInput(d, stress, nights, contribs);
    if (!inp) continue;

    const prior = dates.slice(Math.max(0, i - 13), i);
    const pad = 13 - prior.length;
    const listS: number[] = new Array(pad).fill(Number.NaN);
    const listR: number[] = new Array(pad).fill(Number.NaN);
    const listSR: number[] = new Array(pad).fill(Number.NaN);
    for (const p of prior) { const v = daily.get(p); listS.push(v ? v.s : Number.NaN); listR.push(v ? v.r : Number.NaN); listSR.push(v ? v.sr : Number.NaN); }
    const r = stressResilience({ ...inp, dailyStressList: listS, dailyRestorativeList: listR, dailySleepRecoveryList: listSR });
    if (r) { trend.push({ date: d, level: r.granularLevel }); latest = { date: d, result: r }; }
  }

  return {
    result: latest?.result ?? null,
    date: latest?.date ?? null,
    usableDays,
    trend: trend.slice(-14),
  };
}

export const RESILIENCE_LABELS: readonly string[] = ['', 'Begrenzt', 'Angemessen', 'Solide', 'Stark', 'Hervorragend'];

export function resilienceText(level: number): string {
  switch (level) {
    case 5: return 'Dein Resilienzniveau ist hervorragend, besser geht’s nicht! Du kannst stolz auf dich sein. Aber sei dir bewusst, dass die Resilienz auch wieder sinken kann — das ist normal und kein Grund zur Sorge.';
    case 4: return 'Deine Resilienz ist stark. Dein Körper gleicht Tagesstress zuverlässig mit Erholung aus. Halte deine Routinen bei, um das Niveau zu halten.';
    case 3: return 'Deine Resilienz ist solide. Belastung und Erholung sind gut in Balance — mit etwas mehr Erholung baust du weiter Puffer auf.';
    case 2: return 'Deine Resilienz ist angemessen. Achte auf ausreichende Erholung, damit sich Stress nicht aufbaut.';
    case 1: return 'Deine Resilienz ist begrenzt. Dein Körper hatte zuletzt wenig Gelegenheit, sich von Stress zu erholen — plane bewusst Ruhephasen ein.';
    default: return 'Deine Resilienz wird noch kalibriert. Sobald genug Tage mit Stress- und Erholungsdaten vorliegen, erscheint deine Stufe hier.';
  }
}
