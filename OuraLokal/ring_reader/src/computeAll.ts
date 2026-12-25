import type { RingRecord } from './ouraFraming';
import * as store from './ouraStore';
import { computeExactSleep, findNightWindow } from './sleepnetRun';
import { BDI_VERSION } from './bdi';
import { getClassifier, computeV2Sleep } from './v2/v2Run';
import type { ClassifierV2 } from './v2/classifierV2';
import { computeExactBdi } from './bdiRun';
import { computeExactCva } from './cvaRun';
import { unloadCoreMLModels } from './coremlBridge';
import { hoechsteTemperatur, temp46Proben } from './nightlyTemp';
import { computeExactHalite } from './haliteRun';
import { computeStepsFromRecords } from './stepsRun';
import { computeStressFromRecords } from './stressRun';
import { detectActivities, aadAvailable, ACTIVITY_NAME_DE, type AadDiag } from './activityRun';
import { getLocationRows, trackedDays } from './ouraLocation';
import { notierePerf } from './perfLog';
import { setzePhase, setzePhaseAwait, phaseFertig } from './crashWache';
import { confirmedZuPast, istGleichesWorkout, istAutoVerstecktesGehen } from './aadHistory';
import { imputeWorkoutHr } from './awhrRun';
import { runWhr, MIN_SQ } from './whrRun';

import { buildAadDays } from './aadInputs';
import { computeWorkoutEe } from './eeRun';
import { fetchCloudNights } from './ouraCloud';
import { trainingStress, WINDOW_MIN as TSS_WINDOW_MIN } from './trainingStress';
import { maxOf } from './util';
import {
  getUserProfile, profileKey, algoSex, buildCvaDemo,
  buildWhrDemo,
  buildAadUser,
  buildEcoreDemo,
  buildV2Scalars,
  maxHrFromAge,
} from './config/userProfile';

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sleepDayKey = (t: number) => dayKey(t + 6 * 3600_000);

const shortDate = (k: string) =>
  new Date(k + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });

const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

export interface ComputeProgress {
  message: string;
  done: number;
  total: number;
}

export interface ComputeFenster {
  residentLoMs: number; von: string; bis?: string; kalt: boolean; total: number;

  ohneStress?: boolean;
}

export function mergeTagesStand(prev: Record<string, string>, now: Record<string, string>, owned: (d: string) => boolean):
  { geaendert: string[]; entfallen: string[]; dayFps: Record<string, string>; nowOwned: Record<string, string> } {
  const nowOwned: Record<string, string> = {};
  for (const k of Object.keys(now)) if (owned(k)) nowOwned[k] = now[k];
  const geaendert = Object.keys(nowOwned).filter((k) => prev[k] !== nowOwned[k]);
  const entfallen = Object.keys(prev).filter((k) => owned(k) && !(k in nowOwned));
  const dayFps: Record<string, string> = {};
  for (const k of Object.keys(prev)) if (!owned(k)) dayFps[k] = prev[k];
  Object.assign(dayFps, nowOwned);
  return { geaendert, entfallen, dayFps, nowOwned };
}

export interface ComputeOptions {

  force?: boolean;

  fenster?: ComputeFenster;
  onProgress?: (p: ComputeProgress) => void;

  onNight?: (s: store.ComputedStore, p: ComputeProgress) => void | Promise<void>;
}

export interface ComputeReport {
  store: store.ComputedStore;

  changed: boolean;

  nights: number;

  skipped: number;

  engineUnavailable: boolean;
  ms: number;
}

interface NightSig { ibi: number; acm: number; mot: number; temp: number }

const TAGS_IBI = 0x60, TAGS_ACM = 0x72, TAGS_MOTION = 0x47, TAGS_TEMP = 0x75, TAG_BED = 0x76;

function scanHistory(records: RingRecord[]): {
  sigs: Map<string, NightSig>; bedRecs: RingRecord[]; ppgRecs: RingRecord[];
  stepRecs: RingRecord[]; stressRecs: RingRecord[];
  tsByTag: { ibi: number[]; acm: number[]; mot: number[]; temp: number[] };
} {
  const sigs = new Map<string, NightSig>();
  const bedRecs: RingRecord[] = [];
  const ppgRecs: RingRecord[] = [];
  const stepRecs: RingRecord[] = [];
  const stressRecs: RingRecord[] = [];

  const tsByTag = { ibi: [] as number[], acm: [] as number[], mot: [] as number[], temp: [] as number[] };
  const get = (k: string) => sigs.get(k) ?? sigs.set(k, { ibi: 0, acm: 0, mot: 0, temp: 0 }).get(k)!;

  for (const r of records) {
    const tag = r.tag;
    if (tag === 0x81) { ppgRecs.push(r); continue; }
    if (tag === 0x7e || tag === 0x7f) { stepRecs.push(r); continue; }
    if (tag === 0x5d || tag === 0x50) { stressRecs.push(r); continue; }

    if (tag === 0x46 || tag === 0x80) { stressRecs.push(r); }
    if (tag === TAG_BED) { bedRecs.push(r); continue; }
    const t = r.tEventMs;
    if (t === null) continue;
    if (tag === TAGS_IBI) { get(sleepDayKey(t)).ibi++; tsByTag.ibi.push(t); stressRecs.push(r); }
    else if (tag === TAGS_ACM) { get(sleepDayKey(t)).acm++; tsByTag.acm.push(t); }
    else if (tag === TAGS_TEMP) { get(sleepDayKey(t)).temp++; tsByTag.temp.push(t); }
    else if (tag === TAGS_MOTION) { get(sleepDayKey(t)).mot++; tsByTag.mot.push(t); stepRecs.push(r); }
  }
  return { sigs, bedRecs, ppgRecs, stepRecs, stressRecs, tsByTag };
}

function countInRange(arr: number[], lo: number, hi: number): number {
  let a = 0, b = arr.length;
  while (a < b) { const m = (a + b) >> 1; if (arr[m] < lo) a = m + 1; else b = m; }
  let c = a, d = arr.length;
  while (c < d) { const m = (c + d) >> 1; if (arr[m] <= hi) c = m + 1; else d = m; }
  return c - a;
}

