import { registerPlugin } from '@capacitor/core';
import type { DayHead, RingData } from './types';

export interface WidgetDaten {
  datum: string; tagesform: number | null; schlaf: number | null; aktivitaet: number | null;
  ruhepuls: number | null; hrv: number | null; schritte: number | null; standMs: number;
}
interface WidgetBridgePlugin {
  schreiben(o: { json: string }): Promise<{ ok: boolean; pfad?: string; grund?: string }>;
  status(): Promise<{ gruppen: string[]; pfad: string }>;
}
const Plugin = registerPlugin<WidgetBridgePlugin>('WidgetBridge');

const rund = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : Math.round(v));

export function widgetDatenAus(index: DayHead[], days: Record<string, RingData>, jetztMs = Date.now()): WidgetDaten | null {
  for (let i = index.length - 1; i >= 0; i--) {
    const h = index[i];
    if (h.readiness == null && h.sleep == null && h.activity == null) continue;
    const [y, m, d] = h.date.split('-').map(Number);
    const datum = new Date(y, m - 1, d).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
    return {
      datum, tagesform: rund(h.readiness), schlaf: rund(h.sleep), aktivitaet: rund(h.activity),
      ruhepuls: rund(h.resting_hr), hrv: rund(h.hrv_ms), schritte: rund(days[h.date]?.insights?.steps ?? null), standMs: jetztMs,
    };
  }
  return null;
}

let zuletztJson = '';
export async function aktualisiereWidget(d: WidgetDaten): Promise<void> {
  const json = JSON.stringify({ ...d, standMs: 0 });
  if (json === zuletztJson) return;
  zuletztJson = json;
  try {
    const r = await Plugin.schreiben({ json: JSON.stringify(d) });
    if (!r.ok) console.warn(`[Widget] nicht geschrieben: ${r.grund ?? '?'}`);
  } catch {  }
}
