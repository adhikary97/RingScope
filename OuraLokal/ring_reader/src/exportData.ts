import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import * as store from './ouraStore';
import { registerPlugin } from '@capacitor/core';
import { ladePerfLog } from './perfLog';
import { ladeCrashLog } from './crashWache';

export const BUILD_STEMPEL = 'ring_reader v2.0 (public handover)';

const HISTORY_FILE = 'oura_history.ndjson';
const COMPUTED_FILE = 'oura_computed.json';

export interface ExportResult {
  ok: boolean;

  message: string;
}

async function shareFile(path: string, title: string, dialogTitle: string): Promise<ExportResult> {

  try {
    await Filesystem.stat({ directory: Directory.Data, path });
  } catch {
    return { ok: false, message: `❌ „${path}“ ist noch nicht vorhanden — bitte zuerst den Ring auslesen.` };
  }

  const { uri } = await Filesystem.getUri({ directory: Directory.Data, path });

  try {
    await Share.share({ title, url: uri, dialogTitle });
    return { ok: true, message: `✅ „${title}“ geteilt.` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);

    if (/cancel|abort|dismiss/i.test(msg)) return { ok: true, message: '' };
    return { ok: false, message: `❌ Teilen fehlgeschlagen: ${msg}` };
  }
}

export function exportHistory(): Promise<ExportResult> {
  return shareFile(HISTORY_FILE, 'Oura Rohdaten (Historie)', 'Rohdaten teilen');
}

export function exportComputed(): Promise<ExportResult> {
  return shareFile(COMPUTED_FILE, 'Oura berechnete Werte', 'Berechnete Werte teilen');
}

export async function exportDebugBericht(): Promise<ExportResult> {
  const { json, marke } = await baueDebugBerichtJson();
  return shareText(json, `oura_debug_${marke}.json`, 'Oura Debug-Bericht', 'Debug-Bericht teilen');
}

