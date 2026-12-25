
import { fetchCloudWorkouts } from './ouraCloud';
import * as store from './ouraStore';
import { istGleichesWorkout } from './aadHistory';

const NORM_NAME_TO_ID: Record<string, number> = {
  badminton: 1, boxing: 2, crosscountryskiing: 3, crosstraining: 4, cycling: 5,
  dancing: 6, elliptical: 7, strengthtraining: 8, hockey: 9, pilates: 10,
  rowing: 11, running: 12, swimming: 13, walking: 14, yoga: 15, golf: 16,
  tennis: 17, climbing: 18, downhillskiing: 19, snowboarding: 20, hiking: 21,
  horsebackriding: 22, volleyball: 23, basketball: 24, footballamerican: 25,
  soccer: 26, baseball: 27, coreexercise: 28, cricket: 29, hiit: 30, diving: 31,
  fitnessclass: 32, floorball: 33, gymnastics: 34, handball: 35, housework: 36,
  iceskating: 37, jumpingrope: 38, martialarts: 39, flexibility: 40,
  mountainbiking: 41, nordicwalking: 42, orienteering: 43, paddlesports: 44,
  pickleball: 45, rollerblading: 46, squash: 47, stairexercise: 48,
  stretching: 49, surfing: 50, waterfitness: 51, yardwork: 52, padel: 53,
  finnishbaseball: 54, archery: 55, bowling: 56, disksports: 57, lacrosse: 58,
  rugby: 59, softball: 60, racquetball: 61, tabletennis: 62, fishing: 63,
  hunting: 64, sailing: 65, wrestling: 66, kettlebell: 67, kitesurfing: 68,
  skateboarding: 69, kiteskiing: 70, rollerskiing: 71, snowshoeing: 72,
  windsurfing: 73, taichi: 74, trampoline: 75, hulahoop: 76, musicalinstrument: 77,
  motorsport: 78, cardiovascularexercise: 79, virtualreality: 80, barre: 81,

  americanfootball: 25, weighttraining: 8, weightlifting: 8, coretraining: 28,
  highintensityintervaltraining: 30, indoorcycling: 5, spinning: 5, mountainbike: 41,
  cardio: 79, football: 26, ellipticaltrainer: 7, tabletop: 62,
};

const normActivity = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function ouraActivityToId(activity: string): number | null {
  const id = NORM_NAME_TO_ID[normActivity(activity)];
  return id === undefined ? null : id;
}

function dayMidnightMs(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}
function msToStartMin(ms: number, day: string): number {
  return Math.round((ms - dayMidnightMs(day)) / 60000);
}
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(y, m - 1, d + n, 12, 0, 0, 0);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

function overlapMin(aS: number, aE: number, bS: number, bE: number): number {
  return Math.min(aE, bE) - Math.max(aS, bS);
}

const MATCH_TOLERANCE_MIN = 15;

export interface SeedResult {

  mapped: number;

  added: number;

  matchedOurs: number;

  skipped: number;

  unmapped: number;

  note: string;
}

export async function seedConfirmedFromCloud(
  detectedWorkouts: readonly store.StoredWorkout[],
  opts?: { startDate?: string; endDate?: string },
): Promise<SeedResult> {
  const token = (await store.getOuraToken()).trim();
  if (!token) throw new Error('Kein Oura-Token hinterlegt (Profil → Oura-Cloud).');

  const detDays = [...new Set(detectedWorkouts.map((w) => w.day))].sort();
  const heute = (() => {
    const t = new Date();
    const p = (x: number) => String(x).padStart(2, '0');
    return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
  })();
  const startDate = opts?.startDate ?? detDays[0] ?? addDays(heute, -30);

  const endDate = opts?.endDate ?? addDays(detDays[detDays.length - 1] ?? heute, 1);

  const cloud = await fetchCloudWorkouts(token, startDate, endDate);

  const existing = await store.getConfirmedActivities();
  const next = [...existing];
  let mapped = 0, added = 0, matchedOurs = 0, skipped = 0, unmapped = 0;

  for (const cw of cloud) {
    const bid = ouraActivityToId(cw.activity);
    if (bid == null) { unmapped++; continue; }
    mapped++;

    const cStart = msToStartMin(cw.startMs, cw.day);
    const cEnd = msToStartMin(cw.endMs, cw.day);

    let best: store.StoredWorkout | null = null;
    let bestOv = -Infinity;
    for (const w of detectedWorkouts) {
      if (w.day !== cw.day) continue;
      const ov = overlapMin(w.startMin - MATCH_TOLERANCE_MIN, w.endMin + MATCH_TOLERANCE_MIN, cStart, cEnd);
      if (ov > 0 && ov > bestOv) { bestOv = ov; best = w; }
    }

    const built: store.ConfirmedActivity = best
      ? {
        day: cw.day, startMin: best.startMin, durationMin: best.durationMin,
        behaviorId: bid, ringMet: best.ringMet ?? 0, at: Date.now(),
      }
      : {
        day: cw.day, startMin: cStart, durationMin: Math.max(10, cEnd - cStart),
        behaviorId: bid, ringMet: 0, at: Date.now(),
      };

    const schonDa = next.some((c) => istGleichesWorkout(c, { day: built.day, startMin: built.startMin }));
    if (schonDa) { skipped++; continue; }
    next.push(built);
    added++;
    if (best) matchedOurs++;
  }

  if (added > 0) await store.setConfirmedActivities(next);

  const note = added > 0
    ? `${added} aus Oura-Cloud übernommen (${matchedOurs} zu erkannten Aktivitäten zugeordnet)`
      + (skipped ? ` · ${skipped} bereits vorhanden` : '')
    : (mapped > 0
      ? `Nichts Neues — ${skipped} bereits vorhanden`
      : 'Keine Oura-Workouts im Zeitraum gefunden');

  return { mapped, added, matchedOurs, skipped, unmapped, note };
}
