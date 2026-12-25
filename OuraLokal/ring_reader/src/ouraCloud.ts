import { CapacitorHttp } from '@capacitor/core';
import type { SleepSummary } from './sleepnet';

export interface CloudNight {
  date: string;
  summary: SleepSummary;
  hrSleep: number | null;
  hrvMs: number | null;
  breathMin: number | null;
  tempDevC: number | null;
  score: number | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function cloudSessionToSummary(s: Record<string, unknown>): SleepSummary | null {
  const start = Date.parse(String(s.bedtime_start));
  const end = Date.parse(String(s.bedtime_end));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const hyp = typeof s.sleep_phase_30_sec === 'string' ? s.sleep_phase_30_sec : '';
  const sec = (k: string) => num(s[k]) ?? 0;

  let onset = hyp.search(/[123]/);
  if (onset < 0) onset = hyp.length;
  let wasoEpochs = 0, wakeCount = 0, inWake = false;
  for (let i = onset; i < hyp.length; i++) {
    if (hyp[i] === '4') { wasoEpochs++; if (!inWake) { wakeCount++; inWake = true; } }
    else inWake = false;
  }

  return {
    epochSec: 30,
    hypnogram: hyp,
    stagesH: {
      deep: sec('deep_sleep_duration') / 3600,
      light: sec('light_sleep_duration') / 3600,
      rem: sec('rem_sleep_duration') / 3600,
      awake: sec('awake_time') / 3600,
    },
    timeInBedH: sec('time_in_bed') / 3600,
    totalSleepH: sec('total_sleep_duration') / 3600,
    efficiencyPct: num(s.efficiency) ?? 0,
    latencyMin: Math.round(sec('latency') / 60),
    wakeCount,
    wasoMin: Math.round(wasoEpochs * 0.5),
    bedStartMs: start,
    bedEndMs: end,
  };
}

export interface CloudWorkout {
  day: string;
  activity: string;
  source: string | null;
  startMs: number;
  endMs: number;
}

interface HttpLike { status: number; data: unknown }
async function apiGet(token: string, ep: string, startDate: string, endDate: string): Promise<Record<string, unknown>[]> {
  const res = (await CapacitorHttp.get({
    url: `https://api.ouraring.com/v2/usercollection/${ep}`,
    params: { start_date: startDate, end_date: endDate },
    headers: { Authorization: `Bearer ${token}` },
    readTimeout: 20000, connectTimeout: 20000,
  })) as unknown as HttpLike;
  if (res.status === 401) throw new Error('Oura-Token ungültig oder abgelaufen (401).');
  if (res.status !== 200) throw new Error(`Oura-Cloud HTTP ${res.status}`);
  const body = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  const data = (body as { data?: unknown })?.data;
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

export async function fetchCloudNights(token: string, startDate: string, endDate: string): Promise<Map<string, CloudNight>> {
  const [sessions, daily] = await Promise.all([
    apiGet(token, 'sleep', startDate, endDate),
    apiGet(token, 'daily_sleep', startDate, endDate).catch(() => [] as Record<string, unknown>[]),
  ]);
  const scoreByDay = new Map<string, number>();
  for (const d of daily) { const day = String(d.day); const sc = num(d.score); if (sc != null) scoreByDay.set(day, sc); }

  const out = new Map<string, CloudNight>();
  for (const s of sessions) {
    if (s.type !== 'long_sleep' && s.type !== 'sleep') continue;
    const day = String(s.day);
    const summary = cloudSessionToSummary(s);
    if (!summary) continue;
    const prev = out.get(day);
    if (prev && prev.summary.totalSleepH >= summary.totalSleepH) continue;
    const readiness = (s.readiness as Record<string, unknown> | undefined) ?? undefined;
    out.set(day, {
      date: day, summary,
      hrSleep: num(s.average_heart_rate),
      hrvMs: num(s.average_hrv),
      breathMin: num(s.average_breath),
      tempDevC: readiness ? num(readiness.temperature_deviation) : null,
      score: scoreByDay.get(day) ?? null,
    });
  }
  return out;
}

export interface CloudStressDay {
  day: string;
  stressMin: number;
  restoredMin: number;
  daySummary: string | null;
}

export async function fetchCloudStress(token: string, startDate: string, endDate: string): Promise<Map<string, CloudStressDay>> {
  const out = new Map<string, CloudStressDay>();
  let nextToken: string | null = null;
  let seiten = 0;
  do {
    const params: Record<string, string> = { start_date: startDate, end_date: endDate };
    if (nextToken) params.next_token = nextToken;
    const res = (await CapacitorHttp.get({
      url: 'https://api.ouraring.com/v2/usercollection/daily_stress',
      params,
      headers: { Authorization: `Bearer ${token}` },
      readTimeout: 20000, connectTimeout: 20000,
    })) as unknown as HttpLike;
    if (res.status === 401) throw new Error('Oura-Token ungültig oder abgelaufen (401).');
    if (res.status !== 200) throw new Error(`Oura-Cloud HTTP ${res.status}`);
    const body = (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as { data?: unknown; next_token?: unknown };
    const rows = Array.isArray(body?.data) ? (body.data as Record<string, unknown>[]) : [];
    for (const r of rows) {
      const day = String(r.day);
      if (!day || day === 'undefined') continue;
      const sh = num(r.stress_high);
      const rh = num(r.recovery_high);
      out.set(day, {
        day,
        stressMin: sh != null && sh > 0 ? Math.round(sh / 60) : 0,
        restoredMin: rh != null && rh > 0 ? Math.round(rh / 60) : 0,
        daySummary: typeof r.day_summary === 'string' ? r.day_summary : null,
      });
    }
    const nt = body?.next_token;
    nextToken = typeof nt === 'string' && nt ? nt : null;
  } while (nextToken && ++seiten < 200);
  return out;
}

export async function fetchCloudWorkouts(token: string, startDate: string, endDate: string): Promise<CloudWorkout[]> {
  const rows = await apiGet(token, 'workout', startDate, endDate);
  const out: CloudWorkout[] = [];
  for (const w of rows) {
    const start = Date.parse(String(w.start_datetime));
    const end = Date.parse(String(w.end_datetime));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    out.push({
      day: String(w.day),
      activity: typeof w.activity === 'string' ? w.activity : '',
      source: typeof w.source === 'string' ? w.source : null,
      startMs: start, endMs: end,
    });
  }
  return out;
}
