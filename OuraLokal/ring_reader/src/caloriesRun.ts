import type { RingRecord } from './ouraFraming.ts';
import { caloriesFromMet, type CalorieBreakdown, type CalProfile } from './calories.ts';
import { DEFAULT_PROFILE } from './ouraBuild.ts';

export interface CaloriesDay extends CalorieBreakdown { date: string }
export interface CaloriesResultOk {
  status: 'ok';
  source: 'met+bmr';
  days: CaloriesDay[];
}
export type CaloriesOutcome =
  | CaloriesResultOk
  | { status: 'no-data'; message: string };

const TAG_ACTIVITY = 0x50;

const dayKey = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function computeCaloriesFromRecords(
  records: RingRecord[],
  profile: CalProfile = DEFAULT_PROFILE,
): CaloriesOutcome {
  const byDay = new Map<string, number[]>();
  for (const r of records) {
    if (r.tag !== TAG_ACTIVITY || r.tEventMs === null || !r.decoded) continue;
    const met = (r.decoded as Record<string, unknown>).met as number[] | undefined;
    if (!met || met.length === 0) continue;
    const k = dayKey(r.tEventMs);
    const arr = byDay.get(k) ?? byDay.set(k, []).get(k)!;
    for (let i = 0; i < met.length; i++) arr.push(met[i]);
  }

  if (byDay.size === 0) {
    return {
      status: 'no-data',
      message: 'Keine Aktivitäts-MET-Records (0x50) in der Historie. Der Ring liefert sie beim Sync — '
        + 'nach etwas Tragezeit erneut synchronisieren.',
    };
  }

  const days: CaloriesDay[] = [...byDay.entries()]
    .map(([date, bins]) => ({ date, ...caloriesFromMet(bins, profile) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return { status: 'ok', source: 'met+bmr', days };
}
