import { fetchCloudStress } from './ouraCloud';
import * as store from './ouraStore';

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(y, m - 1, d + n, 12, 0, 0, 0);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}
function todayStr(): string {
  const t = new Date();
  const p = (x: number) => String(x).padStart(2, '0');
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

const KONTO_ANFANG = '2016-01-01';

export interface StressSeedResult {

  fetched: number;

  withMinutes: number;

  earliest: string | null;
  latest: string | null;

  note: string;
}

export async function seedStressFromCloud(
  opts?: { startDate?: string; endDate?: string },
): Promise<StressSeedResult> {
  const token = (await store.getOuraToken()).trim();
  if (!token) throw new Error('Kein Oura-Token hinterlegt (Profil → Oura-Cloud).');

  const heute = todayStr();
  const startDate = opts?.startDate ?? KONTO_ANFANG;

  const endDate = opts?.endDate ?? addDays(heute, 1);

  const cloud = await fetchCloudStress(token, startDate, endDate);

  const existing = await store.getCloudStress();
  const next = { ...existing };
  let fetched = 0, withMinutes = 0;
  let earliest: string | null = null, latest: string | null = null;
  for (const [day, cs] of cloud) {
    next[day] = { stressMin: cs.stressMin, restoredMin: cs.restoredMin, daySummary: cs.daySummary };
    fetched++;
    if (cs.stressMin > 0 || cs.restoredMin > 0) withMinutes++;
    if (earliest === null || day < earliest) earliest = day;
    if (latest === null || day > latest) latest = day;
  }
  if (fetched > 0) await store.setCloudStress(next);

  const spanne = earliest && latest ? ` (${earliest} bis ${latest})` : '';
  const note = fetched > 0
    ? `${fetched} Tage aus Oura-Cloud geholt${spanne} · ${withMinutes} mit Stress-/Ruhe-Minuten. Dauerhaft gespeichert — bleibt nach dem Abo-Ende erhalten.`
    : 'Keine Stress-Daten im Konto gefunden';
  return { fetched, withMinutes, earliest, latest, note };
}