export async function baueDebugBerichtJson(): Promise<{ json: string; marke: string }> {
  const [comp, syncLog, laeufe, cursor, marker, bestaetigt, absturzLog, whrTagVersuche] = await Promise.all([
    store.loadComputed(), store.getSyncLog(), ladePerfLog(),
    store.getCursor(), store.getHrRebuildAttempt(), store.getConfirmedActivities(),
    ladeCrashLog(), store.getWhrTagVersuche(),
  ]);
  const naechte = Object.fromEntries(Object.entries(comp.nights).map(([k, n]) => [k, {
    fp: n.fp, at: n.at, quelle: n.sleepSource ?? 'ble',
    schlaf: !!n.sleep, v2: !!n.sleepV2, notiz: n.sleepNote,
  }]));
  const a = comp.activities;

  const leseJson = async (pfad: string): Promise<Record<string, unknown> | null> => {
    try {
      const r = await Filesystem.readFile({ path: pfad, directory: Directory.Data, encoding: Encoding.UTF8 });
      return JSON.parse(r.data as string) as Record<string, unknown>;
    } catch { return null; }
  };
  const [memJetzt, memVorher] = await Promise.all([leseJson('oura_mem_last.json'), leseJson('oura_mem_prev.json')]);

  const leseJsonRoh = async (pfad: string): Promise<unknown> => {
    try {
      const r = await Filesystem.readFile({ path: pfad, directory: Directory.Data, encoding: Encoding.UTF8 });
      return JSON.parse(r.data as string) as unknown;
    } catch { return null; }
  };
  const [nativListe, nativPhaseJetzt, mkDiag, mkMetrik, recheneinheiten] = await Promise.all([
    leseJsonRoh('oura_nativ_absturz.json'), leseJsonRoh('oura_nativ_phase.json'),
    leseJsonRoh('oura_metrickit_diag.json'), leseJsonRoh('oura_metrickit_metrik.json'), store.getCoremlEinheiten(),
  ]);
  interface NativMarker { stufe?: string; modell?: string; einheiten?: string; seit?: string; formen?: unknown; footprintMB?: number; availableMB?: number; proben?: number[][] }
  interface NativEintrag { art?: string; gefunden?: string; marker?: NativMarker; text?: string }
  const nativ: NativEintrag[] = Array.isArray(nativListe) ? (nativListe as NativEintrag[]) : [];

  const mitSignal = new Set(nativ.filter((n) => n.art === 'signal' || n.art === 'exception').map((n) => n.gefunden));
  const nativKurz = (n: NativEintrag) => {
    if (n.art === 'stufe-hinterlassen') {
      const m = n.marker ?? {}; const p = m.proben ?? []; const letzte = p[p.length - 1];
      const maxFp = p.reduce((a, x) => Math.max(a, x[1] ?? 0), m.footprintMB ?? 0);
      return {
        art: n.art, gefunden: n.gefunden, stufe: m.stufe, modell: m.modell, einheiten: m.einheiten, seit: m.seit, formen: m.formen,
        footprintBeiStufenbeginnMB: m.footprintMB, budgetBeiStufenbeginnMB: m.availableMB,
        letzteProbe: letzte ? { at: new Date(letzte[0] * 1000).toISOString(), footprintMB: letzte[1], availableMB: letzte[2] } : null,
        maxFootprintMB: maxFp, proben: p.length,
        diagnose: mitSignal.has(n.gefunden)
          ? `App-Prozess starb in nativer Stufe „${m.stufe}" (${m.modell}, Einheiten ${m.einheiten}) durch ein Signal — Details im signal-/exception-Eintrag desselben Neustarts`
          : `App-Prozess endete in nativer Stufe „${m.stufe}" (${m.modell}, Einheiten ${m.einheiten}) OHNE Signal-Aufzeichnung → Beendigung von außen (SIGKILL-Klasse: Speicherlimit/Watchdog/System)`,
      };
    }
    return { art: n.art, gefunden: n.gefunden, kopf: (n.text ?? '').split('\n').slice(0, 2).join(' · '), text: n.text };
  };
  const ts = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : NaN);
  const curStart = ts(memJetzt?.appStartedAt);
  const prevStart = ts(memVorher?.appStartedAt), prevEnde = ts(memVorher?.at);

  const absturzLogMitProzess = absturzLog.map((e) => {
    const seit = ts((e as { seit?: string }).seit), entdeckt = ts((e as { entdeckt?: string }).entdeckt);
    let prozess = 'unbekannt (keine Speicher-Wache)';
    if ((e as { phase?: string }).phase === 'js-fehler') prozess = 'kein Prozess-Tod (JS-Fehler im laufenden Kontext)';
    else if (Number.isFinite(curStart) && Number.isFinite(seit)) {
      if (seit >= curStart) prozess = 'WebContent-Prozess (JS) getötet — App-Prozess lief weiter';
      else if (Number.isFinite(entdeckt) && entdeckt >= curStart) prozess = 'App-Prozess beendet/neu gestartet';
      else if (Number.isFinite(prevStart) && seit >= prevStart && Number.isFinite(prevEnde) && entdeckt <= prevEnde + 5000)
        prozess = 'WebContent-Prozess (JS) getötet — im vorherigen App-Prozess';
      else if (Number.isFinite(prevStart) && seit < prevStart && Number.isFinite(entdeckt) && entdeckt >= prevStart)
        prozess = 'App-Prozess beendet/neu gestartet (vor dem vorherigen Prozess)';
      else prozess = 'älterer Eintrag — nicht mehr bestimmbar';
    }

    const passend = nativ.filter((n) => {
      const g = ts(n.gefunden);
      return Number.isFinite(g) && Number.isFinite(seit) && g >= seit && g <= (Number.isFinite(entdeckt) ? entdeckt : g) + 10000;
    }).map(nativKurz);
    return { ...e, prozess, ...(passend.length ? { nativ: passend } : {}) };
  });
  const bericht = {
    erstellt: new Date().toISOString(),
    computeVersion: store.COMPUTE_VERSION,

    buildStempel: BUILD_STEMPEL,

    absturzLog: absturzLogMitProzess,

    speicher: { jetzt: memJetzt, vorherigerProzess: memVorher },

    nativ: {
      recheneinheiten,
      absturzliste: nativ.map(nativKurz),
      phaseJetzt: nativPhaseJetzt,
      metricKit: { diagnosen: mkDiag, metriken: mkMetrik },
    },

    historie: store.getHistoryMeta(),
    kaltLauf: await store.leseKaltZustand(),
    ringZeiger: cursor,
    hfRekonstruktionsMarker: marker,

    whrTagVersuche,
    bestaetigteAktivitaeten: bestaetigt.length,
    aktivitaeten: a ? {
      fp: a.fp, at: a.at, workouts: a.workouts.length,
      tagesAbdruecke: a.dayFps ?? null,
      hrCachePunkte: a.hrCache?.points.length ?? 0,
      wasserzeichenMs: a.hrCache?.watermarkMs ?? null,
      diagnose: a.note,
    } : null,
    schritte: comp.steps ? { fp: comp.steps.fp, at: comp.steps.at, tage: Object.keys(comp.steps.days).length } : null,
    stress: comp.stress ? { fp: comp.stress.fp, at: comp.stress.at, tage: Object.keys(comp.stress.days).length } : null,
    trainingsbelastung: comp.trainingStress ? { fp: comp.trainingStress.fp, at: comp.trainingStress.at } : null,
    naechte,
    rechenLaeufe: laeufe,
    syncProtokoll: syncLog,
  };

  const jetzt = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const marke = `${jetzt.getFullYear()}${p2(jetzt.getMonth() + 1)}${p2(jetzt.getDate())}-${p2(jetzt.getHours())}${p2(jetzt.getMinutes())}`;
  return { json: JSON.stringify(bericht, null, 1), marke };
}