function lowerBound(recs: RingRecord[], t: number): number {
  let lo = 0, hi = recs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((recs[mid].tEventMs ?? 0) < t) lo = mid + 1; else hi = mid;
  }
  return lo;
}

const SLICE_MARGIN_MS = 6 * 3600_000;
function windowSlice(records: RingRecord[], bedStartMs: number, bedEndMs: number): RingRecord[] {
  const lo = lowerBound(records, bedStartMs - SLICE_MARGIN_MS);
  const hi = lowerBound(records, bedEndMs + SLICE_MARGIN_MS);
  return records.slice(lo, hi);
}

export async function computeMissing(
  records: RingRecord[],
  prev: store.ComputedStore,
  opts: ComputeOptions = {},
): Promise<ComputeReport> {
  const profile = getUserProfile();
  const WHR_DEMOGRAPHICS = buildWhrDemo(profile);
  if (prev.profileKey && prev.profileKey !== profileKey(profile)) prev = store.emptyComputed();

  const F = opts.fenster;
  const ownedDay = (d: string): boolean => !F || (d >= F.von && (!F.bis || d <= F.bis));

  const ownedNight = (bedStartMs: number): boolean => !F || (bedStartMs - SLICE_MARGIN_MS - 600_000 >= F.residentLoMs);
  const t0 = performance.now();

  const mess: Record<string, number> = {};
  const stopp = (name: string, seit: number) => {
    mess[name] = (mess[name] ?? 0) + Math.round(performance.now() - seit);
  };
  const st: store.ComputedStore = opts.force
    ? store.emptyComputed()
    : { v: store.COMPUTE_VERSION, profileKey: profileKey(profile), nights: { ...prev.nights }, ppg: prev.ppg, steps: prev.steps, stress: prev.stress, activities: prev.activities, trainingStress: prev.trainingStress ?? null };

  const { sigs, bedRecs, ppgRecs, stepRecs, stressRecs, tsByTag } = scanHistory(records);

  const bedEdits = await store.getBedEdits();

  const nightKeys: string[] = [];
  for (const r of bedRecs) {
    const e = (r.decoded?.['bedtime_end_ms'] as number | undefined) ?? r.tEventMs;
    if (e == null) continue;
    const k = sleepDayKey(e);
    if (!nightKeys.includes(k)) nightKeys.push(k);
  }
  nightKeys.sort((a, b) => b.localeCompare(a));

  let changed = false;

  const rund10s = (x: number) => Math.round(x / 10_000) * 10_000;
  const todo: { key: string; fp: string; bedStartMs: number; bedEndMs: number }[] = [];

  let v2cls: ClassifierV2 | null = null;
  try { v2cls = await getClassifier(); }
  catch (e) { console.warn('v2: Klassifikator-Asset nicht ladbar, v2 übersprungen:', e); }

  const v2Offen: { key: string; fp: string; bedStartMs: number; bedEndMs: number }[] = [];

  let skipped = 0;
  for (const key of nightKeys) {
    const edit = bedEdits[key];
    const win = edit ? { bedStartMs: edit.s, bedEndMs: edit.e } : findNightWindow(bedRecs, key);
    if (!win) continue;
    if (!ownedNight(win.bedStartMs)) continue;
    const lo = Math.floor((win.bedStartMs - SLICE_MARGIN_MS) / 600_000) * 600_000;
    const hi = Math.ceil((win.bedEndMs + SLICE_MARGIN_MS) / 600_000) * 600_000;
    const fp = `${edit ? 'edit:' : ''}${rund10s(win.bedStartMs)}-${rund10s(win.bedEndMs)}|w:${countInRange(tsByTag.ibi, lo, hi)}`
      + `/${countInRange(tsByTag.acm, lo, hi)}/${countInRange(tsByTag.mot, lo, hi)}`
      + `/${countInRange(tsByTag.temp, lo, hi)}`;
    const have = st.nights[key];
    if (have && have.v === store.COMPUTE_VERSION && have.fp === fp) {

      if (have.nightlyC === undefined && have.sleep && have.sleepSource !== 'cloud') {
        const sl = windowSlice(records, win.bedStartMs, win.bedEndMs);
        have.nightlyC = hoechsteTemperatur(temp46Proben(sl), have.sleep.bedStartMs, have.sleep.bedEndMs) ?? 0;
        changed = true;
      }
      skipped++; continue;
    }

    if (have && have.v === store.COMPUTE_VERSION && have.fp === `vorab:${fp}` && v2cls) {
      v2Offen.push({ key, fp, bedStartMs: win.bedStartMs, bedEndMs: win.bedEndMs });
      skipped++;
      continue;
    }
    if (have && have.v === store.COMPUTE_VERSION) {
      const s = sigs.get(key) ?? { ibi: 0, acm: 0, mot: 0, temp: 0 };
      const altFp = `${win.bedStartMs}-${win.bedEndMs}|${s.ibi}/${s.acm}/${s.mot}/${s.temp}`;

      const loEx = win.bedStartMs - SLICE_MARGIN_MS, hiEx = win.bedEndMs + SLICE_MARGIN_MS;
      const zwischenFp = `${win.bedStartMs}-${win.bedEndMs}|w:${countInRange(tsByTag.ibi, loEx, hiEx)}`
        + `/${countInRange(tsByTag.acm, loEx, hiEx)}/${countInRange(tsByTag.mot, loEx, hiEx)}`
        + `/${countInRange(tsByTag.temp, loEx, hiEx)}`;
      if (have.fp === altFp || have.fp === zwischenFp) {

        st.nights[key] = { ...have, fp };
        changed = true;
        skipped++;
        continue;
      }
    }
    todo.push({ key, fp, ...win });
  }

  for (const key of nightKeys) {
    if (!ownedDay(key)) continue;
    if (bedEdits[key] || findNightWindow(bedRecs, key)) continue;
    const n = st.nights[key];
    if (n && n.sleepSource !== 'cloud') { delete st.nights[key]; changed = true; }
  }

  if (changed) await store.saveComputed(st);

  let engineUnavailable = false;
  let doneNights = 0;
  const total = todo.length;

  for (const job of todo) {
    setzePhase(`Rechnen: Nacht ${job.key} (SleepNet/BDI)`);
    opts.onProgress?.({
      message: `Berechne Nacht ${doneNights + 1}/${total} · ${shortDate(job.key)} …`,
      done: doneNights, total,
    });
    await yieldToUi();

    const slice = windowSlice(records, job.bedStartMs, job.bedEndMs);

    const markNacht = (s: string) => setzePhaseAwait(`Rechnen: Nacht ${job.key} · ${s}`);
    const tSleep = performance.now();
    const sleepOut = await computeExactSleep(slice, job.bedStartMs, job.bedEndMs, markNacht);
    stopp('naechte_sleepnet', tSleep);
    if (sleepOut.status === 'unavailable') {
      engineUnavailable = true;

      if (doneNights === 0) break;

      await yieldToUi();
      continue;
    }

    await yieldToUi();
    const tBdi = performance.now();
    const bdiOut = await computeExactBdi(slice, job.bedStartMs, job.bedEndMs, markNacht);
    stopp('naechte_bdi', tBdi);
    if (bdiOut.status === 'unavailable') engineUnavailable = true;

    if (v2cls) v2Offen.push({ key: job.key, fp: job.fp, bedStartMs: job.bedStartMs, bedEndMs: job.bedEndMs });

    const night: store.ComputedNight = {
      date: job.key, fp: v2cls ? `vorab:${job.fp}` : job.fp, v: store.COMPUTE_VERSION, at: Date.now(),
      sleep: sleepOut.status === 'ok' ? sleepOut.summary : null,
      sleepNote: sleepOut.status === 'ok' ? null : sleepOut.message,
      sleepV2: null, sleepV2Note: v2cls ? 'v2-Verfeinerung folgt …' : null,
      bdi: null, bdiNote: null, bdiV: BDI_VERSION,
    };
    if (bdiOut.status === 'ok') {
      const { status: _s, source: _src, stages: _st, apneaProb: _ap, apneaEvents: _ae,
        timestampsMs: _ts, metrics: _m, ...slim } = bdiOut;
      night.bdi = slim;
    } else {
      night.bdiNote = bdiOut.message;
    }

    if (sleepOut.status === 'ok') {
      night.nightlyC = hoechsteTemperatur(temp46Proben(slice), sleepOut.summary.bedStartMs, sleepOut.summary.bedEndMs) ?? 0;
    }

    st.nights[job.key] = night;
    changed = true;
    doneNights++;
    await store.saveComputed(st);
    const p: ComputeProgress = {
      message: `Berechne Nacht ${doneNights}/${total} · ${shortDate(job.key)} …`,
      done: doneNights, total,
    };
    opts.onProgress?.(p);
    await opts.onNight?.(st, p);
    await yieldToUi();
  }

  if (!engineUnavailable) {
    const offen = Object.values(st.nights).filter((n) => n.sleep && n.sleepSource !== 'cloud' && (n.bdiV ?? 1) !== BDI_VERSION
      && ownedNight(n.sleep.bedStartMs));
    let i = 0;
    for (const n of offen) {
      i++;
      setzePhase(`Rechnen: BDI neu ${n.date}`);
      opts.onProgress?.({ message: `Atemstörungs-Index neu ${i}/${offen.length} · ${shortDate(n.date)} …`, done: total, total });
      await yieldToUi();
      const s0 = n.sleep!.bedStartMs, e0 = n.sleep!.bedEndMs;
      const slice = windowSlice(records, s0, e0);
      const out = await computeExactBdi(slice, s0, e0);
      if (out.status === 'unavailable' && /Plugin nicht verfügbar/.test(out.message)) { engineUnavailable = true; break; }
      const neu: store.ComputedNight = { ...n, bdiV: BDI_VERSION, bdi: null, bdiNote: null };
      if (out.status === 'ok') {
        const { status: _s, source: _src, stages: _st, apneaProb: _ap, apneaEvents: _ae, timestampsMs: _ts, metrics: _m, ...slim } = out;
        neu.bdi = slim;
      } else {
        neu.bdiNote = out.message;
      }
      st.nights[n.date] = neu;
      changed = true;
      await store.saveComputed(st);
    }
    if (offen.length) await opts.onNight?.(st, { message: '', done: total, total });
  }

  const token = await store.getOuraToken();
  if (token && records.length && !F?.kalt) {
    const maxMs = records.reduce((m, r) => Math.max(m, r.tEventMs ?? 0), 0);
    if (maxMs > 0) {
      const dayMs = 86400_000;

      const wanted = [0, 1, 2].map((i) => sleepDayKey(maxMs - i * dayMs));
      const missing = wanted.filter((d) => !st.nights[d]?.sleep);
      if (missing.length) {
        opts.onProgress?.({ message: 'Fehlende Nächte aus Oura-Cloud …', done: total, total });
        await yieldToUi();
        try {
          const start = missing.reduce((a, b) => (a < b ? a : b));
          const e = new Date(new Date(wanted[0] + 'T00:00:00').getTime() + dayMs);
          const endStr = `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`;
          const cloud = await fetchCloudNights(token, start, endStr);
          for (const key of missing) {
            const cn = cloud.get(key);
            if (!cn) continue;
            st.nights[key] = {
              date: key, fp: `cloud:${cn.summary.bedStartMs}-${cn.summary.bedEndMs}`,
              v: store.COMPUTE_VERSION, at: Date.now(),
              sleep: cn.summary, sleepNote: 'Aus Oura-Cloud geladen (BLE hatte diese Nacht nicht).',
              bdi: null, bdiNote: null, sleepSource: 'cloud',
              cloud: { hrSleep: cn.hrSleep, hrvMs: cn.hrvMs, tempDevC: cn.tempDevC, breathMin: cn.breathMin, score: cn.score },
            };
            changed = true;
          }
          await store.saveComputed(st);
        } catch (e) {

          console.warn('Oura-Cloud-Fallback fehlgeschlagen:', (e as Error).message ?? e);
        }
      }
    }
  }

  if (!engineUnavailable && ppgRecs.length && !F?.kalt) {
    const fp = `ppg2:${ppgRecs.length}`;
    if (!st.ppg || st.ppg.v !== store.COMPUTE_VERSION || st.ppg.fp !== fp) {
      await unloadCoreMLModels([]);
      setzePhase('Rechnen: Herz-Kreislauf (CVA/Halite, große PPG-Tensoren)');
      opts.onProgress?.({ message: 'Berechne Herz-Kreislauf-Messung …', done: total, total });
      await yieldToUi();
      const cvaOut = await computeExactCva(ppgRecs, buildCvaDemo(profile));
      if (cvaOut.status === 'unavailable') {
        engineUnavailable = true;
      } else {
        await yieldToUi();
        const halOut = await computeExactHalite(ppgRecs, buildCvaDemo(profile));
        if (halOut.status === 'unavailable') engineUnavailable = true;
        const strip = <T extends { status: unknown; source: unknown }>(o: T) => {
          const { status: _s, source: _src, ...rest } = o;
          return rest;
        };
        st.ppg = {
          fp, v: store.COMPUTE_VERSION, at: Date.now(),
          cva: cvaOut.status === 'ok' ? strip(cvaOut) : null,
          cvaNote: cvaOut.status === 'ok' ? null : cvaOut.message,
          halite: halOut.status === 'ok' ? strip(halOut) : null,
          haliteNote: halOut.status === 'ok' ? null : halOut.message,
        };
        changed = true;
        await store.saveComputed(st);
      }
    }

    if (st.ppg && !engineUnavailable) {
      const bySess = new Map<number, RingRecord[]>();
      for (const r of ppgRecs) { const sess = r.ringTime >>> 16; (bySess.get(sess) ?? bySess.set(sess, []).get(sess)!).push(r); }
      const bursts = st.ppg.bursts ?? (st.ppg.bursts = {});
      let neu = 0;
      for (const [sess, recs] of bySess) {
        if (bursts[String(sess)]) continue;
        if (neu === 0) { setzePhase('Rechnen: Gefäßalter je Messung'); opts.onProgress?.({ message: 'Berechne Gefäßalter je Messung …', done: total, total }); }
        await yieldToUi();
        const tMs = recs.reduce((m, r) => (r.tEventMs != null && r.tEventMs < m ? r.tEventMs : m), Number.POSITIVE_INFINITY);
        try {
          const o = await computeExactCva(recs);
          if (o.status === 'unavailable') { engineUnavailable = true; break; }
          bursts[String(sess)] = o.status === 'ok'
            ? { session: sess, tMs: Number.isFinite(tMs) ? tMs : o.measuredAtMs, cva: o.cva, pwv: o.pwv, sbp: o.sbp, dbp: o.dbp, hr: o.hr, quality: o.quality }
            : { session: sess, tMs: Number.isFinite(tMs) ? tMs : 0, cva: null, pwv: null, sbp: null, dbp: null, hr: null, quality: null, note: o.message };
        } catch (e) {
          bursts[String(sess)] = { session: sess, tMs: Number.isFinite(tMs) ? tMs : 0, cva: null, pwv: null, sbp: null, dbp: null, hr: null, quality: null, note: e instanceof Error ? e.message : String(e) };
        }
        neu++;
        if (neu % 5 === 0) await store.saveComputed(st);
      }
      if (neu) { changed = true; await store.saveComputed(st); }
    }
  }

  {
    const tSteps = performance.now();
    const stepTage = new Map<string, number>();
    for (const r of stepRecs) {
      if (r.tEventMs == null) continue;
      const k = dayKey(r.tEventMs);
      stepTage.set(k, (stepTage.get(k) ?? 0) + 1);
    }
    const stepFpsNow: Record<string, string> = {};
    for (const [k, n] of stepTage) stepFpsNow[k] = String(n);
    const sVorher = st.steps;

    const sGueltig = !!sVorher && sVorher.fp === 'steps4' && sVorher.v === store.COMPUTE_VERSION
      && !!sVorher.dayFps && !!sVorher.winTage;
    const sAlt: Record<string, string> = sGueltig ? sVorher!.dayFps! : {};
    const sM = mergeTagesStand(sAlt, stepFpsNow, ownedDay);
    const sGeaendert = sM.geaendert, sEntfallen = sM.entfallen;
    if (!sGueltig && stepRecs.length) {

      await unloadCoreMLModels([]);
      setzePhase('Rechnen: Schritte (Voll-Lauf)');
      opts.onProgress?.({ message: 'Berechne Schritte …', done: total, total });
      await yieldToUi();
      const s = computeStepsFromRecords(stepRecs);
      const days: Record<string, number> = {};
      if (s.status === 'ok') for (const d of s.days) if (ownedDay(d.date)) days[d.date] = d.steps;
      const winTage: Record<string, number> = {};
      if (s.status === 'ok') for (const k of Object.keys(s.windowsByDay)) if (ownedDay(k)) winTage[k] = s.windowsByDay[k];
      st.steps = {
        fp: 'steps4', v: store.COMPUTE_VERSION, at: Date.now(), days,
        windows: s.status === 'ok' ? s.windows : 0,
        note: s.status === 'ok' ? null : s.message,
        dayFps: sM.dayFps, winTage,
      };
      changed = true;
      await store.saveComputed(st);
    } else if (sGueltig && (sGeaendert.length || sEntfallen.length)) {
      opts.onProgress?.({ message: 'Berechne Schritte …', done: total, total });
      await yieldToUi();
      const days = { ...sVorher!.days };
      const winTage = { ...sVorher!.winTage! };
      const RAND = 30 * 60_000;
      for (const tag of sGeaendert) {
        const d0 = new Date(`${tag}T00:00:00`).getTime(), d1 = d0 + 86400_000;

        const ausschnitt = stepRecs.filter((r) => r.tEventMs != null
          && r.tEventMs >= d0 - RAND && r.tEventMs < d1 + 86400_000);
        delete days[tag]; delete winTage[tag];
        const s = computeStepsFromRecords(ausschnitt);
        if (s.status === 'ok') {
          const eintrag = s.days.find((d) => d.date === tag);
          if (eintrag) days[tag] = eintrag.steps;
          if (s.windowsByDay[tag]) winTage[tag] = s.windowsByDay[tag];
        }
      }
      for (const tag of sEntfallen) { delete days[tag]; delete winTage[tag]; }
      st.steps = {
        fp: 'steps4', v: store.COMPUTE_VERSION, at: Date.now(), days,
        windows: Object.values(winTage).reduce((a, b) => a + b, 0),
        note: null, dayFps: sM.dayFps, winTage,
      };
      changed = true;
      await store.saveComputed(st);
    }
    stopp('steps', tSteps);
  }

  if (!F?.ohneStress) {
    const tStress = performance.now();
    if (await rechneStress(stressRecs, st, F, ownedDay, opts, total)) changed = true;
    stopp('stress', tStress);
  }

  const bestaetigt = await store.getConfirmedActivities();
  const confSig = (() => {
    if (!bestaetigt.length) return '0';
    const teile = bestaetigt.map((c) => `${c.day}|${Math.round(c.startMin)}|${c.behaviorId}`).sort();
    let h = 0;
    for (const s of teile) for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    return `${bestaetigt.length}_${(h >>> 0).toString(36)}`;
  })();
  const aadFp = `aad4:${confSig}`;

  let locByDay: Record<string, number[][]> | undefined;
  try {
    const locTage = await trackedDays();
    if (locTage.length) {
      locByDay = {};
      for (const { day } of locTage) {
        const rows = await getLocationRows(day);
        if (rows.length) locByDay[day] = rows;
      }
    }
  } catch { locByDay = undefined; }
  const dayCounts = new Map<string, number>();
  for (const r of records) {
    if (r.tEventMs == null) continue;
    const k = dayKey(r.tEventMs);
    dayCounts.set(k, (dayCounts.get(k) ?? 0) + 1);
  }
  const dayFpNow: Record<string, string> = {};
  for (const [k, n] of dayCounts) if (ownedDay(k)) dayFpNow[k] = `${n}|${locByDay?.[k]?.length ?? 0}`;
  const neuesteMs = records.reduce((m, r) => Math.max(m, r.tEventMs ?? 0), 0);

  if (st.activities && st.activities.v === store.COMPUTE_VERSION && !st.activities.dayFps
    && st.activities.fp === `aad3:${records.length}:${confSig}`) {
    st.activities = {
      ...st.activities, fp: aadFp, dayFps: dayFpNow,
      hrCache: { watermarkMs: neuesteMs, points: [] },
    };
    changed = true;
    await store.saveComputed(st);
  }

  const markerFp = aadFp;
  if (opts.force) await store.setHrRebuildAttempt('');
  const marker = await store.getHrRebuildAttempt();
  const trenner = marker?.lastIndexOf('|') ?? -1;
  const versuche = marker && trenner > 0 && marker.slice(0, trenner) === markerFp
    ? (Number(marker.slice(trenner + 1)) || 0) : 0;

  const WHR_ERLAUBT = false;
  const hrUebersprungen = !WHR_ERLAUBT || versuche >= 2;

  if (opts.force) await store.setWhrTagVersuche({});
  const tagVersuche = await store.getWhrTagVersuche();

  const vorher = st.activities;
  const vorherGueltig = !!vorher && vorher.v === store.COMPUTE_VERSION
    && vorher.fp === aadFp && !!vorher.dayFps;
  const vorherDayFps: Record<string, string> = vorherGueltig ? vorher!.dayFps! : {};
  const geaendert = new Set<string>();
  for (const k of Object.keys(dayFpNow)) if (vorherDayFps[k] !== dayFpNow[k]) geaendert.add(k);

  let hfFehlt: string[] = vorherGueltig ? (vorher!.hfFehltTage ?? []) : [];

  if (vorherGueltig && vorher!.hfFehltTage === undefined
    && (vorher!.note ?? '').includes('HF-Rekonstruktion: übersprungen')) {
    const m = /^(\d+) von \d+ Tagen/.exec(vorher!.note ?? '');
    const n = m ? Number(m[1]) : 0;
    if (n > 0) hfFehlt = Object.keys(vorherDayFps).sort().slice(-n);
  }

  if (!hrUebersprungen) {
    for (const t of hfFehlt) if (t in dayFpNow && (tagVersuche[t] ?? 0) < 1) geaendert.add(t);
  }
  const entfallen = Object.keys(vorherDayFps).some((k) => ownedDay(k) && !(k in dayFpNow));

  if (geaendert.size || entfallen || !vorherGueltig) {

    let workouts: store.StoredWorkout[] = vorherGueltig
      ? vorher!.workouts.filter((w) => !geaendert.has(w.day) && ((w.day in dayFpNow) || !ownedDay(w.day)))
      : [];
    let hrCache: NonNullable<store.ComputedActivities['hrCache']> =
      vorherGueltig && vorher!.hrCache ? vorher!.hrCache : { watermarkMs: 0, points: [] };
    let note: string | null = null;

    let erkennungOk = true;

    const whrGeparkt: string[] = [];
    const engineDa = await aadAvailable();
    if (engineDa && geaendert.size) {
      setzePhase(`Rechnen: Aktivitäten (${geaendert.size} Tage — awhr)`);
      opts.onProgress?.({ message: 'Erkenne Aktivitäten …', done: total, total });
      await yieldToUi();

      try {

        const zusatzHr: { tMs: number; bpm: number }[] = [];

        const erkennRecs = records.filter((r) => r.tEventMs != null && geaendert.has(dayKey(r.tEventMs)));

        let hfInfo = '';
        if (!hrUebersprungen) {
          await store.setHrRebuildAttempt(`${markerFp}|${versuche + 1}`);
          const tAwhr = performance.now();

          const imp = await imputeWorkoutHr(records);
          stopp('aad_awhr', tAwhr);
          if (imp.status === 'ok') {
            for (const h of imp.hr) if (h.imputed) zusatzHr.push({ tMs: h.t * 1000, bpm: h.bpm });
            if (imp.imputedCount > 0) hfInfo = `${imp.imputedCount} imputiert`;
          }
        }

        if (!hrUebersprungen) {

          const frisch: [number, number][] = [];
          const tWhr = performance.now();
          try {
            for (const tag of [...geaendert].sort()) {

              const vTag = tagVersuche[tag] ?? 0;
              if (vTag >= 1) { whrGeparkt.push(tag); continue; }
              setzePhase(`Rechnen: whr ${tag}`);
              tagVersuche[tag] = vTag + 1;
              await store.setWhrTagVersuche(tagVersuche);
              const d0 = new Date(`${tag}T00:00:00`).getTime(), d1 = d0 + 86400_000;
              const ausschnitt = records.slice(lowerBound(records, d0 - 3600_000), lowerBound(records, d1 + 3600_000));
              if (ausschnitt.length) {

                const markWhr = (s: string) => setzePhaseAwait(`Rechnen: whr ${tag} · ${s}`);
                const whr = await runWhr(ausschnitt, WHR_DEMOGRAPHICS, undefined, undefined, {}, markWhr);
                if (whr.status === 'ok') for (const p of whr.points) if (p.tMs >= d0 && p.tMs < d1) frisch.push([p.tMs, p.bpm]);
              }

              delete tagVersuche[tag];
              await store.setWhrTagVersuche(tagVersuche);

              await yieldToUi();
            }
          } catch {  }
          stopp('aad_whr', tWhr);
          if (whrGeparkt.length) hfInfo = `${hfInfo ? `${hfInfo}, ` : ''}whr geparkt: ${whrGeparkt.join(', ')} (2 Abstürze)`;
          if (frisch.length) hfInfo = `${hfInfo ? `${hfInfo}, ` : ''}${frisch.length} aus whr (neu)`;

          if (whrGeparkt.length) {
            const geparktSet = new Set(whrGeparkt);
            for (const [t, b] of hrCache.points) if (geparktSet.has(dayKey(t))) frisch.push([t, b]);
          }
          for (const [t, b] of frisch) zusatzHr.push({ tMs: t, bpm: b });

          hrCache = {
            watermarkMs: neuesteMs,
            points: frisch.filter(([t]) => t >= neuesteMs - 48 * 3600_000),
          };

          await store.setHrRebuildAttempt(null);
        } else {

          for (const [t, b] of hrCache.points) zusatzHr.push({ tMs: t, bpm: b });
        }
        await yieldToUi();

        const extraHr = zusatzHr.length ? zusatzHr : undefined;
        const user = buildAadUser(profile);

        const vorbestaetigt = bestaetigt.map(confirmedZuPast);
        const diag: AadDiag = { histEintraege: 0, histTage: 0, histFehler: 0, locTage: 0 };
        const tErk = performance.now();
        const neu: store.StoredWorkout[] =
          await detectActivities(erkennRecs, user, extraHr, vorbestaetigt, diag, locByDay);
        stopp('aad_erkennung', tErk);
        mess['aad_tage_neu'] = geaendert.size;
        workouts = [...workouts, ...neu].sort((a, b) => a.startMs - b.startMs);

        if (!bestaetigt.length) {
          try {
            const status = await store.getWorkoutStatus();
            const typen = await store.getWorkoutTypes();
            const nameZuId = new Map<string, number>();
            for (const [id, nm] of Object.entries(ACTIVITY_NAME_DE)) nameZuId.set(nm, Number(id));
            const uebernahme: store.ConfirmedActivity[] = [];
            for (const [key, s] of Object.entries(status)) {
              if (s !== 1) continue;
              const teile = key.split('|');
              const day = teile[0], startMin = Number(teile[1]), erkannt = Number(teile[2]);
              if (!day || !Number.isFinite(startMin)) continue;
              const w = workouts.find((x) => istGleichesWorkout(x, { day, startMin }));
              const bid = (typen[key] ? nameZuId.get(typen[key]) : undefined) ?? erkannt;
              if (!Number.isFinite(bid)) continue;
              uebernahme.push({
                day, startMin: w?.startMin ?? startMin, durationMin: w?.durationMin ?? 30,
                behaviorId: bid, ringMet: w?.ringMet ?? 4.0, at: Date.now(),
              });
            }
            if (uebernahme.length) await store.setConfirmedActivities(uebernahme);
          } catch {  }
        }

        const autoVersteckt = workouts.filter((w) => istAutoVerstecktesGehen(w, bestaetigt)).length;

        note = [
          `${geaendert.size} von ${Object.keys(dayFpNow).length} Tagen neu erkannt`,
          `Historie: ${diag.histEintraege === 1 ? '1 Eintrag' : `${diag.histEintraege} Einträge`}`
          + (diag.histTage ? ` (an ${diag.histTage} Tagen genutzt)` : '')
          + (diag.histFehler ? ` · ${diag.histFehler}× Rückfall ohne Historie` : ''),
          !WHR_ERLAUBT
            ? 'Workout-HF: EE-Rückfall (whr deaktiviert — Speicher/Stabilität)'
            : hrUebersprungen
            ? `HF-Rekonstruktion: übersprungen (${versuche} Abstürze) — ${geaendert.size} Tage heilen beim nächsten Lauf nach`
            : `HF-Rekonstruktion: an${hfInfo ? ` (${hfInfo})` : ''}`,
          diag.locTage ? `Standort: ${diag.locTage} ${diag.locTage === 1 ? 'Tag' : 'Tage'}` : 'Standort: aus',
          ...(autoVersteckt ? [`${autoVersteckt} Auto-Gehen/Wandern ausgeblendet`] : []),
        ].join(' · ');

        await unloadCoreMLModels([]);
        setzePhase(`Rechnen: Workout-Energie/HF (${neu.length} Workouts)`);
        const tEe = performance.now();
        await setzePhaseAwait('Rechnen: Workout-Energie · aad-days');
        const eeDays = new Map(buildAadDays(erkennRecs, user, extraHr).map((d) => [d.day, d]));
        const demo: [number, number, number, number, number] = buildEcoreDemo(profile);
        let wkIdx = 0;
        const markWkE = (s: string) => setzePhaseAwait(`Rechnen: Workout-Energie · ${s}`);
        for (const w of neu) {
          wkIdx++;
          const aday = eeDays.get(w.day);
          const isSport = (w.activityId >= 1 && w.activityId <= 81) || w.activityId === 65535;
          if (!aday || !isSport) { w.avgHr = null; w.kcal = null; w.met = null; continue; }
          await markWkE(`ee ${wkIdx}/${neu.length} (${w.day})`);
          const ee = await computeWorkoutEe(aday, w.startMin, w.endMin, w.activityId, demo);
          w.avgHr = ee.avgHr;
          w.kcal = Number.isFinite(ee.kcal) ? Math.round(ee.kcal) : null;
          w.met = Number.isFinite(ee.met) ? Math.round(ee.met * 10) / 10 : null;
          w.kcalMode = ee.mode;

          if (!hrUebersprungen) try {
            const marginMs = 90_000;
            const wkRecs = records.filter((r) => r.tEventMs != null
              && r.tEventMs >= w.startMs - marginMs && r.tEventMs <= w.endMs + marginMs);
            await markWkE(`whr ${wkIdx}/${neu.length} (${w.day})`);
            const whrWk = await runWhr(wkRecs, WHR_DEMOGRAPHICS, w.activityId, MIN_SQ, {}, markWkE);
            if (whrWk.status === 'ok') {
              const maxHr = maxHrFromAge(profile);
              const bpm = whrWk.points
                .filter((p) => p.tMs >= w.startMs && p.tMs <= w.endMs && p.bpm >= 40 && p.bpm <= maxHr)
                .map((p) => p.bpm).sort((a, b) => a - b);
              if (bpm.length >= 3) {
                w.avgHr = Math.round(bpm[bpm.length >> 1]);
                w.peakHr = Math.round(bpm[Math.min(bpm.length - 1, Math.floor(bpm.length * 0.9))]);
              }
            }
          } catch {  }
        }
        stopp('aad_ee_wkwhr', tEe);

        if (!hrUebersprungen) await store.setHrRebuildAttempt('');
      } catch (e) {
        note = `Aktivitätserkennung fehlgeschlagen: ${(e as Error).message ?? e}`;
        erkennungOk = false;
      }

      const dayFpsSpeichern: Record<string, string> = { ...dayFpNow };
      for (const k of Object.keys(vorherDayFps)) if (!ownedDay(k)) dayFpsSpeichern[k] = vorherDayFps[k];
      if (!erkennungOk) {
        for (const k of geaendert) {
          if (k in vorherDayFps) dayFpsSpeichern[k] = vorherDayFps[k];
          else delete dayFpsSpeichern[k];
        }
      }
      st.activities = {
        fp: aadFp, v: store.COMPUTE_VERSION, at: Date.now(), workouts, note,
        dayFps: dayFpsSpeichern, hrCache,

        hfFehltTage: !erkennungOk ? hfFehlt
          : hrUebersprungen ? [...new Set([...hfFehlt, ...geaendert])]
            : [...new Set([
              ...hfFehlt.filter((t) => (tagVersuche[t] ?? 0) >= 1),
              ...whrGeparkt,
            ])],
      };
      changed = true;
      await store.saveComputed(st);
    } else if (!engineDa) {

      note = 'Aktivitätserkennung läuft nur in der nativen App (Neural Engine).';
      if (!vorher || vorher.fp !== aadFp || vorher.dayFps || vorher.note !== note) {
        st.activities = { fp: aadFp, v: store.COMPUTE_VERSION, at: Date.now(), workouts, note };
        changed = true;
        await store.saveComputed(st);
      }
    } else {

      st.activities = {
        fp: aadFp, v: store.COMPUTE_VERSION, at: Date.now(), workouts,
        note: vorherGueltig ? vorher!.note : null, dayFps: dayFpNow, hrCache,
        hfFehltTage: vorherGueltig ? vorher!.hfFehltTage ?? [] : [],
      };
      changed = true;
      await store.saveComputed(st);
    }
  }

  {

    const tssTag = (d: { day: string; met: number[][] }): { peak: number; highMinutes: number; lastValue: number } | null => {
      if (d.met.length < TSS_WINDOW_MIN) return null;

      const startMin = d.met[0][0];
      const startMs = new Date(`${d.day}T00:00:00`).getTime() + startMin * 60_000;
      const werte = d.met.map((r) => r[1]);
      const rhr = profile.restingHr, readiness = 75;
      const r = trainingStress(werte, startMs, profile.age, algoSex(profile), rhr, readiness, NaN);
      if (!r || !r.ots.length) return null;
      const gueltig = r.ots.filter(Number.isFinite);
      if (!gueltig.length) return null;
      return {

        peak: Math.round(maxOf(gueltig) * 100) / 100,
        highMinutes: r.highLow.filter((v) => v === 1).length,
        lastValue: Math.round(gueltig[gueltig.length - 1] * 100) / 100,
      };
    };
    const tssUser = buildAadUser(profile);

    const tssFpsNow: Record<string, string> = {};
    for (const r of records) {
      if (r.tag !== 0x50 || r.tEventMs == null) continue;
      const k = dayKey(r.tEventMs);
      tssFpsNow[k] = String(Number(tssFpsNow[k] ?? 0) + 1);
    }
    const tVorher = st.trainingStress;
    const tGueltig = !!tVorher && tVorher.fp === 'tss2' && tVorher.v === store.COMPUTE_VERSION && !!tVorher.dayFps;
    const tAlt: Record<string, string> = tGueltig ? tVorher!.dayFps! : {};
    const tM = mergeTagesStand(tAlt, tssFpsNow, ownedDay);
    const tGeaendert = tM.geaendert, tEntfallen = tM.entfallen;
    if (!tGueltig) {

      setzePhase('Rechnen: Trainingsbelastung');
      const tTss = performance.now();
      const days: Record<string, { peak: number; highMinutes: number; lastValue: number }> = {};
      let tsNote: string | null = null;
      try {
        for (const d of buildAadDays(records, tssUser)) {
          const e = tssTag(d);
          if (e) days[d.day] = e;
        }
        if (!Object.keys(days).length) tsNote = 'Noch kein Tag mit 12 h durchgehenden MET-Daten.';
      } catch (e) {
        tsNote = `Trainingsbelastung fehlgeschlagen: ${(e as Error).message ?? e}`;
      }
      for (const k of Object.keys(days)) if (!ownedDay(k)) delete days[k];
      st.trainingStress = { fp: 'tss2', v: store.COMPUTE_VERSION, at: Date.now(), days, note: tsNote, dayFps: tM.dayFps };
      changed = true;
      await store.saveComputed(st);
      stopp('tss', tTss);
    } else if (tGeaendert.length || tEntfallen.length) {
      setzePhase('Rechnen: Trainingsbelastung');
      const tTss = performance.now();
      const days = { ...tVorher!.days };
      let tsNote: string | null = tVorher!.note;
      try {
        for (const tag of tGeaendert) {
          const d0 = new Date(`${tag}T00:00:00`).getTime(), d1 = d0 + 86400_000;
          const slice = records.filter((r) => r.tEventMs != null && r.tEventMs >= d0 && r.tEventMs < d1);
          delete days[tag];
          const d = buildAadDays(slice, tssUser).find((x) => x.day === tag);
          const e = d ? tssTag(d) : null;
          if (e) days[tag] = e;
        }
        for (const tag of tEntfallen) delete days[tag];
        tsNote = Object.keys(days).length ? null : 'Noch kein Tag mit 12 h durchgehenden MET-Daten.';
      } catch (e) {
        tsNote = `Trainingsbelastung fehlgeschlagen: ${(e as Error).message ?? e}`;
      }
      st.trainingStress = { fp: 'tss2', v: store.COMPUTE_VERSION, at: Date.now(), days, note: tsNote, dayFps: tM.dayFps };
      changed = true;
      await store.saveComputed(st);
      stopp('tss', tTss);
    }
  }

  for (let vi = 0; vi < v2Offen.length; vi++) {
    const job = v2Offen[vi];
    const gespeichert = st.nights[job.key];
    if (!gespeichert || gespeichert.fp !== `vorab:${job.fp}`) continue;
    setzePhase(`Rechnen: v2-Verfeinerung ${job.key}`);
    opts.onProgress?.({ message: `Verfeinere Nacht (v2) ${vi + 1}/${v2Offen.length} · ${shortDate(job.key)} …`, done: total, total });
    await yieldToUi();
    let sleepV2: store.StoredSleep | null = null;
    let sleepV2Note: string | null = null;
    const tV2 = performance.now();
    try {
      const slice = windowSlice(records, job.bedStartMs, job.bedEndMs);
      const v2 = await computeV2Sleep(slice, job.bedStartMs, job.bedEndMs, v2cls!, buildV2Scalars(profile), yieldToUi);
      if (v2.status === 'ok') sleepV2 = v2.summary; else sleepV2Note = v2.message;
    } catch (e) { sleepV2Note = e instanceof Error ? e.message : String(e); }
    stopp('naechte_v2', tV2);
    st.nights[job.key] = { ...gespeichert, fp: job.fp, sleepV2, sleepV2Note, at: Date.now() };
    changed = true;
    await store.saveComputed(st);

    await opts.onNight?.(st, { message: '', done: vi + 1, total: v2Offen.length });
    await yieldToUi();
  }

  opts.onProgress?.({ message: '', done: total, total });
  phaseFertig();
  const gesamtMs = Math.round(performance.now() - t0);

  await notierePerf({
    am: new Date().toISOString(), records: F?.total ?? records.length,
    naechte_neu: doneNights, naechte_cache: skipped, gesamt_ms: gesamtMs, ...mess,
  });
  return {
    store: st, changed, nights: doneNights, skipped, engineUnavailable,
    ms: gesamtMs,
  };
}

