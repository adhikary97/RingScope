import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import type { DayHead, RingData } from './types';

export interface NotifyEinstellungen { akku: boolean; sync: boolean; bettzeit: boolean }
const K_NOTIFY = 'oura_notify_v1';
export const NOTIFY_DEFAULT: NotifyEinstellungen = { akku: true, sync: true, bettzeit: false };
const IDS = { akku: 7101, sync: 7102, bettzeit: 7103 };
export const SYNC_ERINNERUNG_H = 36;
export const AKKU_WARN_PCT = 20;

export async function getNotifyEinstellungen(): Promise<NotifyEinstellungen> {
  const v = (await Preferences.get({ key: K_NOTIFY })).value;
  if (!v) return { ...NOTIFY_DEFAULT };
  try { return { ...NOTIFY_DEFAULT, ...(JSON.parse(v) as Partial<NotifyEinstellungen>) }; } catch { return { ...NOTIFY_DEFAULT }; }
}
export async function setNotifyEinstellungen(e: NotifyEinstellungen): Promise<void> {
  await Preferences.set({ key: K_NOTIFY, value: JSON.stringify(e) });
}

export function akkuRestStunden(index: DayHead[]): number | null {
  const pts: { t: number; pct: number }[] = [];
  for (const h of index.slice(-10)) {
    if (h.battery_pct == null) continue;
    const [y, m, d] = h.date.split('-').map(Number);
    pts.push({ t: new Date(y, m - 1, d, 12).getTime() / 3600_000, pct: h.battery_pct });
  }
  if (pts.length < 2) return null;

  let start = pts.length - 1;
  while (start > 0 && pts[start - 1].pct >= pts[start].pct) start--;
  const seg = pts.slice(start);
  if (seg.length < 2) return null;
  const n = seg.length, mt = seg.reduce((a, p) => a + p.t, 0) / n, mp = seg.reduce((a, p) => a + p.pct, 0) / n;
  const slope = seg.reduce((a, p) => a + (p.t - mt) * (p.pct - mp), 0) / seg.reduce((a, p) => a + (p.t - mt) ** 2, 0);
  if (!(slope < -0.01)) return null;
  const rest = seg[n - 1].pct / -slope;
  return Number.isFinite(rest) ? Math.round(rest) : null;
}

export function bettzeitMittelMin(index: DayHead[], days: Record<string, RingData>): number | null {
  const xs: number[] = [];
  for (const h of index.slice(-14)) {
    const b = days[h.date]?.sleep.bedtime;
    if (!b) continue;
    const [hh, mm] = b.split(':').map(Number);
    let min = hh * 60 + mm - 18 * 60; if (min < 0) min += 1440;
    xs.push(min);
  }
  if (xs.length < 5) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round(((mean + 18 * 60) % 1440));
}

export interface PlanInput {
  index: DayHead[];
  days: Record<string, RingData>;
  letzterSyncMs: number | null;
}

export async function planeBenachrichtigungen(inp: PlanInput): Promise<string[]> {
  const e = await getNotifyEinstellungen();
  const geplant: string[] = [];
  try {
    if (!e.akku && !e.sync && !e.bettzeit) {
      await LocalNotifications.cancel({ notifications: Object.values(IDS).map((id) => ({ id })) });
      return geplant;
    }
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return geplant;
    await LocalNotifications.cancel({ notifications: Object.values(IDS).map((id) => ({ id })) });
    const jetzt = Date.now();
    const list: Parameters<typeof LocalNotifications.schedule>[0]['notifications'] = [];
    const neuester = inp.index[inp.index.length - 1];

    if (e.akku && neuester?.battery_pct != null && neuester.battery_pct < AKKU_WARN_PCT) {
      const rest = akkuRestStunden(inp.index);
      const at = new Date(); at.setHours(19, 0, 0, 0);
      if (at.getTime() < jetzt + 60_000) at.setTime(jetzt + 5 * 60_000);
      list.push({ id: IDS.akku, title: 'Ring laden', body: `Akku bei ${Math.round(neuester.battery_pct)} %${rest != null ? ` — etwa ${rest} h verbleibend` : ''}.`, schedule: { at } });
      geplant.push(`akku@${at.toISOString()}`);
    }

    if (e.sync && inp.letzterSyncMs) {
      const at = new Date(inp.letzterSyncMs + SYNC_ERINNERUNG_H * 3600_000);
      if (at.getTime() > jetzt) {
        list.push({ id: IDS.sync, title: 'Ring auslesen', body: `Seit ${SYNC_ERINNERUNG_H} h nicht ausgelesen — der Ring puffert nur etwa vier Wochen.`, schedule: { at } });
        geplant.push(`sync@${at.toISOString()}`);
      }
    }

    if (e.bettzeit) {
      const mittel = bettzeitMittelMin(inp.index, inp.days);
      if (mittel != null) {
        const zielMin = ((mittel - 30) + 1440) % 1440;
        list.push({ id: IDS.bettzeit, title: 'Bald Bettzeit', body: `Deine übliche Bettzeit ist gegen ${String(Math.floor(mittel / 60)).padStart(2, '0')}:${String(mittel % 60).padStart(2, '0')} Uhr.`, schedule: { on: { hour: Math.floor(zielMin / 60), minute: zielMin % 60 }, allowWhileIdle: true } });
        geplant.push(`bettzeit@${Math.floor(zielMin / 60)}:${String(zielMin % 60).padStart(2, '0')}`);
      }
    }
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch (err) {

    console.warn('Benachrichtigungen nicht geplant:', err);
  }
  return geplant;
}
