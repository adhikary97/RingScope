import type { DayHead, RingData } from './types';
import type { TagEintrag } from './ouraStore';

export interface WochenKennzahlen {
  von: string; bis: string;
  tage: number;
  tagesform: number | null; schlaf: number | null; aktivitaet: number | null;
  tstMin: number | null; effizienz: number | null; bettzeitMin: number | null; aufstehMin: number | null;
  bettzeitStreuMin: number | null;
  ruhepuls: number | null; hrv: number | null; tempAbw: number | null;
  schritte: number | null; schritteJeTag: number | null; aktivKcal: number | null; gehKm: number | null;
  workouts: number; kronen: number; kurzeNaechte: number; tempTage: number;
  besteNacht: { date: string; score: number } | null;
  tags: { label: string; n: number }[];
  perTag: { date: string; wtag: string; schlaf: number | null; tagesform: number | null; aktivitaet: number | null; tstMin: number | null; schritte: number | null }[];
}
export type BerichtArt = 'woche' | 'monat' | 'quartal' | 'jahr';
export interface Abschnitt { label: string; schlaf: number | null; tagesform: number | null; aktivitaet: number | null; tstMin: number | null; schritte: number | null; tage: number }
export interface Wochenbericht { art: BerichtArt; woche: WochenKennzahlen; vorwoche: WochenKennzahlen | null; saetze: string[]; titel: string; abschnitte: Abschnitt[] }
export const BERICHT_ART_LABEL: Record<BerichtArt, string> = { woche: 'Woche', monat: 'Monat', quartal: 'Quartal', jahr: 'Jahr' };