interface PdfExportPlugin { render(o: { html: string; filename: string }): Promise<{ path: string; bytes: number; height: number }> }
const PdfExport = registerPlugin<PdfExportPlugin>('PdfExport');
export async function exportWochenberichtPdf(html: string, stempel: string): Promise<ExportResult & { bytes?: number }> {
  const filename = `oura_wochenbericht_${stempel}.pdf`;
  let bytes = 0;
  try { bytes = (await PdfExport.render({ html, filename })).bytes; }
  catch (e) { return { ok: false, message: `❌ PDF nicht erzeugt: ${e instanceof Error ? e.message : String(e)}` }; }
  const r = await shareFile(filename, 'Oura Wochenbericht', 'Wochenbericht teilen');
  return { ...r, bytes };
}

export async function exportBildPng(html: string, stempel: string, width = 420): Promise<ExportResult & { bytes?: number }> {
  const filename = `oura_karte_${stempel}.png`;
  let bytes = 0;
  try { bytes = (await (PdfExport as unknown as { renderPng: (o: { html: string; filename: string; width: number }) => Promise<{ bytes: number }> }).renderPng({ html, filename, width })).bytes; }
  catch (e) { return { ok: false, message: `❌ Bild nicht erzeugt: ${e instanceof Error ? e.message : String(e)}` }; }
  const r = await shareFile(filename, 'Ring Reader — Karte', 'Als Bild teilen');
  return { ...r, bytes };
}

export async function exportNutzerdaten(mitSchluessel = false): Promise<ExportResult> {
  const { json, anzahl } = await store.exportNutzerdatenJson(mitSchluessel);
  const jetzt = new Date(); const p2 = (n: number) => String(n).padStart(2, '0');
  const marke = `${jetzt.getFullYear()}${p2(jetzt.getMonth() + 1)}${p2(jetzt.getDate())}-${p2(jetzt.getHours())}${p2(jetzt.getMinutes())}`;
  const r = await shareText(json, `oura_nutzerdaten_${marke}.json`, 'Oura Nutzerdaten', 'Nutzerdaten sichern');
  return r.ok ? { ...r, message: `${r.message ?? ''} ${anzahl} Datensätze`.trim() } : r;
}

export async function shareText(content: string, filename: string, title: string, dialogTitle: string): Promise<ExportResult> {
  try {
    await Filesystem.writeFile({ directory: Directory.Data, path: filename, data: content, encoding: Encoding.UTF8 });
  } catch (e) {
    return { ok: false, message: `❌ Schreiben fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}` };
  }
  return shareFile(filename, title, dialogTitle);
}
