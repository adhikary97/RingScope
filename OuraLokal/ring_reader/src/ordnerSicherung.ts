
import { registerPlugin } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory } from '@capacitor/filesystem';
import * as store from './ouraStore';

export interface SicherungLetzte { zeitMs: number; dateien: string[]; bytes: number; fehler: string[] }
export interface SicherungStatus { gewaehlt: boolean; ordner?: string; pfad?: string; erreichbar?: boolean; letzte?: SicherungLetzte }
export interface SicherungDatei { name: string; praefix: string; text?: string; quelle?: string; behalten?: number }
export interface SicherungErgebnis { geschrieben: string[]; geloescht: number; bytes: number; fehler: string[]; ordner: string }
interface OrdnerSicherungPlugin {
  ordnerWaehlen(): Promise<{ gewaehlt?: boolean; abgebrochen?: boolean; ordner?: string; pfad?: string }>;
  status(): Promise<SicherungStatus>;
  schreiben(o: { dateien: SicherungDatei[]; behalten: number }): Promise<SicherungErgebnis>;
  vergessen(): Promise<{ ok: boolean }>;
}
const Plugin = registerPlugin<OrdnerSicherungPlugin>('OrdnerSicherung');

export interface SicherungEinstellungen {
  aktiv: boolean; rohdaten: boolean; mitSchluessel: boolean;
  letzteMs: number; letzteRohdatenMs: number; letzterFehler?: string;
}
const KEY = 'oura_sicherung_v1';
export const SICHERUNG_STANDARD: SicherungEinstellungen = { aktiv: false, rohdaten: false, mitSchluessel: false, letzteMs: 0, letzteRohdatenMs: 0 };

export async function ladeSicherungEinstellungen(): Promise<SicherungEinstellungen> {
  try {
    const v = (await Preferences.get({ key: KEY })).value;
    if (!v) return { ...SICHERUNG_STANDARD };
    return { ...SICHERUNG_STANDARD, ...(JSON.parse(v) as Partial<SicherungEinstellungen>) };
  } catch { return { ...SICHERUNG_STANDARD }; }
}
export async function speichereSicherungEinstellungen(e: SicherungEinstellungen): Promise<void> {
  await Preferences.set({ key: KEY, value: JSON.stringify(e) });
}
export async function sicherungStatus(): Promise<SicherungStatus | null> {
  try { return await Plugin.status(); } catch { return null; }
}
export async function sicherungOrdnerWaehlen(): Promise<SicherungStatus | null> {
  const r = await Plugin.ordnerWaehlen();
  if (r.abgebrochen || !r.gewaehlt) return null;
  return sicherungStatus();
}
export async function sicherungVergessen(): Promise<void> { try { await Plugin.vergessen(); } catch {  } }

export const SICHERUNG_KLEIN_MIN_MS = 60 * 60_000;
export const SICHERUNG_ROHDATEN_MIN_MS = 24 * 3600_000;

export function faelligeSicherung(e: SicherungEinstellungen, jetztMs: number, erzwingen = false): { klein: boolean; rohdaten: boolean } {
  const klein = erzwingen || jetztMs - e.letzteMs >= SICHERUNG_KLEIN_MIN_MS;
  const rohdaten = e.rohdaten && (erzwingen || jetztMs - e.letzteRohdatenMs >= SICHERUNG_ROHDATEN_MIN_MS);
  return { klein, rohdaten };
}
export function sicherungsStempel(ms: number): { minute: string; tag: string } {
  const d = new Date(ms); const p = (n: number) => String(n).padStart(2, '0');
  const tag = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return { tag, minute: `${tag}_${p(d.getHours())}${p(d.getMinutes())}` };
}
export function sicherungsDateien(
  faellig: { klein: boolean; rohdaten: boolean }, jetztMs: number,
  nutzerdatenJson: string | null, computedUri: string | null, historyUri: string | null,
): SicherungDatei[] {
  const st = sicherungsStempel(jetztMs); const out: SicherungDatei[] = [];
  if (faellig.klein) {
    if (nutzerdatenJson != null) out.push({ name: `oura_nutzerdaten_${st.minute}.json`, praefix: 'oura_nutzerdaten_', text: nutzerdatenJson });
    if (computedUri) out.push({ name: `oura_computed_${st.minute}.json`, praefix: 'oura_computed_', quelle: computedUri });
  }
  if (faellig.rohdaten && historyUri) out.push({ name: `oura_history_${st.tag}.ndjson`, praefix: 'oura_history_', quelle: historyUri, behalten: 2 });
  return out;
}

export interface AutoSicherungResultat { status: SicherungStatus | null; ergebnis?: SicherungErgebnis; uebersprungen?: string }

export async function autoSicherung(grund: 'sync' | 'start' | 'manuell'): Promise<AutoSicherungResultat> {
  const e = await ladeSicherungEinstellungen();
  const erzwingen = grund === 'manuell';
  if (!e.aktiv && !erzwingen) return { status: null, uebersprungen: 'inaktiv' };
  const st = await sicherungStatus();
  if (!st?.gewaehlt) return { status: st, uebersprungen: 'kein Ordner gewählt' };
  const jetzt = Date.now();
  const faellig = faelligeSicherung(e, jetzt, erzwingen);
  if (!faellig.klein && !faellig.rohdaten) return { status: st, uebersprungen: 'nicht fällig' };
  try {
    const nutzer = faellig.klein ? (await store.exportNutzerdatenJson(e.mitSchluessel)).json : null;
    const uri = async (path: string): Promise<string | null> => {
      try { return (await Filesystem.getUri({ directory: Directory.Data, path })).uri; } catch { return null; }
    };
    const dateien = sicherungsDateien(faellig, jetzt, nutzer, faellig.klein ? await uri('oura_computed.json') : null, faellig.rohdaten ? await uri('oura_history.ndjson') : null);
    const r = await Plugin.schreiben({ dateien, behalten: 3 });
    const neu: SicherungEinstellungen = { ...e };
    if (faellig.klein && r.geschrieben.some((n) => n.startsWith('oura_nutzerdaten_'))) neu.letzteMs = jetzt;
    if (faellig.rohdaten && r.geschrieben.some((n) => n.startsWith('oura_history_'))) neu.letzteRohdatenMs = jetzt;
    neu.letzterFehler = r.fehler.length ? r.fehler.join(' · ') : undefined;
    await speichereSicherungEinstellungen(neu);
    console.log(`[Sicherung] ${grund}: ${r.geschrieben.length} Dateien, ${Math.round(r.bytes / 1024)} KB → ${r.ordner}${r.fehler.length ? ` · Fehler: ${neu.letzterFehler}` : ''}`);
    return { status: await sicherungStatus(), ergebnis: r };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await speichereSicherungEinstellungen({ ...e, letzterFehler: msg });
    console.warn(`[Sicherung] ${grund} fehlgeschlagen: ${msg}`);
    return { status: st, uebersprungen: msg };
  }
}