async function rechneStress(
  stressRecs: RingRecord[], st: store.ComputedStore, F: ComputeFenster | undefined,
  ownedDay: (d: string) => boolean, opts: ComputeOptions, total: number,
): Promise<boolean> {
  const nightSig = Object.keys(st.nights)
    .map((k) => st.nights[k].sleep)
    .reduce((acc, sl) => acc + (sl ? sl.bedEndMs : 0), 0);
  const stressFp = `${F ? 'stress5' : 'stress4'}:${stressRecs.length}/${Object.keys(st.nights).length}/${nightSig}`;
  if (st.stress && st.stress.v === store.COMPUTE_VERSION && st.stress.fp === stressFp) return false;
  setzePhase('Rechnen: Tages-Stress');
  opts.onProgress?.({ message: 'Berechne Tages-Stress …', done: total, total });
  await yieldToUi();
  const nightsInput: Record<string, { sleep: { bedStartMs: number; bedEndMs: number } | null } | undefined> = {};
  for (const k of Object.keys(st.nights)) {
    const sl = st.nights[k].sleep;
    nightsInput[k] = { sleep: sl ? { bedStartMs: sl.bedStartMs, bedEndMs: sl.bedEndMs } : null };
  }
  const sr = computeStressFromRecords(stressRecs, nightsInput);
  const days: Record<string, store.StoredStressDay> = F ? { ...(st.stress?.days ?? {}) } : {};
  if (sr.status === 'ok') for (const d of sr.days) { if (!ownedDay(d.date)) continue; const { date: _d, ...rest } = d; days[d.date] = rest; }
  st.stress = {
    fp: stressFp, v: store.COMPUTE_VERSION, at: Date.now(), days,
    note: sr.status === 'ok' ? null : sr.message,
  };
  await store.saveComputed(st);
  return true;
}

export async function computeStressOnly(records: RingRecord[], prev: store.ComputedStore, fenster: ComputeFenster, opts: ComputeOptions = {}): Promise<store.ComputedStore> {
  const st = prev;
  const ownedDay = (d: string): boolean => d >= fenster.von && (!fenster.bis || d <= fenster.bis);
  const { stressRecs } = scanHistory(records);
  await rechneStress(stressRecs, st, fenster, ownedDay, opts, 0);
  return st;
}