const WTAG = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const vonKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const mean = (xs: (number | null | undefined)[]): number | null => { const v = xs.filter((x): x is number => x != null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const sum = (xs: (number | null | undefined)[]): number | null => { const v = xs.filter((x): x is number => x != null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
const minOf = (hhmm: string | null | undefined): number | null => { if (!hhmm) return null; const [h, m] = hhmm.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };
const rel18 = (min: number) => ((min - 18 * 60) + 1440) % 1440;
const zuUhr = (relMin: number) => ((relMin + 18 * 60) % 1440);

export const hmStr = (min: number | null): string => min == null ? '—' : `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
export const uhr = (min: number | null): string => min == null ? '—' : `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
const datumKurz = (k: string) => { const d = vonKey(k); return `${d.getDate()}.${d.getMonth() + 1}.`; };

const addTage = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const keysZwischen = (von: Date, bis: Date): string[] => { const out: string[] = []; for (let d = new Date(von); d <= bis; d = addTage(d, 1)) out.push(key(d)); return out; };
const isoKw = (d: Date): { jahr: number; kw: number } => {
  const dt = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = (dt.getUTCDay() + 6) % 7; dt.setUTCDate(dt.getUTCDate() - day + 3);
  const jan4 = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4)); const kw = 1 + Math.round(((dt.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return { jahr: dt.getUTCFullYear(), kw };
};

export function zeitraum(art: BerichtArt, ende: Date): { von: Date; bis: Date; vorVon: Date; vorBis: Date } {
  if (art === 'woche') { const mo = addTage(ende, -((ende.getDay() + 6) % 7)); return { von: mo, bis: addTage(mo, 6), vorVon: addTage(mo, -7), vorBis: addTage(mo, -1) }; }
  if (art === 'monat') { const von = new Date(ende.getFullYear(), ende.getMonth(), 1); const bis = new Date(ende.getFullYear(), ende.getMonth() + 1, 0); return { von, bis, vorVon: new Date(ende.getFullYear(), ende.getMonth() - 1, 1), vorBis: addTage(von, -1) }; }
  if (art === 'quartal') { const q = Math.floor(ende.getMonth() / 3); const von = new Date(ende.getFullYear(), q * 3, 1); const bis = new Date(ende.getFullYear(), q * 3 + 3, 0); return { von, bis, vorVon: new Date(ende.getFullYear(), q * 3 - 3, 1), vorBis: addTage(von, -1) }; }
  const von = new Date(ende.getFullYear(), 0, 1); const bis = new Date(ende.getFullYear(), 11, 31);
  return { von, bis, vorVon: new Date(ende.getFullYear() - 1, 0, 1), vorBis: new Date(ende.getFullYear() - 1, 11, 31) };
}

function kennzahlen(keys: string[], index: DayHead[], allDays: Record<string, RingData>, tags?: Record<string, TagEintrag[]>, tagLabel?: (t: TagEintrag) => string): WochenKennzahlen {
  const byDate = new Map(index.map((h) => [h.date, h] as const));
  const heads = keys.map((k) => byDate.get(k) ?? null);
  const docs = keys.map((k) => allDays[k] ?? null);
  const tst = docs.map((d) => d?.sleep.total_sleep_h != null ? d.sleep.total_sleep_h * 60 : null);
  const bett = docs.map((d) => { const m = minOf(d?.sleep.bedtime); return m == null ? null : rel18(m); });
  const bettMean = mean(bett);
  const bettStreu = bettMean != null && bett.filter((x) => x != null).length >= 3
    ? Math.sqrt(mean(bett.map((x) => x == null ? null : (x - bettMean) ** 2)) ?? 0) : null;
  const schritte = docs.map((d) => d?.insights?.steps ?? null);
  const scores = heads.map((h) => h ? [h.sleep, h.readiness, h.activity] : null);
  const kronen = scores.filter((s) => s && s.every((x) => x != null && x >= 85)).length;
  const tagZaehl = new Map<string, number>();
  if (tags && tagLabel) for (const k of keys) for (const t of tags[k] ?? []) { if (t.code === 'notiz') continue; const l = tagLabel(t); tagZaehl.set(l, (tagZaehl.get(l) ?? 0) + 1); }
  let beste: WochenKennzahlen['besteNacht'] = null;
  heads.forEach((h) => { if (h?.sleep != null && (!beste || h.sleep > beste.score)) beste = { date: h.date, score: h.sleep }; });
  const schritteSum = sum(schritte);
  return {
    von: keys[0], bis: keys[keys.length - 1], tage: heads.filter(Boolean).length,
    tagesform: mean(heads.map((h) => h?.readiness)), schlaf: mean(heads.map((h) => h?.sleep)), aktivitaet: mean(heads.map((h) => h?.activity)),
    tstMin: mean(tst), effizienz: mean(docs.map((d) => d?.sleep.efficiency)),
    bettzeitMin: bettMean == null ? null : zuUhr(bettMean), aufstehMin: mean(docs.map((d) => minOf(d?.sleep.wake_time))),
    bettzeitStreuMin: bettStreu,
    ruhepuls: mean(heads.map((h) => h?.resting_hr)), hrv: mean(heads.map((h) => h?.hrv_ms)), tempAbw: mean(heads.map((h) => h?.temp_dev_c)),
    schritte: schritteSum, schritteJeTag: mean(schritte), aktivKcal: sum(docs.map((d) => d?.insights?.active_kcal ?? null)),
    gehKm: sum(docs.map((d) => d?.insights?.eq_distance_8m != null ? d.insights.eq_distance_8m * 8 / 1000 : null)),
    workouts: docs.reduce((a, d) => a + (d?.activity.workout_hr?.length ?? 0), 0),
    kronen, kurzeNaechte: tst.filter((x) => x != null && x < 6 * 60).length,
    tempTage: heads.filter((h) => (h?.temp_dev_c ?? 0) >= 0.5).length,
    besteNacht: beste,
    tags: [...tagZaehl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, n]) => ({ label, n })),
    perTag: keys.map((k, i) => ({ date: k, wtag: WTAG[(vonKey(k).getDay() + 6) % 7], schlaf: heads[i]?.sleep ?? null, tagesform: heads[i]?.readiness ?? null, aktivitaet: heads[i]?.activity ?? null, tstMin: tst[i], schritte: schritte[i] })),
  };
}

function abschnitte(art: BerichtArt, w: WochenKennzahlen): Abschnitt[] {
  if (art === 'woche') return w.perTag.map((t) => ({ label: `${t.wtag} ${datumKurz(t.date)}`, schlaf: t.schlaf, tagesform: t.tagesform, aktivitaet: t.aktivitaet, tstMin: t.tstMin, schritte: t.schritte, tage: t.schlaf != null || t.tagesform != null || t.schritte != null ? 1 : 0 }));
  const gruppen = new Map<string, { label: string; rows: WochenKennzahlen['perTag'] }>();
  for (const t of w.perTag) {
    const d = vonKey(t.date);
    const [k, label] = art === 'jahr'
      ? [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, d.toLocaleDateString('de-DE', { month: 'short' })]
      : (() => { const { jahr, kw } = isoKw(d); return [`${jahr}-W${String(kw).padStart(2, '0')}`, `KW ${kw}`]; })();
    const g = gruppen.get(k) ?? { label, rows: [] }; g.rows.push(t); gruppen.set(k, g);
  }
  return [...gruppen.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, g]) => ({
    label: g.label, schlaf: mean(g.rows.map((r) => r.schlaf)), tagesform: mean(g.rows.map((r) => r.tagesform)), aktivitaet: mean(g.rows.map((r) => r.aktivitaet)),
    tstMin: mean(g.rows.map((r) => r.tstMin)), schritte: sum(g.rows.map((r) => r.schritte)), tage: g.rows.filter((r) => r.schlaf != null || r.tagesform != null || r.schritte != null).length,
  }));
}

const r0 = (x: number | null) => x == null ? '—' : Math.round(x).toLocaleString('de-DE');
const WORTE: Record<BerichtArt, { dies: string; imVor: string; zurVor: string; inDies: string; einheit: string }> = {
  woche: { dies: 'Diese Woche', imVor: 'in der Vorwoche', zurVor: 'zur Vorwoche', inDies: 'in dieser Woche', einheit: 'in der Woche' },
  monat: { dies: 'Diesen Monat', imVor: 'im Vormonat', zurVor: 'zum Vormonat', inDies: 'in diesem Monat', einheit: 'im Monat' },
  quartal: { dies: 'Dieses Quartal', imVor: 'im Vorquartal', zurVor: 'zum Vorquartal', inDies: 'in diesem Quartal', einheit: 'im Quartal' },
  jahr: { dies: 'Dieses Jahr', imVor: 'im Vorjahr', zurVor: 'zum Vorjahr', inDies: 'in diesem Jahr', einheit: 'im Jahr' },
};
const deltaVon = (zurVor: string) => (a: number | null, b: number | null, einheit = '', nd = 0): string => {
  if (a == null || b == null) return '';
  const d = a - b; const s = Math.abs(d) < (nd ? 0.5 * 10 ** -nd : 0.5) ? '±0' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(nd).replace('.', ',')}`;
  return ` (${s}${einheit} ${zurVor})`;
};

export function berechneBericht(art: BerichtArt, index: DayHead[], allDays: Record<string, RingData>, tags?: Record<string, TagEintrag[]>, tagLabel?: (t: TagEintrag) => string, endeKey?: string): Wochenbericht | null {
  if (!index.length) return null;
  const ende = vonKey(endeKey ?? index[index.length - 1].date);
  const z = zeitraum(art, ende);
  const w = kennzahlen(keysZwischen(z.von, z.bis), index, allDays, tags, tagLabel);
  const v0 = kennzahlen(keysZwischen(z.vorVon, z.vorBis), index, allDays, tags, tagLabel);
  const v = v0.tage >= 3 ? v0 : null;
  const W = WORTE[art]; const delta = deltaVon(W.zurVor);
  const gesamt = keysZwischen(z.von, z.bis).length;
  const s: string[] = [];
  if (w.tage < gesamt) s.push(`${W.dies} liegen Daten für ${w.tage} von ${gesamt} Tagen vor.`);
  if (w.schlaf != null) s.push(`Dein Schlaf-Score lag im Mittel bei ${r0(w.schlaf)}${delta(w.schlaf, v?.schlaf ?? null)}, die Tagesform bei ${r0(w.tagesform)}${delta(w.tagesform, v?.tagesform ?? null)} und die Aktivität bei ${r0(w.aktivitaet)}${delta(w.aktivitaet, v?.aktivitaet ?? null)}.`);
  if (w.tstMin != null) {
    const d = v?.tstMin != null ? w.tstMin - v.tstMin : null;
    s.push(`Geschlafen hast du im Mittel ${hmStr(w.tstMin)} je Nacht${d == null ? '' : Math.abs(d) < 5 ? `, etwa wie ${W.imVor}` : d > 0 ? `, ${Math.round(d)} Minuten mehr als ${W.imVor}` : `, ${Math.round(-d)} Minuten weniger als ${W.imVor}`}${w.effizienz != null ? `, Schlafeffizienz ${r0(w.effizienz)} %` : ''}.`);
  }
  if (w.kurzeNaechte > 0) s.push(`${w.kurzeNaechte === 1 ? 'Eine Nacht' : `${w.kurzeNaechte} Nächte`} ${w.kurzeNaechte === 1 ? 'war' : 'waren'} kürzer als sechs Stunden.`);
  if (w.bettzeitMin != null) s.push(`Ins Bett gingst du im Mittel gegen ${uhr(w.bettzeitMin)} Uhr${w.bettzeitStreuMin != null ? (w.bettzeitStreuMin <= 30 ? ' — sehr regelmäßig' : w.bettzeitStreuMin <= 60 ? ' — recht regelmäßig' : ` — mit ${Math.round(w.bettzeitStreuMin)} Minuten Streuung eher unregelmäßig`) : ''}${w.aufstehMin != null ? `, aufgestanden gegen ${uhr(w.aufstehMin)} Uhr` : ''}.`);
  if (w.besteNacht) s.push(`Die beste Nacht war ${WTAG[(vonKey(w.besteNacht.date).getDay() + 6) % 7]}, ${datumKurz(w.besteNacht.date)} mit Schlaf-Score ${w.besteNacht.score}.`);
  if (w.ruhepuls != null) s.push(`Ruhepuls im Mittel ${w.ruhepuls.toFixed(1).replace('.', ',')} bpm${delta(w.ruhepuls, v?.ruhepuls ?? null, ' bpm', 1)}${w.hrv != null ? `, HRV ${r0(w.hrv)} ms${delta(w.hrv, v?.hrv ?? null, ' ms')}` : ''}.`);
  if (w.tempTage > 0) s.push(`An ${w.tempTage === 1 ? 'einem Tag' : `${w.tempTage} Tagen`} lag die Hauttemperatur mindestens 0,5 °C über deinem Mittel — ein Blick auf Schlaf und Belastung lohnt sich.`);
  if (w.schritte != null) s.push(`${r0(w.schritte)} Schritte ${W.einheit}, im Mittel ${r0(w.schritteJeTag)} am Tag${delta(w.schritteJeTag, v?.schritteJeTag ?? null)}${w.gehKm != null ? `; das entspricht etwa ${w.gehKm.toFixed(1).replace('.', ',')} km Gehstrecke` : ''}.`);
  if (w.workouts > 0) s.push(`${w.workouts === 1 ? 'Ein erkanntes Workout' : `${w.workouts} erkannte Workouts`} ${W.inDies}.`);
  if (w.kronen > 0) s.push(`${w.kronen === 1 ? 'An einem Tag' : `An ${w.kronen} Tagen`} lagen alle drei Scores bei 85 oder höher — eine Krone wie bei Oura.`);
  if (w.tags.length) s.push(`Deine häufigsten Tags: ${w.tags.map((t) => `${t.label} (${t.n}×)`).join(', ')}.`);
  const titel = art === 'woche' ? `Woche ${datumKurz(w.von)} – ${datumKurz(w.bis)}${w.bis.slice(0, 4)}`
    : art === 'monat' ? z.von.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
    : art === 'quartal' ? `${Math.floor(z.von.getMonth() / 3) + 1}. Quartal ${z.von.getFullYear()}`
    : `Jahr ${z.von.getFullYear()}`;
  return { art, woche: w, vorwoche: v, saetze: s, titel, abschnitte: abschnitte(art, w) };
}

export function berechneWochenbericht(index: DayHead[], allDays: Record<string, RingData>, tags?: Record<string, TagEintrag[]>, tagLabel?: (t: TagEintrag) => string, endeKey?: string): Wochenbericht | null {
  return berechneBericht('woche', index, allDays, tags, tagLabel, endeKey);
}

const BERICHT_TITEL: Record<BerichtArt, string> = { woche: 'Wochenbericht', monat: 'Monatsbericht', quartal: 'Quartalsbericht', jahr: 'Jahresbericht' };
const VERGLEICH: Record<BerichtArt, string> = { woche: 'die Vorwoche (Mo–So)', monat: 'den Vormonat', quartal: 'das Vorquartal', jahr: 'das Vorjahr' };

export function wochenberichtHtml(b: Wochenbericht): string {
  const w = b.woche; const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const kpi = (label: string, wert: string) => `<div class="kpi"><div class="v">${wert}</div><div class="l">${label}</div></div>`;
  const spalte = b.art === 'woche' ? 'Tag' : b.art === 'jahr' ? 'Monat' : 'Woche';
  const zeilen = b.abschnitte.map((t) => `<tr><td>${esc(t.label)}${b.art !== 'woche' ? ` <span style="color:#6a7385">(${t.tage} T.)</span>` : ''}</td><td>${t.schlaf == null ? '—' : Math.round(t.schlaf)}</td><td>${t.tagesform == null ? '—' : Math.round(t.tagesform)}</td><td>${t.aktivitaet == null ? '—' : Math.round(t.aktivitaet)}</td><td>${t.tstMin == null ? '—' : hmStr(t.tstMin)}</td><td>${t.schritte == null ? '—' : Math.round(t.schritte).toLocaleString('de-DE')}</td></tr>`).join('');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=595, initial-scale=1"><style>
  body{font-family:-apple-system,Helvetica,Arial,sans-serif;margin:28px 30px;width:535px;box-sizing:border-box;color:#1b2233;font-size:12.5px;line-height:1.5}
  h1{font-size:22px;margin:0 0 2px} .sub{color:#6a7385;margin-bottom:18px}
  .kpis{display:flex;gap:8px;margin:0 0 16px;flex-wrap:wrap} .kpi{flex:1;border:1px solid #e3e7f0;border-radius:8px;padding:10px 12px}
  .kpi .v{font-size:20px;font-weight:700} .kpi .l{color:#6a7385;font-size:11px}
  p{margin:0 0 8px} table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px} th,td{padding:5px 6px;border-bottom:1px solid #e3e7f0;text-align:left}
  th{color:#6a7385;font-size:10.5px;text-transform:uppercase;letter-spacing:.06em} .fuss{margin-top:18px;color:#6a7385;font-size:10.5px}
  </style></head><body>
  <h1>Ring Reader · ${BERICHT_TITEL[b.art]}</h1><div class="sub">${esc(b.titel)} · ${w.tage} Tage mit Daten · cloud-frei auf dem iPhone berechnet</div>
  <div class="kpis">${kpi('Tagesform Ø', r0(w.tagesform))}${kpi('Schlaf Ø', r0(w.schlaf))}${kpi('Aktivität Ø', r0(w.aktivitaet))}${kpi('Schlaf je Nacht', hmStr(w.tstMin))}${kpi('Schritte', r0(w.schritte))}${kpi('Kronen', String(w.kronen))}</div>
  ${b.saetze.map((x) => `<p>${esc(x)}</p>`).join('')}
  <table><tr><th>${spalte}</th><th>Schlaf</th><th>Tagesform</th><th>Aktivität</th><th>Schlafdauer</th><th>Schritte</th></tr>${zeilen}</table>
  <div class="fuss">Erstellt am ${new Date().toLocaleDateString('de-DE')} · Scores nach Ouras Formeln auf dem Gerät; Vergleichswerte beziehen sich auf ${VERGLEICH[b.art]}.</div>
  </body></html>`;
}

export function berichtBildHtml(b: Wochenbericht): string {
  const w = b.woche; const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const kachel = (l: string, v: string, farbe: string) => `<div class="k"><div class="v" style="color:${farbe}">${v}</div><div class="l">${l}</div></div>`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=420, initial-scale=1"><style>
  body{margin:0;width:420px;box-sizing:border-box;padding:22px 22px 18px;background:#0f1320;color:#eef2fb;font-family:-apple-system,Helvetica,Arial,sans-serif}
  .t{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#8b94a9} h1{font-size:19px;margin:4px 0 12px;font-weight:700}
  .r{display:flex;gap:10px} .k{flex:1;background:#1b2130;border-radius:14px;padding:12px 10px;text-align:center} .v{font-size:26px;font-weight:800} .l{font-size:10.5px;color:#8b94a9;margin-top:2px}
  p{font-size:12.5px;line-height:1.45;margin:12px 0 0;color:#c8cfe0} .f{margin-top:12px;font-size:10px;color:#5f6980}
  </style></head><body><div class="t">Ring Reader · ${esc(BERICHT_ART_LABEL[b.art])}</div><h1>${esc(b.titel)}</h1>
  <div class="r">${kachel('Tagesform', r0(w.tagesform), '#7c5cff')}${kachel('Schlaf', r0(w.schlaf), '#4aa8ff')}${kachel('Aktivität', r0(w.aktivitaet), '#22c58b')}</div>
  <p>Schlaf je Nacht ${hmStr(w.tstMin)} · ${r0(w.schritte)} Schritte · ${w.kronen} ${w.kronen === 1 ? 'Krone' : 'Kronen'}${w.ruhepuls != null ? ` · Ruhepuls ${w.ruhepuls.toFixed(0)} bpm` : ''}${w.hrv != null ? ` · HRV ${r0(w.hrv)} ms` : ''}</p>
  ${b.saetze[1] ? `<p>${esc(b.saetze[1])}</p>` : ''}
  <div class="f">cloud-frei auf dem iPhone berechnet · ${w.tage} Tage mit Daten</div></body></html>`;
}
