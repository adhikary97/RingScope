import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RefreshCw, HeartPulse, ChevronLeft, ChevronRight, ChevronDown,
  Sun, TrendingUp, Moon, Droplets, Settings as SettingsIcon,
  Menu, CircleDot, Wind, Heart, Flame, Gauge, Stethoscope, UserRound, Info, X, Activity, Share2,
  Check, Pencil, Plane, BatteryCharging, AlertTriangle, Upload, Waves, Radar,
} from 'lucide-react';
import { Angry, Frown, Meh, Smile, Laugh } from 'lucide-react';
import { getLocationRows } from './ouraLocation';
import { type UserProfile } from './config/userProfile';
import { loadUserProfile, saveUserProfile } from './profileStorage';
import { ProfileEditor } from './ProfileEditor';
import { DEMOGRAPHICS } from './cvaRun';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { RingData, DayHead } from './types';
import Sparkline from './components/Sparkline';
import { Card, Row, Unit } from './components/Card';
import { computeSriByDay } from './sri';
import { minOf, maxOf } from './util';
import { typicalRangesForDay, typicalRangeText, type TypicalRange, type ScoreKind } from './typicalRange';
import {
  DayChart, Hypnogram, TrendBars, TabBar,
  CircleChip, StarrySky, StressCurve, status, scoreColor, type Tab,
  SerifTitle, ScoreHeadline, WeekBars, FactorRow, MetricGrid, DetailChartCard,
  StressZoneCurve, StressWeekBars, ZonedHrChart, LowHrCard,
  TypicalRangeBar,
  Bewegungszeile,
} from './oura';
import { OuraRing, parseKeyHex, FLIGHT_MINUTES_RING4 } from './ouraBle';
import { timeDiagnostics, type RingRecord } from './ouraFraming';
import { findHistoryGaps, gapKey, estimateNowRt } from './historyGaps';
import { buildDays, DEFAULT_PROFILE } from './ouraBuild';
import type { ActinfoView } from './ouraScores';
import { sleepDebtOura, SLEEP_DEBT_INVALID, sleepNeedHours, rmssd, vo2maxUkk6MinWalk } from './ouraAnalysis';
import type { AllScores, ScoreResult } from './ouraScores';
import { buildInsights, DISCLAIMER } from './ouraInsights';
import * as store from './ouraStore';
import { computeMissing, computeStressOnly } from './computeAll';
import { kaltGrund, kaltLauf } from './kaltLauf';
import { computeCumulativeStress } from './cumulativeStressRun';
import { exportHistory, exportComputed, exportNutzerdaten, exportDebugBericht, shareText, type ExportResult , exportWochenberichtPdf, exportBildPng } from './exportData';
import { berechneBericht, wochenberichtHtml, berichtBildHtml, hmStr as hmStrWoche, BERICHT_ART_LABEL, type BerichtArt } from './wochenbericht';
import { baueHealthSamples, exportiereNachHealth, leseHealthSchritte, lesePedometerSchritte } from './healthExport';
import { planeBenachrichtigungen, akkuRestStunden, getNotifyEinstellungen, setNotifyEinstellungen, type NotifyEinstellungen, NOTIFY_DEFAULT } from './benachrichtigungen';
import { setzePhase, pruefeLetztenLauf, registriereJsFallen, registriereSuspendWache, markerWeg, phaseFertig, SAFE_MODE_AB } from './crashWache';
import { befehleRegistrieren } from './debugBridge';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { aktualisiereWidget, widgetDatenAus } from './widgetBridge';
import { autoSicherung, ladeSicherungEinstellungen, speichereSicherungEinstellungen, sicherungStatus, sicherungOrdnerWaehlen, SICHERUNG_STANDARD, type SicherungEinstellungen, type SicherungStatus } from './ordnerSicherung';
import { isTrackingEnabled, setTrackingEnabled, trackedDays, clearLocations, startWatch, stopWatch, lastLocation } from './ouraLocation';
import { ACTIVITY_NAME_DE } from './activityRun';
import { istGleichesWorkout } from './aadHistory';
import { seedConfirmedFromCloud } from './aadCloudSeed';
import { seedStressFromCloud } from './stressCloudSeed';

const NAME_ZU_ID = new Map<string, number>(
  Object.entries(ACTIVITY_NAME_DE).map(([id, nm]) => [nm, Number(id)]),
);
import { runIllness, buildIllnessInput, BIOMARKER_NAME_DE, DECISION_TEXT_DE } from './illnessRun';
import { computeResilience, RESILIENCE_LABELS, resilienceText, type ResilienceStatus } from './stressResilienceRun';

const num = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? '—' : x);
const fmtH = (h: number | null | undefined) => {
  if (h == null) return '—';
  const m = Math.round(h * 60);
  return (<>{Math.floor(m / 60)}<Unit>h</Unit> {m % 60}<Unit>min</Unit></>);
};
const hStr = (h: number | null | undefined): string => {
  if (h == null) return '—';
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h ${m % 60}min`;
};

async function heartbeatHaptic(): Promise<void> {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    for (let i = 0; i < 2; i++) {
      await Haptics.impact({ style: ImpactStyle.Heavy });
      await wait(130);
      await Haptics.impact({ style: ImpactStyle.Light });
      if (i === 0) await wait(300);
    }
  } catch {  }
}

export default function App() {
  const [profileConfigured, setProfileConfigured] = useState(false);
  const [days, setDays] = useState<Record<string, RingData>>({});
  const [index, setIndex] = useState<DayHead[]>([]);
  const [scores, setScores] = useState<Record<string, AllScores>>({});
  const [selDate, setSelDate] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('today');
  const [detail, setDetail] = useState<null | 'readiness' | 'sleep' | 'activity' | 'stress' | 'hr' | 'activityReview' | 'symptom' | 'resilience' | 'stressmgmt'>(null);

  const [wkStatus, setWkStatus] = useState<store.WorkoutStatus>({});

  const [wkType, setWkType] = useState<Record<string, string>>({});

  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState<null | 'profile' | 'ring' | 'settings' | 'about'>(null);
  const [keyHex, setKeyHex] = useState('');

  const [token, setToken] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const syncAbortRef = useRef<AbortController | null>(null);

  const safeModeRef = useRef(false);

  const [safeBanner, setSafeBanner] = useState<string | null>(null);

  const [anzeigeStand, setAnzeigeStand] = useState<number | null>(null);

  const [tags, setTagsState] = useState<Record<string, store.TagEintrag[]>>({});
  const [bedEdits, setBedEditsState] = useState<Record<string, store.BedEdit>>({});

  const updateTag = useCallback((day: string, code: string, patch: Partial<Pick<store.TagEintrag, 'dauerMin' | 'kommentar' | 'stimmung'>>) => {
    setTagsState((cur) => {
      const list = cur[day] ?? [];
      const vorhanden = list.find((e) => e.code === code);
      const merged: store.TagEintrag = { ...(vorhanden ?? { code, t: Date.now() }), ...patch };
      for (const k of ['dauerMin', 'kommentar', 'stimmung'] as const) if (merged[k] == null || merged[k] === '') delete merged[k];
      const leer = code === 'notiz' && merged.kommentar == null && merged.stimmung == null;
      const next = leer ? list.filter((e) => e.code !== code) : vorhanden ? list.map((e) => (e.code === code ? merged : e)) : [...list, merged];
      const m = { ...cur, [day]: next }; if (!next.length) delete m[day];
      void store.setTags(m); return m;
    });
  }, []);
  const toggleTag = useCallback((day: string, code: string, custom?: string) => {
    setTagsState((cur) => {
      const list = cur[day] ?? [];
      const next = list.some((e) => e.code === code) ? list.filter((e) => e.code !== code) : [...list, { code, t: Date.now(), ...(custom ? { custom } : {}) }];
      const m = { ...cur, [day]: next }; if (!next.length) delete m[day];
      void store.setTags(m); return m;
    });
  }, []);

  const frischDaRef = useRef(false);

  const letzterBuildRef = useRef<{ days: Record<string, RingData>; index: DayHead[]; scores: Record<string, AllScores>; recCount: number } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const nutzerdatenInputRef = useRef<HTMLInputElement | null>(null);
  const [papierkorb, setPapierkorb] = useState<store.PapierkorbInfo | null>(null);
  const [notify, setNotify] = useState<NotifyEinstellungen>(NOTIFY_DEFAULT);
  const [sicherung, setSicherung] = useState<SicherungEinstellungen>(SICHERUNG_STANDARD);
  const [sicherungStat, setSicherungStat] = useState<SicherungStatus | null>(null);

  useEffect(() => { const w = widgetDatenAus(index, days); if (w) void aktualisiereWidget(w); }, [index, days]);
  useEffect(() => { void (async () => {
    setSicherung(await ladeSicherungEinstellungen()); setSicherungStat(await sicherungStatus());
    const r = await autoSicherung('start'); if (r.status) setSicherungStat(r.status); setSicherung(await ladeSicherungEinstellungen());
  })(); }, []);

  const [manualActs, setManualActs] = useState<store.ManualActivity[]>([]);
  const [wkEdits, setWkEdits] = useState<store.WorkoutEdits>({});
  const [zielKcal, setZielKcalState] = useState<number | null>(null);
  const zielKcalRef = useRef<number | null>(null);
  const [theme, setThemeState] = useState<store.ThemeWahl>('dunkel');
  useEffect(() => {
    void store.getManualActivities().then(setManualActs).catch(() => {});
    void store.getWorkoutEdits().then(setWkEdits).catch(() => {});
    void store.getZielKcal().then((z) => { zielKcalRef.current = z; setZielKcalState(z); }).catch(() => {});
    void store.getTheme().then(setThemeState).catch(() => {});
  }, []);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    const anwenden = () => { const hell = theme === 'hell' || (theme === 'system' && !!mq?.matches); document.documentElement.dataset.theme = hell ? 'light' : 'dark'; };
    anwenden(); mq?.addEventListener?.('change', anwenden); return () => mq?.removeEventListener?.('change', anwenden);
  }, [theme]);
  const setTheme = useCallback((t: store.ThemeWahl) => { setThemeState(t); void store.setTheme(t); }, []);
  const setZielKcal = useCallback(async (kcal: number | null) => { zielKcalRef.current = kcal; setZielKcalState(kcal); await store.setZielKcal(kcal); await refresh({}); }, []);
  const addManual = useCallback((m: Omit<store.ManualActivity, 'id' | 'at'>) => {
    setManualActs((cur) => { const next = [...cur, { ...m, id: `${m.day}-${m.startMin}-${Date.now()}`, at: Date.now() }]; void store.setManualActivities(next); return next; });
  }, []);
  const deleteManual = useCallback((id: string) => { setManualActs((cur) => { const next = cur.filter((x) => x.id !== id); void store.setManualActivities(next); return next; }); }, []);
  const editZeit = useCallback((key: string, win: { startMin: number; endMin: number } | null) => {
    setWkEdits((cur) => { const next = { ...cur }; if (win) next[key] = win; else delete next[key]; void store.setWorkoutEdits(next); return next; });
  }, []);

  const [finden, setFinden] = useState<{ an: boolean; rssi: number | null; msg: string | null }>({ an: false, rssi: null, msg: null });
  const findenStopRef = useRef(false);
  const [letzterOrt, setLetzterOrt] = useState<{ t: number; lat: number; lon: number; hAcc: number | null } | null>(null);
  useEffect(() => { void lastLocation().then(setLetzterOrt).catch(() => {}); }, [panel]);
  const ringFinden = useCallback(async () => {
    if (finden.an) { findenStopRef.current = true; return; }
    if (syncing) { setFinden((f) => ({ ...f, msg: 'Bitte erst das Auslesen abwarten.' })); return; }
    findenStopRef.current = false;
    setFinden({ an: true, rssi: null, msg: 'Verbinde …' });
    const ring = new OuraRing(() => {});
    try {
      await ring.connect(await store.getDeviceId());
      setFinden({ an: true, rssi: null, msg: null });
      while (!findenStopRef.current) {
        const r = await ring.rssi();
        setFinden((f) => ({ ...f, rssi: r, msg: r == null ? 'Kein Signal — Ring außer Reichweite oder verbunden mit anderer App.' : null }));
        await new Promise((res) => setTimeout(res, 1000));
      }
    } catch (e) {
      setFinden({ an: false, rssi: null, msg: `Ring nicht erreichbar: ${e instanceof Error ? e.message : String(e)}` });
      return;
    } finally { await ring.disconnect().catch(() => {}); }
    setFinden({ an: false, rssi: null, msg: null });
  }, [finden.an, syncing]);

  const buildAllValuesRef = useRef<() => string>(() => '{}');
  const [recCount, setRecCount] = useState(0);
  const [liveBpm, setLiveBpm] = useState<number | null>(null);
  const [liveOn, setLiveOn] = useState(false);
  const [devInfo, setDevInfo] = useState<{ firmware: string; mac: string; api?: string; bootloader?: string; bt?: string; serial?: string; hardware?: string; code?: string } | null>(null);
  const [flightBusy, setFlightBusy] = useState(false);
  const [flightMsg, setFlightMsg] = useState<string | null>(null);
  const [diag, setDiag] = useState<ReturnType<typeof timeDiagnostics> | null>(null);

  const [gaps, setGaps] = useState<ReturnType<typeof findHistoryGaps>>([]);
  const [cursorRt, setCursorRt] = useState(0);
  const [syncLog, setSyncLog] = useState<string[]>([]);

  const [computed, setComputed] = useState<store.ComputedStore>(store.emptyComputed());
  const [calcMsg, setCalcMsg] = useState<string | null>(null);
  const [calcBusy, setCalcBusy] = useState(false);
  const [engineOff, setEngineOff] = useState(false);

  const keyOk = keyHex.replace(/[^0-9a-fA-F]/g, '').length === 32;

  const saveKey = useCallback((v: string) => {
    setKeyHex(v);
    void store.setAuthKey(v);
  }, []);

  const saveToken = useCallback((v: string) => {
    setToken(v);
    void store.setOuraToken(v);
  }, []);

  const [confirmedActs, setConfirmedActs] = useState<store.ConfirmedActivity[]>([]);

  const [cloudStress, setCloudStress] = useState<Record<string, store.StoredCloudStress>>({});
  useEffect(() => {
    void store.getWorkoutStatus().then(setWkStatus);
    void store.getWorkoutTypes().then(setWkType);
    void store.getConfirmedActivities().then(setConfirmedActs);
    void store.getCloudStress().then(setCloudStress);
  }, []);

  const setWk = useCallback((key: string, v: 1 | -1 | 0) => {
    setWkStatus((prev) => {
      const next = { ...prev };
      if (v === 0) delete next[key]; else next[key] = v;
      void store.setWorkoutStatus(next);
      return next;
    });
  }, []);

  const editWk = useCallback((key: string, typ: string) => {
    setWkType((prev) => { const n = { ...prev, [key]: typ }; void store.setWorkoutTypes(n); return n; });
    setWk(key, 1);
  }, [setWk]);

  const schreibeBestaetigt = useCallback((w: store.StoredWorkout, behaviorId: number | null) => {
    setConfirmedActs((prev) => {
      const rest = prev.filter((c) => !istGleichesWorkout(c, w));
      const next = behaviorId == null ? rest : [...rest, {
        day: w.day, startMin: w.startMin, durationMin: w.durationMin,
        behaviorId, ringMet: w.ringMet ?? 4.0, at: Date.now(),
      }];
      void store.setConfirmedActivities(next);
      return next;
    });
  }, []);

  const applyBuild = useCallback((recs: RingRecord[], comp: store.ComputedStore) => {
    const hm = store.getHistoryMeta();
    const { days: d, index: idx, scores: sc, memoNeu } = buildDays(recs, DEFAULT_PROFILE, {
      nights: comp.nights, steps: comp.steps?.days, activities: comp.activities, ppgBursts: comp.ppg?.bursts, zielKcal: zielKcalRef.current,
    }, store.getTagesdokMemo() as Parameters<typeof buildDays>[3],
    hm.modus === 'fenster' ? { von: hm.residentStartDay } : undefined);
    store.speichereTagesdokMemo(memoNeu);
    setDays(d); setIndex(idx); setScores(sc);
    setSelDate((cur) => (cur && d[cur] ? cur : idx.length ? idx[idx.length - 1].date : null));

    frischDaRef.current = true;
    letzterBuildRef.current = { days: d, index: idx, scores: sc, recCount: recs.length };
    setAnzeigeStand(null);

    void (async () => { try { await planeBenachrichtigungen({ index: idx, days: d, letzterSyncMs: await store.getLastSyncMs() }); } catch {  } })();
  }, []);

  const refresh = useCallback(async (opts: { force?: boolean } = {}) => {
    if (!await loadUserProfile()) {
      setProfileConfigured(false);
      setPanel('profile');
      return { tShow: 0, tCalc: 0, nights: 0, skipped: 0 };
    }
    setProfileConfigured(true);
    const t0 = performance.now();

    const sanfterNeustart = opts.force === true && safeModeRef.current;
    if (opts.force && !sanfterNeustart) await store.clearComputed();

    const [recs, comp] = await Promise.all([store.loadHistory(), store.loadComputed()]);
    setRecCount(store.getHistoryMeta().modus === 'fenster' ? store.getHistoryMeta().total : recs.length);
    setComputed(comp);
    applyBuild(recs, comp);
    const tShow = Math.round(performance.now() - t0);

    setDiag(timeDiagnostics(recs));
    setGaps(findHistoryGaps(recs, { nowRt: estimateNowRt(recs) }));

    const snapshotSichern = () => {
      const b = letzterBuildRef.current;
      if (!b) return;
      store.saveDisplaySnapshot({
        fmt: store.SNAPSHOT_FORMAT, buildId: __BUILD_ID__, cv: store.COMPUTE_VERSION,
        at: Date.now(), recCount: b.recCount,
        days: b.days as unknown as Record<string, unknown>,
        index: b.index as unknown as unknown[],
        scores: b.scores as unknown as Record<string, unknown>,
      });
    };

    if (safeModeRef.current && !opts.force) {

      markerWeg();
      snapshotSichern();
      return { tShow, tCalc: 0, nights: 0, skipped: 0 };
    }
    if (opts.force) { safeModeRef.current = false; setSafeBanner(null); }

    setCalcBusy(true);
    try {
      const hmC = store.getHistoryMeta();

      const grund = await kaltGrund(comp, opts.force === true && !sanfterNeustart);
      const residentFenster = hmC.modus === 'fenster'
        ? { residentLoMs: hmC.residentLoMs, von: hmC.residentStartDay, kalt: false, total: hmC.total } : undefined;
      const rep = await computeMissing(recs, comp, {
        force: opts.force && !sanfterNeustart,
        fenster: residentFenster ? { ...residentFenster, ohneStress: !!grund } : undefined,
        onProgress: (p) => setCalcMsg(p.message || null),

        onNight: (s, p) => {
          const every = p.total > 10 ? 5 : 1;
          if (p.done % every !== 0 && p.done !== p.total) return;
          setComputed({ ...s }); applyBuild(recs, s);
        },
      });
      let stEnd = rep.store;
      if (grund && residentFenster) {
        setCalcMsg('Kaltlauf: Archiv-Tage werden nachgerechnet …');
        stEnd = await kaltLauf(grund, stEnd, {
          onProgress: (m) => setCalcMsg(m),
          zielKcal: zielKcalRef.current,
          onFenster: (st) => { setComputed({ ...st }); applyBuild(recs, st); },
        });
        setCalcMsg('Tages-Stress …');
        stEnd = await computeStressOnly(recs, stEnd, residentFenster);
        phaseFertig();
        setComputed({ ...stEnd }); applyBuild(recs, stEnd);
      } else {
        setComputed({ ...rep.store });
        if (rep.changed) applyBuild(recs, rep.store);
      }
      setEngineOff(rep.engineUnavailable);
      setCalcMsg(null);
      return { tShow, tCalc: rep.ms, nights: rep.nights, skipped: rep.skipped };
    } catch (e) {

      setCalcMsg(`Berechnung fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`);
      setTimeout(() => setCalcMsg(null), 8000);
      return { tShow, tCalc: 0, nights: 0, skipped: 0 };
    } finally {
      setCalcBusy(false);
      snapshotSichern();
    }
  }, [applyBuild]);

  const healthExport = useCallback(async () => {
    const lb = letzterBuildRef.current;
    const idx = lb?.index ?? index, dd = lb?.days ?? days;

    const comp = await store.loadComputed();
    const status = await store.getWorkoutStatus();
    const verworfen = new Set(Object.entries(status).filter(([, v]) => v === -1).map(([k]) => k));
    const samples = baueHealthSamples(idx, dd, comp, verworfen);
    setSyncMsg(`⏳ Apple Health: ${samples.length} Werte vorbereitet …`);
    const r = await exportiereNachHealth(samples, (m) => setSyncMsg(`⏳ ${m}`));
    setSyncMsg(`${r.ok ? '✅' : '❌'} ${r.message}`);
    setTimeout(() => setSyncMsg(null), 8000);
    return { ...r, samples: samples.length };
  }, [index, days]);

  const bedEditSpeichern = useCallback(async (day: string, win: { s: number; e: number } | null) => {
    const m = { ...(await store.getBedEdits()) };
    if (win) m[day] = { ...win, at: Date.now() }; else delete m[day];
    await store.setBedEdits(m);
    setBedEditsState(m);
    await refresh({ force: false });
  }, [refresh]);

  useEffect(() => {
    befehleRegistrieren({
      bedEdit: async (arg) => {
        const a = (arg as { day?: string; s?: number; e?: number; reset?: boolean } | undefined) ?? {};
        if (!a.day) return { error: 'day fehlt' };
        await bedEditSpeichern(a.day, a.reset ? null : { s: a.s ?? 0, e: a.e ?? 0 });
        return { ok: true, day: a.day, reset: !!a.reset };
      },
      recompute: async (arg) => {
        const force = (arg as { force?: boolean } | undefined)?.force !== false;
        const r = await refresh({ force });
        return r;
      },

      healthSteps: async (arg) => {
        const a = (arg as { vonMs?: number; bisMs?: number } | undefined) ?? {};
        const r = await leseHealthSchritte(a.vonMs ?? Date.now() - 60 * 86_400_000, a.bisMs ?? Date.now());
        await Filesystem.writeFile({ path: 'oura_health_steps.json', directory: Directory.Data, encoding: Encoding.UTF8, data: JSON.stringify(r) });
        return { anzahl: r.anzahl };
      },

      pedometerSteps: async (arg) => {
        const a = (arg as { vonMs?: number; bisMs?: number; bucketMin?: number } | undefined) ?? {};
        const r = await lesePedometerSchritte(a);
        await Filesystem.writeFile({ path: 'oura_pedometer_steps.json', directory: Directory.Data, encoding: Encoding.UTF8, data: JSON.stringify(r) });
        return { verfuegbar: r.verfuegbar, status: r.status, fenster: r.buckets.length, fehler: r.fehler };
      },
      importText: async (arg) => {
        const text = (arg as { text?: string } | undefined)?.text ?? '';
        const { parsed, total } = await store.importHistoryFromText(text);

        const r = await refresh({});
        return { parsed, total, ...r };
      },

      importFile: async (arg) => {
        const pfad = (arg as { path?: string } | undefined)?.path ?? '';

        const { parsed, total } = await store.importHistoryFromText(
          (await Filesystem.readFile({ path: pfad, directory: Directory.Data, encoding: Encoding.UTF8 })).data as string);
        const r = await refresh({});
        return { parsed, total, ...r };
      },

      setTab: async (arg) => { const t = (arg as { tab?: Tab } | undefined)?.tab ?? 'today'; setTab(t); return { tab: t }; },

      coremlProbe: async (arg) => {
        const a = (arg as { model?: string; file?: string; input?: string; shape?: number[]; b64?: boolean; cpu?: boolean } | undefined) ?? {};
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const r = await Filesystem.readFile({ path: a.file ?? 'probe_in.f32', directory: Directory.Data });
        const bin = atob(String(r.data)); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const f32 = new Float32Array(bytes.buffer);
        const zusammen = (t: { data: ArrayLike<number>; shape: number[] }) => {
          let nz = 0; for (let i = 0; i < t.data.length; i++) if (t.data[i] !== 0) nz++;
          return { shape: t.shape, n: t.data.length, nonzero: nz, first: Array.from(t.data).slice(0, 4) };
        };
        const name = a.input ?? 'high_res';
        if (a.b64) {
          const { runModellB64 } = await import('./coremlBridge');
          const out = await runModellB64(a.model!, { [name]: { data: f32, shape: a.shape! } }, { cpu: a.cpu === true });
          return Object.fromEntries(Object.entries(out).map(([k, t]) => [k, zusammen(t as { data: ArrayLike<number>; shape: number[] })]));
        }
        const { CoreMLRunnerDirekt } = await import('./bdiRun');
        const res = await CoreMLRunnerDirekt.run({ model: a.model!, inputs: { [name]: { data: Array.from(f32), shape: a.shape! } } });
        const { zuB64 } = await import('./coremlBridge');
        for (const [k, t] of Object.entries(res.outputs)) {
          await Filesystem.writeFile({ path: `probe_out_${k}.f32`, data: zuB64(Array.from(t.data)), directory: Directory.Data });
        }
        return { ...Object.fromEntries(Object.entries(res.outputs).map(([k, t]) => [k, { ...zusammen(t), dtype: (t as { dtype?: number }).dtype }])), _einheiten: res.einheiten, _hinweis: res.hinweis };
      },

      nativTest: async (arg) => {
        const art = (arg as { art?: string } | undefined)?.art ?? 'segv';
        const { nativCrashTest } = await import('./coremlBridge');
        const { setzePhaseAwait } = await import('./crashWache');
        await setzePhaseAwait(`Selbsttest: nativ ${art}`);
        return nativCrashTest(art);
      },
      papierkorb: async (arg) => {
        const a = (arg as { aktion?: string } | undefined)?.aktion ?? 'info';
        if (a === 'loeschen') { await store.clearHistory(); setPapierkorb(await store.papierkorbInfo()); await refresh(); }
        if (a === 'wiederherstellen') { const ok = await store.restoreFromPapierkorb(); setPapierkorb(null); await refresh({ force: false }); return { ok, info: await store.papierkorbInfo() }; }
        return { info: await store.papierkorbInfo() };
      },
      nutzerdaten: async (arg) => {
        const a = (arg as { aktion?: string; text?: string; mitSchluessel?: boolean } | undefined) ?? {};
        if (a.aktion === 'import') { const r = await store.importNutzerdatenText(a.text ?? ''); setTagsState(await store.getTags()); setBedEditsState(await store.getBedEdits()); return r; }
        const { json, anzahl } = await store.exportNutzerdatenJson(a.mitSchluessel === true);
        return { anzahl, json };
      },
      healthExport: async () => healthExport(),

      debugBericht: async () => {
        const { baueDebugBerichtJson } = await import('./exportData');
        const { json } = await baueDebugBerichtJson();
        await Filesystem.writeFile({ path: 'oura_debug_harness.json', directory: Directory.Data, encoding: Encoding.UTF8, data: json, recursive: true });
        return { bytes: json.length };
      },
      wochenbericht: async (arg) => {
        const a = (arg as { aktion?: string } | undefined)?.aktion ?? 'text';
        const lb = letzterBuildRef.current;
        const art = ((arg as { art?: string } | undefined)?.art ?? 'woche') as BerichtArt;
        const b = berechneBericht(art, lb?.index ?? index, lb?.days ?? days, tags, tagLabelVon);
        if (!b) return { error: 'keine Daten' };
        if (a === 'pdf') { const r = await exportWochenberichtPdf(wochenberichtHtml(b), `${art}_${b.woche.bis.replace(/-/g, '')}`); return { ...r, titel: b.titel }; }
        return { titel: b.titel, saetze: b.saetze, kennzahlen: b.woche };
      },
      openDetail: async (arg) => { const id = (arg as { id?: string } | undefined)?.id ?? null; setDetail(id as Parameters<typeof setDetail>[0]); return { detail: id }; },
      dumpWerte: async () => {
        const json = buildAllValuesRef.current();
        await Filesystem.writeFile({ path: 'oura_tageswerte.json', directory: Directory.Data, encoding: Encoding.UTF8, data: json, recursive: true });
        return { bytes: json.length };
      },
    });
  }, [refresh]);

  const saveBodyProfile = async (next: UserProfile) => {
    if (calcBusy || syncing) throw new Error('Bitte warten, bis Synchronisation und Berechnung beendet sind.');
    await saveUserProfile(next);
    setProfileConfigured(true);
    letzterBuildRef.current = null;
    setDays({}); setIndex([]); setScores({});
    await store.clearComputed();
    await store.clearDisplaySnapshot();
    await store.clearTagesdokMemo();
    await store.loescheKaltZustand();
    await refresh({ force: true });
  };

  const cloudSeedActivities = useCallback(async (): Promise<string> => {
    const res = await seedConfirmedFromCloud(computed.activities?.workouts ?? []);
    setConfirmedActs(await store.getConfirmedActivities());
    await refresh();
    return res.note;
  }, [computed.activities, refresh]);

  const cloudSeedStress = useCallback(async (): Promise<string> => {

    const res = await seedStressFromCloud();
    setCloudStress(await store.getCloudStress());
    return res.note;
  }, []);

  useEffect(() => {
    (async () => {
      setProfileConfigured(await loadUserProfile());

      try {
        const [snap] = await Promise.all([store.loadDisplaySnapshot(), store.ladeTagesdokMemo()]);
        if (snap && !frischDaRef.current) {
          setDays(snap.days as Record<string, RingData>);
          setIndex(snap.index as DayHead[]);
          setScores(snap.scores as Record<string, AllScores>);
          setRecCount(snap.recCount);
          const idx = snap.index as DayHead[];
          setSelDate(idx.length ? idx[idx.length - 1].date : null);
          setAnzeigeStand(snap.at);
        }
      } catch {  }
      registriereJsFallen();
      registriereSuspendWache();
      const absturz = await pruefeLetztenLauf();
      if (absturz && absturz.folge >= SAFE_MODE_AB) {
        safeModeRef.current = true;
        setSafeBanner(`⚠️ Abgesicherter Modus — ${absturz.folge} Abstürze in Folge bei „${absturz.phase}". `
          + 'Berechnung pausiert, gespeicherte Werte werden angezeigt. Bitte Menü → Debug-Bericht exportieren; '
          + 'danach Einstellungen → „Alles neu berechnen" setzt die Berechnung fort (Cache bleibt erhalten).');

      } else if (absturz) {
        setSyncMsg(`⚠️ Letzter Lauf abgestürzt bei: ${absturz.phase}`);
        setTimeout(() => setSyncMsg(null), 12000);
      }
      setKeyHex(await store.getAuthKey());
      setTagsState(await store.getTags());
      setBedEditsState(await store.getBedEdits());
      await store.purgePapierkorb();
      setPapierkorb(await store.papierkorbInfo());
      setNotify(await getNotifyEinstellungen());
      setToken(await store.getOuraToken());
      setCursorRt(await store.getCursor());
      setSyncLog(await store.getSyncLog());

      try { if (await isTrackingEnabled()) startWatch(); } catch {  }

      await refresh();
    })().catch((e) => setSyncMsg(`❌ ${e instanceof Error ? e.message : String(e)}`));
  }, [refresh]);

  useEffect(() => {
    const onVis = () => { if (document.hidden) syncAbortRef.current?.abort(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const sync = async (full = false) => {
    const ac = new AbortController();
    setSyncing(true); setSyncMsg('Verbinde …');
    try {
      const key = parseKeyHex(keyHex);
      await store.setAuthKey(keyHex);
      const log: string[] = [];
      const stamp = () => new Date().toLocaleTimeString('de-DE');

      const flushLog = () => { void store.setSyncLog([...log]); };
      const ring = new OuraRing((m) => {
        setSyncMsg(m.slice(0, 80));
        log.push(`${stamp()}  ${m}`);
      });
      log.push(`${stamp()}  Start · Zeiger ${await store.getCursor()} · Historie ${recCount}`);
      setzePhase('Sync: Verbinden/Auth');
      const tConn0 = Date.now();
      const id = await ring.connect(await store.getDeviceId());
      await store.setDeviceId(id);
      setSyncMsg('Authentifiziere …');
      await ring.authenticate(key);
      await ring.syncTime();
      await ring.setNotification();
      await ring.readCapabilities();
      const info = await ring.deviceInfo();
      if (info) {

        const serial = devInfo?.serial ?? await ring.productInfo('serial').catch(() => null);

        const hardware = devInfo?.hardware ?? await ring.productInfo('hardware').catch(() => null);
        const code = devInfo?.code ?? await ring.productInfo('code').catch(() => null);
        setDevInfo({ firmware: info.firmware, mac: info.mac, api: info.api, bootloader: info.bootloader, bt: info.bt, serial: serial ?? undefined, hardware: hardware ?? undefined, code: code ?? undefined });
      }
      log.push(`${stamp()}  ⏱ Verbinden+Setup: ${((Date.now() - tConn0) / 1000).toFixed(1)}s`);
      flushLog();

      if (full) await store.setCursor(0);
      const cursor = await store.getCursor();
      setSyncMsg(cursor ? 'Hole Zuwachs …' : 'Lese Ring aus …');

      syncAbortRef.current = ac;
      const t0 = Date.now();

      let recs: RingRecord[] = [];
      let extLief = false;
      if (cursor > 0) {
        setzePhase('Sync: Übertragung (Ext-Kanal)');
        const ext = await ring.syncExt(cursor, (n) => setSyncMsg(`Lese (schnell) … ${n} Records`), ac.signal);
        if (ext && ext.length) {
          recs = ext; extLief = true;
          log.push(`${stamp()}  ⏱ Ext-Sync ab Zeiger ${cursor}: ${recs.length} Records in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        } else {
          log.push(`${stamp()}  Ext-Kanal ${ext === null ? 'nicht verfügbar/leer' : 'leer'} → klassische Pumpe`);
        }
      }
      if (!extLief) {
        setzePhase('Sync: Übertragung (klassische Pumpe)');
        recs = await ring.sync(cursor, (n) => setSyncMsg(`Lese … ${n} Records`), ac.signal);
        log.push(`${stamp()}  ⏱ Sync ${cursor ? `ab Zeiger ${cursor}` : '(Voll-Dump)'}: ${recs.length} Records in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      }
      flushLog();

      if (!recs.length && cursor > 0 && !ac.signal.aborted) {
        log.push(`${stamp()}  ⚠ Zuwachs leer → VOLL-Neulesung ab 0 (Ring neugestartet ODER nichts Neues — DAS dauert)`);
        setSyncMsg('Zeiger veraltet — lese von vorn …');
        const tFull0 = Date.now();
        await store.setCursor(0);
        recs = await ring.sync(0, (n) => setSyncMsg(`Lese … ${n} Records`), ac.signal);
        log.push(`${stamp()}  ⏱ Voll-Neulesung: ${recs.length} Records in ${((Date.now() - tFull0) / 1000).toFixed(1)}s`);
      }

      const maxRt = Math.floor(recs.reduce((m, r) => Math.max(m, r.ringTime), cursor));
      const tRead = Math.round((Date.now() - t0) / 1000);
      setSyncMsg('Speichere …');
      setzePhase('Sync: Speichern (mergeHistory)');
      const tMerge0 = performance.now();
      const total = await store.mergeHistory(recs);
      const tMerge = Math.round(performance.now() - tMerge0);
      await store.setCursor(maxRt);
      setCursorRt(maxRt);

      let backfilled = 0;
      if (!ac.signal.aborted) {
        try {
          setzePhase('Sync: Lücken-Nachlesen');
          const tries = await store.getGapTries();
          const hist = await store.loadHistory();

          const gaps = findHistoryGaps(hist, { nowRt: estimateNowRt(hist) })
            .filter((g) => (tries[gapKey(g)] ?? 0) < 2);
          if (gaps.length) {
            log.push(`${stamp()}  ${gaps.length} Lücke(n) erkannt: `
              + gaps.map((g) => `${g.hours.toFixed(1)} h`).join(', '));
            setSyncMsg(`Lücke nachlesen (${gaps[0].hours.toFixed(1)} h) …`);
            const extra = await ring.backfillGaps(
              gaps, maxRt, (n) => setSyncMsg(`Nachlesen … ${n} Records`), ac.signal,
            );
            if (extra.length) {
              const after = await store.mergeHistory(extra);
              backfilled = after - total;

            }

            for (const g of gaps) {
              const k = gapKey(g);
              if (extra.length) delete tries[k]; else tries[k] = (tries[k] ?? 0) + 1;
            }
            await store.setGapTries(tries);
            log.push(`${stamp()}  Nachgelesen · +${backfilled} Records aus Lücken`);
          }
        } catch (e) {

          log.push(`${stamp()}  Nachlesen übersprungen: ${e instanceof Error ? e.message : String(e)}`);
        }
      }

      await ring.disconnect();
      await store.setLastSyncMs(Date.now());
      log.push(`${stamp()}  Gelesen · +${recs.length} neu · gesamt ${total + backfilled} · Zeiger ${maxRt} · ${tRead}s · speichern ${tMerge} ms`);
      flushLog();
      setSyncMsg(`Gelesen ✅ +${recs.length} · rechne …`);

      const t = await refresh();
      const secs = Math.round((Date.now() - t0) / 1000);
      log.push(`${stamp()}  Ende · aufbereiten ${t.tShow} ms · rechnen ${t.tCalc} ms `
        + `(${t.nights} Nächte neu, ${t.skipped} schon gespeichert) · gesamt ${secs}s`);
      await store.setSyncLog(log); setSyncLog(log);
      setSyncMsg(ac.signal.aborted
        ? `Pausiert (App war im Hintergrund) · +${recs.length} · erneut auslesen für den Rest`
        : `Fertig ✅ +${recs.length} in ${secs}s · gesamt ${total}`);
      setTimeout(() => setSyncMsg(null), ac.signal.aborted ? 7000 : 3500);

      void autoSicherung('sync').then(async (r) => { if (r.status) setSicherungStat(r.status); setSicherung(await ladeSicherungEinstellungen()); }).catch(() => {});
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);

      const prev = await store.getSyncLog();
      const withErr = [...prev, `${new Date().toLocaleTimeString('de-DE')}  ABBRUCH: ${msg}`];
      await store.setSyncLog(withErr); setSyncLog(withErr);
      setSyncMsg(`❌ ${msg}`);
      setTimeout(() => setSyncMsg(null), 8000);
    } finally {
      setSyncing(false);
      syncAbortRef.current = null;
    }
  };

  const [moment, setMoment] = useState<{ an: boolean; restS: number; bpm: number | null; msg: string | null }>({ an: false, restS: 0, bpm: null, msg: null });
  const [momente, setMomente] = useState<store.Moment[]>([]);
  useEffect(() => { void store.getMoments().then(setMomente).catch(() => {}); }, []);
  const momentStart = async (dauerS: number) => {
    if (moment.an || liveOn || syncing) return;
    setMoment({ an: true, restS: dauerS, bpm: null, msg: 'Verbinde …' });
    const t0 = Date.now(); const hr: { s: number; bpm: number }[] = []; const ibis: number[] = [];
    const tick = setInterval(() => setMoment((m) => (m.an ? { ...m, restS: Math.max(0, dauerS - Math.round((Date.now() - t0) / 1000)) } : m)), 1000);
    try {
      const key = parseKeyHex(keyHex);
      const ring = new OuraRing(() => {});
      const id = await ring.connect(await store.getDeviceId());
      await store.setDeviceId(id);
      await ring.authenticate(key);
      setMoment((m) => ({ ...m, msg: null }));
      await ring.liveHeartRate(dauerS, (bpm, ibiMs) => { hr.push({ s: Math.round((Date.now() - t0) / 1000), bpm }); ibis.push(ibiMs); setMoment((m) => ({ ...m, bpm })); });
      await ring.disconnect();
      const bpms = hr.map((x) => x.bpm);
      const neu: store.Moment = {
        t: t0, dauerS, hr: hr.filter((_, i) => i % 2 === 0).slice(0, 600),
        meanHr: bpms.length ? Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length) : null,
        minHr: bpms.length ? minOf(bpms) : null, maxHr: bpms.length ? maxOf(bpms) : null,
        rmssd: ibis.length >= 10 ? Math.round((rmssd(ibis) ?? 0) * 10) / 10 : null, nIbi: ibis.length,
      };
      const alle = [...momente, neu]; setMomente(alle); await store.setMoments(alle);
      if (bpms.length) await heartbeatHaptic();
      setMoment({ an: false, restS: 0, bpm: null, msg: null });
    } catch (e) {
      setMoment({ an: false, restS: 0, bpm: null, msg: `❌ ${e instanceof Error ? e.message : String(e)}` });
    } finally { clearInterval(tick); }
  };

  const [gehtest, setGehtest] = useState<{ an: boolean; restS: number; bpm: number | null; msg: string | null }>({ an: false, restS: 0, bpm: null, msg: null });
  const [gehtests, setGehtests] = useState<store.WalkTest[]>([]);
  useEffect(() => { void store.getWalkTests().then(setGehtests).catch(() => {}); }, []);
  const gehtestStart = async () => {
    if (gehtest.an || liveOn || syncing) return;
    const dauerS = 360; const t0 = Date.now();
    setGehtest({ an: true, restS: dauerS, bpm: null, msg: 'Los: 6 Minuten zügig gehen, GPS läuft.' });
    let gpsWar = false;
    try { gpsWar = await isTrackingEnabled(); if (!gpsWar) await setTrackingEnabled(true); startWatch(); } catch {  }
    const tick = setInterval(() => setGehtest((g) => (g.an ? { ...g, restS: Math.max(0, dauerS - Math.round((Date.now() - t0) / 1000)) } : g)), 1000);
    const hrProben: number[] = [];
    try {
      await new Promise((res) => setTimeout(res, (dauerS - 35) * 1000));
      try {
        const key = parseKeyHex(keyHex); const ring = new OuraRing(() => {});
        await ring.connect(await store.getDeviceId()); await ring.authenticate(key);
        await ring.liveHeartRate(30, (bpm) => { hrProben.push(bpm); setGehtest((g) => ({ ...g, bpm })); });
        await ring.disconnect();
      } catch (e) { setGehtest((g) => ({ ...g, msg: `HF nicht gemessen: ${e instanceof Error ? e.message : String(e)}` })); }
      const restMs = t0 + dauerS * 1000 - Date.now(); if (restMs > 0) await new Promise((res) => setTimeout(res, restMs));
      const rows = await getLocationRows(dayKeyLokal(new Date(t0))).catch(() => [] as number[][]);
      const d0 = new Date(t0); const startMin = d0.getHours() * 60 + d0.getMinutes() + d0.getSeconds() / 60;
      const strecke = rows.length ? gpsStreckeM(rows, startMin - 0.2, startMin + dauerS / 60 + 0.2) : { m: 0, punkte: 0 };
      const hr = hrProben.length ? Math.round(hrProben.slice(-10).reduce((a, b) => a + b, 0) / Math.min(10, hrProben.length)) : null;
      const gender = DEFAULT_PROFILE.female ? 1 : 2;
      const vo2 = strecke.punkte >= 2 && hr != null ? Math.round(vo2maxUkk6MinWalk(DEFAULT_PROFILE.age, DEFAULT_PROFILE.weightKg, gender, strecke.m, DEMOGRAPHICS.heightM * 100, hr)) : null;
      const qualitaet = strecke.punkte < 2 ? 'ohne GPS-Strecke' : hr == null ? 'ohne HF' : strecke.punkte < 20 ? 'wenige GPS-Punkte' : 'gut';
      const neu: store.WalkTest = { t: t0, dauerS, distanceM: strecke.punkte >= 2 ? Math.round(strecke.m) : null, gpsPunkte: strecke.punkte, hr, vo2max: vo2, qualitaet };
      const alle = [...gehtests, neu]; setGehtests(alle); await store.setWalkTests(alle);
      setGehtest({ an: false, restS: 0, bpm: null, msg: vo2 != null ? `VO2max ≈ ${vo2} ml/kg/min (${Math.round(strecke.m)} m, HF ${hr})` : `Test gespeichert: ${qualitaet}.` });
    } finally {
      clearInterval(tick);
      if (!gpsWar) { try { stopWatch(); await setTrackingEnabled(false); } catch {  } }
    }
  };

  const liveHr = async () => {
    setLiveOn(true); setLiveBpm(null);
    try {
      const key = parseKeyHex(keyHex);
      const ring = new OuraRing(() => {});
      const id = await ring.connect(await store.getDeviceId());
      await store.setDeviceId(id);
      await ring.authenticate(key);
      let lastBpm: number | null = null;
      await ring.liveHeartRate(30, (bpm) => { lastBpm = bpm; setLiveBpm(bpm); });
      await ring.disconnect();
      if (lastBpm != null) await heartbeatHaptic();
    } catch (e: unknown) {
      setSyncMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
      setTimeout(() => setSyncMsg(null), 5000);
    } finally { setLiveOn(false); }
  };

  const captureExtBuffer = async () => {
    setFlightBusy(true); setFlightMsg('Verbinde …');
    try {
      const key = parseKeyHex(keyHex);
      const ring = new OuraRing((m) => setFlightMsg(m.slice(0, 80)));
      const id = await ring.connect(await store.getDeviceId());
      await store.setDeviceId(id);
      setFlightMsg('Authentifiziere …');
      await ring.authenticate(key);

      const from = gaps.length ? Math.min(...gaps.map((g) => g.startRt)) : 0;
      setFlightMsg('Sichere Rohpuffer …');
      const res = await ring.captureExtEnvelopes(
        from, (b) => setFlightMsg(`Sichere Rohpuffer … ${Math.round(b / 1024)} KB`),
      );
      await ring.disconnect();
      if (res.unsupported) {
        setFlightMsg('❌ Ring lehnt die erweiterte API ab — nichts zu sichern.');
        setTimeout(() => setFlightMsg(null), 9000);
        return;
      }
      const head = [
        `# Oura Rohpuffer (erweiterte Sync-API)`,
        `# ab Ringzeit ${from}  ·  ${res.packets} Pakete  ·  ${res.bytes} Bytes`,
        `# Abschluss: events=${res.status?.eventsReceived ?? '?'} bytesLeft=${res.status?.bytesLeft ?? '?'} rc=${res.status?.resultCode ?? '?'}`,
      ].join('\n');
      await shareText(
        `${head}\n${res.lines.join('\n')}\n`,
        'oura_extbuffer.txt', 'Oura Rohpuffer', 'Rohpuffer teilen',
      );
      setFlightMsg(`✅ ${res.packets} Pakete / ${Math.round(res.bytes / 1024)} KB gesichert.`);
      setTimeout(() => setFlightMsg(null), 9000);
    } catch (e: unknown) {
      setFlightMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
      setTimeout(() => setFlightMsg(null), 9000);
    } finally { setFlightBusy(false); }
  };

  const flightMode = async () => {
    setFlightBusy(true); setFlightMsg('Verbinde …');
    try {
      const key = parseKeyHex(keyHex);
      const ring = new OuraRing((m) => setFlightMsg(m.slice(0, 80)));
      const id = await ring.connect(await store.getDeviceId());
      await store.setDeviceId(id);
      setFlightMsg('Authentifiziere …');
      await ring.authenticate(key);
      setFlightMsg('Aktiviere Flugzeugmodus …');
      const ok = await ring.enableFlightMode(FLIGHT_MINUTES_RING4);
      await ring.disconnect();
      setFlightMsg(ok
        ? '✈️ Ring-Flugzeugmodus aktiv. Zum Beenden auf das Ladegerät legen (oder er endet nach 3 Tagen von selbst).'
        : '❌ Der Ring hat den Flugzeugmodus abgelehnt.');
      setTimeout(() => setFlightMsg(null), 14000);
    } catch (e: unknown) {
      setFlightMsg(`❌ ${e instanceof Error ? e.message : String(e)}`);
      setTimeout(() => setFlightMsg(null), 9000);
    } finally { setFlightBusy(false); }
  };

  const d = selDate ? days[selDate] : null;

  const ranges = useMemo(() => (selDate ? typicalRangesForDay(index, selDate) : null), [index, selDate]);
  const selIdx = selDate ? index.findIndex((x) => x.date === selDate) : -1;

  const allWk = useMemo(() => computed.activities?.workouts ?? [], [computed.activities]);

  const effStatus = useMemo(() => {
    const m: store.WorkoutStatus = { ...wkStatus };
    for (const w of allWk) {
      const key = store.workoutKey(w);
      if (!m[key] && confirmedActs.some((c) => istGleichesWorkout(c, w))) m[key] = 1;
    }
    return m;
  }, [wkStatus, confirmedActs, allWk]);
  const effType = useMemo(() => {
    const m: Record<string, string> = { ...wkType };
    for (const w of allWk) {
      const key = store.workoutKey(w);
      if (m[key]) continue;
      const c = confirmedActs.find((x) => istGleichesWorkout(x, w));
      if (c && c.behaviorId !== w.activityId) {
        const nm = ACTIVITY_NAME_DE[c.behaviorId];
        if (nm) m[key] = nm;
      }
    }
    return m;
  }, [wkType, confirmedActs, allWk]);

  const surfaceWk = allWk;
  const hiddenAutoCount = 0;
  const pendingWk = surfaceWk.filter((w) => !effStatus[store.workoutKey(w)]);

  const newestDate = index.length ? index[index.length - 1].date : null;
  const goPrev = () => { if (selIdx > 0) setSelDate(index[selIdx - 1].date); };
  const goNext = () => { if (selIdx >= 0 && selIdx < index.length - 1) setSelDate(index[selIdx + 1].date); };
  const dateStr = selDate
    ? new Date(selDate + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
    : '—';

  const runExport = async (fn: () => Promise<ExportResult>) => {
    const r = await fn();
    if (r.message) {
      setSyncMsg(r.message);
      setTimeout(() => setSyncMsg(null), r.ok ? 3500 : 8000);
    }
  };

  const handleImportNutzerdaten = async () => {
    const input = nutzerdatenInputRef.current;
    const file = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;
    setSyncMsg('⏳ Nutzerdaten werden eingespielt …');
    try {
      const r = await store.importNutzerdatenText(await file.text());
      setTagsState(await store.getTags()); setBedEditsState(await store.getBedEdits());
      setSyncMsg(`✅ ${r.uebernommen.length} Datensätze übernommen — ${r.bettzeitEdits ? 'bearbeitete Nächte rechnen neu …' : 'Anzeige wird aufgebaut …'}`);
      await refresh({ force: false });
      setTimeout(() => setSyncMsg(null), 6000);
    } catch (err) {
      setSyncMsg(`❌ Nutzerdaten nicht lesbar: ${err instanceof Error ? err.message : String(err)}`);
      setTimeout(() => setSyncMsg(null), 9000);
    }
  };

  const handleImportFile = async () => {
    const input = importInputRef.current;
    let file: File | null | undefined = input?.files?.[0];
    if (input) input.value = '';
    if (!file) return;
    setSyncMsg('⏳ Importiere Rohdaten …');
    try {

      const { parsed, total } = await store.importHistoryFromBlob(file);
      file = null;
      setSyncMsg(`✅ ${parsed.toLocaleString('de-DE')} Records gelesen — nur Geändertes wird gerechnet …`);

      await refresh({});
      setSyncMsg(`✅ Import fertig: ${total.toLocaleString('de-DE')} Records gesamt.`);
      setTimeout(() => setSyncMsg(null), 6000);
    } catch (err) {
      setSyncMsg(`❌ Import fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`);
      setTimeout(() => setSyncMsg(null), 9000);
    }
  };

  const buildAllValues = (): string => {
    const r1 = (x: number | null | undefined) => (x == null ? null : Math.round(x * 100) / 100);
    const fac = (contribs: { score: number | null; value?: string }[] | undefined, map: { i: number; name: string }[]) =>
      map.map((f) => ({ name: f.name, score: contribs?.[f.i]?.score ?? null, value: contribs?.[f.i]?.value ?? null }));
    const out = index.map((h) => {
      const day = h.date; const d = days[day]; const sc = scores[day];
      if (!d) return { datum: day, hinweis: 'kein Tages-Dokument' };
      const sd = computed.stress?.days[day];
      const wko = (computed.activities?.workouts ?? []).filter((w) => w.day === day);
      return {
        datum: day,
        tagesform: sc?.readiness ? {
          score: sc.readiness.score, ruhepuls_Smin: r1(d.hr.resting), hfv_ms: r1(d.readiness.hrv_rmssd_ms),
          koerpertemp_abw_C: r1(h.temp_dev_c), atemfrequenz_min: r1(d.sleep.breath_per_min), atem_quelle: d.sleep.breath_source,
          hr: { ruhe: r1(d.hr.resting), median: r1(d.hr.median), p90: r1(d.hr.p90), max: r1(d.hr.max) },
          faktoren: fac(sc.readiness.contributors, OURA_READINESS_FACTORS),
        } : null,
        schlaf: sc?.sleep ? {
          score: sc.sleep.score, quelle: d.sleep.stage_source,
          gesamtschlaf_h: r1(d.sleep.total_sleep_h), zeit_im_bett_h: r1(d.sleep.total_h), effizienz_pct: r1(d.sleep.efficiency),
          latenz_min: r1(d.sleep.latency_min), wachphasen: d.sleep.wake_count,
          rem_h: r1(d.sleep.stages_h.rem), tief_h: r1(d.sleep.stages_h.deep), leicht_h: r1(d.sleep.stages_h.light), wach_h: r1(d.sleep.stages_h.awake),
          atmung_min: r1(d.sleep.breath_per_min), atem_quelle: d.sleep.breath_source, haut_temp_C: r1(d.sleep.skin_temp_c), hr_schlaf: r1(d.sleep.hr_bpm), spo2_pct: r1(d.sleep.spo2_pct),
          faktoren: fac(sc.sleep.contributors, OURA_SLEEP_FACTORS),
        } : null,
        aktivitaet: sc?.activity ? {
          score: sc.activity.score, aktiv_kcal: r1(d.insights?.active_kcal), grundumsatz_kcal: r1(d.insights?.bmr_kcal), gesamt_kcal: r1(d.insights?.total_kcal),
          schritte: d.insights?.steps ?? null, aktive_min: d.activity.active_min, sitzend_min: d.activity.sedentary_min,
          tagesziel_kcal: d.activity.ecore_inputs?.daily_target ?? null,
          faktoren: fac(sc.activity.contributors, OURA_ACTIVITY_FACTORS),
          erkannte_workouts: wko.map((w) => ({
            typ: w.activityName, start_min: w.startMin, ende_min: w.endMin,
            dauer_min: w.durationMin, konfidenz: r1(w.confidence),
            kcal: w.kcal ?? null, hf_mittel: w.avgHr ?? null,
            met: w.met ?? null, kcal_modus: w.kcalMode ?? null,
          })),
        } : null,
        stress: sd ? { gestresst_min: sd.stressedMin, erholt_min: sd.restoredMin, bins_gueltig: sd.binsValid, bins_gesamt: sd.binsTotal } : null,
      };
    });

    const cv = computed.ppg?.cva ?? null;
    const herz = cv ? {
      gefaessalter_j: r1(cv.cva), gefaessalter_unkalibriert: r1(cv.cvaUncalibrated),
      pwv_m_s: r1(cv.pwv), sbp_mmHg: r1(cv.sbp), dbp_mmHg: r1(cv.dbp),
      gemessen_alter_j: cv.demographics?.ageYears ?? null,
    } : null;
    return JSON.stringify({
      exportiert: new Date().toISOString(), profil: 'Alter 35, m, 75 kg, 175 cm',
      herz_kreislauf: herz, herz_hinweis: computed.ppg?.cvaNote ?? null,
      tage: out,
    }, null, 2);
  };
  const exportValues = () => void runExport(() => shareText(buildAllValues(), 'oura_tageswerte.json', 'Oura Tageswerte (alle Seiten)', 'Tageswerte teilen'));
  buildAllValuesRef.current = buildAllValues;

  const goVitals = () => { setDetail(null); setTab('vitals'); };
  const cvaR = computed.ppg?.cva ?? null;

  const resilience = useMemo(
    () => computeResilience(computed.stress, computed.nights, (dd) => {
      const sc = scores[dd];
      return {
        sleepScore: sc?.sleep.score ?? null,
        hrvBalance: sc?.readiness.contributors[7]?.score ?? null,
        recoveryIndex: sc?.readiness.contributors[6]?.score ?? null,
        restingHeartRate: sc?.readiness.contributors[4]?.score ?? null,
      };
    }),
    [computed.stress, computed.nights, scores],
  );
  const haliteR = computed.ppg?.halite ?? null;
  const bdiR = selDate ? computed.nights[selDate]?.bdi ?? null : null;
  const hrChip = liveBpm ?? d?.hr.resting ?? d?.hr.median ?? null;
  const cvaAge = cvaR?.demographics.ageYears ?? null;
  const cvaDelta = cvaR && cvaAge != null ? cvaR.cva - cvaAge : null;
  const cvaColor = cvaDelta == null ? scoreColor.readiness
    : cvaDelta <= 0 ? scoreColor.activity : cvaDelta <= 5 ? scoreColor.readiness : 'var(--color-coral)';
  const haliteColor = !haliteR ? scoreColor.sleep
    : haliteR.riskLevel === 0 ? scoreColor.activity : haliteR.riskLevel === 0.5 ? scoreColor.readiness : 'var(--color-coral)';
  const bdiOk = !!bdiR && bdiR.signalQuality === 1;
  const bdiColor = bdiR && bdiR.bdiStatus === 2 ? 'var(--color-warn)' : scoreColor.activity;

  const stressHead = (() => {
    const s = computed.stress;
    const localKeys = s ? Object.keys(s.days) : [];
    const allKeys = [...new Set([...localKeys, ...Object.keys(cloudStress)])].sort();
    if (!allKeys.length) return null;
    const k = selDate && (s?.days[selDate] || cloudStress[selDate]) ? selDate : allKeys[allKeys.length - 1];
    if (!k) return null;
    const eff = effectiveStress(s?.days[k], cloudStress[k]);
    return { date: k, stressedMin: eff.stressedMin, restoredMin: eff.restoredMin, hasData: eff.hasData };
  })();
  const stressOk = !!stressHead && stressHead.hasData;
  const stressColor = !stressOk || !stressHead ? scoreColor.sleep
    : stressHead.stressedMin < 30 ? scoreColor.activity
      : stressHead.stressedMin < 90 ? 'var(--color-warn)' : 'var(--color-coral)';
  const chips = d ? [
    { key: 'readiness', label: 'Tagesform', icon: <Gauge size={15} />, color: scoreColor.readiness,
      value: d.readiness.score ?? '—', progress: d.readiness.score, dim: d.readiness.score == null,
      onClick: () => setDetail('readiness') },
    { key: 'sleep', label: 'Schlaf', icon: <Moon size={15} />, color: scoreColor.sleep,
      value: d.sleep.score ?? '—', progress: d.sleep.score, dim: d.sleep.score == null,
      onClick: () => setDetail('sleep') },
    { key: 'activity', label: 'Aktivität', icon: <Flame size={15} />, color: scoreColor.activity,
      value: d.activity.score ?? '—', progress: d.activity.score, dim: d.activity.score == null,
      onClick: () => setDetail('activity') },
    { key: 'hr', label: 'Herzfrequenz', icon: <HeartPulse size={15} />, color: 'var(--color-coral)',
      value: hrChip ?? '—', progress: null, dim: hrChip == null, onClick: () => setDetail('hr') },
    { key: 'cva', label: 'Herzalter', icon: <Heart size={15} />, color: cvaColor,
      value: cvaR ? Math.round(cvaR.cva) : '—', progress: null, dim: !cvaR, onClick: goVitals },
    { key: 'halite', label: 'Herzgesundheit', icon: <Stethoscope size={15} />, color: haliteColor,
      value: haliteR ? Math.round(haliteR.calibrated * 100) : '—', progress: null, dim: !haliteR, onClick: goVitals },
    { key: 'bdi', label: 'Atmung', icon: <Wind size={15} />, color: bdiColor,
      value: bdiOk && bdiR ? Math.round(bdiR.bdiIndex) : '—', progress: null, dim: !bdiOk,
      onClick: () => setDetail('sleep') },
    { key: 'stress', label: 'Stress', icon: <Activity size={15} />, color: stressColor,
      value: stressOk && stressHead ? Math.round(stressHead.stressedMin) : '—', progress: null,
      dim: !stressOk, onClick: () => setDetail('stress') },
  ] : [];

  const pillDetail: PillKind | null = !panel && (detail === 'readiness' || detail === 'sleep'
    || detail === 'activity' || detail === 'hr' || detail === 'stress') ? detail : null;

  return (
    <div className="mx-auto min-h-full max-w-[440px] px-4 pb-24 pt-[max(20px,env(safe-area-inset-top))]">
      {}
      {tab === 'today' && !panel && <StarrySky />}

      {}
      <input ref={importInputRef} type="file"
        accept=".ndjson,application/x-ndjson,application/octet-stream,text/plain"
        onChange={() => { void handleImportFile(); }} style={{ display: 'none' }} />
      <input ref={nutzerdatenInputRef} type="file" accept=".json,application/json,text/plain"
        onChange={() => { void handleImportNutzerdaten(); }} style={{ display: 'none' }} />
      {detail === 'stress' && !panel && (
        <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true"
          style={{ background: 'radial-gradient(135% 55% at 50% 0%, #341828 0%, #1a0f1c 34%, transparent 62%)' }} />
      )}

      <header className="mx-0.5 mb-3 mt-1 flex items-center justify-between gap-2">
        {}
        <button onClick={() => setMenuOpen(true)} aria-label="Menü öffnen"
          className="shrink-0 rounded-full border border-line bg-card p-2 text-mut transition-transform active:scale-95">
          <Menu size={18} />
        </button>

        {}
        <div className="min-w-0 flex-1 text-center">
          <h1 className="truncate text-[16px] font-bold capitalize leading-tight">
            {detail && !panel
              ? (detail === 'readiness' ? 'Tagesform' : detail === 'sleep' ? 'Schlaf'
                : detail === 'activity' ? 'Aktivität' : detail === 'hr' ? 'Herzfrequenz'
                : detail === 'stress' ? 'Stress' : detail === 'symptom' ? 'Symptommelder'
                : detail === 'resilience' ? 'Resilienz' : detail === 'stressmgmt' ? 'Stressbewältigung'
                : detail === 'activityReview' ? 'Aktivitäten' : 'Details')
              : tab === 'today' ? 'Ring Reader' : tab === 'vitals' ? 'Vitalwerte' : 'Trends'}
          </h1>
          <div className="text-[11px] text-faint">
            {detail && !panel ? 'Ring Reader'
              : tab === 'today' ? (index.length ? 'Heute' : 'Noch keine Daten')
                : 'Ring Reader'}
          </div>
        </div>

        {}
        <button onClick={() => { setMenuOpen(false); setPanel('ring'); }} aria-label="Ring & Gerät"
          className="relative shrink-0 rounded-full border border-line bg-card p-2 text-mut transition-transform active:scale-95">
          <CircleDot size={18} className="text-sleep" />
          {d && d.device.battery_pct != null && (
            <span className="tnum absolute -bottom-1.5 -right-1.5 rounded-full border border-line bg-card px-1 text-[9px] font-bold leading-[14px] text-activity">
              {Math.round(d.device.battery_pct)}
            </span>
          )}
        </button>
      </header>

      {}
      {anzeigeStand !== null && (
        <div className="mb-3 rounded-2xl border border-[#3d4a6b]/60 bg-[#1a2136]/90 px-4 py-2 text-[12px] text-[#9fb0d0]">
          Stand {new Date(anzeigeStand).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr — aktualisiere im Hintergrund …
        </div>
      )}
      {safeBanner && (
        <div role="alert"
          className="mb-3 rounded-2xl border border-[#c0524c]/70 bg-[#3a1614]/90 px-4 py-3 text-[12.5px] leading-snug text-[#ffb9b3]">
          {safeBanner}
        </div>
      )}

      {}
      {menuOpen && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Menü">
          <button aria-label="Menü schließen" onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
          <div className="drawer-in absolute inset-y-0 left-0 flex w-[82%] max-w-[300px] flex-col border-r border-line bg-bg2 pb-[env(safe-area-inset-bottom)] pt-[max(18px,env(safe-area-inset-top))] shadow-2xl">
            <div className="flex items-center justify-between px-5 pb-4 pt-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-readiness to-sleep">
                  <CircleDot size={18} className="text-white" />
                </span>
                <div>
                  <div className="text-[15px] font-bold leading-tight">Ring Reader</div>
                  <div className="text-[11px] text-faint">Cloud-frei · on-device</div>
                </div>
              </div>
              <button onClick={() => setMenuOpen(false)} aria-label="Schließen" className="rounded-full p-1.5 text-mut active:bg-card">
                <X size={18} />
              </button>
            </div>
            <div className="mx-4 mb-1 h-px bg-line" />
            <nav className="flex flex-col px-2.5 py-1">
              {([
                ['profile', 'Mein Profil', <UserRound key="p" size={19} />],
                ['resilience', 'Resilienz', <Waves key="re" size={19} />],
                ['stressmgmt', 'Stressbewältigung', <Activity key="sm" size={19} />],
                ['symptom', 'Symptommelder', <Radar key="sy" size={19} />],
                ['ring', 'Meine Geräte', <CircleDot key="r" size={19} />],
                ['settings', 'Einstellungen', <SettingsIcon key="s" size={19} />],
                ['export', 'Rohdaten exportieren', <Share2 key="e" size={19} />],
                ['import', 'Rohdaten importieren', <Upload key="i" size={19} />],
                ['exportvals', 'Tageswerte exportieren (JSON)', <Share2 key="ev" size={19} />],
                ['debug', 'Debug-Bericht exportieren', <Share2 key="dbg" size={19} />],
                ['trends', 'Trends', <TrendingUp key="t" size={19} />],
                ['about', 'Über', <Info key="a" size={19} />],
              ] as [string, string, ReactNode][]).map(([id, label, icon]) => (
                <button key={id}
                  onClick={() => {
                    setMenuOpen(false);
                    if (id === 'trends') { setDetail(null); setPanel(null); setTab('trends'); }
                    else if (id === 'symptom') { setPanel(null); setTab('today'); setDetail('symptom'); }
                    else if (id === 'resilience') { setPanel(null); setTab('today'); setDetail('resilience'); }
                    else if (id === 'stressmgmt') { setPanel(null); setTab('today'); setDetail('stressmgmt'); }
                    else if (id === 'export') { void runExport(exportHistory); }
                    else if (id === 'import') { importInputRef.current?.click(); }
                    else if (id === 'exportvals') { exportValues(); }
                    else if (id === 'debug') { void runExport(exportDebugBericht); }
                    else setPanel(id as 'profile' | 'ring' | 'settings' | 'about');
                  }}
                  className="flex items-center gap-3.5 rounded-xl px-3 py-3 text-left text-[15px] font-medium text-tx transition-colors active:bg-card">
                  <span className="text-mut">{icon}</span>{label}
                </button>
              ))}
            </nav>
            <p className="mt-auto px-5 pb-3 pt-2 text-[10.5px] leading-snug text-faint">
              Alles bleibt auf diesem iPhone. Kein Server, keine Cloud, kein Oura-Account.
            </p>
          </div>
        </div>
      )}

      {}
      {panel === 'profile' && (
        <ProfilePanel onSaveProfile={saveBodyProfile} profileConfigured={profileConfigured} keyHex={keyHex} keyOk={keyOk} onKey={saveKey}
          token={token} onToken={saveToken} calcBusy={calcBusy} syncing={syncing}
          onCloudLoad={() => { void refresh(); }} onCloudSeed={cloudSeedActivities}
          onCloudSeedStress={cloudSeedStress} onBack={() => setPanel(null)} />
      )}
      {panel === 'ring' && (
        <RingPanel akkuRestH={akkuRestStunden(index)} d={d} devInfo={devInfo} diag={diag} cursorRt={cursorRt} recCount={recCount} gaps={gaps}
          onBack={() => setPanel(null)} onFullSync={() => void sync(true)} syncing={syncing}
          onFlightMode={flightMode} flightBusy={flightBusy} flightMsg={flightMsg} keyOk={keyOk}
          onCaptureExt={captureExtBuffer} finden={finden} onFinden={() => { void ringFinden(); }} letzterOrt={letzterOrt} />
      )}
      {panel === 'settings' && (
        <SettingsPanel computed={computed} calcBusy={calcBusy} syncing={syncing} syncLog={syncLog}
          onRecalc={() => { void refresh({ force: true }); }}
          onClear={async () => { await store.clearHistory(); setPapierkorb(await store.papierkorbInfo()); await refresh(); }}
          papierkorb={papierkorb}
          onRestore={async () => { if (await store.restoreFromPapierkorb()) { setPapierkorb(null); await refresh({ force: false }); } }}
          onExportHistory={() => { void runExport(exportHistory); }}
          onExportComputed={() => { void runExport(exportComputed); }}
          onExportNutzerdaten={(mit) => { void runExport(() => exportNutzerdaten(mit)); }}
          onImportNutzerdaten={() => nutzerdatenInputRef.current?.click()}
          sicherung={sicherung} sicherungStat={sicherungStat}
          onSicherungOrdner={async () => {
            const st = await sicherungOrdnerWaehlen(); if (!st) return;
            setSicherungStat(st);
            if (!sicherung.aktiv) { const e = { ...sicherung, aktiv: true }; setSicherung(e); await speichereSicherungEinstellungen(e); }
            const r = await autoSicherung('manuell'); if (r.status) setSicherungStat(r.status); setSicherung(await ladeSicherungEinstellungen());
          }}
          onSicherungChange={async (e) => { setSicherung(e); await speichereSicherungEinstellungen(e); }}
          onSicherungJetzt={async () => { const r = await autoSicherung('manuell'); if (r.status) setSicherungStat(r.status); setSicherung(await ladeSicherungEinstellungen()); }}
          notify={notify}
          onHealthExport={() => { void healthExport(); }}
          onNotifyChange={async (e) => { setNotify(e); await setNotifyEinstellungen(e); try { await planeBenachrichtigungen({ index, days, letzterSyncMs: await store.getLastSyncMs() }); } catch {  } }}
          onBack={() => setPanel(null)} zielKcal={zielKcal} onZielKcal={(k) => { void setZielKcal(k); }} theme={theme} onTheme={setTheme} />
      )}
      {panel === 'about' && <AboutPanel onBack={() => setPanel(null)} />}

      {!d && !panel && (
        <Card>
          <p className="text-[13.5px] leading-relaxed text-mut">
            Noch keine Daten. Trag deinen Auth-Key im Menü (☰ oben links) unter
            <b className="text-tx"> Mein Profil</b> ein und tippe unten auf <b className="text-tx">Ring auslesen</b>.
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-faint">
            Bluetooth an, Ring in der Nähe, offizielle Oura-App schließen
            (der Ring lässt nur eine Verbindung zu).
          </p>
        </Card>
      )}

      {detail === 'stress' && !panel && (
        <StressDetail stress={computed.stress} cloudStress={cloudStress} selDate={selDate}
          dateStr={dateStr} selIdx={selIdx} total={index.length}
          onPrev={goPrev} onNext={goNext}
          onBack={() => { setDetail(null); setSelDate(newestDate); }} />
      )}
      {detail === 'hr' && !panel && d && (
        <HeartRateDetail d={d} stress={computed.stress} cloudStress={cloudStress} selDate={selDate}
          dateStr={dateStr} selIdx={selIdx} total={index.length}
          onPrev={goPrev} onNext={goNext}
          onBack={() => { setDetail(null); setSelDate(newestDate); }} />
      )}
      {detail === 'activityReview' && !panel && (
        <ActivityReview workouts={surfaceWk} hiddenAuto={hiddenAutoCount} days={days} wkStatus={effStatus} wkType={effType}
          onConfirm={(k, w) => { setWk(k, 1); schreibeBestaetigt(w, NAME_ZU_ID.get(wkType[k] ?? '') ?? w.activityId); }}
          onDismiss={(k, w) => { setWk(k, -1); schreibeBestaetigt(w, null); }}
          onEdit={(k, typ, w) => { editWk(k, typ); schreibeBestaetigt(w, NAME_ZU_ID.get(typ) ?? w.activityId); }}
          onBack={() => { setDetail(null); setSelDate(newestDate); }} />
      )}
      {detail === 'symptom' && !panel && (
        <SymptomDetail days={days} selDate={selDate}
          dateStr={dateStr} selIdx={selIdx} total={index.length}
          onPrev={goPrev} onNext={goNext}
          onBack={() => { setDetail(null); setSelDate(newestDate); }} />
      )}
      {detail === 'resilience' && !panel && (
        <ResilienceDetail resilience={resilience} onBack={() => { setDetail(null); setSelDate(newestDate); }} />
      )}
      {detail === 'stressmgmt' && !panel && (
        <StressManagementDetail resilience={resilience} nights={computed.nights} stress={computed.stress}
          cloudStress={cloudStress} onOpen={(t) => setDetail(t)}
          onBack={() => { setDetail(null); setSelDate(newestDate); }} />
      )}
      {d && detail && detail !== 'stress' && detail !== 'hr' && detail !== 'activityReview' && detail !== 'symptom' && detail !== 'resilience' && detail !== 'stressmgmt' && !panel && (
        <ScoreDetail kind={detail} d={d} days={index} allDays={days} range={ranges?.[detail] ?? null}
          bedEdit={selDate ? bedEdits[selDate] ?? null : null} onBedEdit={selDate ? (w) => bedEditSpeichern(selDate, w) : undefined}
          kalender={{ index, selDate, onPick: (x) => setSelDate(x) }}
          sc={selDate ? scores[selDate] : undefined} selDate={selDate}
          computed={computed} calcBusy={calcBusy} engineOff={engineOff}
          dateStr={dateStr} selIdx={selIdx} total={index.length}
          onPrev={goPrev} onNext={goNext} wkStatus={effStatus} wkType={effType}
          onBack={() => { setDetail(null); setSelDate(newestDate); }} manuell={manualActs} wkEdits={wkEdits} onAddManual={addManual} onDeleteManual={deleteManual} onEditZeit={editZeit} />
      )}

      {d && !detail && !panel && tab === 'today' && (
        <>
          {}
          <div className="mb-4 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {chips.map((c) => (
              <CircleChip key={c.key} icon={c.icon} value={c.value} label={c.label}
                color={c.color} progress={c.progress} dim={c.dim} onClick={c.onClick} />
            ))}
          </div>
          {ranges && (ranges.readiness || ranges.sleep || ranges.activity) && (
            <TypicalRangeCard ranges={ranges} selDate={selDate} onOpen={(k) => setDetail(k)} />
          )}
          {selDate && <TagsCard day={selDate} tags={tags[selDate] ?? []} onToggle={toggleTag} onUpdate={updateTag} auffaellig={!!ranges && (['sleep', 'readiness', 'activity'] as ScoreKind[]).some((k) => ranges[k]?.position === 'below')} />}

          {}
          {pendingWk.length > 0 && (
            <button onClick={() => setDetail('activityReview')}
              className="mb-3 flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left"
              style={{ background: 'var(--surface-2, rgba(127,127,127,0.10))', border: '1px solid color-mix(in srgb, var(--color-activity) 55%, transparent)' }}>
              <span className="flex items-center gap-2.5">
                <Activity size={20} className="text-activity" />
                <span>
                  <span className="block text-[15px] font-bold">Aktivitäten prüfen</span>
                  <span className="block text-[12px] text-mut">
                    {pendingWk.length} erkannte {pendingWk.length === 1 ? 'Aktivität' : 'Aktivitäten'} — bestätigen oder bearbeiten
                  </span>
                </span>
              </span>
              <ChevronRight size={18} className="text-faint" />
            </button>
          )}

          {}
          <StrainWarning days={days} selDate={selDate} onOpen={() => setDetail('symptom')} />

          {}
          <ResilienceCard resilience={resilience} onOpen={() => setDetail('resilience')} />

          <Card>
            <button onClick={() => setDetail('sleep')} className="mb-2 flex w-full items-center justify-between">
              <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wider text-mut"><Moon size={15} className="text-sleep" /> Schlaf</span>
              <ChevronRight size={16} className="text-faint" />
            </button>
            <Row k="Zeit im Bett">{fmtH(d.sleep.total_h)}</Row>
            {d.sleep.bedtime && <Row k="Bettzeit">{d.sleep.bedtime}<Unit>–</Unit>{d.sleep.wake_time}</Row>}
            <Row k="Herzfrequenz (Schlaf)">{num(d.sleep.hr_bpm)}<Unit>bpm</Unit></Row>
            {d.sleep.spo2_pct != null && <Row k="SpO₂ (Blutsauerstoff)">{num(d.sleep.spo2_pct)}<Unit>%</Unit></Row>}
            <Row k="Hauttemperatur">{num(d.sleep.skin_temp_c)}<Unit>°C</Unit></Row>
          </Card>
          <TimelineCard d={d} workouts={computed.activities?.workouts ?? []} tags={selDate ? tags[selDate] ?? [] : []} manuell={selDate ? manualActs.filter((m) => m.day === selDate) : []} />

          <div className="grid grid-cols-2 gap-2.5">
            <Card title="HRV (RMSSD)">
              <div className="tnum mb-1 flex items-center gap-1.5 text-[28px] font-extrabold">
                <HeartPulse size={19} className="text-readiness" />{num(d.readiness.hrv_rmssd_ms)}
                <span className="text-[13px] font-medium text-mut">ms</span>
              </div>
              <Sparkline data={d.hrv_trend_ms} color="var(--color-readiness)" />
            </Card>
            <Card title="Herzfrequenz">
              <Row k="Ruhe">{num(d.hr.resting)}<Unit>bpm</Unit></Row>
              <Row k="Ø">{num(d.hr.median)}<Unit>bpm</Unit></Row>
              <Row k="Spitze">{num(d.hr.max)}<Unit>bpm</Unit></Row>
            </Card>
          </div>

          <div id="stress-today" style={{ scrollMarginTop: 72 }}>
            <StressCard stress={computed.stress} cloudStress={cloudStress} nights={computed.nights} selDate={selDate} busy={calcBusy} engineOff={engineOff} />
          </div>
        </>
      )}

      {d && !detail && !panel && tab === 'vitals' && (
        <VitalsTab d={d} liveBpm={liveBpm} liveOn={liveOn} onLive={liveHr} moment={moment} momente={momente} onMoment={(sek) => { void momentStart(sek); }} gehtest={gehtest} gehtests={gehtests} onGehtest={() => { void gehtestStart(); }}
          ppg={computed.ppg} calcBusy={calcBusy} engineOff={engineOff}
          stress={computed.stress} cloudStress={cloudStress} nights={computed.nights} selDate={selDate} days={days} />
      )}
      {d && !detail && !panel && tab === 'trends' && <TrendsTab days={index} allDays={days} tags={tags} />}

      {}
      {}
      {!pillDetail && (
        <>
          <button onClick={() => void sync()} disabled={syncing || calcBusy}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-readiness to-[#5a86ff] py-[15px] text-[15px] font-bold text-white disabled:opacity-60">
            <RefreshCw size={18} className={syncing || calcBusy ? 'animate-spin' : ''} />
            {syncing ? 'Lese Ring aus …' : calcBusy ? 'Berechne …' : 'Ring auslesen'}
          </button>
          {syncMsg && (
            <p className="mt-2 break-words text-center text-[12px] leading-snug text-mut">{syncMsg}</p>
          )}
          {}
          {calcMsg && (
            <p className="mt-2 break-words text-center text-[12px] leading-snug text-sleep">{calcMsg}</p>
          )}
          <p className="mt-4 text-center text-[10.5px] leading-relaxed text-faint">
            Lokal &amp; cloud-frei · direkt vom Ring · Scores ≈ Näherung
          </p>
        </>
      )}

      {pillDetail ? (
        <>
          <div aria-hidden className="h-16" />
          <DetailPillBar active={pillDetail} onSelect={(k) => setDetail(k)} />
        </>
      ) : (
        <TabBar tab={tab} setTab={(t) => { setTab(t); setDetail(null); setPanel(null); setSelDate(newestDate); }} icons={{
          today: <Sun size={20} />, vitals: <HeartPulse size={20} />, trends: <TrendingUp size={20} />,
        }} />
      )}
    </div>
  );
}

function SourceBadge({ exact, cloud, v2 }: { exact: boolean; cloud?: boolean; v2?: boolean }) {
  if (cloud) return (
    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#132a24] px-2 py-0.5 text-[10.5px] text-[#4ac6a0]">
      ☁ Aus Oura-Cloud geladen
    </div>
  );
  return exact ? (
    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#1a2340] px-2 py-0.5 text-[10.5px] text-sleep">
      ● {v2 ? 'Ring-Algorithmus v2 · lokal gerechnet' : 'Echtes Oura-Netz · lokal gerechnet'}
    </div>
  ) : (
    <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#241c12] px-2 py-0.5 text-[10.5px] text-warn">
      ✳︎ geschätzt (Aktigraphie)
    </div>
  );
}

function CardNote({ busy, note, engineOff }: { busy: boolean; note: string | null; engineOff: boolean }) {
  if (busy) return <p className="text-[12px] text-mut">Wird berechnet …</p>;
  if (engineOff) {
    return (
      <p className="text-[11.5px] leading-snug text-faint">
        Ouras Netze rechnen nur auf dem iPhone (natives CoreML-Plugin) — im Browser nicht verfügbar.
      </p>
    );
  }
  if (note) return <p className="text-[11.5px] leading-snug text-faint">{note}</p>;
  return <p className="text-[11.5px] leading-snug text-faint">Noch nichts berechnet — Ring auslesen.</p>;
}

function BdiCard({ night, busy, engineOff }: {
  night: store.ComputedNight | undefined; busy: boolean; engineOff: boolean;
}) {
  const ok = night?.bdi ?? null;
  const assessable = !!ok && ok.signalQuality === 1;
  const elevated = !!ok && ok.bdiStatus === 2;
  const statusWord = !ok ? '' :
    ok.signalQuality === 3 ? 'nicht bewertbar · zu wenig Schlaf' :
    ok.signalQuality === 4 ? 'nicht bewertbar · zu wenig Signal' :
    elevated ? 'erhöht' : 'unauffällig';
  const statusColor = !assessable ? 'var(--color-mut)' : elevated ? 'var(--color-warn)' : 'var(--color-activity)';

  const f1 = (x: number | null | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(1) : '—');

  return (
    <Card title="Atmung / Apnoe">
      {!ok && <CardNote busy={busy} note={night?.bdiNote ?? null} engineOff={engineOff} />}
      {ok && (
        <>
          <SourceBadge exact />
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-mut">Atemstörungs-Index</span>
            <span className="tnum text-[26px] font-extrabold" style={{ color: statusColor }}>
              {assessable ? f1(ok.bdiIndex) : '—'}
            </span>
          </div>
          <p className="mb-2 text-right text-[12px]" style={{ color: statusColor }}>{statusWord}</p>
          <div className="mt-1">
            <Row k="Anteil Schlaf mit Störung">{assessable ? f1(ok.bdiIndex) : '—'}<Unit>%</Unit></Row>
            <Row k="davon NREM">{assessable ? f1(ok.odiNrem) : '—'}<Unit>%</Unit></Row>
            <Row k="davon REM">{assessable ? f1(ok.odiRem) : '—'}<Unit>%</Unit></Row>
            <Row k="Betroffene Schlaf-Epochen">{ok.apneaEpochs ?? '—'} / {ok.sleepEpochs ?? '—'}</Row>
            <Row k="Mittlere Wahrscheinlichkeit">{ok.meanApneaProb != null ? f1(ok.meanApneaProb * 100) : '—'}<Unit>%</Unit></Row>
            <Row k="Schlafzeit (Modell)">{ok.tstMin != null ? fmtH(ok.tstMin / 60) : '—'}</Row>
            <Row k="IBI-Abdeckung im Schlaf">{ok.pCoverageIbi == null || Number.isNaN(ok.pCoverageIbi) ? '—' : Math.round(ok.pCoverageIbi)}<Unit>%</Unit></Row>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-mut">
            Index = Anteil der Schlaf-Epochen (je 30 s) mit erkanntem Atemaussetzer/Hypopnoe.
            {elevated ? ' Ab 15 gilt der Wert als erhöht — bei Verdacht ärztlich abklären lassen.'
              : assessable ? ' Unter 15 — unauffällig.'
              : ok.signalQuality === 3 ? ' Für eine Bewertung braucht das Netz ≥ 3 h Schlaf.'
              : ' Für eine Bewertung braucht das Netz ≥ 70 % IBI-Signalabdeckung im Schlaf.'}
            {' '}Kein Medizinprodukt.
          </p>
        </>
      )}
    </Card>
  );
}

function StepsCard({ steps, selDate, busy }: {
  steps: store.ComputedSteps | null; selDate: string | null; busy: boolean;
}) {
  const entries = steps ? Object.keys(steps.days).sort().map((date) => ({ date, steps: steps.days[date] })) : [];
  const head = entries.find((x) => x.date === selDate) ?? entries[entries.length - 1] ?? null;
  const headLabel = head
    ? new Date(head.date + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
    : '';

  return (
    <Card title="Schritte">
      {!head && <CardNote busy={busy} note={steps?.note ?? null} engineOff={false} />}
      {head && (
        <>
          <SourceBadge exact />
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-mut">{headLabel}</span>
            <span className="tnum text-[26px] font-extrabold" style={{ color: 'var(--color-activity)' }}>
              {head.steps.toLocaleString('de-DE')}<span className="ml-1 text-[13px] font-medium text-mut">Schritte</span>
            </span>
          </div>
          {entries.length > 1 && (
            <div className="mt-2">
              {entries.map((day) => (
                <Row key={day.date} k={new Date(day.date + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}>
                  {day.steps.toLocaleString('de-DE')}
                </Row>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] leading-snug text-mut">
            Aus {(steps?.windows ?? 0).toLocaleString('de-DE')} Bewegungsfenstern (0x7e/0x7f) über Ouras eigenes
            Schrittnetz — bit-genau reproduziert, nicht geschätzt. Nur die synchronisierten Zeiträume;
            wenig gesyncte Tage sind unvollständig.
          </p>
        </>
      )}
    </Card>
  );
}

function IntensityChart({ intensity, marks }: { intensity: number[]; marks: number[] }) {
  let mx = 1.5; for (const v of intensity) if (v > mx) mx = v;
  const markBins = new Set(marks.map((m) => Math.floor(m / 30)));
  return (
    <div className="rounded-2xl px-3 py-3" style={{ background: 'var(--surface-2, rgba(127,127,127,0.06))' }}>
      <div className="flex items-end gap-px" style={{ height: 92 }}>
        {intensity.map((v, i) => (
          <div key={i} style={{
            height: Math.max(2, Math.round((v / mx) * 88)), flex: 1, borderRadius: 2,
            background: markBins.has(i) ? 'var(--color-activity)' : 'color-mix(in srgb, currentColor 22%, transparent)',
          }} />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-faint tnum">
        <span>00</span><span>06</span><span>12</span><span>18</span><span>24 Uhr</span>
      </div>
    </div>
  );
}

const EDIT_TYPES = ['Radfahren', 'Laufen', 'Gehen', 'Wandern', 'Krafttraining', 'Schwimmen', 'Yoga', 'HIIT'];

function ActivityReview({ workouts, hiddenAuto = 0, days, wkStatus, wkType, onConfirm, onDismiss, onEdit, onBack }: {
  workouts: store.StoredWorkout[]; hiddenAuto?: number; days: Record<string, RingData>;
  wkStatus: store.WorkoutStatus; wkType: Record<string, string>;
  onConfirm: (k: string, w: store.StoredWorkout) => void;
  onDismiss: (k: string, w: store.StoredWorkout) => void;
  onEdit: (k: string, typ: string, w: store.StoredWorkout) => void;
  onBack: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const pending = workouts.filter((w) => !wkStatus[store.workoutKey(w)]);
  const daysList = [...new Set(pending.map((w) => w.day))].sort().reverse();
  const t = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
  const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`);
  const dayLabel = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="pb-10">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={onBack} className="text-mut"><X size={24} /></button>
        <span className="text-[16px] font-bold">Erkannte Aktivitäten</span>
        <span className="w-6" />
      </div>
      {!pending.length && (
        <Card><p className="py-8 text-center text-[14px] text-mut">Alle erkannten Aktivitäten geprüft ✓</p></Card>
      )}
      {hiddenAuto > 0 && (
        <p className="mb-3 text-center text-[11px] leading-snug text-faint">
          {hiddenAuto} automatisch erkanntes Gehen/Wandern ausgeblendet — wie in der Oura-App,
          die Gehen nie von selbst als Training vorschlägt.
        </p>
      )}
      {daysList.map((day) => {
        const list = pending.filter((w) => w.day === day).sort((a, b) => a.startMin - b.startMin);
        const intensity = days[day]?.activity?.intensity ?? null;
        return (
          <div key={day} className="mb-6">
            {intensity && <IntensityChart intensity={intensity} marks={list.map((w) => w.startMin)} />}
            <p className="mb-2.5 mt-3 text-[15px] font-bold">
              {list.length} {list.length === 1 ? 'Aktivität' : 'Aktivitäten'} · {dayLabel(day)}
            </p>
            <div className="flex flex-col gap-2.5">
              {list.map((w, i) => {
                const key = store.workoutKey(w);
                const name = wkType[key] ?? w.activityName;

                const uncertain = !wkType[key] && w.confidence != null && w.confidence < 0.7;
                const shownName = uncertain ? `Vielleicht: ${name}` : name;
                return (
                  <Card key={key}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
                          style={{ background: 'var(--color-activity)', color: '#000' }}>{i + 1}</span>
                        <span className="text-[17px] font-bold" style={{ color: 'var(--color-activity)' }}>{shownName}</span>
                      </div>
                      <button onClick={() => onDismiss(key, w)} className="text-faint" aria-label="Verwerfen"><X size={18} /></button>
                    </div>
                    <div className="tnum mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mut">
                      <span>{t(w.startMin)}</span>
                      <span className="flex items-center gap-1"><Gauge size={13} /> {dur(w.durationMin)}</span>
                      {w.kcal != null && <span className="flex items-center gap-1"><Flame size={13} /> {w.kcal} kcal</span>}
                      {w.met != null && <span className="flex items-center gap-1"><Gauge size={13} /> {w.met.toLocaleString('de-DE')} MET</span>}
                      {w.avgHr != null && <span className="flex items-center gap-1"><Heart size={13} /> {w.avgHr}{w.peakHr != null && w.peakHr > w.avgHr ? `–${w.peakHr}` : ''} S/min</span>}
                      <span className="text-[11px] text-faint">Konfidenz {Math.round(w.confidence * 100)}%</span>
                    </div>
                    {}
                    {(() => {
                      const alt = w.top?.find((c) => c.id !== -1 && c.name !== 'Aktivität' && c.name !== name);
                      if (!alt || wkType[key]) return null;
                      return (
                        <button onClick={() => onEdit(key, alt.name, w)}
                          className="mt-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                          style={{ background: 'var(--surface-2, rgba(127,127,127,0.12))' }}>
                          oder {alt.name} ({Math.round(alt.confidence * 100)} %)
                        </button>
                      );
                    })()}
                    {editing === key ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {EDIT_TYPES.map((typ) => (
                          <button key={typ} onClick={() => { onEdit(key, typ, w); setEditing(null); }}
                            className="rounded-full px-3 py-1 text-[12px] font-semibold"
                            style={{ background: typ === name ? 'var(--color-activity)' : 'var(--surface-2, rgba(127,127,127,0.12))', color: typ === name ? '#000' : 'inherit' }}>{typ}</button>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-2.5 flex gap-2">
                        <button onClick={() => onConfirm(key, w)}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[14px] font-bold"
                          style={{ background: 'var(--color-activity)', color: '#000' }}>
                          <Check size={16} /> Bestätigen
                        </button>
                        <button onClick={() => setEditing(key)}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[14px] font-bold"
                          style={{ background: 'var(--surface-2, rgba(127,127,127,0.12))' }}>
                          <Pencil size={15} /> Bearbeiten
                        </button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function gpsStreckeM(rows: number[][], startMin: number, endMin: number): { m: number; punkte: number } {
  const pts = rows.filter((r) => r[0] >= startMin && r[0] <= endMin && (r[3] == null || r[3] <= 60));
  let m = 0;
  for (let i = 1; i < pts.length; i++) {
    const [la1, lo1, la2, lo2] = [pts[i - 1][1], pts[i - 1][2], pts[i][1], pts[i][2]].map((x) => (x * Math.PI) / 180);
    const a = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2;
    m += 2 * 6371000 * Math.asin(Math.sqrt(a));
  }
  return { m, punkte: pts.length };
}

function WorkoutDetail({ w, tag, bestaetigt }: { w: store.StoredWorkout; tag: RingData | null; bestaetigt?: boolean }) {
  const reihe = tag?.activity.workout_hr?.find((x) => x.startMin === w.startMin && x.endMin === w.endMin)?.hr ?? null;

  const intens = (tag?.series?.intensity ?? []).filter((p) => p.m >= w.startMin && p.m <= w.endMin);
  const [gps, setGps] = useState<{ m: number; punkte: number } | null>(null);
  useEffect(() => { let alive = true; void getLocationRows(w.day).then((rows) => { if (alive) setGps(rows.length ? gpsStreckeM(rows, w.startMin, w.endMin) : null); }).catch(() => {}); return () => { alive = false; }; }, [w.day, w.startMin, w.endMin]);
  const maxHr = tag?.activity.max_hr ?? 189;
  const grenzen = [0.5, 0.6, 0.7, 0.8, 0.9].map((f) => Math.trunc(f * maxHr));
  const zoneVon = (h: number) => grenzen.filter((g) => h >= g).length;
  const werte = (reihe ?? []).filter((x): x is number => x != null);
  const zonen = [0, 0, 0, 0, 0, 0]; for (const h of werte) zonen[zoneVon(h)]++;
  const ohne = (reihe?.length ?? 0) - werte.length;
  const zonenFarben = ['#4b5670', '#5f8fd6', '#3aa5d8', '#22c58b', '#e6b93c', '#e05c5c'];
  const W = 300, H = 90, padL = 26, padR = 6, padT = 6, padB = 14;
  const lo = Math.max(40, (werte.length ? minOf(werte) : 60) - 10), hi = Math.min(maxHr + 5, (werte.length ? maxOf(werte) : 120) + 10);
  const y = (h: number) => padT + (1 - (h - lo) / (hi - lo || 1)) * (H - padT - padB);
  const x = (i: number) => padL + (i / Math.max(1, (reihe?.length ?? 1) - 1)) * (W - padL - padR);
  const pfad = (reihe ?? []).map((h, i) => (h == null ? null : `${x(i).toFixed(1)},${y(h).toFixed(1)}`)).reduce<string[]>((acc, p, i, arr) => { if (p) acc.push((i === 0 || arr[i - 1] == null ? 'M' : 'L') + p); return acc; }, []).join(' ');
  const fmtT = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return (
    <div className="mb-2 rounded-lg border border-line bg-card p-2" onClick={(e) => e.stopPropagation()}>
      <div className="mb-1 flex items-baseline justify-between text-[12px] text-mut">
        <span>{fmtT(w.startMin)}–{fmtT(w.endMin)} · {w.durationMin} min</span>
        <span className="tnum">{w.kcal != null ? `${Math.round(w.kcal)} kcal` : ''}{w.met != null ? ` · ${w.met.toFixed(1)} MET` : ''}</span>
      </div>
      {reihe && werte.length >= 2 ? (
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label="Herzfrequenz im Workout">
          {grenzen.map((g, zi) => g >= lo && g <= hi && <g key={g}><line x1={padL} x2={W - padR} y1={y(g)} y2={y(g)} stroke={zonenFarben[zi + 1]} strokeOpacity={0.35} strokeWidth={1} /><text x={padL - 3} y={y(g) + 3} textAnchor="end" fontSize={7} fill="#8b93a7" className="tnum">{g}</text></g>)}
          <path d={pfad} fill="none" stroke="#e05c5c" strokeWidth={1.8} strokeLinejoin="round" />
          <text x={W - padR} y={H - 3} textAnchor="end" fontSize={8} fill="#8b93a7" className="tnum">Ø {Math.round(werte.reduce((a, b) => a + b, 0) / werte.length)} · max {maxOf(werte)} bpm</text>
        </svg>
      ) : (
        <p className="text-[11.5px] text-faint">Keine Herzfrequenz-Proben im Workout-Fenster{w.avgHr != null ? ` (EE-Mittel ${Math.round(w.avgHr)} bpm)` : ''}.</p>
      )}
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
        {zonen.map((v, i) => v > 0 && <span key={i} className="tnum"><span style={{ color: zonenFarben[i] }}>■</span> Bereich {i}: {v} min</span>)}
        {ohne > 0 && <span className="tnum text-faint">ohne HF: {ohne} min</span>}
      </div>
      {intens.length >= 3 && (() => {
        const mx = Math.max(1, maxOf(intens.map((p) => p.v)));
        const IW = 300, IH = 44, pl = 26, pr = 6;
        const ix = (i: number) => pl + (i / Math.max(1, intens.length - 1)) * (IW - pl - pr);
        const iy = (v: number) => 4 + (1 - v / mx) * (IH - 10);
        const d = intens.map((p, i) => `${i === 0 ? 'M' : 'L'}${ix(i).toFixed(1)},${iy(p.v).toFixed(1)}`).join(' ');
        return (
          <svg viewBox={`0 0 ${IW} ${IH}`} width="100%" height={IH} aria-label="Belastungs-Intensität im Workout" className="mt-1">
            <text x={pl - 3} y={10} textAnchor="end" fontSize={8} fill="#8b93a7">Belast.</text>
            <path d={d} fill="none" stroke="#e6b93c" strokeWidth={1.6} strokeLinejoin="round" />
            <text x={IW - pr} y={IH - 2} textAnchor="end" fontSize={8} fill="#8b93a7" className="tnum">Intensität (Ring-ACM) · Ø {Math.round(intens.reduce((a, p) => a + p.v, 0) / intens.length)} · max {Math.round(mx)}</text>
          </svg>
        );
      })()}
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-faint">
        <span>Quelle: {bestaetigt ? 'bestätigt' : 'automatisch erkannt'}{intens.length >= 3 ? ' · Ring-HF-Aufzeichnung aktiv' : ' · ohne Workout-HF-Modus'}</span>
        {gps && gps.punkte >= 2 && <span className="tnum">GPS-Strecke {(gps.m / 1000).toFixed(2)} km ({gps.punkte} Punkte)</span>}
      </div>
    </div>
  );
}

const MANUAL_TYPEN = Object.entries(ACTIVITY_NAME_DE).map(([id, name]) => ({ id: Number(id), name })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
const hhmmZuMin = (v: string): number | null => { const m = /^(\d{1,2}):(\d{2})$/.exec(v); if (!m) return null; const h = Number(m[1]), mi = Number(m[2]); return h < 24 && mi < 60 ? h * 60 + mi : null; };
function ManuellForm({ day, onAdd, onClose }: { day: string; onAdd: (m: Omit<store.ManualActivity, 'id' | 'at'>) => void; onClose: () => void }) {
  const [typ, setTyp] = useState(14);
  const [von, setVon] = useState('18:00');
  const [bis, setBis] = useState('18:30');
  const [inten, setInten] = useState<1 | 2 | 3>(2);
  const [note, setNote] = useState('');
  const s0 = hhmmZuMin(von), e0 = hhmmZuMin(bis);
  const gueltig = s0 != null && e0 != null && e0 > s0 && e0 - s0 <= 12 * 60;
  const kcal = gueltig ? Math.round(store.metVon(typ, inten) * DEFAULT_PROFILE.weightKg * ((e0! - s0!) / 60)) : null;
  return (
    <div className="mt-2 rounded-xl border border-line p-2.5" onClick={(e) => e.stopPropagation()}>
      <select value={typ} onChange={(e) => setTyp(Number(e.target.value))} className="w-full rounded-lg border border-line bg-card2 px-2 py-1.5 text-[13px] text-tx" aria-label="Aktivitätstyp">
        {MANUAL_TYPEN.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <div className="mt-1.5 flex items-center gap-2 text-[12px] text-mut">
        <span>von</span><input type="time" value={von} onChange={(e) => setVon(e.target.value)} className="rounded-lg border border-line bg-card2 px-2 py-1 text-[13px] text-tx" />
        <span>bis</span><input type="time" value={bis} onChange={(e) => setBis(e.target.value)} className="rounded-lg border border-line bg-card2 px-2 py-1 text-[13px] text-tx" />
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {([1, 2, 3] as const).map((i) => (
          <button key={i} onClick={() => setInten(i)} className={`rounded-full border px-2.5 py-0.5 text-[11px] ${inten === i ? 'border-transparent bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>{['leicht', 'mittel', 'hart'][i - 1]} · {store.metVon(typ, i)} MET</button>
        ))}
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} placeholder="Notiz (optional)" maxLength={80} className="mt-1.5 w-full rounded-lg border border-line bg-card2 px-2.5 py-1 text-[12px] text-tx" />
      <div className="mt-2 flex items-center justify-between">
        <span className="tnum text-[12px] text-mut">{kcal != null ? `≈ ${kcal} kcal` : 'Zeitfenster prüfen'}</span>
        <span className="flex gap-2">
          <button onClick={onClose} className="rounded-xl border border-line px-3 py-1.5 text-[12px] text-mut">Abbrechen</button>
          <button disabled={!gueltig} onClick={() => { if (!gueltig) return; onAdd({ day, startMin: s0!, endMin: e0!, activityId: typ, name: MANUAL_TYPEN.find((t) => t.id === typ)?.name ?? 'Aktivität', intensitaet: inten, note: note.trim() || undefined }); onClose(); }}
            className="rounded-xl bg-card2 px-3 py-1.5 text-[12px] font-semibold text-tx disabled:opacity-50">Hinzufügen</button>
        </span>
      </div>
    </div>
  );
}

function WorkoutsCard({ activities, selDate, busy, wkStatus, wkType, tag, manuell, wkEdits, onAddManual, onDeleteManual, onEditZeit }: {
  activities: store.ComputedActivities | null; selDate: string | null; busy: boolean;
  wkStatus?: store.WorkoutStatus; wkType?: Record<string, string>;

  tag?: RingData | null;
  manuell?: store.ManualActivity[]; wkEdits?: store.WorkoutEdits;
  onAddManual?: (m: Omit<store.ManualActivity, 'id' | 'at'>) => void; onDeleteManual?: (id: string) => void; onEditZeit?: (key: string, win: { startMin: number; endMin: number } | null) => void;
}) {
  const [offen, setOffen] = useState<string | null>(null);
  const [formOffen, setFormOffen] = useState(false);
  const [zeitEdit, setZeitEdit] = useState<{ key: string; von: string; bis: string } | null>(null);
  const fenster = (w: store.StoredWorkout) => wkEdits?.[store.workoutKey(w)] ?? { startMin: w.startMin, endMin: w.endMin };
  const all = activities?.workouts ?? [];

  const isConfirmed = (w: store.StoredWorkout) => !wkStatus || wkStatus[store.workoutKey(w)] === 1;
  const shown = all.filter(isConfirmed);
  const daysWith = [...new Set(shown.map((w) => w.day))].sort();

  const day = selDate ?? daysWith[daysWith.length - 1];
  const list = shown.filter((w) => w.day === day).sort((a, b) => a.startMin - b.startMin);
  const manuellTag = (manuell ?? []).filter((m) => m.day === day).sort((a, b) => a.startMin - b.startMin);
  const pendingDay = all.filter((w) => w.day === day && wkStatus && !wkStatus[store.workoutKey(w)]).length;
  const t = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
  const dur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`);

  return (
    <Card title="Erkannte Aktivitäten">
      {!list.length && (
        <CardNote busy={busy} engineOff={false}
          note={pendingDay > 0
            ? `${pendingDay} erkannte ${pendingDay === 1 ? 'Aktivität' : 'Aktivitäten'} — auf der Startseite „Aktivitäten prüfen" bestätigen.${activities?.note ? ` · ${activities.note}` : ''}`
            : (activities?.note ?? 'Keine bestätigten Aktivitäten an diesem Tag.')} />
      )}
      {list.length > 0 && (
        <>
          <SourceBadge exact />
          <div className="mt-1 flex flex-col gap-2">
            {list.map((w, i) => (
              <div key={i} className="rounded-xl px-3 py-2" style={{ background: 'var(--surface-2, rgba(127,127,127,0.08))' }} onClick={() => setOffen(offen === store.workoutKey(w) ? null : store.workoutKey(w))}>
                {offen === store.workoutKey(w) && <WorkoutDetail w={w} tag={tag ?? null} bestaetigt={!!wkStatus && wkStatus[store.workoutKey(w)] === 1} />}
                <div className="flex items-baseline justify-between">
                  <span className="text-[15px] font-bold" style={{ color: 'var(--color-activity)' }}>{wkType?.[store.workoutKey(w)] ?? w.activityName}</span>
                  <span className="tnum text-[13px] text-mut">{t(fenster(w).startMin)}–{t(fenster(w).endMin)}{wkEdits?.[store.workoutKey(w)] ? ' ✎' : ''}</span>
                </div>
                <div className="mt-0.5 flex items-baseline justify-between">
                  <span className="tnum text-[13px] font-semibold">{dur(fenster(w).endMin - fenster(w).startMin)}</span>
                  <span className="text-[11px] text-mut">Konfidenz {Math.round(w.confidence * 100)}%</span>
                </div>
              </div>
            ))}
          </div>
          {offen && onEditZeit && (() => {
            const w = list.find((x) => store.workoutKey(x) === offen); if (!w) return null; const f = fenster(w); const key = store.workoutKey(w);
            const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
            if (zeitEdit?.key !== key) return <button onClick={() => setZeitEdit({ key, von: hm(f.startMin), bis: hm(f.endMin) })} className="mt-1 text-[12px] text-mut underline">Zeit bearbeiten{wkEdits?.[key] ? ' (korrigiert)' : ''}</button>;
            const s0 = hhmmZuMin(zeitEdit.von), e0 = hhmmZuMin(zeitEdit.bis); const ok = s0 != null && e0 != null && e0 > s0;
            return (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-mut">
                <input type="time" value={zeitEdit.von} onChange={(e) => setZeitEdit({ ...zeitEdit, von: e.target.value })} className="rounded-lg border border-line bg-card2 px-2 py-1 text-[13px] text-tx" />
                <span>–</span>
                <input type="time" value={zeitEdit.bis} onChange={(e) => setZeitEdit({ ...zeitEdit, bis: e.target.value })} className="rounded-lg border border-line bg-card2 px-2 py-1 text-[13px] text-tx" />
                <button disabled={!ok} onClick={() => { if (ok) onEditZeit(key, { startMin: s0!, endMin: e0! }); setZeitEdit(null); }} className="rounded-xl bg-card2 px-3 py-1 font-semibold text-tx disabled:opacity-50">Speichern</button>
                {wkEdits?.[key] && <button onClick={() => { onEditZeit(key, null); setZeitEdit(null); }} className="text-coral">Zurücksetzen</button>}
                <button onClick={() => setZeitEdit(null)}>Abbrechen</button>
              </div>
            );
          })()}
          {activities?.note && (

            <p className="mt-2 text-[11px] leading-snug text-mut">{activities.note}</p>
          )}
          <p className="mt-2 text-[11px] leading-snug text-mut">
            Ouras eigenes Aktivitätserkennungs-Modell (automatic_activity_detection) nativ on-device:
            Segmentation-CNN + Predictor (Transformer/BiLSTM) auf der Neural Engine, Typ per Cosinus-Ähnlichkeit
            gegen 88 Aktivitäts-Anker. Nur synchronisierte Zeiträume.
          </p>
        </>
      )}
      {manuellTag.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          {manuellTag.map((m) => (
            <div key={m.id} className="rounded-xl px-3 py-2" style={{ background: 'var(--surface-2, rgba(127,127,127,0.08))' }}>
              <div className="flex items-baseline justify-between">
                <span className="text-[15px] font-bold" style={{ color: 'var(--color-activity)' }}>{m.name} <span className="text-[10px] font-semibold text-mut">manuell</span></span>
                <span className="tnum text-[13px] text-mut">{t(m.startMin)}–{t(m.endMin)}</span>
              </div>
              <div className="mt-0.5 flex items-baseline justify-between text-[12px] text-mut">
                <span className="tnum">{dur(m.endMin - m.startMin)} · {['leicht', 'mittel', 'hart'][m.intensitaet - 1]} · ≈ {Math.round(store.metVon(m.activityId, m.intensitaet) * DEFAULT_PROFILE.weightKg * ((m.endMin - m.startMin) / 60))} kcal{m.note ? ` · ${m.note}` : ''}</span>
                {onDeleteManual && <button onClick={() => onDeleteManual(m.id)} className="text-[11px] text-coral">Löschen</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {onAddManual && day && (formOffen
        ? <ManuellForm day={day} onAdd={onAddManual} onClose={() => setFormOffen(false)} />
        : <button onClick={() => setFormOffen(true)} className="mt-2 w-full rounded-xl border border-line py-2 text-[12.5px] text-mut">+ Aktivität hinzufügen (manuell)</button>)}
      {(manuellTag.length > 0 || formOffen) && <p className="mt-1 text-[11px] leading-snug text-faint">Manuelle Aktivitäten sind Anzeige und Timeline; kcal nach Ouras MET-Katalog (leicht/mittel/hart × Gewicht × Dauer). In den Aktivitäts-Score gehen sie bewusst nicht ein (kein Referenzwert).</p>}
    </Card>
  );
}

function LevelSlider({ frac, lowLabel, highLabel, color }: { frac: number; lowLabel: string; highLabel: string; color: string }) {
  const pct = Math.min(100, Math.max(0, frac * 100));
  return (
    <div>
      <div className="relative h-1.5 w-full rounded-full" style={{ background: '#20242c' }}>
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: color }} />
        <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${pct}%`, background: color, borderColor: 'var(--color-bg2,#0e131b)' }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] text-mut"><span>{lowLabel}</span><span>{highLabel}</span></div>
    </div>
  );
}

function ResilienceTrend({ trend }: { trend: { date: string; level: number }[] }) {
  const W = 340, H = 130, padL = 8, padR = 96, padT = 10, padB = 20;
  const n = trend.length;
  const X = (i: number) => padL + (n <= 1 ? 0 : (i / (n - 1)) * (W - padL - padR));
  const Y = (lvl: number) => padT + (1 - (Math.min(5, Math.max(1, lvl)) - 1) / 4) * (H - padT - padB);
  const pts = trend.map((t, i) => `${X(i)},${Y(t.level)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {[1, 3, 5].map((lv) => (
        <g key={lv}>
          <line x1={padL} y1={Y(lv)} x2={W - padR + 4} y2={Y(lv)} stroke="#20242c" strokeWidth="1" />
          <text x={W - padR + 10} y={Y(lv) + 4} fill="#7a8496" fontSize="11">{RESILIENCE_LABELS[lv]}</text>
        </g>
      ))}
      <polyline points={pts} fill="none" stroke="#5ab0e8" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {trend.map((t, i) => <circle key={i} cx={X(i)} cy={Y(t.level)} r={2.4} fill="#5ab0e8" />)}
    </svg>
  );
}

function ResilienceCard({ resilience, onOpen }: { resilience: ResilienceStatus; onOpen: () => void }) {
  const r = resilience.result;
  const lvl = r ? Math.round(r.resilienceLevel) : 0;
  const label = RESILIENCE_LABELS[lvl] || '';
  return (
    <button onClick={onOpen} className="mb-3 block w-full overflow-hidden rounded-2xl p-4 text-left"
      style={{ background: 'linear-gradient(135deg,#14324c,#0e1a26)', border: '1px solid #24405a' }}>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wider text-mut"><Waves size={15} style={{ color: '#5ab0e8' }} /> Resilienz</span>
        <ChevronRight size={16} className="text-faint" />
      </div>
      {lvl > 0 ? (
        <>
          <div className="text-[12.5px] font-bold uppercase tracking-wider" style={{ color: '#5ab0e8' }}>{label}</div>
          <SerifTitle size={22} className="mt-0.5">Deine Resilienz ist {label.toLowerCase()}</SerifTitle>
        </>
      ) : (
        <>
          <div className="text-[12.5px] font-bold uppercase tracking-wider text-warn">Wird kalibriert</div>
          <p className="mt-1 text-[13px] leading-snug text-mut">Physiologische Belastbarkeit über ~2 Wochen. Sobald genug Tage mit Stress- und Erholungsdaten vorliegen ({resilience.usableDays} bisher), erscheint deine Stufe.</p>
        </>
      )}
    </button>
  );
}

function ResilienceDetail({ resilience, onBack }: { resilience: ResilienceStatus; onBack: () => void }) {
  const r = resilience.result;
  const lvl = r ? Math.round(r.resilienceLevel) : 0;
  const label = RESILIENCE_LABELS[lvl] || '';
  const frac = r ? (r.granularLevel - 1) / 4 : 0;
  return (
    <div>
      <button onClick={onBack} className="mb-3 flex items-center gap-1 text-[13px] text-mut"><ChevronLeft size={16} /> Zurück</button>
      <div className="mb-1 text-[12.5px] font-bold uppercase tracking-wider" style={{ color: lvl > 0 ? '#5ab0e8' : 'var(--color-warn)' }}>{lvl > 0 ? `${label} · Heute` : 'Wird kalibriert'}</div>
      <SerifTitle size={27} className="mb-3">{lvl > 0 ? `Deine Resilienz ist ${label.toLowerCase()}` : 'Deine Resilienz wird kalibriert'}</SerifTitle>
      <p className="mb-6 text-[15px] leading-relaxed text-mut">{resilienceText(lvl)}</p>
      {lvl > 0 && <div className="mb-7"><LevelSlider frac={frac} lowLabel="Gering" highLabel="Hervorragend" color="#5ab0e8" /></div>}
      {resilience.trend.length >= 2 && (
        <>
          <SerifTitle size={19} className="mb-2">Letzte Tage</SerifTitle>
          <ResilienceTrend trend={resilience.trend} />
        </>
      )}
      <p className="mt-5 text-[11px] leading-snug text-faint">Resilienz (stress_resilience_2_2_1, orakel-validiert) — wie gut dein Körper über ~2 Wochen Tagesstress mit Erholung ausgleicht. Tages-Eingaben lokal aus der Ruhe-HRV, Schlaf-Erholung aus den Readiness-Kennwerten. Braucht mehrere Tage mit Stress- und Schlafdaten.</p>
    </div>
  );
}

function StressManagementDetail({ resilience, nights, stress, cloudStress, onOpen, onBack }: {
  resilience: ResilienceStatus; nights: Record<string, store.ComputedNight | undefined>;
  stress: store.ComputedStress | null; cloudStress: Record<string, store.StoredCloudStress>;
  onOpen: (t: 'resilience' | 'stress') => void; onBack: () => void;
}) {
  const [chartTab, setChartTab] = useState<'cum' | 'res'>('res');
  const cum = computeCumulativeStress(nights);
  const cumOk = cum.result?.status === 'ok' && Number.isFinite(cum.result.score);
  const allKeys = [...new Set([...(stress ? Object.keys(stress.days) : []), ...Object.keys(cloudStress)])].sort();
  let dayKey: string | null = null;
  for (let i = allKeys.length - 1; i >= 0; i--) { if (effectiveStress(stress?.days[allKeys[i]], cloudStress[allKeys[i]]).hasData) { dayKey = allKeys[i]; break; } }
  const eff = dayKey ? effectiveStress(stress?.days[dayKey], cloudStress[dayKey]) : null;
  const dayState = !eff ? '—'
    : eff.daySummary === 'stressful' ? 'Angespannt'
      : (eff.stressedMin === 0 && eff.restoredMin >= 60) ? 'Erholsam'
        : eff.stressedMin > eff.restoredMin ? 'Angespannt' : 'Ausgeglichen';
  const dayFrac = !eff ? 0.5 : Math.min(1, Math.max(0, eff.stressedMin / Math.max(60, eff.stressedMin + eff.restoredMin)));
  const rLvl = resilience.result ? Math.round(resilience.result.resilienceLevel) : 0;

  const metric = (label: string, value: string, sub: string, onClick?: () => void, slider?: ReactNode) => (
    <button onClick={onClick} disabled={!onClick}
      className="mb-2.5 block w-full rounded-2xl bg-[#161a22] px-4 py-3.5 text-left disabled:opacity-100">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-mut">{label}</span>
        <span className="flex items-center gap-1 text-[11.5px] text-faint">{sub}{onClick && <ChevronRight size={14} />}</span>
      </div>
      <div className="mt-0.5 text-[21px] text-tx" style={{ fontFamily: 'Georgia,\"Times New Roman\",serif' }}>{value}</div>
      {slider && <div className="mt-2.5">{slider}</div>}
    </button>
  );

  return (
    <div>
      <button onClick={onBack} className="mb-3 flex items-center gap-1 text-[13px] text-mut"><ChevronLeft size={16} /> Zurück</button>
      <SerifTitle size={27} className="mb-2">Deine Stressbewältigung</SerifTitle>
      <p className="mb-5 text-[14px] leading-relaxed text-mut">Wie dein Körper täglich und langfristig auf Stress reagiert. „Kumulativer Stress" zeigt die langfristige Belastung, „Resilienz" und „Stress tagsüber" spiegeln, wie du Stress jeden Tag mit Erholung ausgleichst.</p>

      {/* Umschalt-Verlauf (wie Ouras Vorlage): Kumulativer Stress / Resilienz. */}
      <div className="mb-3 flex rounded-full bg-[#161a22] p-1 text-[13px] font-semibold">
        {([['cum', 'Kumulativer Stress'], ['res', 'Resilienz']] as const).map(([id, lbl]) => (
          <button key={id} onClick={() => setChartTab(id)}
            className={`flex-1 rounded-full py-1.5 transition-colors ${chartTab === id ? 'bg-[#e9e4ec] text-[#1a1420]' : 'text-mut'}`}>{lbl}</button>
        ))}
      </div>
      <div className="mb-7">
        {chartTab === 'res'
          ? (resilience.trend.length >= 2
            ? <ResilienceTrend trend={resilience.trend} />
            : <div className="grid h-[130px] place-items-center rounded-2xl border border-dashed border-line px-4 text-center text-[12.5px] text-faint">Noch zu wenige Tage für einen Resilienz-Verlauf.</div>)
          : <div className="grid h-[130px] place-items-center rounded-2xl border border-dashed border-line px-4 text-center text-[12.5px] leading-snug text-faint">Keine Daten, aktuelle Woche — kumulativer Stress braucht {cum.neededDays} Tage mit vollständigen Nacht-Kennwerten ({cum.availableNights} bisher).</div>}
      </div>

      <SerifTitle size={19} className="mb-2">Wichtige Messparameter</SerifTitle>
      {metric('Kumulativer Stress', cumOk ? `${Math.round(cum.result!.score)}` : 'Wird kalibriert',
        cumOk ? 'Heute' : `${cum.availableNights}/${cum.neededDays} Tage`)}

      <SerifTitle size={19} className="mb-2 mt-6">Verwandte Messparameter</SerifTitle>
      {metric('Resilienz', rLvl > 0 ? RESILIENCE_LABELS[rLvl] : 'Wird kalibriert', 'Heute', () => onOpen('resilience'),
        rLvl > 0 ? <LevelSlider frac={(resilience.result!.granularLevel - 1) / 4} lowLabel="Gering" highLabel="Hervorragend" color="#5ab0e8" /> : undefined)}
      {metric('Stress tagsüber', dayState, 'Jetzt', () => onOpen('stress'),
        eff ? <LevelSlider frac={dayFrac} lowLabel="Ruhe" highLabel="Stress" color="#a855f7" /> : undefined)}

      <p className="mt-5 text-[11px] leading-snug text-faint">Kumulativer Stress (chronic_stress) und Resilienz (stress_resilience_2_2_1) sind orakel-validierte Oura-Modelle. Beide brauchen mehrere Wochen Historie; bis dahin „wird kalibriert".</p>
    </div>
  );
}

function StressCard({ stress, cloudStress, nights, selDate, busy, engineOff }: {
  stress: store.ComputedStress | null; cloudStress: Record<string, store.StoredCloudStress>;
  nights: Record<string, store.ComputedNight>;
  selDate: string | null; busy: boolean; engineOff: boolean;
}) {

  const allKeys = [...new Set([...(stress ? Object.keys(stress.days) : []), ...Object.keys(cloudStress)])].sort();
  const hasDataOn = (k: string) => effectiveStress(stress?.days[k], cloudStress[k]).hasData;
  let key: string | null = selDate && hasDataOn(selDate) ? selDate : null;
  if (!key) for (let i = allKeys.length - 1; i >= 0; i--) { if (hasDataOn(allKeys[i])) { key = allKeys[i]; break; } }
  const day = key && stress ? stress.days[key] ?? null : null;
  const eff = effectiveStress(day ?? undefined, key ? cloudStress[key] : undefined);
  const isCloud = eff.source === 'cloud';
  const enough = eff.hasData;

  const stateWord = !enough ? null
    : eff.daySummary === 'stressful' ? 'Anspannung'
      : eff.daySummary === 'restored' ? 'Erholsam'
        : (eff.stressedMin === 0 && eff.restoredMin >= 60) ? 'Erholsam'
          : eff.stressedMin > eff.restoredMin * 1.4 && eff.stressedMin > 45 ? 'Anspannung'
            : eff.restoredMin >= eff.stressedMin ? 'Ausgeglichen' : 'Leichte Anspannung';
  const hasCurve = !!day && day.curve.length >= 6;
  const headLabel = key
    ? new Date(key + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })
    : '';

  const cum = useMemo(() => computeCumulativeStress(nights), [nights]);
  const cumOk = cum.result?.status === 'ok' && Number.isFinite(cum.result.score);
  const cumMissing = Math.max(0, cum.neededDays - cum.availableNights);

  return (
    <Card title="Stress (Tag)">
      {!enough && (
        <>
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#241c12] px-2 py-0.5 text-[10.5px] text-warn">
            ● Regel-Modell (kein NN) · lokal gerechnet
          </div>
          {day
            ? <p className="text-[11.5px] leading-snug text-faint">
                Zu wenig Tages-HRV in Ruhe für eine eigene Berechnung ({day.binsValid} von {day.binsTotal} 15-min-Bins).
                Tages-Stress kommt aus der Oura-Cloud — im Profil „Stress aus Oura-Cloud übernehmen" (holt die volle
                Historie, bleibt nach dem Abo-Ende lokal erhalten).
              </p>
            : <CardNote busy={busy} note={stress?.note ?? null} engineOff={engineOff} />}
        </>
      )}
      {enough && (
        <>
          {isCloud ? (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#132a24] px-2 py-0.5 text-[10.5px] text-[#4ac6a0]">
              ☁ aus der Oura-Cloud
            </div>
          ) : (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#241c12] px-2 py-0.5 text-[10.5px] text-warn">
              ● Regel-Modell (kein NN) · lokal gerechnet
            </div>
          )}
          {stateWord && <SerifTitle className="mb-1 text-[22px]">{stateWord}</SerifTitle>}
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-[13px] text-mut">{headLabel}</span>
            {isCloud
              ? <span className="text-[12px] text-faint">Tagessummen</span>
              : day && <span className="text-[12px] text-faint">{day.binsValid} Ruhe-Bins</span>}
          </div>
          {/* X min gestresst / Y min erholt — wie Oura */}
          <div className="mb-2 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-line bg-card2 px-3 py-2">
              <div className="tnum flex items-baseline gap-1 text-[24px] font-extrabold" style={{ color: 'var(--color-coral)' }}>
                {Math.round(eff.stressedMin)}<span className="text-[12px] font-medium text-mut">min</span>
              </div>
              <div className="text-[11.5px] text-mut">gestresst</div>
            </div>
            <div className="rounded-xl border border-line bg-card2 px-3 py-2">
              <div className="tnum flex items-baseline gap-1 text-[24px] font-extrabold" style={{ color: 'var(--color-sleep)' }}>
                {Math.round(eff.restoredMin)}<span className="text-[12px] font-medium text-mut">min</span>
              </div>
              <div className="text-[11.5px] text-mut">erholt</div>
            </div>
          </div>
          {hasCurve && <StressCurve data={day!.curve} />}
          <p className="mt-2 text-[11px] leading-snug text-mut">
            {isCloud
              ? 'Stress-/Ruhezeiten aus der Oura-Cloud (daily_stress) — die fertigen Tagessummen aus Ouras App. Lokal liefert der Ring tagsüber zu wenig Ruhe-HRV; belastbare lokale Werte hätten Vorrang.'
              : <>Tages-Stress-Kurve (dsa) aus Ouras Regel-Modellen, bit-genau reproduziert.
                Baselines genähert (v1): dhrv-Baseline ≈ Tages-Median {day?.dhrvBaseline != null && <>({day.dhrvBaseline} ms)</>},
                Nacht-HRV-Baseline ≈ Schlaf-Mittel {day?.nightHrvBaseline != null && <>({day.nightHrvBaseline} ms)</>}.
                Mit mehr Historie werden sie genauer.</>}
          </p>
        </>
      )}

      {/* Kumulativer Stress (chronic_stress 1.2.2) — Modell gegen das echte .pt geprüft. */}
      <div className="mt-3 border-t border-line pt-2.5">
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-[12.5px] font-semibold text-mut">Kumulativer Stress</span>
          <span className="text-[10.5px] text-faint">chronic_stress · Modell orakel-geprüft</span>
        </div>
        {cumOk && cum.result
          ? <div className="flex items-baseline gap-2">
              <span className="tnum text-[24px] font-extrabold" style={{ color: 'var(--color-warn)' }}>
                {Math.round(cum.result.score)}
              </span>
              <span className="text-[11.5px] text-mut">von 100 (14-Tage-Belastung)</span>
            </div>
          : <p className="text-[11px] leading-snug text-faint">
              Rechnung 1:1 gegen Ouras echtes Modell geprüft (Oracle-Test). Für einen Score
              braucht es {cum.neededDays} Tage mit vollständigen Nacht-Kennwerten (HRV, Puls, Temperatur) —
              {cumMissing > 0
                ? <> aktuell {cum.availableNights} Nächte, es fehlen also noch mind. {cumMissing}.</>
                : <> die Tageskennwerte werden noch nicht durchgängig aggregiert.</>}
              {' '}Sobald genug zusammenkommen, erscheint der Wert hier automatisch.
            </p>}
      </div>
    </Card>
  );
}

/**
 * Tages-Kalorien = Grundumsatz (Schofield-BMR) + Aktiv-Kalorien aus der
 * MET-Zeitreihe (0x50). Reine TS-Rechnung (src/calories.ts), KEIN Modell — daher
 * EHRLICHES Label „aus Aktivität (MET) + Grundumsatz". Die Werte stehen schon im
 * Tages-Dokument (`buildDays`), hier wird nur angezeigt.
 */
function CaloriesCard({ allDays, selDate }: {
  allDays: Record<string, RingData>; selDate: string | null;
}) {
  const keys = Object.keys(allDays).filter((k) => allDays[k].insights?.total_kcal != null).sort();
  const key = selDate && allDays[selDate]?.insights?.total_kcal != null ? selDate : keys[keys.length - 1];
  const head = key ? allDays[key] : null;
  const ins = head?.insights ?? null;

  if (!head || !ins || ins.total_kcal == null) {
    return (
      <Card title="Kalorien">
        <p className="text-[11.5px] leading-snug text-faint">
          Keine Aktivitäts-MET-Records (0x50) in der Historie. Der Ring liefert sie beim Sync —
          nach etwas Tragezeit erneut synchronisieren.
        </p>
      </Card>
    );
  }
  const headLabel = new Date(key + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  const cov = ins.calorie_coverage ?? 1;
  const covPct = Math.round(cov * 100);
  const partial = cov < 0.9;

  return (
    <Card title="Kalorien">
      <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#161d16] px-2 py-0.5 text-[10.5px] text-activity">
        ● aus Aktivität (MET) + Grundumsatz · lokal gerechnet
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-mut">{headLabel}</span>
        <span className="tnum text-[26px] font-extrabold" style={{ color: 'var(--color-activity)' }}>
          {ins.total_kcal.toLocaleString('de-DE')}<span className="ml-1 text-[13px] font-medium text-mut">kcal</span>
        </span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#0d1119] px-3 py-2">
          <div className="tnum text-[18px] font-bold text-readiness">{(ins.active_kcal ?? 0).toLocaleString('de-DE')}</div>
          <div className="mt-0.5 text-[10.5px] text-mut">Aktiv-kcal (MET)</div>
        </div>
        <div className="rounded-xl bg-[#0d1119] px-3 py-2">
          <div className="tnum text-[18px] font-bold text-sleep">{(ins.bmr_kcal ?? 0).toLocaleString('de-DE')}</div>
          <div className="mt-0.5 text-[10.5px] text-mut">Grundumsatz (24 h)</div>
        </div>
      </div>
      {keys.length > 1 && (
        <div className="mt-2">
          {keys.map((k) => (
            <Row key={k} k={new Date(k + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })}>
              {(allDays[k].insights?.total_kcal ?? 0).toLocaleString('de-DE')}<Unit>kcal</Unit>
            </Row>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-mut">
        Gesamt = 24-h-Grundumsatz (Schofield) + Aktiv-Kalorien aus der MET-Reihe (0x50):
        max(0, MET−1) × Gewicht × 0,0175 je Minute. Keine Cloud, kein neuronales Netz — reine Berechnung.
        {partial && ` MET deckt diesen Tag nur ~${covPct} % ab → der Aktiv-Anteil ist unvollständig (mehr syncen).`}
      </p>
    </Card>
  );
}

function CvaCard({ ppg, busy, engineOff }: {
  ppg: store.ComputedPpg | null; busy: boolean; engineOff: boolean;
}) {
  const ok = ppg?.cva ?? null;
  const age = ok?.demographics.ageYears ?? null;
  const delta = ok && age != null ? ok.cva - age : null;
  const cvaColor = delta == null ? 'var(--color-mut)'
    : delta <= 0 ? 'var(--color-activity)' : delta <= 5 ? 'var(--color-readiness)' : 'var(--color-coral)';
  const qualityWord = !ok ? '' : ok.quality === 1 ? 'hohe Signalqualität' : ok.quality === 2 ? 'mittlere Signalqualität' : 'niedrige Signalqualität';
  const when = ok ? new Date(ok.measuredAtMs).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }) : '';

  return (
    <Card title="Herz-Kreislauf-Alter">
      {!ok && <CardNote busy={busy} note={ppg?.cvaNote ?? null} engineOff={engineOff} />}
      {ok && (
        <>
          <SourceBadge exact />
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-mut">Kardiovaskuläres Alter</span>
            <span className="tnum text-[26px] font-extrabold" style={{ color: cvaColor }}>
              {ok.cva.toFixed(1)}<span className="ml-1 text-[13px] font-medium text-mut">Jahre</span>
            </span>
          </div>
          {delta != null && age != null && (
            <p className="mb-2 text-right text-[12px]" style={{ color: cvaColor }}>
              {delta === 0 ? 'entspricht deinem Alter'
                : delta < 0 ? `${(-delta).toFixed(1)} J. jünger als dein Alter (${age})`
                : `${delta.toFixed(1)} J. älter als dein Alter (${age})`}
            </p>
          )}
          <div className="mt-1">
            <Row k="Pulswellengeschwindigkeit">{ok.pwv.toFixed(1)}<Unit>m/s</Unit></Row>
            <Row k="Blutdruck-Schätzung">{Math.round(ok.sbp)}/{Math.round(ok.dbp)}<Unit>mmHg</Unit></Row>
            <Row k="Herzfrequenz (Messung)">{Math.round(ok.hr)}<Unit>bpm</Unit></Row>
            <Row k="Signalqualität (SNR)">{ok.snr.toFixed(1)}<Unit>dB</Unit></Row>
            <Row k="Messung vom">{when} · {ok.burstDurationS.toFixed(0)} s · {ok.burstRateHz.toFixed(0)} Hz</Row>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-mut">
            {qualityWord}. Größe/Gewicht ({ok.demographics.heightM.toFixed(2)} m / {ok.demographics.weightKg} kg)
            fließen nur in PWV/Blutdruck ein, nicht ins Alter. Kein Medizinprodukt — nur zur Orientierung.
          </p>
        </>
      )}
    </Card>
  );
}

function IllnessCard({ days, selDate }: { days: Record<string, RingData>; selDate: string | null }) {
  const [res, setRes] = useState<Awaited<ReturnType<typeof runIllness>> | null>(null);

  useEffect(() => {
    let abgebrochen = false;
    if (!selDate || !Object.keys(days).length) { setRes(null); return; }
    void (async () => {
      try {
        const inp = buildIllnessInput(days, selDate, { age: 35, bmi: 75 / 1.75 ** 2, sex: 1   });
        const r = await runIllness(inp);
        if (!abgebrochen) setRes(r);
      } catch { if (!abgebrochen) setRes(null); }
    })();
    return () => { abgebrochen = true; };
  }, [days, selDate]);

  const ok = res?.status === 'ok' ? res : null;
  const auffaellig = ok?.biomarkers.filter((b) => b.flag === 1) ?? [];
  const farbe = !ok ? 'var(--color-mut)'
    : ok.decision === 0 ? 'var(--color-activity)'
      : ok.decision === 1 ? 'var(--color-readiness)' : 'var(--color-coral)';

  return (
    <Card title="Krankheitszeichen">
      {!ok && (
        <p className="text-[12px] text-mut">
          {res?.status === 'no-data' ? res.message
            : res?.status === 'unavailable' ? 'Läuft nur in der nativen App (Neural Engine).'
              : 'Wird berechnet …'}
        </p>
      )}
      {ok && (
        <>
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-mut">{DECISION_TEXT_DE[ok.decision] ?? '—'}</span>
            <span className="tnum text-[22px]" style={{ color: farbe }}>{(ok.score * 100).toFixed(0)} %</span>
          </div>
          {auffaellig.length > 0 && (
            <div className="mt-3 space-y-1">
              {auffaellig.map((b) => (
                <div key={b.name} className="flex items-baseline justify-between text-[12px]">
                  <span className="text-mut">{BIOMARKER_NAME_DE[b.name] ?? b.name}</span>
                  <span className="tnum text-faint">
                    {b.value.toFixed(1)} <span className="opacity-60">(normal {b.low.toFixed(1)}–{b.high.toFixed(1)})</span>
                  </span>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] leading-snug text-faint">
            Vergleicht deine Nachtwerte mit deinem eigenen Normbereich der Vorwochen.
            Ein Hinweis auf ungewöhnliche Messwerte — keine Diagnose.
          </p>
        </>
      )}
    </Card>
  );
}

function StrainWarning({ days, selDate, onOpen }: {
  days: Record<string, RingData>; selDate: string | null; onOpen: () => void;
}) {
  const [res, setRes] = useState<Awaited<ReturnType<typeof runIllness>> | null>(null);
  useEffect(() => {
    let abgebrochen = false;
    if (!selDate || !Object.keys(days).length) { setRes(null); return; }
    void (async () => {
      try {
        const inp = buildIllnessInput(days, selDate, { age: 35, bmi: 75 / 1.75 ** 2, sex: 1   });
        const r = await runIllness(inp);
        if (!abgebrochen) setRes(r);
      } catch { if (!abgebrochen) setRes(null); }
    })();
    return () => { abgebrochen = true; };
  }, [days, selDate]);
  const ok = res?.status === 'ok' ? res : null;
  if (!ok || ok.decision < 1) return null;
  const stark = ok.decision >= 2;
  const flagged = ok.biomarkers.filter((b) => b.flag === 1).length;
  const farbe = stark ? 'var(--color-coral)' : 'var(--color-readiness)';
  return (
    <button onClick={onOpen}
      className="mb-3 flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left"
      style={{ background: 'var(--surface-2, rgba(127,127,127,0.10))', border: `1px solid color-mix(in srgb, ${farbe} 55%, transparent)` }}>
      <span className="flex items-center gap-2.5">
        <AlertTriangle size={20} style={{ color: farbe }} />
        <span>
          <span className="block text-[15px] font-bold">
            {stark ? 'Starke Anzeichen von Belastung' : 'Leichte Anzeichen von Belastung'}
          </span>
          <span className="block text-[12px] text-mut">
            {flagged > 0
              ? `${flagged} ${flagged === 1 ? 'Messwert' : 'Messwerte'} außerhalb deines Normbereichs — antippen`
              : 'Ungewöhnliche Nachtwerte — antippen für Details'}
          </span>
        </span>
      </span>
      <ChevronRight size={18} className="text-faint" />
    </button>
  );
}

const SYMPTOM_HEAD = [
  'Keine Anzeichen von Belastung',
  'Leichte Anzeichen von Belastung',
  'Starke Anzeichen von Belastung',
];
const SYMPTOM_DESC = [
  'Deine biometrischen Werte zeigen aktuell keine Anzeichen von Belastung — alles liegt in deinem gewohnten Bereich.',
  'Deine biometrischen Werte deuten auf leichte Belastung hin. Plane heute etwas mehr Erholung ein, um deine Tagesform zu halten.',
  'Trotz deiner Tagesformbewertung weisen deine biometrischen Werte starke Anzeichen von Belastung auf. Fokussiere dich heute auf Erholung, um deine Tagesform aufrechtzuerhalten.',
];

const SYMPTOM_DOT = ['#3f74b0', '#8b8f4a', 'var(--color-coral)'];

function SymptomTrend({ data }: { data: { date: string; decision: number | null }[] }) {
  const W = 340, H = 168, padL = 12, padR = 116, padT = 18, padB = 24;
  const n = Math.max(1, data.length);
  const X = (i: number) => padL + (n === 1 ? 0.5 : i / (n - 1)) * (W - padL - padR);
  const Y = (dec: number) => padT + (1 - dec / 2) * (H - padT - padB);
  const dayName = (ds: string) => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][new Date(ds + 'T12:00:00').getDay()];
  const pts = data.map((d, i) => ({ i, d })).filter((p) => p.d.decision != null);
  const line = pts.map((p) => `${X(p.i).toFixed(1)},${Y(p.d.decision!).toFixed(1)}`).join(' ');
  const lastPt = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
      {[2, 1, 0].map((l) => (
        <line key={l} x1={padL} y1={Y(l)} x2={W - padR} y2={Y(l)} stroke="#2a303c" strokeWidth="1" />
      ))}
      {([['Starke Anzeichen', 2], ['Leichte Anzeichen', 1], ['Keine Anzeichen', 0]] as [string, number][]).map(([lbl, l]) => (
        <text key={l} x={W - padR + 8} y={Y(l) + 4} fill="#8b94a9" fontSize="11.5">{lbl}</text>
      ))}
      {pts.length > 1 && (
        <polyline points={line} fill="none" stroke="#efe6ee" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      )}
      {lastPt && <circle cx={X(lastPt.i)} cy={Y(lastPt.d.decision!)} r={6} fill="var(--color-coral)" />}
      {data.map((d, i) => (
        <text key={i} x={X(i)} y={H - 6} fill="#5f6980" fontSize="11" textAnchor="middle">{dayName(d.date)}</text>
      ))}
    </svg>
  );
}

function SymptomDetail({ days, selDate, dateStr, selIdx, total, onPrev, onNext, onBack }: {
  days: Record<string, RingData>; selDate: string | null;
  dateStr: string; selIdx: number; total: number;
  onPrev: () => void; onNext: () => void; onBack: () => void;
}) {
  const PROFIL = { age: 35, bmi: 75 / 1.75 ** 2, sex: 1   };
  const [res, setRes] = useState<Awaited<ReturnType<typeof runIllness>> | null>(null);
  const [trend, setTrend] = useState<{ date: string; decision: number | null }[]>([]);

  useEffect(() => {
    let ab = false;
    if (!selDate || !Object.keys(days).length) { setRes(null); return; }
    void (async () => {
      try { const r = await runIllness(buildIllnessInput(days, selDate, PROFIL)); if (!ab) setRes(r); }
      catch { if (!ab) setRes(null); }
    })();
    return () => { ab = true; };

  }, [days, selDate]);

  useEffect(() => {
    let ab = false;
    if (!selDate || !Object.keys(days).length) { setTrend([]); return; }
    const dates = Object.keys(days).sort();
    const idx = dates.indexOf(selDate);
    const last7 = idx < 0 ? dates.slice(-7) : dates.slice(Math.max(0, idx - 6), idx + 1);
    void (async () => {
      const out: { date: string; decision: number | null }[] = [];
      for (const dt of last7) {
        try { const r = await runIllness(buildIllnessInput(days, dt, PROFIL)); out.push({ date: dt, decision: r.status === 'ok' ? r.decision : null }); }
        catch { out.push({ date: dt, decision: null }); }
      }
      if (!ab) setTrend(out);
    })();
    return () => { ab = true; };

  }, [days, selDate]);

  const ok = res?.status === 'ok' ? res : null;
  const dec = ok?.decision ?? null;
  const auffaellig = ok?.biomarkers.filter((b) => b.flag === 1) ?? [];

  return (
    <div>
      <button onClick={onBack} className="mb-2 flex items-center gap-1 text-[13px] text-mut"><ChevronLeft size={16} /> Zurück</button>
      <div className="mb-4 flex items-center justify-center gap-2">
        <button onClick={onPrev} disabled={selIdx <= 0} aria-label="Vorheriger Tag"
          className="shrink-0 rounded-full border border-line bg-card p-1.5 text-mut enabled:active:text-tx disabled:opacity-25"><ChevronLeft size={18} /></button>
        <div className="min-w-0 text-center">
          <div className="truncate text-[14px] font-semibold capitalize leading-tight text-tx">{dateStr}</div>
          <div className="text-[11px] text-faint">Symptommelder{total ? ` · Tag ${selIdx + 1}/${total}` : ''}</div>
        </div>
        <button onClick={onNext} disabled={selIdx < 0 || selIdx >= total - 1} aria-label="Nächster Tag"
          className="shrink-0 rounded-full border border-line bg-card p-1.5 text-mut enabled:active:text-tx disabled:opacity-25"><ChevronRight size={18} /></button>
      </div>

      {!ok ? (
        <p className="text-[13px] text-mut">
          {res?.status === 'no-data' ? res.message
            : res?.status === 'unavailable' ? 'Läuft nur in der nativen App (Neural Engine).'
              : 'Wird berechnet …'}
        </p>
      ) : (
        <>
          <SerifTitle size={27} className="mb-2">{SYMPTOM_HEAD[dec!]}</SerifTitle>
          <p className="mb-6 text-[15.5px] leading-relaxed text-mut">{SYMPTOM_DESC[dec!]}</p>

          {}
          <div className="mb-7 flex items-start justify-around">
            {[0, 1, 2].map((l) => (
              <div key={l} className="flex flex-col items-center gap-2 text-center" style={{ opacity: dec === l ? 1 : 0.35 }}>
                <span className="block rounded-full" style={{
                  width: dec === l ? 30 : 22, height: dec === l ? 30 : 22, background: SYMPTOM_DOT[l],
                  boxShadow: dec === l ? `0 0 0 4px color-mix(in srgb, ${SYMPTOM_DOT[l]} 30%, transparent)` : undefined,
                }} />
                <span className="text-[11.5px] leading-tight text-mut">{['Keine', 'Leichte', 'Starke'][l]}<br />Anzeichen</span>
              </div>
            ))}
          </div>

          <SerifTitle size={19} className="mb-2">Biometrische Werte</SerifTitle>
          <Card>
            {auffaellig.length > 0 ? (
              <>
                <p className="mb-2 text-[13px] text-mut">{auffaellig.length} {auffaellig.length === 1 ? 'Messwert liegt' : 'Messwerte liegen'} außerhalb deines Normbereichs:</p>
                <div className="space-y-1.5">
                  {auffaellig.map((b) => (
                    <div key={b.name} className="flex items-baseline justify-between text-[13px]">
                      <span className="text-tx">{BIOMARKER_NAME_DE[b.name] ?? b.name}</span>
                      <span className="tnum text-faint">{Number.isFinite(b.value) ? b.value.toFixed(1) : '—'} <span className="opacity-60">(normal {Number.isFinite(b.low) ? b.low.toFixed(1) : '—'}–{Number.isFinite(b.high) ? b.high.toFixed(1) : '—'})</span></span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-[13px] leading-relaxed text-mut">
                Deine allgemeinen biometrischen Werte deuten darauf hin, dass etwas deinen Körper belastet, jedoch sticht keiner der Werte besonders hervor.
              </p>
            )}
          </Card>

          <SerifTitle size={19} className="mb-2 mt-6">Letzte Tage</SerifTitle>
          <Card>
            {trend.filter((t) => t.decision != null).length > 1
              ? <SymptomTrend data={trend} />
              : <p className="py-2 text-[12px] text-faint">Sammle ein paar Tage mehr für den Verlauf.</p>}
          </Card>

          <p className="mt-4 text-[11px] leading-snug text-faint">
            Der Symptommelder vergleicht deine Nachtwerte (Atemfrequenz, Ruhepuls, HRV, Hauttemperatur …)
            mit deinem eigenen Normbereich der Vorwochen (illness_detection 0.5.1, lokal gerechnet).
            Ein Hinweis auf ungewöhnliche Messwerte — keine Diagnose, kein Medizinprodukt.
          </p>
        </>
      )}
    </div>
  );
}

function HaliteCard({ ppg, busy, engineOff }: {
  ppg: store.ComputedPpg | null; busy: boolean; engineOff: boolean;
}) {
  const ok = ppg?.halite ?? null;
  const pct = ok ? ok.calibrated * 100 : null;
  const riskColor = !ok ? 'var(--color-mut)'
    : ok.riskLevel === 0 ? 'var(--color-activity)' : ok.riskLevel === 0.5 ? 'var(--color-readiness)' : 'var(--color-coral)';
  const riskWord = !ok ? '' : ok.riskLevel === 0 ? 'niedriges Risiko' : ok.riskLevel === 0.5 ? 'erhöhtes Risiko' : 'hohes Risiko';

  return (
    <Card title="Herzgesundheit">
      {!ok && <CardNote busy={busy} note={ppg?.haliteNote ?? null} engineOff={engineOff} />}
      {ok && pct != null && (
        <>
          <SourceBadge exact />
          <div className="flex items-baseline justify-between">
            <span className="text-[13px] text-mut">Herz-/Hypertonie-Risiko</span>
            <span className="tnum text-[26px] font-extrabold" style={{ color: riskColor }}>
              {pct.toFixed(1)}<span className="ml-1 text-[13px] font-medium text-mut">%</span>
            </span>
          </div>
          <p className="mb-2 text-right text-[12px]" style={{ color: riskColor }}>{riskWord}</p>
          <div className="mt-1">
            <Row k="PPG-Score (Netz)">{(ok.ppgScore * 100).toFixed(1)}<Unit>%</Unit></Row>
            <Row k="Messdauer">{ok.burstDurationS.toFixed(0)} s · {ok.burstRateHz.toFixed(0)} Hz</Row>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-mut">
            Skala 0–100 % (niedrig→hoch), alters-/geschlechtskalibriert für {ok.demographics.ageYears} J.,
            {ok.demographics.sex === 'male' ? ' männlich' : ' weiblich'}. Eine Einzelmessung ohne Verlauf —
            kein Medizinprodukt, nur zur Orientierung.
          </p>
        </>
      )}
    </Card>
  );
}

function BettzeitEditor({ night, bedEdit, onBedEdit, busy }: {
  night: store.ComputedNight | undefined; bedEdit: store.BedEdit | null;
  onBedEdit: (win: { s: number; e: number } | null) => Promise<void>; busy: boolean;
}) {
  const [offen, setOffen] = useState(false);
  const [sT, setST] = useState(''); const [eT, setET] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const s0 = night?.sleep?.bedStartMs ?? null, e0 = night?.sleep?.bedEndMs ?? null;
  if (s0 == null || e0 == null) return null;
  const p2 = (x: number) => String(x).padStart(2, '0');
  const hhmm = (ms: number) => { const x = new Date(ms); return `${p2(x.getHours())}:${p2(x.getMinutes())}`; };

  const naheAn = (orig: number, t: string) => {
    const [h, m] = t.split(':').map(Number); const x = new Date(orig); x.setHours(h, m, 0, 0);
    let ms = x.getTime(); if (ms - orig > 12 * 3600_000) ms -= 86400_000; if (orig - ms > 12 * 3600_000) ms += 86400_000; return ms;
  };
  const oeffnen = () => { setST(hhmm(s0)); setET(hhmm(e0)); setFehler(null); setOffen(true); };
  const ausfuehren = async (win: { s: number; e: number } | null) => {
    setLaeuft(true); try { await onBedEdit(win); setOffen(false); } finally { setLaeuft(false); }
  };
  const speichern = async () => {
    if (!/^\d{2}:\d{2}$/.test(sT) || !/^\d{2}:\d{2}$/.test(eT)) { setFehler('Bitte beide Uhrzeiten setzen.'); return; }
    const s = naheAn(s0, sT), e = naheAn(e0, eT);
    if (!(e > s)) { setFehler('Das Ende muss nach dem Beginn liegen.'); return; }
    if (e - s < 3600_000) { setFehler('Mindestens eine Stunde im Bett.'); return; }
    if (e - s > 16 * 3600_000) { setFehler('Höchstens 16 Stunden.'); return; }
    await ausfuehren({ s, e });
  };
  const gesperrt = busy || laeuft;
  return (
    <Card title="Bettzeit">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-lg font-semibold">{hhmm(s0)} – {hhmm(e0)}</span>
        <span className="text-[11px] text-faint">{bedEdit ? 'bearbeitet' : 'vom Ring erkannt'}</span>
      </div>
      {!offen ? (
        <div className="mt-2 flex gap-2">
          <button onClick={oeffnen} disabled={gesperrt} className="rounded-lg border border-line px-3 py-1.5 text-[13px] disabled:opacity-40">Bettzeit bearbeiten</button>
          {bedEdit && <button onClick={() => ausfuehren(null)} disabled={gesperrt} className="rounded-lg border border-line px-3 py-1.5 text-[13px] text-faint disabled:opacity-40">Zurücksetzen</button>}
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[12px] text-faint">Beginn<input type="time" value={sT} onChange={(ev) => setST(ev.target.value)} className="mt-1 w-full rounded-lg border border-line bg-transparent px-2 py-1.5 text-base text-ink" /></label>
            <label className="text-[12px] text-faint">Ende<input type="time" value={eT} onChange={(ev) => setET(ev.target.value)} className="mt-1 w-full rounded-lg border border-line bg-transparent px-2 py-1.5 text-base text-ink" /></label>
          </div>
          {fehler && <p className="text-[12px] text-rose-400">{fehler}</p>}
          <div className="flex gap-2">
            <button onClick={speichern} disabled={gesperrt} className="rounded-lg bg-sleep/20 px-3 py-1.5 text-[13px] font-semibold disabled:opacity-40">{laeuft ? 'Rechnet …' : 'Speichern & neu rechnen'}</button>
            <button onClick={() => setOffen(false)} disabled={laeuft} className="rounded-lg border border-line px-3 py-1.5 text-[13px] text-faint">Abbrechen</button>
          </div>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-faint">Wie bei Oura: Das Fenster ersetzt die Ring-Erkennung, und die Nacht wird mit SleepNet neu bewertet. Zurücksetzen stellt das Ring-Fenster unverändert wieder her.</p>
    </Card>
  );
}

const SRI_STUFEN: [number, string, string][] = [[85, 'Optimal', '#22c58b'], [70, 'Gut', '#4aa8ff'], [60, 'Mittelmäßig', '#ffb020'], [0, 'Pass auf', '#ff6b6b']];
function SchlafregelmaessigkeitCard({ nights, selDate }: { nights: store.ComputedStore['nights']; selDate: string }) {
  const sri = useMemo(() => computeSriByDay(nights), [nights]);
  const wert = sri[selDate];
  const keys = Object.keys(nights).filter((k) => k <= selDate).sort().slice(-14);
  const fenster = keys.map((k) => { const n = nights[k]; const s = n?.sleepV2 ?? n?.sleep; return s ? { k, s: s.bedStartMs, e: s.bedEndMs } : null; }).filter((x): x is { k: string; s: number; e: number } => !!x);
  if (wert == null && fenster.length < 3) return null;
  const stufe = wert == null ? null : SRI_STUFEN.find(([lo]) => wert >= lo)!;

  const relMin = (ms: number) => { const dt = new Date(ms); let m = dt.getHours() * 60 + dt.getMinutes(); if (m < 18 * 60) m += 1440; return m - 18 * 60; };
  const W = 320, H = 14 * 9 + 22, padL = 26, padR = 8, rowH = 9;
  const spanMin = 18 * 60;
  const x = (m: number) => padL + (Math.max(0, Math.min(spanMin, m)) / spanMin) * (W - padL - padR);
  const mittelStart = fenster.length ? fenster.reduce((a, f) => a + relMin(f.s), 0) / fenster.length : 0;
  const mittelEnde = fenster.length ? fenster.reduce((a, f) => a + relMin(f.e), 0) / fenster.length : 0;
  return (
    <Card title="Schlafregelmäßigkeit">
      <div className="mb-2 flex items-baseline gap-3">
        <span className="tnum text-[26px] font-bold">{wert != null ? Math.round(wert) : '—'}</span>
        {stufe && <span className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: stufe[2] }}>{stufe[1]}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label="Bettzeiten der letzten Nächte">
        {[0, 6 * 60, 12 * 60, 18 * 60].map((m) => (
          <g key={m}><line x1={x(m)} x2={x(m)} y1={0} y2={H - 14} stroke="var(--color-line)" strokeWidth={1} />
            <text x={x(m)} y={H - 3} textAnchor="middle" fontSize={8} fill="#8b93a7">{String((18 + m / 60) % 24).padStart(2, '0')}:00</text></g>
        ))}
        <rect x={x(mittelStart)} y={0} width={Math.max(1, x(mittelEnde) - x(mittelStart))} height={H - 14} fill="#4aa8ff" opacity={0.08} />
        {fenster.map((f, i) => (
          <g key={f.k}>
            <text x={padL - 3} y={i * rowH + 7} textAnchor="end" fontSize={7} fill={f.k === selDate ? '#e8ecf6' : '#8b93a7'}>{f.k.slice(8)}.</text>
            <rect x={x(relMin(f.s))} y={i * rowH + 1} width={Math.max(2, x(relMin(f.e)) - x(relMin(f.s)))} height={rowH - 3} rx={2} fill={f.k === selDate ? '#4aa8ff' : '#2f5a8a'} />
          </g>
        ))}
      </svg>
      <p className="mt-1 text-[11px] leading-snug text-faint">Sleep Regularity Index (Ouras Skala): Optimal ≥ 85 · Gut 70–84 · Mittelmäßig 60–69 · Pass auf &lt; 60. Balken = Bettzeiten der letzten 14 Nächte, blaue Fläche = ihr Mittel.</p>
    </Card>
  );
}

function SleepDebtCard({ days, selDate }: { days: DayHead[]; selDate: string | null }) {
  const idx = selDate ? days.findIndex((x) => x.date === selDate) : days.length - 1;
  const upto = idx >= 0 ? days.slice(0, idx + 1) : days;
  const recent = upto.slice(-14).reverse();
  const withSleep = recent.filter((x) => (x.total_sleep_h ?? 0) > 0);
  if (withSleep.length < 2) return null;

  const needFallbackH = sleepNeedHours(DEFAULT_PROFILE.age);
  const actualS = recent.map((x) => Math.round((x.total_sleep_h ?? 0) * 3600));
  const needS = recent.map((x) => Math.round(((x.sleep_time_avg_min ?? needFallbackH * 60)) * 60));
  const ro = sleepDebtOura(actualS, needS);
  const debtMin = ro.cumulativeS === SLEEP_DEBT_INVALID ? 0 : Math.round(ro.cumulativeS / 60);
  const needH = (recent[0]?.sleep_time_avg_min ?? needFallbackH * 60) / 60;
  const r = { valid: ro.valid >= 5, persistent: ro.persistent, dailyMin: ro.dailyS === SLEEP_DEBT_INVALID ? null : Math.round(ro.dailyS / 60) };

  const scale: [number, string, string][] = [
    [20, 'Keine', '#22c58b'], [90, 'Niedrig', '#4aa8ff'],
    [240, 'Mittel', '#ffb020'], [Infinity, 'Hoch', '#ff6b6b'],
  ];
  const [, word, color] = scale.find(([hi]) => debtMin < hi)!;
  const barPct = Math.max(3, Math.min(100, (debtMin / 300) * 100));
  const hrs = Math.floor(debtMin / 60), mins = debtMin % 60;
  return (
    <Card title="Schlafdefizit">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="tnum text-[26px] font-extrabold">
          {hrs > 0 ? <>{hrs}<Unit>h</Unit> {mins}<Unit>min</Unit></> : <>{mins}<Unit>min</Unit></>}
        </span>
        <span className="text-[13.5px] font-semibold" style={{ color }}>{word}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#0d1119]">
        <span className="block h-full rounded-full"
          style={{ width: `${barPct}%`, background: color, transition: 'width .6s cubic-bezier(.3,.8,.3,1)' }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-faint"><span>Keine</span><span>Hoch</span></div>
      <p className="mt-2 text-[11.5px] leading-snug text-mut">
        ✳︎ Ouras Formel (ecore): Rückstand der letzten 14 Nächte gegenüber deinem Langzeit-Schlafmittel von {`${Math.floor(needH)} h ${String(Math.round((needH % 1) * 60)).padStart(2, '0')} min`} (eigene Baseline), jüngere Nächte stärker gewichtet, gedeckelt bei 10 h, gerundet auf 10 min.{r.dailyMin != null && ` Heute: ${r.dailyMin >= 0 ? '+' : ''}${r.dailyMin} min.`}{r.persistent && ' Anhaltend: an ≥ 70 % der Tage über 45 min Rückstand.'}</p>
    </Card>
  );
}

const OURA_READINESS_FACTORS: { i: number; name: string }[] = [
  { i: 4, name: 'Ruhepuls' }, { i: 7, name: 'HFV-Ausgewogenheit' }, { i: 5, name: 'Körpertemperatur' },
  { i: 6, name: 'Erholungsindex' }, { i: 0, name: 'Schlaf' }, { i: 1, name: 'Schlaf-Ausgewogenheit' },
  { i: 8, name: 'Schlafzeitenkonstanz' }, { i: 2, name: 'Aktivität vom Vortag' }, { i: 3, name: 'Aktivitätsausgewogenheit' },
];
const READINESS_FACTOR_DESC: Record<string, string> = {
  'Ruhepuls': 'Dein Ruhepuls über Nacht ist ein starkes Erholungssignal — je niedriger und stabiler, desto besser die Regeneration.',
  'HFV-Ausgewogenheit': 'Die Herzfrequenzvariabilität spiegelt die Balance deines Nervensystems und wird an deinen persönlichen Verlauf angeglichen.',
  'Körpertemperatur': 'Die nächtliche Hauttemperatur relativ zu deinem Normalbereich — Abweichungen können auf Belastung oder beginnende Krankheit hindeuten.',
  'Erholungsindex': 'Wie tief dein Puls nachts fällt und wie früh der Tiefpunkt liegt — ein Maß dafür, wie gut sich dein Körper erholt hat.',
  'Schlaf': 'Deine letzte Nacht insgesamt: Dauer, Phasen und Effizienz fließen hier zusammen.',
  'Schlaf-Ausgewogenheit': 'Ob dein Schlaf der letzten Nächte deinen Bedarf deckt — ein Ausgleich über mehrere Tage, nicht nur eine Nacht.',
  'Schlafzeitenkonstanz': 'Wie regelmäßig deine Schlaf- und Wachzeiten sind. Ein konstanter Rhythmus stützt deine innere Uhr.',
  'Aktivität vom Vortag': 'Zeigt, wie ausgewogen dein gestriges Aktivitätsniveau war — zu viel Inaktivität und extreme Belastung wirken beide.',
  'Aktivitätsausgewogenheit': 'Deine Aktivität der letzten Tage im Verhältnis zu deiner Fitness — zu viel oder zu wenig verschiebt die Balance.',
};

type PillKind = 'readiness' | 'sleep' | 'activity' | 'hr' | 'stress';

function DetailPillBar({ active, onSelect }: { active: PillKind; onSelect: (k: PillKind) => void }) {
  const items: { k: PillKind; icon: ReactNode; label: string }[] = [
    { k: 'readiness', icon: <Gauge size={22} />, label: 'Tagesform' },
    { k: 'sleep', icon: <Moon size={22} />, label: 'Schlaf' },
    { k: 'activity', icon: <Flame size={22} />, label: 'Aktivität' },
    { k: 'hr', icon: <Heart size={22} />, label: 'Herzfrequenz' },
    { k: 'stress', icon: <Waves size={22} />, label: 'Stress' },
  ];
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[max(14px,env(safe-area-inset-bottom))]">
      <nav className="pointer-events-auto flex items-center gap-1 rounded-full border border-line px-2 py-1.5"
        style={{ background: 'color-mix(in srgb, var(--color-card) 96%, transparent)', boxShadow: '0 2px 12px rgba(0,0,0,0.35)' }}>
        {items.map((it) => {
          const on = it.k === active;
          return (
            <button key={it.k} type="button" onClick={() => onSelect(it.k)} aria-label={it.label}
              aria-current={on ? 'page' : undefined}
              className="relative flex h-11 w-[52px] items-center justify-center rounded-full transition-transform active:scale-90"
              style={{ color: on ? 'var(--color-tx)' : 'var(--color-faint)' }}>
              <span style={{ opacity: on ? 1 : 0.7 }}>{it.icon}</span>
              {on && <span aria-hidden className="absolute bottom-[3px] h-[3px] w-4 rounded-full" style={{ background: 'var(--color-tx)' }} />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function sleepWindowHr(d: RingData): { m: number; v: number }[] {

  const nightSeries = d.series?.hrNight ?? [];
  const series = nightSeries.length >= 6 ? nightSeries : (d.series?.hr ?? []);
  if (series.length < 3) return series;
  const parse = (s?: string | null) => { if (!s) return null; const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const bedStart = parse(d.sleep.bedtime);
  if (bedStart == null) return series;
  const hyp = d.sleep.hypnogram ?? '';
  const epMin = (d.sleep.epoch_sec ?? 30) / 60;
  const winMin = hyp.length > 0 ? hyp.length * epMin : (d.sleep.total_h != null ? d.sleep.total_h * 60 : 600);
  const out: { t: number; m: number; v: number }[] = [];
  for (const p of series) {
    let rel = p.m - bedStart; if (rel < 0) rel += 1440;
    if (rel > winMin) continue;
    out.push({ t: rel, m: p.m, v: p.v });
  }
  if (out.length < 3) return series;
  out.sort((a, b) => a.t - b.t);
  return out.map(({ m, v }) => ({ m, v }));
}

export function ReadinessBody({ res, d, days, selDate, range }: {
  range?: TypicalRange | null;
  res: ScoreResult | undefined; d: RingData; days: DayHead[]; selDate: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const contribs = res?.contributors ?? [];
  const sel = days.find((x) => x.date === selDate);
  const scored = OURA_READINESS_FACTORS.map((f) => ({ ...f, c: contribs[f.i] })).filter((f) => f.c && f.c.score != null);
  const highlight = scored.slice().sort((a, b) => (a.c!.score! - b.c!.score!))[0];
  const restNum = d.hr.resting != null ? Math.round(d.hr.resting) : null;
  const hrvNum = d.readiness.hrv_rmssd_ms != null ? Math.round(d.readiness.hrv_rmssd_ms) : null;
  const tempDev = sel?.temp_dev_c ?? null;
  const breath = d.sleep.breath_per_min ?? null;
  const factorValue = (f: { i: number; name: string }): { value: string; pct: number | null } => {
    const c = contribs[f.i];
    if (!c || c.score == null) return { value: '', pct: null };
    if (f.name === 'Ruhepuls' && restNum != null) return { value: `${restNum} S/min`, pct: c.score };
    return { value: status(c.score).word, pct: c.score };
  };
  const hasSeries = (d.series?.hr?.length ?? 0) > 1 || (d.series?.hrv?.length ?? 0) > 1;
  return (
    <>
      <WeekBars days={days} selDate={selDate} pick={(x) => x.readiness} dot={(x) => x.resting_hr} />
      <ScoreHeadline value={res?.score ?? null} />
      {range && <TypicalRangeBlock kind="readiness" r={range} selDate={selDate} />}
      {highlight && (
        <div className="mb-7">
          <SerifTitle className="mb-2">{highlight.name}</SerifTitle>
          <div className="relative" style={{ maxHeight: expanded ? undefined : 100, overflow: 'hidden' }}>
            <p className="text-[15.5px] leading-relaxed text-mut">
              {READINESS_FACTOR_DESC[highlight.name] ?? ''} Heute war dieser Faktor „{status(highlight.c!.score!).word}".
            </p>
            {/* Weicher Ausklang statt CSS-mask (mask ließ WebKit einen riesigen
                Rasterpuffer allozieren → OOM/weißer Schirm auf dem Gerät). */}
            {!expanded && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-9"
              style={{ background: 'linear-gradient(transparent, var(--color-bg))' }} />}
          </div>
          <button onClick={() => setExpanded((v) => !v)} className="mt-2 flex items-center gap-1 text-[15px] font-semibold text-tx">
            {expanded ? 'Weniger anzeigen' : 'Mehr anzeigen'} <ChevronDown size={18} className={expanded ? 'rotate-180' : ''} />
          </button>
        </div>
      )}
      <SerifTitle className="mb-1">Faktoren</SerifTitle>
      <div className="mb-7">
        {OURA_READINESS_FACTORS.map((f) => { const v = factorValue(f); return <FactorRow key={f.name} label={f.name} value={v.value} pct={v.pct} />; })}
      </div>
      <SerifTitle className="mb-3">Wichtige Messparameter</SerifTitle>
      <div className="mb-7"><MetricGrid items={[
        { label: 'Ruhepuls', value: restNum != null ? `${restNum} S/min` : '—' },
        { label: 'Herzfrequenzvariabilität', value: hrvNum != null ? `${hrvNum} ms` : '—' },
        { label: 'Körpertemperatur', value: tempDev != null ? `${tempDev >= 0 ? '+' : ''}${tempDev.toFixed(1)} °C` : '—' },
        { label: 'Atemfrequenz', value: breath != null ? `${breath.toFixed(1)}/min` : '—' },
      ]} /></div>
      {hasSeries && (
        <>
          <SerifTitle className="mb-1">Details</SerifTitle>
          {(() => { const nhr = sleepWindowHr(d); return nhr.length > 2 ? (
            <LowHrCard label="Niedrigste Herzfrequenz" value={restNum != null ? String(restNum) : '—'} unit="S/min"
              sub={d.sleep.hr_bpm != null ? `Durchschnitt ${Math.round(d.sleep.hr_bpm)} S/min`
                : d.hr.median != null ? `Durchschnitt ${Math.round(d.hr.median)} S/min` : undefined}
              data={nhr} avg={d.sleep.hr_bpm ?? d.hr.median} />
          ) : null; })()}
          {d.series?.hrv && d.series.hrv.length > 1 && (
            <DetailChartCard label="Durchschnittliche HFV" value={hrvNum != null ? String(hrvNum) : '—'} unit="ms"
              data={d.series.hrv} color="var(--color-readiness)" />
          )}
        </>
      )}
    </>
  );
}

// Ouras Anzeige-Reihenfolge der 7 Schlaf-Faktoren (Slot-Index in sc.sleep.contributors:
// 0 Gesamtschlaf · 1 REM · 2 Tief · 3 Effizienz · 4 Latenz · 5 Erholsamkeit · 6 Rhythmus).
const OURA_SLEEP_FACTORS: { i: number; name: string }[] = [
  { i: 0, name: 'Gesamtschlafzeit' }, { i: 3, name: 'Effizienz' }, { i: 5, name: 'Erholsamkeit' },
  { i: 1, name: 'REM-Schlaf' }, { i: 2, name: 'Tiefschlaf' }, { i: 4, name: 'Latenz' }, { i: 6, name: 'Timing' },
];
const SLEEP_FACTOR_DESC: Record<string, string> = {
  'Gesamtschlafzeit': 'Wie viel du insgesamt geschlafen hast, verglichen mit dem Bedarf deiner Altersgruppe.',
  'Effizienz': 'Der Anteil echter Schlafzeit an der Zeit im Bett — wenig Wachliegen bedeutet hohe Effizienz.',
  'Erholsamkeit': 'Wie ruhig dein Schlaf war: viele Bewegungen und kurze Wachphasen senken die Erholsamkeit.',
  'REM-Schlaf': 'Wie viel Zeit du im REM-Schlaf verbracht hast — wichtig für geistige Erholung und Gedächtnis. Schwankungen sind normal.',
  'Tiefschlaf': 'Die Dauer deines Tiefschlafs — die körperlich erholsamste Phase, in der Regeneration stattfindet.',
  'Latenz': 'Wie lange du zum Einschlafen gebraucht hast. Sehr kurze wie sehr lange Zeiten können auf Erschöpfung deuten.',
  'Timing': 'Ob dein Schlaf zu deinem natürlichen Rhythmus und der Nacht passt.',
};

export function SleepBody({ res, d, days, selDate, night, calcBusy, engineOff, exact, est, cloud, range, nights, bedEdit, onBedEdit }: {
  range?: TypicalRange | null;
  nights?: store.ComputedStore['nights'];
  bedEdit?: store.BedEdit | null;
  onBedEdit?: (win: { s: number; e: number } | null) => Promise<void>;
  res: ScoreResult | undefined; d: RingData; days: DayHead[]; selDate: string | null;
  night: store.ComputedNight | undefined; calcBusy: boolean; engineOff: boolean; exact: boolean; est: boolean; cloud?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const c = res?.contributors ?? [];
  const tsh = d.sleep.total_sleep_h ?? null;
  const pctOf = (h: number) => (tsh && tsh > 0 ? Math.round((h / tsh) * 100) : null);
  const remH = d.sleep.stages_h.rem, deepH = d.sleep.stages_h.deep;
  const restNum = d.hr.resting != null ? Math.round(d.hr.resting) : null;
  const val = (name: string): string => {
    switch (name) {
      case 'Gesamtschlafzeit': return hStr(tsh);
      case 'Effizienz': return d.sleep.efficiency != null ? `${Math.round(d.sleep.efficiency)} %` : '—';
      case 'REM-Schlaf': { const p = pctOf(remH); return `${hStr(remH)}${p != null ? `, ${p} %` : ''}`; }
      case 'Tiefschlaf': { const p = pctOf(deepH); return `${hStr(deepH)}${p != null ? `, ${p} %` : ''}`; }
      case 'Latenz': return d.sleep.latency_min != null ? `${Math.round(d.sleep.latency_min)}min` : '—';
      default: { const ci = OURA_SLEEP_FACTORS.find((f) => f.name === name)!.i; return c[ci]?.score != null ? status(c[ci].score).word : '—'; }
    }
  };
  const scored = OURA_SLEEP_FACTORS.map((f) => ({ ...f, c: c[f.i] })).filter((f) => f.c && f.c.score != null);
  const highlight = scored.slice().sort((a, b) => a.c!.score! - b.c!.score!)[0];
  return (
    <>
      <WeekBars days={days} selDate={selDate} pick={(x) => x.sleep} dot={(x) => x.resting_hr} barLabel="Schlaf" />
      <ScoreHeadline value={res?.score ?? null} />
      {range && <TypicalRangeBlock kind="sleep" r={range} selDate={selDate} />}
      {onBedEdit && <BettzeitEditor night={night} bedEdit={bedEdit ?? null} onBedEdit={onBedEdit} busy={calcBusy} />}
      {d.sleep.sessions && d.sleep.sessions.length > 0 && (
        <MessSitzungenCard sessions={d.sleep.sessions} akkuBett={d.sleep.battery_bed_pct ?? null} akkuAuf={d.sleep.battery_wake_pct ?? null} nachtFehlt={!exact} />
      )}
      {highlight && (
        <div className="mb-7">
          <SerifTitle className="mb-2">{highlight.name}</SerifTitle>
          <div className="relative" style={{ maxHeight: expanded ? undefined : 100, overflow: 'hidden' }}>
            <p className="text-[15.5px] leading-relaxed text-mut">
              {SLEEP_FACTOR_DESC[highlight.name] ?? ''} Heute war dieser Faktor „{status(highlight.c!.score!).word}".
            </p>
            {}
            {!expanded && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-9"
              style={{ background: 'linear-gradient(transparent, var(--color-bg))' }} />}
          </div>
          <button onClick={() => setExpanded((v) => !v)} className="mt-2 flex items-center gap-1 text-[15px] font-semibold text-tx">
            {expanded ? 'Weniger anzeigen' : 'Mehr anzeigen'} <ChevronDown size={18} className={expanded ? 'rotate-180' : ''} />
          </button>
        </div>
      )}
      <SerifTitle className="mb-1">Faktoren</SerifTitle>
      <div className="mb-7">
        {OURA_SLEEP_FACTORS.map((f) => <FactorRow key={f.name} label={f.name} value={val(f.name)} pct={c[f.i]?.score ?? null} />)}
      </div>
      <SerifTitle className="mb-3">Wichtige Messparameter</SerifTitle>
      <div className="mb-6"><MetricGrid items={[
        { label: 'Gesamtschlafzeit', value: hStr(tsh) },
        { label: 'Zeit im Bett', value: hStr(d.sleep.total_h) },
        { label: 'Schlaf-Effizienz', value: d.sleep.efficiency != null ? `${Math.round(d.sleep.efficiency)} %` : '—' },
        { label: 'Ruhepuls', value: restNum != null ? `${restNum} S/min` : '—' },
        { label: 'Schlafmitte', value: d.sleep.midpoint ?? '—' },
        { label: 'Höchsttemperatur', value: d.sleep.highest_temp_c != null ? `${d.sleep.highest_temp_c.toFixed(2)} °C` : '—' },
        { label: 'Temperatur-Trend', value: d.readiness.temp_trend_c != null ? `${d.readiness.temp_trend_c > 0 ? '+' : ''}${d.readiness.temp_trend_c.toFixed(2)} °C` : '—' },
        { label: 'Nickerchen', value: d.sleep.naps?.length ? d.sleep.naps.map((n) => `${n.start}–${n.end} (${n.min} min)`).join(', ') : 'keine' },
      ]} /></div>
      <div className="mb-2"><SleepDebtCard days={days} selDate={selDate} /></div>
      {nights && selDate && <div className="mb-2"><SchlafregelmaessigkeitCard nights={nights} selDate={selDate} /></div>}
      <SerifTitle className="mb-1 mt-2">Details</SerifTitle>
      <div className="mt-3 rounded-2xl bg-[#161a22] px-4 pb-3 pt-4">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-mut">Schlafzeit</span>
          {(exact || est || cloud) && <SourceBadge exact={exact} cloud={cloud}  v2={d.sleep.stage_v2} />}
        </div>
        <div className="mb-1 flex items-baseline gap-1"><span className="tnum text-[30px] font-light leading-none">{fmtH(tsh)}</span></div>
        <div className="mb-2 text-[13px] text-mut">Gesamtdauer {fmtH(d.sleep.total_h)}</div>
        <Hypnogram stages={d.sleep.stages_h} hypnogram={d.sleep.hypnogram} />
        {d.sleep.movement_30s && <Bewegungszeile s={d.sleep.movement_30s} />}
        {cloud && (
          <p className="mt-2 text-[11px] leading-snug text-mut">
            ☁ Diese Nacht kam aus der Oura-Cloud — der Ring hatte sie beim Auslesen schon quittiert, sendet sie also nicht mehr per Bluetooth. Phasen &amp; Werte stammen 1:1 aus Ouras Auswertung.
          </p>
        )}
        {est && (
          <p className="mt-2 text-[11px] leading-snug text-mut">
            ✳︎ Phasen geschätzt (Aktigraphie + Puls/HRV): für diese Nacht liegt kein Ergebnis von
            Ouras Schlafmodell vor. Die angezeigten Phasen sind eine Näherung und können
            von einer Modellberechnung abweichen.
            Beim nächsten Auslesen wird die Nacht erneut durch das Modell geschickt.
            {d.sleep.stage_confidence != null && ` Datengüte ${Math.round(d.sleep.stage_confidence * 100)} %.`}
          </p>
        )}
        {!est && !cloud && (
          <p className="mt-2 text-[11px] leading-snug text-mut">
            Phasen aus Ouras eigenem Schlafmodell, hier auf dem Gerät gerechnet. Ouras
            App zeigt inzwischen eine neuere Modellversion und weist dadurch mehr
            Tiefschlaf und REM aus — die Gewichte dieser Version liegen nicht im Ring.
          </p>
        )}
      </div>
      {(() => {
        const skinTemp = d.series?.skin_temp;
        return skinTemp && skinTemp.length > 1 ? (
          <DetailChartCard label="Hauttemperatur (Nacht)" value={d.sleep.skin_temp_c != null ? d.sleep.skin_temp_c.toFixed(1) : '—'}
            unit="°C" data={skinTemp} color="var(--color-coral)" />
        ) : null;
      })()}
      {(() => { const nhr = sleepWindowHr(d); return nhr.length > 2 ? (
        <LowHrCard label="Niedrigste Herzfrequenz" value={restNum != null ? String(restNum) : '—'} unit="S/min"
          sub={d.sleep.hr_bpm != null ? `Durchschnitt ${Math.round(d.sleep.hr_bpm)} S/min` : undefined}
          data={nhr} avg={d.sleep.hr_bpm ?? d.hr.median} />
      ) : null; })()}
      {d.series?.hrv && d.series.hrv.length > 1 && (
        <DetailChartCard label="Durchschnittliche HFV" value={d.readiness.hrv_rmssd_ms != null ? String(Math.round(d.readiness.hrv_rmssd_ms)) : '—'}
          unit="ms" data={d.series.hrv} color="var(--color-readiness)" />
      )}
      <div className="mt-3"><BdiCard night={night} busy={calcBusy} engineOff={engineOff} /></div>
      <Card title="Nachtwerte">
        <Row k="Herzfrequenz (Schlaf)">{num(d.sleep.hr_bpm)}<Unit>bpm</Unit></Row>
        {d.sleep.breath_per_min != null && (
          <Row k={`Atemfrequenz${d.sleep.breath_source === 'estimated' ? ' ✳︎' : ''}`}>{num(d.sleep.breath_per_min)}<Unit>/min</Unit></Row>
        )}
        {d.sleep.spo2_pct != null && <Row k="SpO₂">{num(d.sleep.spo2_pct)}<Unit>%</Unit></Row>}
        <Row k="Wachphasen">{num(d.sleep.wake_count)}</Row>
        <Row k="Hauttemperatur">{num(d.sleep.skin_temp_c)}<Unit>°C</Unit></Row>
        {d.sleep.breath_source === 'estimated' && (
          <p className="mt-2 text-[11px] leading-snug text-mut">
            ✳︎ Atemfrequenz aus dem Schlag-Intervall-Verlauf (Puls-Atem-Kopplung, RSA)
            geschätzt — dieser Ring sendet keine fertigen Atemwerte und kein Roh-PPG.
            Genutzt wird die Nulldurchgangsrate des IBI-Verlaufs; ihr systematischer
            Versatz von ~1,66/min zu Ouras Wert ist herausgerechnet. Trifft Ouras
            Nachtwert im Schnitt auf ~0,25/min und folgt seiner Nacht-zu-Nacht-Änderung,
            bleibt aber eine Schätzung.
          </p>
        )}
      </Card>
    </>
  );
}

const OURA_ACTIVITY_FACTORS: { i: number; name: string }[] = [
  { i: 1, name: 'Aktiv bleiben' }, { i: 2, name: 'Jede Stunde bewegen' }, { i: 0, name: 'Tägliche Ziele erfüllen' },
  { i: 3, name: 'Trainingsfrequenz' }, { i: 4, name: 'Trainingsvolumen' }, { i: 5, name: 'Erholungszeit' },
];

function ActivityBody({ res, d, days, selDate, activities, trainingStress, calcBusy, wkStatus, wkType, range, allDays , manuell, wkEdits, onAddManual, onDeleteManual, onEditZeit }: {
  manuell?: store.ManualActivity[]; wkEdits?: store.WorkoutEdits; onAddManual?: (m: Omit<store.ManualActivity, 'id' | 'at'>) => void; onDeleteManual?: (id: string) => void; onEditZeit?: (key: string, win: { startMin: number; endMin: number } | null) => void;
  range?: TypicalRange | null;
  allDays?: Record<string, RingData>;
  res: ScoreResult | undefined; d: RingData; days: DayHead[]; selDate: string | null;
  activities: store.ComputedActivities | null; trainingStress: store.ComputedTrainingStress | null; calcBusy: boolean;
  wkStatus?: store.WorkoutStatus; wkType?: Record<string, string>;
}) {
  const c = res?.contributors ?? [];
  const eng = res?.engine;
  const activeKcal = d.insights?.active_kcal ?? null;
  const totalKcal = d.insights?.total_kcal ?? null;
  const steps = d.insights?.steps ?? null;
  const goal = d.activity.ecore_inputs?.daily_target ?? 600;
  const val = (name: string): string => {
    const ci = OURA_ACTIVITY_FACTORS.find((f) => f.name === name)!.i;
    if (name === 'Aktiv bleiben' && d.activity.sedentary_min != null) return `${hStr(d.activity.sedentary_min / 60)} Inaktivität`;
    if (name === 'Jede Stunde bewegen' && d.activity.ecore_inputs) return `${d.activity.ecore_inputs.inactivity_alerts} Warnungen`;
    return c[ci]?.score != null ? status(c[ci].score).word : '—';
  };
  return (
    <>
      <WeekBars days={days} selDate={selDate} pick={(x) => x.activity} dot={(x) => x.resting_hr} barLabel="Aktivität" />
      <ScoreHeadline value={res?.score ?? null} />
      {range && <TypicalRangeBlock kind="activity" r={range} selDate={selDate} />}
      <SerifTitle className="mb-1">Faktoren</SerifTitle>
      <div className="mb-7">
        {OURA_ACTIVITY_FACTORS.map((f) => <FactorRow key={f.name} label={f.name} value={val(f.name)} pct={c[f.i]?.score ?? null} />)}
      </div>
      <SerifTitle className="mb-3">Wichtige Messparameter</SerifTitle>
      <div className="mb-6"><MetricGrid items={eng ? [
        { label: 'Zielfortschritt', value: `${eng.eqM.toLocaleString('de-DE')} / ${eng.targetM.toLocaleString('de-DE')} m` },
        { label: 'Gesamtverbrauch', value: `${eng.totalKcal} kcal` },
        { label: 'Aktive Zeit', value: hStr((eng.lowMin + eng.medMin + eng.highMin) / 60) },
        { label: 'Schritte', value: steps != null ? Math.round(steps).toLocaleString('de-DE') : '—' },
      ] : [
        { label: 'Zielfortschritt', value: activeKcal != null ? `${Math.round(activeKcal)} / ${Math.round(goal)} kcal` : '—' },
        { label: 'Gesamtverbrauch', value: totalKcal != null ? `${Math.round(totalKcal)} kcal` : '—' },
        { label: 'Aktive Zeit', value: d.activity.active_min != null ? hStr(d.activity.active_min / 60) : '—' },
        { label: 'Schritte', value: steps != null ? Math.round(steps).toLocaleString('de-DE') : '—' },
      ]} /></div>
      {eng && <OuraMotorCard e={eng} eeKcal={activeKcal} />}
      {d.activity.class_5_min && <TaeglicheBewegung s={d.activity.class_5_min} />}
      {d.activity.class_5_min && <ZeitbudgetCard s={d.activity.class_5_min} />}
      <SerifTitle className="mb-2">Aktivitäten</SerifTitle>
      <WorkoutsCard activities={activities} selDate={selDate} busy={calcBusy} wkStatus={wkStatus} wkType={wkType} tag={d} manuell={manuell} wkEdits={wkEdits} onAddManual={onAddManual} onDeleteManual={onDeleteManual} onEditZeit={onEditZeit} />
      {allDays && selDate && <WochenAktivitaet allDays={allDays} selDate={selDate} maxHr={d.activity.max_hr ?? null} />}
      {allDays && selDate && <KardioBelastungCard allDays={allDays} index={days} selDate={selDate} />}
      {d.activity.restorative_min != null && <ErholsameZeitCard min={d.activity.restorative_min} />}
      <TrainingStressCard ts={trainingStress} selDate={selDate} />
    </>
  );
}

function OuraMotorCard({ e, eeKcal }: { e: ActinfoView; eeKcal: number | null }) {
  const m = (v: number): string => (v >= 60 ? `${Math.floor(v / 60)} h ${v % 60} min` : `${v} min`);
  const rows: [string, string][] = [
    ['Sitzend · Ruhend', `${m(e.sedentaryMin)} · ${m(e.restingMin)}`],
    ['Leicht · Moderat · Intensiv', `${m(e.lowMin)} · ${m(e.medMin)} · ${m(e.highMin)}`],
    ['Nicht getragen', m(e.nonWearMin)],
    ['Inaktiv (24 h) · Alarme', `${m(e.inactive24h)} · ${e.alerts}`],
    ['MET-Minuten (leicht / moderat / intensiv)', `${e.metMin[1]} / ${e.metMin[2]} / ${e.metMin[3]}`],
    ['Aktiv-Kalorien (Oura) · Ziel', `${e.activeKcal} kcal · ${e.targetKcal} kcal`],
    ['Ziel · bis Ziel', `${e.targetM.toLocaleString('de-DE')} m · ${e.toTargetM > 0 ? `${e.toTargetM.toLocaleString('de-DE')} m offen` : 'erreicht'}`],
    ['Schrittziel · Grundumsatz', `${e.targetSteps.toLocaleString('de-DE')} · ${e.bmr} kcal`],
  ];
  return (
    <Card title="Ouras Aktivitätsmotor">
      <div className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 text-[12px]">
            <span className="text-faint">{k}</span><span className="tnum text-right">{v}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        Bit-exakter Port von Ouras Motor (Klassen, Minuten, Kalorien, Ziele; Emulator-verifiziert). Distanz-/Intensitäts-Baseline = 7-Tage-Mittel
        ({e.distanceAverage.toLocaleString('de-DE')} m · {e.vigorousTimeAverage} min).{eeKcal != null ? ` EE-Modell aktiv: ${Math.round(eeKcal)} kcal.` : ''}
        {e.complete ? '' : ' Tag läuft noch.'}
      </p>
    </Card>
  );
}

function ErholsameZeitCard({ min }: { min: number }) {
  const h = Math.floor(min / 60), m = min % 60;
  return (
    <Card title="Erholsame Zeit">
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold">{h > 0 ? `${h} h ${m} min` : `${m} min`}</span>
        <span className="text-[11px] text-faint">lokal</span>
      </div>
      <p className="mt-1 text-[11px] leading-snug text-faint">Wache Fünf-Minuten-Abschnitte, in denen die Herzfrequenz höchstens 6 bpm über deinem Nacht-Mittel der letzten 7 Tage liegt und die Hauttemperatur nicht mehr als 3 °C darunter. Ouras Regel aus der App-Engine, lokal nachgebaut — die Cloud liefert dafür keinen Vergleichswert.</p>
    </Card>
  );
}

function kardioLastTag(d: RingData | undefined, rhrAvg: number | null): number | null {
  const reihen = d?.activity.workout_hr; if (!reihen?.length || rhrAvg == null) return null;
  let sum = 0, gerechnet = false;
  for (const w of reihen) {
    const dauer = w.hr.length; if (!dauer) continue;
    const mitHf = w.hr.filter((h) => h != null).length;
    if (mitHf / dauer < 0.15) continue;
    gerechnet = true;
    for (const h of w.hr) if (h != null) sum += Math.pow(Math.max(0, h - rhrAvg), 3) * 60;
  }
  return gerechnet ? sum / 1e6 : 0;
}
function KardioBelastungCard({ allDays, index, selDate }: { allDays: Record<string, RingData>; index: DayHead[]; selDate: string }) {
  const rhrAvg = index.find((x) => x.date === selDate)?.resting_hr_avg ?? null;
  if (rhrAvg == null) return null;
  const tagKey = (ms: number) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const [y, m, dd] = selDate.split('-').map(Number); const sel = new Date(y, m - 1, dd).getTime();
  const wochentag = (new Date(sel).getDay() + 6) % 7;
  const wochenStart = sel - wochentag * 86400_000;
  const lastAm = (ms: number) => kardioLastTag(allDays[tagKey(ms)], rhrAvg) ?? 0;
  const woche = Array.from({ length: 7 }, (_, i) => ({ ms: wochenStart + i * 86400_000, last: wochenStart + i * 86400_000 <= sel ? lastAm(wochenStart + i * 86400_000) : null }));
  const wocheSumme = woche.reduce((a, t) => a + (t.last ?? 0), 0);

  const vorwochen: number[] = [];
  for (let w = 1; w <= 4; w++) {
    let s = 0, daten = 0;
    for (let i = 0; i < 7; i++) { const ms = wochenStart - w * 7 * 86400_000 + i * 86400_000; if (allDays[tagKey(ms)]) { daten++; s += lastAm(ms); } }
    if (daten >= 4) vorwochen.push(s);
  }
  const mittel = vorwochen.length ? vorwochen.reduce((a, b) => a + b, 0) / vorwochen.length : null;
  const prozent = mittel && mittel > 0 ? Math.round((100 * wocheSumme) / mittel) : null;
  const maxBar = Math.max(1, ...woche.map((t) => t.last ?? 0), ...(mittel ? [mittel / 7] : []));
  const heute = woche.find((t) => t.ms === sel)?.last ?? 0;
  const einordnung = prozent == null ? 'Noch keine Vergleichswochen' : prozent < 60 ? 'Deutlich unter deinem Mittel — Erholung' : prozent < 90 ? 'Unter deinem Mittel' : prozent <= 120 ? 'Im Bereich deines Mittels' : prozent <= 160 ? 'Über deinem Mittel — Aufbau' : 'Weit über deinem Mittel — auf Erholung achten';
  const f1 = (x: number) => x < 10 ? x.toFixed(1) : Math.round(x).toString();
  return (
    <Card title="Kardio-Belastung">
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold">{f1(heute)}</span>
        <span className="text-[12px] text-faint">heute · lokal</span>
      </div>
      <div className="text-[12px] text-mut">Diese Woche {f1(wocheSumme)}{prozent != null ? ` · ${prozent} % deines 4-Wochen-Mittels` : ''}</div>
      <div className="mt-2 flex items-end gap-1.5" style={{ height: 56 }}>
        {woche.map((t, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end" style={{ height: 56 }}>
            <div className="w-full rounded-t" style={{ height: `${t.last == null ? 0 : Math.max(2, (52 * t.last) / maxBar)}px`, background: t.ms === sel ? '#e6b93c' : '#5f8fd6', opacity: t.last == null ? 0.2 : 1 }} />
          </div>
        ))}
      </div>
      <div className="mt-0.5 flex gap-1.5 text-[9.5px] text-faint">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((t) => <span key={t} className="flex-1 text-center">{t}</span>)}</div>
      {mittel != null && <p className="mt-1 text-[12px] text-mut">{einordnung} (Mittel {f1(mittel)} je Woche)</p>}
      <p className="mt-1 text-[11px] leading-snug text-faint">Ouras Formel je Workout: Summe von (Herzfrequenz − Langzeit-Ruhepuls {rhrAvg} bpm)³ über die Minuten mit HF. Ouras Skalierung und die Schwellen „Low … Reaching" berechnet der Server — hier relativ zum eigenen 4-Wochen-Mittel.</p>
    </Card>
  );
}

/** Ouras Zeitbudget-Kacheln (Ruhe · Sitzen · Niedrig · Mittel · Hoch · Nicht getragen) aus den 5-min-Klassen des Aktivitätstags. */
function ZeitbudgetCard({ s }: { s: string }) {
  const zeilen = [
    ['5', 'Hohe Aktivität', '#e6b93c'], ['4', 'Mittlere Aktivität', '#22c58b'], ['3', 'Niedrige Aktivität', '#5f8fd6'],
    ['2', 'Sitzend / inaktiv', '#8b93a7'], ['1', 'Ruhe & Schlaf', '#4b5670'], ['0', 'Nicht getragen', '#3a4256'],
  ] as const;
  const zaehl: Record<string, number> = {};
  for (const c of s) zaehl[c] = (zaehl[c] ?? 0) + 1;
  const gesamt = s.length || 1;
  const hm = (min: number) => min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`;
  return (
    <Card title="Zeitbudget des Tages">
      {zeilen.map(([k, label, farbe]) => {
        const n = zaehl[k] ?? 0; const min = n * 5;
        return (
          <div key={k} className="mb-1.5">
            <div className="flex items-baseline justify-between text-[12.5px]"><span className="text-mut">{label}</span><span className="tnum">{hm(min)}</span></div>
            <div className="mt-0.5 h-1.5 w-full rounded-full bg-[#1a2030]"><div className="h-1.5 rounded-full" style={{ width: `${(100 * n) / gesamt}%`, background: farbe }} /></div>
          </div>
        );
      })}
      <p className="mt-1 text-[11px] leading-snug text-faint">Aufteilung des Aktivitätstags (04–04 Uhr) in Fünf-Minuten-Klassen — lokal gerechnet, Klassengrenzen näherungsweise.</p>
    </Card>
  );
}

function TaeglicheBewegung({ s }: { s: string }) {
  const W = 340, H = 92, padL = 4, padR = 4, base = 78;
  const bw = (W - padL - padR) / 288;
  const hoehe: Record<string, number> = { '0': 0, '1': 3, '2': 7, '3': 24, '4': 46, '5': 68 };
  const farbe: Record<string, string> = { '0': 'transparent', '1': '#3a4256', '2': '#4b5670', '3': '#5f8fd6', '4': '#22c58b', '5': '#e6b93c' };
  const stufen = [['Hoch', 68], ['Mittel', 46], ['Niedrig', 24]] as const;
  return (
    <Card title="Tägliche Bewegung">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} aria-label="Bewegungsklassen je 5 Minuten">
        {stufen.map(([label, h]) => (
          <g key={label}>
            <line x1={padL} x2={W - padR} y1={base - h} y2={base - h} stroke="var(--color-line)" strokeWidth={1} />
            <text x={W - padR} y={base - h - 2} textAnchor="end" fontSize={8} fill="#8b93a7">{label}</text>
          </g>
        ))}
        {Array.from(s).map((c, i) => hoehe[c] ? (
          <rect key={i} x={padL + i * bw} y={base - hoehe[c]} width={Math.max(0.6, bw - 0.3)} height={hoehe[c]} fill={farbe[c]} />
        ) : null)}
        {[0, 4, 8, 12, 16, 20, 24].map((h) => (
          <text key={h} x={padL + (h / 24) * (W - padL - padR)} y={H - 2} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} fontSize={8} fill="#8b93a7" className="tnum">
            {String((4 + h) % 24).padStart(2, '0')} Uhr
          </text>
        ))}
      </svg>
      <p className="mt-1 text-[11px] leading-snug text-faint">Fünf-Minuten-Klassen aus der Bewegungsintensität (04–04 Uhr). Ruhe/Sitzen als Grundlinie, darüber Niedrig/Mittel/Hoch — Näherung an Ouras Einteilung (~91 % Übereinstimmung).</p>
    </Card>
  );
}

/** Ouras Wochen-Karten: „Erfasste Aktivitätszeit" (metabolisch vs. kardiovaskulär+metabolisch) + „Wöchentliche Zeit pro Bereich". */
function WochenAktivitaet({ allDays, selDate, maxHr }: { allDays: Record<string, RingData>; selDate: string; maxHr: number | null }) {
  const [y, m, dd] = selDate.split('-').map(Number);
  const sel = new Date(y, m - 1, dd);
  const mo = new Date(sel); mo.setDate(sel.getDate() - ((sel.getDay() + 6) % 7));   // Montag
  const tage = Array.from({ length: 7 }, (_, i) => { const x = new Date(mo); x.setDate(mo.getDate() + i); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; });
  const names = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const zonen = [0, 0, 0, 0, 0, 0];
  const proTag = tage.map((k) => {
    const a = allDays[k]?.activity; const z = a?.hr_zone_min ?? [0, 0, 0, 0, 0, 0]; const ohne = a?.workout_min_no_hr ?? 0;
    z.forEach((v, i) => { zonen[i] += v; });
    // Oura (f0.java): Zone < 2 = nur metabolisch; Zonen 2–5 = kardiovaskulär + metabolisch; ohne HF = metabolisch
    return { meta: z[0] + z[1] + ohne, kardio: z[2] + z[3] + z[4] + z[5] };
  });
  const total = proTag.reduce((a, t) => a + t.meta + t.kardio, 0);
  const metaSum = proTag.reduce((a, t) => a + t.meta, 0), kardioSum = total - metaSum;
  const W = 340, H = 120, padL = 8, padR = 8, base = 100, slot = (W - padL - padR) / 7, bw = Math.min(28, slot * 0.5);
  const mx = Math.max(30, maxOf(proTag.map((t) => t.meta + t.kardio)));
  const raster = mx <= 60 ? [30, 60] : mx <= 120 ? [30, 60, 90, 120] : [60, 120, 180].filter((v) => v <= mx * 1.15);
  const yOf = (v: number) => base - (v / (raster[raster.length - 1] || 60)) * 80;
  const zonenFarben = ['#4b5670', '#5f8fd6', '#3aa5d8', '#22c58b', '#e6b93c', '#e05c5c'];
  return (
    <>
      <Card title="Erfasste Aktivitätszeit · diese Woche">
        <div className="mb-1 flex items-baseline gap-3">
          <span className="tnum text-[26px] font-bold">{total} <span className="text-[13px] font-normal text-mut">min</span></span>
          <span className="text-[12px] text-mut"><span style={{ color: '#5f8fd6' }}>●</span> {metaSum} min <span className="ml-2" style={{ color: '#e6b93c' }}>●</span> {kardioSum} min</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H}>
          {raster.map((v) => <g key={v}><line x1={padL} x2={W - padR} y1={yOf(v)} y2={yOf(v)} stroke="var(--color-line)" strokeWidth={1} /><text x={W - padR} y={yOf(v) - 2} textAnchor="end" fontSize={8} fill="#8b93a7" className="tnum">{v}</text></g>)}
          {proTag.map((t, i) => {
            const x = padL + i * slot + (slot - bw) / 2; const hM = base - yOf(t.meta), hK = base - yOf(t.kardio);
            return (<g key={i}>
              {t.meta > 0 && <rect x={x} y={base - hM} width={bw} height={hM} fill="#5f8fd6" rx={2} />}
              {t.kardio > 0 && <rect x={x} y={base - hM - hK} width={bw} height={hK} fill="#e6b93c" rx={2} />}
              {t.meta + t.kardio === 0 && <rect x={x + bw / 2 - 3} y={base - 6} width={6} height={6} fill="var(--color-line)" rx={3} />}
              <text x={x + bw / 2} y={H - 4} textAnchor="middle" fontSize={9} fill={tage[i] === selDate ? '#e8ecf6' : '#8b93a7'}>{names[i]}</text>
            </g>);
          })}
        </svg>
        <p className="mt-1 text-[11px] leading-snug text-faint"><span style={{ color: '#5f8fd6' }}>●</span> Metabolische Vorteile (HF-Zonen 0–1 oder ohne HF) · <span style={{ color: '#e6b93c' }}>●</span> Kardiovaskuläre und metabolische Vorteile (Zonen 2–5) — Workout-Minuten dieser Woche.</p>
      </Card>
      <Card title="Wöchentliche Zeit pro Bereich">
        <div className="flex flex-col gap-1.5">
          {zonen.map((v, i) => (
            <div key={i} className="flex items-center gap-3 text-[13px]">
              <span className="inline-block h-3 w-1 rounded" style={{ background: zonenFarben[i] }} />
              <span className="w-[84px] text-mut">Bereich {i}</span>
              <span className="tnum font-semibold">{v} min</span>
            </div>
          ))}
        </div>
        {maxHr && <p className="mt-2 text-[11px] leading-snug text-faint">Zonen nach Ouras Regel: Bereich 1 ab 50 %, 2 ab 60 %, 3 ab 70 %, 4 ab 80 %, 5 ab 90 % deiner maximalen Herzfrequenz ({maxHr} bpm = 208 − 0,7 · Alter).</p>}
      </Card>
    </>
  );
}

/**
 * Trainingsbelastung des Tages (training_stress_score) — gleitendes 12-Stunden-
 * Fenster über die MET-Reihe. Zeigt den Tageshöchstwert und wie lange die
 * Belastung als „hoch" galt.
 */
function TrainingStressCard({ ts, selDate }: {
  ts: store.ComputedTrainingStress | null; selDate: string | null;
}) {
  const tag = selDate && ts?.days ? ts.days[selDate] : undefined;
  return (
    <Card title="Trainingsbelastung">
      {tag ? (
        <>
          <MetricGrid items={[
            { label: 'Höchstwert', value: tag.peak.toFixed(1) },
            { label: 'Zuletzt', value: tag.lastValue.toFixed(1) },
            { label: 'Hohe Belastung', value: tag.highMinutes > 0 ? `${tag.highMinutes} min` : '—' },
          ]} />
          <p className="mt-2 text-[11px] leading-snug text-faint">
            Gleitendes 12-Stunden-Fenster über deine Bewegungsintensität, gewichtet nach
            Ruhepuls. Werte über 4 gelten als hohe Belastung.
          </p>
        </>
      ) : (
        <p className="text-[12px] text-mut">
          {ts?.note ?? 'Für diesen Tag liegen noch keine 12 Stunden durchgehende Bewegungsdaten vor.'}
        </p>
      )}
    </Card>
  );
}

export interface KalenderProps { index: DayHead[]; selDate: string | null; onPick: (date: string) => void }
function MonatsKalender({ index, selDate, onPick, onClose }: KalenderProps & { onClose: () => void }) {
  const start = selDate ?? index[index.length - 1]?.date ?? new Date().toISOString().slice(0, 10);
  const [ym, setYm] = useState(() => start.slice(0, 7));
  const [y, m] = ym.split('-').map(Number);
  const tage = new Date(y, m, 0).getDate();
  const erster = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const daten = new Set(index.map((x) => x.date));
  const key = (t: number) => `${y}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
  const monat = new Date(y, m - 1, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const schieb = (dm: number) => { const x = new Date(y, m - 1 + dm, 1); setYm(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); };
  return (
    <div className="mb-3 rounded-xl border border-line bg-card p-3">
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => schieb(-1)} aria-label="Vormonat" className="rounded-full p-1 text-mut"><ChevronLeft size={16} /></button>
        <span className="text-[13px] font-semibold capitalize">{monat}</span>
        <button onClick={() => schieb(1)} aria-label="Folgemonat" className="rounded-full p-1 text-mut"><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-faint">{['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((t) => <span key={t}>{t}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {Array.from({ length: erster }).map((_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: tage }, (_, i) => i + 1).map((t) => {
          const k = key(t); const hat = daten.has(k); const aktiv = k === selDate;
          return (
            <button key={k} disabled={!hat} onClick={() => { onPick(k); onClose(); }}
              className={`tnum rounded-lg py-1.5 text-[12.5px] ${aktiv ? 'bg-sleep/30 font-semibold text-tx' : hat ? 'text-tx' : 'text-faint/40'} disabled:cursor-default`}>{t}</button>
          );
        })}
      </div>
    </div>
  );
}

function DayNav({ dateStr, selIdx, total, onPrev, onNext, onBack, kalender }: {
  dateStr: string; selIdx: number; total: number; onPrev: () => void; onNext: () => void; onBack: () => void;
  kalender?: KalenderProps;
}) {
  const [kal, setKal] = useState(false);
  return (
    <>
      <button onClick={onBack} className="mb-2 flex items-center gap-1 text-[13px] text-mut"><ChevronLeft size={16} /> Zurück</button>
      <div className="mb-3 flex items-center justify-center gap-2">
        <button onClick={onPrev} disabled={selIdx <= 0} aria-label="Vorheriger Tag"
          className="shrink-0 rounded-full border border-line bg-card p-1.5 text-mut enabled:active:text-tx disabled:opacity-25"><ChevronLeft size={18} /></button>
        <button onClick={() => kalender && setKal((v) => !v)} className="min-w-0 text-center" aria-label="Kalender öffnen">
          <div className="truncate text-[14px] font-semibold capitalize leading-tight text-tx">{dateStr}</div>
          <div className="text-[11px] text-faint">{total ? `Tag ${selIdx + 1}/${total}` : ''}{kalender ? ' · Kalender' : ''}</div>
        </button>
        <button onClick={onNext} disabled={selIdx < 0 || selIdx >= total - 1} aria-label="Nächster Tag"
          className="shrink-0 rounded-full border border-line bg-card p-1.5 text-mut enabled:active:text-tx disabled:opacity-25"><ChevronRight size={18} /></button>
      </div>
      {kal && kalender && <MonatsKalender {...kalender} onClose={() => setKal(false)} />}
    </>
  );
}

function TimelineCard({ d, workouts, tags, manuell }: { d: RingData; workouts: store.StoredWorkout[]; tags: store.TagEintrag[]; manuell?: store.ManualActivity[] }) {
  const p2 = (x: number) => String(x).padStart(2, '0');
  const hhmmMin = (min: number) => `${p2(Math.floor((((min % 1440) + 1440) % 1440) / 60))}:${p2(((min % 60) + 60) % 60)}`;
  const hhmmMs = (ms: number) => { const x = new Date(ms); return `${p2(x.getHours())}:${p2(x.getMinutes())}`; };
  const minOf = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const schluessel = (min: number) => (min >= 18 * 60 ? min - 1440 : min);
  const items: { key: number; zeit: string; text: string; farbe: string }[] = [];
  if (d.sleep.bedtime && d.sleep.wake_time) {
    const lat = d.sleep.latency_min != null ? ` · Einschlafdauer ${Math.round(d.sleep.latency_min)} min` : '';
    items.push({ key: schluessel(minOf(d.sleep.bedtime)), zeit: d.sleep.bedtime, text: `Ins Bett${lat}`, farbe: '#5f8fd6' });
    const tst = d.sleep.total_sleep_h != null ? ` · ${Math.floor(d.sleep.total_sleep_h)} h ${p2(Math.round((d.sleep.total_sleep_h % 1) * 60))} min Schlaf` : '';
    items.push({ key: minOf(d.sleep.wake_time), zeit: d.sleep.wake_time, text: `Aufgewacht${tst}`, farbe: '#5f8fd6' });
  }
  for (const n of d.sleep.naps ?? []) {
    const spaet = minOf(n.start) >= 17 * 60 ? ' · spätes Nickerchen' : '';
    items.push({ key: minOf(n.start), zeit: `${n.start}–${n.end}`, text: `Nickerchen · ${n.min} min im Bett${spaet}`, farbe: '#8b97ff' });
  }
  for (const w of workouts.filter((x) => x.day === d.date)) {
    items.push({ key: w.startMin, zeit: `${hhmmMin(w.startMin)}–${hhmmMin(w.endMin)}`, text: `${w.activityName} · ${w.durationMin} min`, farbe: '#22c58b' });
  }
  for (const m of manuell ?? []) items.push({ key: m.startMin, zeit: `${hhmmMin(m.startMin)}–${hhmmMin(m.endMin)}`, text: `${m.name} (manuell) · ${m.endMin - m.startMin} min`, farbe: '#22c58b' });
  for (const t of tags) {
    const x = new Date(t.t); const key = x.getHours() * 60 + x.getMinutes();
    if (t.code === 'notiz') {
      const sm = t.stimmung ? ` · Stimmung ${STIMMUNGEN[t.stimmung - 1]}` : '';
      items.push({ key, zeit: hhmmMs(t.t), text: `Notiz${sm}${t.kommentar ? ` · ${t.kommentar}` : ''}`, farbe: '#c9a6ff' });
      continue;
    }
    const label = t.code.startsWith('custom:') ? (t.custom ?? t.code.slice(7)) : (TAG_KATALOG.find((k) => k.code === t.code)?.label ?? t.code);
    const dauer = t.dauerMin ? ` · ${t.dauerMin >= 60 ? `${t.dauerMin / 60} h` : `${t.dauerMin} min`}` : '';
    items.push({ key, zeit: hhmmMs(t.t), text: `Tag · ${label}${dauer}${t.kommentar ? ` — ${t.kommentar}` : ''}`, farbe: '#e6b93c' });
  }
  const alerts = d.activity.ecore_inputs?.inactivity_alerts ?? 0;
  if (alerts > 0) items.push({ key: 1439, zeit: '', text: `${alerts} Inaktivitätswarnung${alerts > 1 ? 'en' : ''} vom Ring`, farbe: '#e97b70' });
  if (!items.length) return null;
  items.sort((a, b) => a.key - b.key);
  return (
    <Card title="Dein Tag">
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2 py-1">
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: it.farbe }} />
          <span className="tnum w-[92px] shrink-0 text-[12px] text-faint">{it.zeit}</span>
          <span className="text-[12.5px] text-tx">{it.text}</span>
        </div>
      ))}
    </Card>
  );
}

interface EffectiveStress {
  stressedMin: number;
  restoredMin: number;
  source: 'local' | 'cloud';
  daySummary: string | null;

  hasData: boolean;
}
function effectiveStress(
  local: store.StoredStressDay | undefined,
  cloud: store.StoredCloudStress | undefined,
): EffectiveStress {

  if (cloud && (cloud.stressMin > 0 || cloud.restoredMin > 0 || cloud.daySummary != null)) {
    return { stressedMin: cloud.stressMin, restoredMin: cloud.restoredMin, source: 'cloud', daySummary: cloud.daySummary, hasData: true };
  }
  if (local && local.binsValid >= 4 && (local.stressedMin > 0 || local.restoredMin > 0)) {
    return { stressedMin: local.stressedMin, restoredMin: local.restoredMin, source: 'local', daySummary: null, hasData: true };
  }

  return {
    stressedMin: local?.stressedMin ?? 0,
    restoredMin: local?.restoredMin ?? 0,
    source: 'local',
    daySummary: null,
    hasData: !!local && local.binsValid >= 4,
  };
}

export function StressDetail({ stress, cloudStress, selDate, dateStr, selIdx, total, onPrev, onNext, onBack }: {
  stress: store.ComputedStress | null; cloudStress: Record<string, store.StoredCloudStress>;
  selDate: string | null;
  dateStr: string; selIdx: number; total: number; onPrev: () => void; onNext: () => void; onBack: () => void;
}) {
  const keys = stress ? Object.keys(stress.days).sort() : [];

  const key = selDate
    ? ((stress?.days[selDate] || cloudStress[selDate]) ? selDate : null)
    : (keys[keys.length - 1] ?? null);
  const day = key && stress ? stress.days[key] : null;
  const eff = effectiveStress(day ?? undefined, key ? cloudStress[key] : undefined);
  const isCloud = eff.source === 'cloud';
  const fmtDur = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${m}min` : `${m}min`; };

  const allKeys = [...new Set([...keys, ...Object.keys(cloudStress)])].sort();
  const anchorIdx = key ? allKeys.indexOf(key) : allKeys.length - 1;
  const endIdx = anchorIdx >= 0 ? anchorIdx + 1 : allKeys.length;
  const weekDays = allKeys.slice(Math.max(0, endIdx - 7), endIdx).map((k) => {
    const e = effectiveStress(stress?.days[k], cloudStress[k]);
    return { date: k, stressedMin: e.stressedMin, relaxedMin: e.restoredMin };
  });
  const stressed = eff.stressedMin, restored = eff.restoredMin;
  const enough = eff.hasData;

  const noSegments = !isCloud && enough && stressed === 0 && restored === 0;
  const headline = !enough ? 'Zu wenig Daten'
    : isCloud
      ? (eff.daySummary === 'stressful' ? 'Stressiger Tag'
        : eff.daySummary === 'restored' ? 'Erholsamer Tag'
          : (stressed === 0 && restored >= 60) ? 'Erholsamer Tag'
            : eff.daySummary === 'normal' ? 'Normaler Tag'
              : stressed > restored * 1.4 && stressed > 45 ? 'Stressiger Tag'
                : restored >= stressed ? 'Ausgeglichener Tag' : 'Normaler Tag')
      : noSegments ? 'Kurve ohne Minuten'
        : stressed > restored * 1.4 && stressed > 45 ? 'Stressiger Tag'
          : restored >= stressed ? 'Ausgeglichener Tag' : 'Normaler Tag';
  const headText = headline === 'Stressiger Tag'
    ? 'An diesem Tag hattest du einige Stressspitzen, doch du hast ihn überstanden. Kannst du rückblickend erkennen, was für die erhöhte Belastung gesorgt hat? Konntest du den Stress durch zusätzliche Regenerationszeit ausgleichen?'
    : headline === 'Kurve ohne Minuten'
      ? 'Der Ring hat tagsüber nur wenige echte HRV-Werte in Ruhe geliefert (der Rest ist geschätzt) — zu wenig, um wie die Oura-Cloud einzelne Stress- und Ruhephasen in Minuten zu bilden. Die Verlaufskurve oben zeigt die Tendenz; die Minutenwerte bleiben daher bei 0.'
      : headline === 'Erholsamer Tag'
        ? 'Ein ruhiger Tag ohne nennenswerte Stressphasen — dein Körper hatte viel Zeit zur Erholung. Solche Tage stärken deine langfristige Regeneration.'
        : headline === 'Ausgeglichener Tag'
          ? 'Ein ausgewogener Tag: Belastung und Erholung hielten sich gut die Waage. Solche Tage stützen deine langfristige Regeneration.'
          : 'Ein normaler Tag mit einem üblichen Wechsel aus Anspannung und Erholung.';

  const hasCurve = !!day && day.curve.length >= 6;
  return (
    <div>
      <DayNav dateStr={dateStr} selIdx={selIdx} total={total} onPrev={onPrev} onNext={onNext} onBack={onBack} />
      <h2 className="mb-4 text-center text-[15px] font-bold uppercase tracking-wider" style={{ color: 'var(--color-coral)' }}>Stress tagsüber</h2>
      {enough ? (
        <>
          {isCloud ? (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#132a24] px-2 py-0.5 text-[10.5px] text-[#4ac6a0]">
              ☁ aus der Oura-Cloud
            </div>
          ) : (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#241c12] px-2 py-0.5 text-[10.5px] text-warn">
              ● Regel-Modell (kein NN) · lokal gerechnet
            </div>
          )}
          {}
          {hasCurve
            ? <div className="mb-5"><StressZoneCurve data={day!.curve} /></div>
            : <p className="mb-5 rounded-2xl border border-line bg-card2 px-4 py-3 text-[12px] leading-snug text-faint">
                Noch kein detaillierter Tagesverlauf — der Ring wurde an diesem Tag kaum getragen.
              </p>}
          <div className="mb-6 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#161a22] px-4 py-4">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-mut">Stress</div>
              <div className="mt-1 text-[19px] text-tx">{fmtDur(stressed)}</div>
            </div>
            <div className="rounded-2xl bg-[#161a22] px-4 py-4">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-mut">Ruhe</div>
              <div className="mt-1 text-[19px] text-tx">{fmtDur(restored)}</div>
            </div>
          </div>
          <div className="mb-7 rounded-2xl px-5 py-5" style={{ background: 'linear-gradient(135deg,#3a2236,#191420)' }}>
            <SerifTitle className="mb-2">{headline}</SerifTitle>
            <p className="text-[15px] leading-relaxed" style={{ color: '#d9cdd6' }}>{headText}</p>
          </div>
          <SerifTitle className="mb-0.5">Letzte Tage</SerifTitle>
          <p className="mb-3 text-[13.5px] text-mut">Stress und Regenerationszeit</p>
          <StressWeekBars days={weekDays} />
          <p className="mt-3 text-[11px] leading-snug text-mut">
            {isCloud
              ? 'Stress- und Ruhezeiten aus der Oura-Cloud (daily_stress) — die fertigen Tagessummen aus Ouras App. Lokal liefert der Ring tagsüber zu wenig Ruhe-HRV für eine eigene Segmentierung; wo lokale Werte belastbar sind, haben sie Vorrang.'
              : 'Tages-Stress lokal aus der Ruhe-HRV (0x5d) über Ouras parameterlose Regelmodelle (stress_daytime_sensing + astd) — kein neuronales Netz. Baselines in v1 aus Tag/Nacht genähert.'}
          </p>
        </>
      ) : (
        <div className="px-2 text-[13.5px] leading-snug text-mut">
          {day
            ? <p>Noch zu wenig Tages-HRV in Ruhe für eine eigene Stresskurve ({day.binsValid} von {day.binsTotal} 15-min-Bins).</p>
            : selDate
              ? <p>Für diesen Tag liegen keine Tages-HRV-Messungen in Ruhe vor.</p>
              : <p>{stress?.note ?? 'Noch kein Tages-Stress berechnet.'}</p>}
          {selDate && (
            <p className="mt-2 text-[12px] text-faint">
              Tages-Stress stammt aus der Oura-Cloud (daily_stress) — der Ring funkt die Tages-HRV lokal nicht dicht
              genug für eine eigene Berechnung. Für diesen Tag ist kein Cloud-Wert gespeichert. Solange dein Oura-Abo
              aktiv ist, hol die volle Historie im Profil („Stress aus Oura-Cloud übernehmen"); nach dem Abo-Ende
              kommen für neue Tage keine Stress-Daten mehr — bereits geholte Tage bleiben dauerhaft erhalten.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function HeartRateDetail({ d, stress, cloudStress, selDate, dateStr, selIdx, total, onPrev, onNext, onBack }: {
  d: RingData; stress: store.ComputedStress | null; cloudStress: Record<string, store.StoredCloudStress>; selDate: string | null;
  dateStr: string; selIdx: number; total: number; onPrev: () => void; onNext: () => void; onBack: () => void;
}) {
  const series = d.series?.hr ?? [];
  const sd = selDate && stress?.days[selDate] ? stress.days[selDate] : null;
  // Stress/Regeneration wie auf der Stress-Seite: lokal, sonst Cloud-Fallback —
  // sonst zeigte diese Seite 0 min, während die Stress-Seite den Cloud-Wert hat.
  const effHr = effectiveStress(sd ?? undefined, selDate ? cloudStress[selDate] : undefined);
  const fmtDur = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${m}min` : `${m}min`; };
  const parseHHMM = (s?: string | null) => { if (!s) return null; const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const wakeMin = parseHHMM(d.sleep.wake_time);
  const bedStartMin = parseHHMM(d.sleep.bedtime);
  const hyp = d.sleep.hypnogram ?? '';
  const epMin = (d.sleep.epoch_sec ?? 30) / 60;   // Epochenlänge in Minuten (30 s → 0,5)
  const rangeOf = (pts: number[]): string => {
    if (!pts.length) return '—';
    let lo = Infinity, hi = -Infinity;
    for (const v of pts) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return `${Math.round(lo)}–${Math.round(hi)} S/min`;
  };
  // HF-Bereich im Schlaf = Puls NUR während ASLEEP-Epochen, nicht im ganzen
  // Bettfenster. Wache Minuten im Bett (Bewegungs-/Arousal-Spitzen, teils >100

  // Maske aus dem gespeicherten Hypnogramm ('4' = wach, '1'/'2'/'3' = Schlaf),
  // Zeitbasis = Bettbeginn; ohne Hypnogramm Rückfall aufs ganze Bettfenster.
  const sleepHr = ((): number[] => {
    if (bedStartMin == null) return [];
    const winMin = hyp.length > 0 ? hyp.length * epMin
      : (d.sleep.total_h != null ? d.sleep.total_h * 60 : null);
    if (winMin == null) return [];
    const out: number[] = [];
    for (const p of series) {
      let rel = p.m - bedStartMin; if (rel < 0) rel += 1440;   // Mitternacht-Umbruch
      if (rel >= winMin) continue;                              // außerhalb des Bettfensters
      if (hyp.length > 0) {
        const ep = Math.min(hyp.length - 1, Math.floor(rel / epMin));
        if (hyp[ep] === '4') continue;                          // wache Epoche → raus
      }
      out.push(p.v);
    }
    return out;
  })();
  const dayPts = wakeMin != null ? series.filter((p) => p.m > wakeMin) : series;
  let lowAvg: number | null = null;   // niedrigster 30-min-Tages-Durchschnitt
  for (let i = 0; i < dayPts.length; i++) {
    let s = 0, n = 0;
    for (let j = i; j < dayPts.length && dayPts[j].m - dayPts[i].m < 30; j++) { s += dayPts[j].v; n++; }
    if (n >= 6) { const a = s / n; if (lowAvg == null || a < lowAvg) lowAvg = a; }
  }
  const cards: { label: string; value: string; color: string }[] = [
    { label: 'Regenerationszeit', value: effHr.hasData ? fmtDur(effHr.restoredMin) : '—', color: 'var(--color-sleep)' },
    { label: 'Stress', value: effHr.hasData ? fmtDur(effHr.stressedMin) : '—', color: '#ff5fa2' },
    { label: 'HF-Bereich im Schlaf', value: rangeOf(sleepHr), color: '#4aa8ff' },
    { label: 'Aktivitätsbereich', value: d.hr.p90 != null && d.hr.max != null ? `${Math.round(d.hr.p90)}–${Math.round(d.hr.max)} S/min` : '—', color: '#e6b93c' },
    { label: 'Niedrigster Ø tagsüber', value: lowAvg != null ? `${Math.round(lowAvg)} S/min` : '—', color: 'var(--color-sleep)' },
  ];
  return (
    <div>
      <DayNav dateStr={dateStr} selIdx={selIdx} total={total} onPrev={onPrev} onNext={onNext} onBack={onBack} />
      <h2 className="mb-3 text-center text-[15px] font-bold uppercase tracking-wider" style={{ color: 'var(--color-coral)' }}>Herzfrequenz und Stress</h2>
      <div className="mb-5"><ZonedHrChart data={series} resting={d.hr.resting} /></div>
      <div className="flex flex-col gap-2.5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl bg-[#161a22] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <i className="inline-block h-4 w-1.5 rounded-full" style={{ background: c.color }} />
              <span className="text-[12px] font-semibold uppercase tracking-wider text-mut">{c.label}</span>
            </div>
            <div className="mt-1 pl-4 text-[19px] text-tx">{c.value}</div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-snug text-mut">
        Herzfrequenz aus den IBI-/PPG-Rohdaten (0x60 in Ruhe, 0x80 bei Bewegung); Regenerations- und
        Stresszeit aus dem lokalen Tages-Stress-Modell. Zonen: blau Ruhe · gelb aktiv.
      </p>
    </div>
  );
}

/** Aktivität am laufenden Tag: der In-Progress-Score liegt vormittags fast immer „unter" — Text erst ab 18 Uhr. */
function rangeTextErlaubt(kind: ScoreKind, selDate: string | null): boolean {
  if (kind !== 'activity' || !selDate) return true;
  const h = new Date();
  const heute = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
  return selDate !== heute || h.getHours() >= 18;
}
const RANGE_COLOR: Record<ScoreKind, string> = { readiness: 'var(--color-readiness)', sleep: 'var(--color-sleep)', activity: 'var(--color-activity)' };
const RANGE_LABEL: Record<ScoreKind, string> = { readiness: 'Tagesform', sleep: 'Schlaf', activity: 'Aktivität' };

function TypicalRangeBlock({ kind, r, selDate }: { kind: ScoreKind; r: TypicalRange; selDate: string | null }) {
  const txt = rangeTextErlaubt(kind, selDate) ? typicalRangeText(kind, r) : null;
  return (
    <div className="mb-4 rounded-2xl border border-line bg-card px-4 pb-2 pt-3">
      <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-mut">
        <span>Üblicher Bereich</span><span className="tnum">{r.lo}–{r.hi} · {r.n} Tage</span>
      </div>
      <TypicalRangeBar r={r} color={RANGE_COLOR[kind]} />
      {txt && (
        <p className="mt-1 text-[13px] leading-snug text-mut">
          <span className="font-semibold text-tx">{txt.title}</span> — {txt.body}
        </p>
      )}
    </div>
  );
}

function TypicalRangeCard({ ranges, selDate, onOpen }: {
  ranges: Record<ScoreKind, TypicalRange | null>; selDate: string | null; onOpen: (k: ScoreKind) => void;
}) {
  const kinds: ScoreKind[] = ['readiness', 'sleep', 'activity'];
  return (
    <Card title="Üblicher Bereich">
      <div className="flex flex-col gap-2">
        {kinds.map((k) => {
          const r = ranges[k]; if (!r) return null;
          const txt = r.position && r.position !== 'inside' && rangeTextErlaubt(k, selDate) ? typicalRangeText(k, r) : null;
          return (
            <button key={k} onClick={() => onOpen(k)} className="w-full text-left">
              <div className="flex items-center gap-3">
                <span className="w-[76px] shrink-0 text-[13px] text-mut">{RANGE_LABEL[k]}</span>
                <span className="tnum w-[30px] shrink-0 text-[15px] font-bold" style={{ color: RANGE_COLOR[k] }}>{r.value ?? '—'}</span>
                <div className="min-w-0 flex-1"><TypicalRangeBar r={r} color={RANGE_COLOR[k]} compact /></div>
                <span className="tnum w-[52px] shrink-0 text-right text-[12px] text-faint">{r.lo}–{r.hi}</span>
              </div>
              {txt && <p className="mt-0.5 pl-[76px] text-[12.5px] leading-snug text-mut"><span className="font-semibold text-tx">{txt.title}</span> — {txt.body}</p>}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

const TAG_KATALOG: { code: string; label: string }[] = [
  { code: 'tag_generic_caffeine', label: 'Koffein' }, { code: 'tag_generic_tired', label: 'Müde' },
  { code: 'tag_generic_sugar', label: 'Zucker' }, { code: 'tag_generic_allergies', label: 'Allergien' },
  { code: 'tag_generic_anxiety', label: 'Angst' }, { code: 'tag_sleep_stress', label: 'Stress' },
  { code: 'tag_generic_alcohol', label: 'Alkohol' }, { code: 'tag_generic_late_meal', label: 'Spätes Essen' },
  { code: 'tag_generic_sick', label: 'Krank' }, { code: 'tag_generic_travel', label: 'Reise' },
  { code: 'tag_generic_workout_late', label: 'Spätes Training' }, { code: 'tag_generic_screen_time', label: 'Bildschirm spät' },
  { code: 'tag_generic_nap', label: 'Nickerchen' }, { code: 'tag_generic_meditation', label: 'Meditation' },
];
const STIMMUNG_ICONS = [Angry, Frown, Meh, Smile, Laugh];
const STIMMUNGEN = ['sehr schlecht', 'schlecht', 'okay', 'gut', 'sehr gut'];
const dayKeyLokal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DAUER_CHIPS = [15, 30, 60, 120];
function TagsCard({ day, tags, onToggle, onUpdate, auffaellig }: { day: string; tags: store.TagEintrag[]; onToggle: (day: string, code: string, custom?: string) => void; onUpdate?: (day: string, code: string, patch: Partial<Pick<store.TagEintrag, 'dauerMin' | 'kommentar' | 'stimmung'>>) => void; auffaellig: boolean }) {
  const [offen, setOffen] = useState(false);
  const [frei, setFrei] = useState('');
  const [editCode, setEditCode] = useState<string | null>(null);
  const notiz = tags.find((t) => t.code === 'notiz') ?? null;
  const [notizText, setNotizText] = useState(notiz?.kommentar ?? '');
  useEffect(() => { setNotizText(notiz?.kommentar ?? ''); }, [day, notiz?.kommentar]);
  const aktiv = new Set(tags.filter((t) => t.code !== 'notiz').map((t) => t.code));
  const eigene = tags.filter((t) => t.code.startsWith('custom:'));
  const editTag = editCode ? tags.find((t) => t.code === editCode) ?? null : null;
  const editLabel = editTag ? (TAG_KATALOG.find((k) => k.code === editTag.code)?.label ?? editTag.custom ?? editTag.code.replace('custom:', '')) : '';
  if (!auffaellig && !tags.length && !offen) {
    return (
      <button onClick={() => setOffen(true)} className="mb-4 w-full rounded-2xl border border-line px-4 py-2.5 text-left text-[12.5px] text-mut">
        + Tag für diesen Tag hinzufügen (Koffein, Stress, Reise …)
      </button>
    );
  }
  return (
    <Card title={auffaellig ? 'Mögliche Ursachen' : 'Tags'}>
      {auffaellig && <p className="mb-2 text-[12.5px] leading-snug text-mut">Ein Wert liegt unter deinem üblichen Bereich. Hat gestern etwas deinen Schlaf oder Tag beeinflusst?</p>}
      <div className="flex flex-wrap gap-1.5">
        {TAG_KATALOG.map((t) => (
          <button key={t.code} onClick={() => (aktiv.has(t.code) && onUpdate ? setEditCode(editCode === t.code ? null : t.code) : onToggle(day, t.code))}
            className={`rounded-full border px-3 py-1 text-[12px] ${aktiv.has(t.code) ? 'border-transparent bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}
            style={aktiv.has(t.code) ? { boxShadow: 'inset 0 0 0 1px var(--color-readiness)' } : undefined}>{t.label}</button>
        ))}
        {eigene.map((t) => (
          <button key={t.code} onClick={() => (onUpdate ? setEditCode(editCode === t.code ? null : t.code) : onToggle(day, t.code))} className="rounded-full border border-transparent bg-card2 px-3 py-1 text-[12px] font-semibold text-tx" style={{ boxShadow: 'inset 0 0 0 1px var(--color-readiness)' }}>{t.custom ?? t.code.slice(7)} ×</button>
        ))}
        <span className="flex items-center gap-1">
          <input value={frei} onChange={(e) => setFrei(e.target.value)} placeholder="+ Eigener Tag" maxLength={24}
            className="w-[120px] rounded-full border border-line bg-card2 px-3 py-1 text-[12px] text-tx" />
          {frei.trim() && <button onClick={() => { onToggle(day, `custom:${frei.trim().toLowerCase()}`, frei.trim()); setFrei(''); }} className="rounded-full border border-line px-2 py-1 text-[12px] text-mut">OK</button>}
        </span>
      </div>
      {editTag && onUpdate && (
        <div className="mt-2 rounded-xl border border-line p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-tx">{editLabel}{editTag.dauerMin ? ` · ${editTag.dauerMin} min` : ''}</span>
            <button onClick={() => { onToggle(day, editTag.code); setEditCode(null); }} className="text-[11px] text-coral">Entfernen</button>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {DAUER_CHIPS.map((m) => (
              <button key={m} onClick={() => onUpdate(day, editTag.code, { dauerMin: editTag.dauerMin === m ? undefined : m })}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] ${editTag.dauerMin === m ? 'border-transparent bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>{m >= 60 ? `${m / 60} h` : `${m} min`}</button>
            ))}
          </div>
          <input value={editTag.kommentar ?? ''} onChange={(e) => onUpdate(day, editTag.code, { kommentar: e.target.value.slice(0, 80) })} placeholder="Kommentar (optional)" maxLength={80}
            className="mt-1.5 w-full rounded-lg border border-line bg-card2 px-2.5 py-1 text-[12px] text-tx" />
        </div>
      )}
      {onUpdate && (
        <div className="mt-3 border-t border-line pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-mut">Stimmung &amp; Notiz</span>
            <span className="flex gap-1">
              {STIMMUNG_ICONS.map((Icon, i) => (
                <button key={i} onClick={() => onUpdate(day, 'notiz', { stimmung: notiz?.stimmung === i + 1 ? undefined : i + 1 })}
                  className={`rounded-full p-1 ${notiz?.stimmung === i + 1 ? 'bg-card2 text-tx' : 'text-mut opacity-60'}`} aria-label={`Stimmung ${STIMMUNGEN[i]}`} title={STIMMUNGEN[i]}>
                  <Icon size={18} />
                </button>
              ))}
            </span>
          </div>
          <textarea value={notizText} onChange={(e) => setNotizText(e.target.value.slice(0, 400))} onBlur={() => onUpdate(day, 'notiz', { kommentar: notizText.trim() || undefined })}
            placeholder="Was war heute besonders? (bleibt lokal)" rows={2} maxLength={400}
            className="mt-1.5 w-full rounded-lg border border-line bg-card2 px-2.5 py-1.5 text-[12px] leading-snug text-tx" />
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-faint">Tags bleiben lokal auf dem Gerät. Ab ~5 Vorkommen eines Tags zeigt die App später, wie sich Schlaf und Tagesform an solchen Tagen unterscheiden.</p>
    </Card>
  );
}

function MessSitzungenCard({ sessions, akkuBett, akkuAuf, nachtFehlt }: { sessions: NonNullable<RingData['sleep']['sessions']>; akkuBett: number | null; akkuAuf: number | null; nachtFehlt: boolean }) {
  const [offen, setOffen] = useState(nachtFehlt);
  const abbr = sessions.reduce((n, x) => n + x.abbrueche.reduce((m, a) => m + a.n, 0), 0);
  const gruende = new Map<string, number>();
  for (const x of sessions) for (const a of x.abbrueche) gruende.set(a.grund, (gruende.get(a.grund) ?? 0) + a.n);
  const top = [...gruende].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => `${n}× ${g}`).join(', ');
  return (
    <Card title="Mess-Sitzungen des Rings">
      <p className="text-[12.5px] leading-snug text-mut">
        {nachtFehlt ? 'Für diese Nacht liegt kein exaktes Schlafergebnis vor. ' : ''}
        {abbr ? `${abbr} Abbrüche im Bettfenster: ${top}.` : 'Keine abgebrochenen Messungen im Bettfenster.'}
        {akkuBett != null && ` Akku zu Bettbeginn ${akkuBett} %${akkuAuf != null ? ` → beim Aufstehen ${akkuAuf} %` : ''}.`}
      </p>
      {offen ? (
        <div className="mt-2">
          {sessions.map((x) => (
            <Row key={x.feature} k={x.name}>
              {x.starts} Start{x.starts === 1 ? '' : 's'} · {x.ends} normal beendet{x.abbrueche.length ? ` · ${x.abbrueche.map((a) => `${a.n}× ${a.grund}`).join(', ')}` : ''}
            </Row>
          ))}
          <p className="mt-1 text-[11px] leading-snug text-faint">
            Der Ring protokolliert jede Messung (Ruhepuls, Messfenster, SpO₂, Gefäßalter …) mit Start und Ende. Abbrüche wegen Bewegung,
            leerem Akku, Laden oder „nicht am Finger" erklären Lücken in HF, SpO₂ und Schlafphasen.
          </p>
        </div>
      ) : (
        <button onClick={() => setOffen(true)} className="mt-1 text-[12px] text-mut underline">Alle Sitzungen zeigen</button>
      )}
    </Card>
  );
}

function ScoreDetail({ kind, d, days, allDays, sc, selDate, computed, calcBusy, engineOff,
  dateStr, selIdx, total, onPrev, onNext, onBack, wkStatus, wkType, range, bedEdit, onBedEdit, kalender, manuell, wkEdits, onAddManual, onDeleteManual, onEditZeit }: {
  manuell?: store.ManualActivity[]; wkEdits?: store.WorkoutEdits; onAddManual?: (m: Omit<store.ManualActivity, 'id' | 'at'>) => void; onDeleteManual?: (id: string) => void; onEditZeit?: (key: string, win: { startMin: number; endMin: number } | null) => void;
  range?: TypicalRange | null;
  bedEdit?: store.BedEdit | null;
  onBedEdit?: (win: { s: number; e: number } | null) => Promise<void>;
  kalender?: KalenderProps;
  kind: 'readiness' | 'sleep' | 'activity'; d: RingData; days: DayHead[];
  allDays: Record<string, RingData>; sc?: AllScores; selDate: string | null;
  computed: store.ComputedStore; calcBusy: boolean; engineOff: boolean;
  dateStr: string; selIdx: number; total: number;
  onPrev: () => void; onNext: () => void; onBack: () => void;
  wkStatus?: store.WorkoutStatus; wkType?: Record<string, string>;
}) {
  const res = sc?.[kind];
  // EINE Wahrheit je Nacht: exakt (Ouras Netz) oder geschätzt — nie beides.
  const exact = d.sleep.stage_source === 'exact';
  const est = d.sleep.stage_source === 'estimated';
  const cloud = d.sleep.stage_source === 'cloud';
  const night = selDate ? computed.nights[selDate] : undefined;
  return (
    <div>
      <DayNav dateStr={dateStr} selIdx={selIdx} total={total} onPrev={onPrev} onNext={onNext} onBack={onBack} kalender={kalender} />
      {kind === 'readiness' ? (
        <ReadinessBody res={res} d={d} days={days} selDate={selDate} range={range} />
      ) : kind === 'sleep' ? (
        <SleepBody res={res} d={d} days={days} selDate={selDate} night={night} calcBusy={calcBusy} engineOff={engineOff} exact={exact} est={est} cloud={cloud} range={range} nights={computed.nights}
          bedEdit={bedEdit ?? null} onBedEdit={onBedEdit} />
      ) : (
        <ActivityBody res={res} d={d} days={days} selDate={selDate} activities={computed.activities} allDays={allDays} range={range} trainingStress={computed.trainingStress} calcBusy={calcBusy} wkStatus={wkStatus} wkType={wkType} manuell={manuell} wkEdits={wkEdits} onAddManual={onAddManual} onDeleteManual={onDeleteManual} onEditZeit={onEditZeit} />
      )}

      {kind === 'activity' && (
        <>
          <SerifTitle className="mb-1 mt-5">Details</SerifTitle>
          <StepsCard steps={computed.steps} selDate={selDate} busy={calcBusy} />
          <CaloriesCard allDays={allDays} selDate={selDate} />
        </>
      )}
    </div>
  );
}

/** Moments: Sitzung mit fester Dauer (1–5 min), live HF, danach Ø/min/max HF und HRV (RMSSD aus den gefilterten IBI). */
function MomentCard({ moment, momente, onMoment, liveOn }: { moment: { an: boolean; restS: number; bpm: number | null; msg: string | null }; momente: store.Moment[]; onMoment: (sek: number) => void; liveOn: boolean }) {
  const [dauer, setDauer] = useState(120);
  const letzte = momente.slice(-5).reverse();
  const j = letzte[0] ?? null;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return (
    <Card title="Moment (Ruhe-Sitzung)">
      {moment.an ? (
        <div className="flex items-center justify-between">
          <div className="tnum text-[34px] font-extrabold text-tx">{fmt(moment.restS)}</div>
          <div className="text-right"><div className="tnum text-[22px] font-bold text-coral">{moment.bpm ?? '—'}<span className="ml-1 text-[12px] font-medium text-mut">bpm</span></div><div className="text-[11px] text-faint">{moment.msg ?? 'ruhig atmen …'}</div></div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1">
              {[60, 120, 180, 300].map((s) => (
                <button key={s} onClick={() => setDauer(s)} className={`rounded-full border px-2.5 py-1 text-[12px] ${dauer === s ? 'border-transparent bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>{s / 60} min</button>
              ))}
            </div>
            <button onClick={() => onMoment(dauer)} disabled={liveOn} className="rounded-xl border border-line bg-card2 px-4 py-2 text-[13px] font-semibold text-tx disabled:opacity-50">Starten</button>
          </div>
          {moment.msg && <p className="mt-1 text-[11px] text-faint">{moment.msg}</p>}
        </>
      )}
      {j && !moment.an && (
        <div className="mt-2 rounded-xl bg-card2 p-2.5">
          <div className="flex items-baseline justify-between text-[12px] text-mut"><span>Letzter Moment · {new Date(j.t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {fmt(j.dauerS)}</span></div>
          <div className="mt-1 grid grid-cols-4 gap-1 text-center">
            {[['Ø HF', j.meanHr, 'bpm'], ['min', j.minHr, 'bpm'], ['max', j.maxHr, 'bpm'], ['HRV', j.rmssd, 'ms']].map(([l, v, u]) => (
              <div key={String(l)}><div className="tnum text-[16px] font-semibold text-tx">{v == null ? '—' : String(v)}</div><div className="text-[10px] text-faint">{l} {u}</div></div>
            ))}
          </div>
          {j.hr.length >= 3 && (() => {
            const vals = j.hr.map((x) => x.bpm); const lo = minOf(vals) - 3, hi = maxOf(vals) + 3; const W = 300, H = 40;
            const pts = j.hr.map((x, i) => `${(i / Math.max(1, j.hr.length - 1)) * W},${H - ((x.bpm - lo) / (hi - lo || 1)) * (H - 4) - 2}`).join(' ');
            return <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="mt-1" aria-label="Herzfrequenz im Moment"><polyline points={pts} fill="none" stroke="#e05c5c" strokeWidth={1.6} /></svg>;
          })()}
        </div>
      )}
      {letzte.length > 1 && (
        <div className="mt-1 text-[11px] text-faint">{letzte.slice(1).map((m) => `${new Date(m.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} Ø ${m.meanHr ?? '—'} · HRV ${m.rmssd ?? '—'}`).join(' · ')}</div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-faint">Wie Ouras „Moment": still sitzen, ruhig atmen — der Ring misst live. HRV = RMSSD aus den gefilterten Schlägen (nicht Ouras Nacht-HRV). Bleibt lokal.</p>
    </Card>
  );
}

function VitalsTab({ d, liveBpm, liveOn, onLive, moment, momente, onMoment, gehtest, gehtests, onGehtest, ppg, calcBusy, engineOff, stress, cloudStress, nights, selDate, days }: {
  d: RingData; liveBpm: number | null; liveOn: boolean; onLive: () => void;
  gehtest?: { an: boolean; restS: number; bpm: number | null; msg: string | null }; gehtests?: store.WalkTest[]; onGehtest?: () => void;
  moment?: { an: boolean; restS: number; bpm: number | null; msg: string | null }; momente?: store.Moment[]; onMoment?: (sek: number) => void;
  ppg: store.ComputedPpg | null; calcBusy: boolean; engineOff: boolean;
  stress: store.ComputedStress | null; cloudStress: Record<string, store.StoredCloudStress>;
  nights: Record<string, store.ComputedNight>;
  selDate: string | null; days: Record<string, RingData>;
}) {
  const ins = d.insights ?? {};
  const hasIns = ins.recovery_index != null || ins.nocturnal_hr_dip_bpm != null || ins.hrv_recovery_slope_ms != null;
  return (
    <>
      <Card title="Live-Herzfrequenz">
        <div className="flex items-center justify-between">
          <div className="tnum flex items-baseline gap-1.5 text-[38px] font-extrabold">
            <HeartPulse size={24} className={liveOn ? 'animate-pulse text-coral' : 'text-mut'} />
            {liveBpm ?? '—'}
            <span className="text-[14px] font-medium text-mut">bpm</span>
          </div>
          <button onClick={onLive} disabled={liveOn}
            className="rounded-xl border border-line bg-card2 px-4 py-2.5 text-[13px] font-semibold text-tx disabled:opacity-50">
            {liveOn ? 'misst …' : 'Messen (30s)'}
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-faint">
          Direkt vom Ring in Echtzeit (wie die Original-App). Ring muss getragen werden.
        </p>
      </Card>

      {onMoment && <MomentCard moment={moment ?? { an: false, restS: 0, bpm: null, msg: null }} momente={momente ?? []} onMoment={onMoment} liveOn={liveOn} />}
      {onGehtest && (
        <Card title="VO2max-Gehtest (6 min)">
          {gehtest?.an ? (
            <div className="flex items-center justify-between">
              <div className="tnum text-[34px] font-extrabold text-tx">{`${Math.floor(gehtest.restS / 60)}:${String(gehtest.restS % 60).padStart(2, '0')}`}</div>
              <div className="text-right"><div className="tnum text-[20px] font-bold text-coral">{gehtest.bpm ?? '—'}<span className="ml-1 text-[12px] font-medium text-mut">bpm</span></div><div className="text-[11px] text-faint">{gehtest.msg ?? ''}</div></div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] leading-snug text-mut">Sechs Minuten so zügig wie möglich gehen (draußen, GPS an). Am Ende misst der Ring den Puls; Ouras Formel schätzt daraus VO2max.</p>
              <button onClick={onGehtest} disabled={liveOn || !!moment?.an} className="shrink-0 rounded-xl border border-line bg-card2 px-4 py-2 text-[13px] font-semibold text-tx disabled:opacity-50">Starten</button>
            </div>
          )}
          {!gehtest?.an && gehtest?.msg && <p className="mt-1 text-[11px] text-faint">{gehtest.msg}</p>}
          {(gehtests ?? []).slice(-3).reverse().map((g) => (
            <Row key={g.t} k={new Date(g.t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}>{g.vo2max != null ? `${g.vo2max} ml/kg/min` : '—'} · {g.distanceM != null ? `${g.distanceM} m` : 'keine Strecke'} · HF {g.hr ?? '—'} · {g.qualitaet}</Row>
          ))}
          <p className="mt-2 text-[11px] leading-snug text-faint">Ouras Ring-Gehtest nutzt zusätzlich den Test-Modus des Rings; hier zählen GPS-Strecke und Live-HF, die Formel ist Ouras (bit-gleich geprüft). Bleibt lokal.</p>
        </Card>
      )}

      <Card title="Herzfrequenz (Tag)">
        {d.series?.hr && d.series.hr.length > 1
          ? <DayChart data={d.series.hr} color="var(--color-sleep)" refLine={d.hr.resting ?? undefined} />
          : <div className="grid h-[120px] place-items-center text-[12px] text-faint">Keine Tageskurve.</div>}
        <div className="mt-1 flex justify-between text-[12px] text-mut">
          <span>Ruhe <b className="tnum text-tx">{num(d.hr.resting)}</b></span>
          <span>Median <b className="tnum text-tx">{num(d.hr.median)}</b></span>
          <span>p90 <b className="tnum text-tx">{num(d.hr.p90)}</b></span>
          <span>Spitze <b className="tnum text-tx">{num(d.hr.max)}</b></span>
        </div>
      </Card>

      <StressCard stress={stress} cloudStress={cloudStress} nights={nights} selDate={selDate} busy={calcBusy} engineOff={engineOff} />
      <CvaCard ppg={ppg} busy={calcBusy} engineOff={engineOff} />
      <HaliteCard ppg={ppg} busy={calcBusy} engineOff={engineOff} />
      <IllnessCard days={days} selDate={selDate} />

      <div className="grid grid-cols-2 gap-2.5">
        <Card title="SpO₂">
          <div className="tnum mb-1 flex items-center gap-1.5 text-[30px] font-extrabold">
            <Droplets size={19} className="text-sleep" />{num(d.sleep.spo2_pct)}
            <span className="text-[13px] font-medium text-mut">%</span>
          </div>
          {ins.spo2_nadir_pct != null && (
            <div className="mt-1 space-y-0.5 text-[11.5px] text-mut">
              <div className="flex justify-between">Tiefstwert <b className="tnum text-tx">{ins.spo2_nadir_pct} %</b></div>
              <div className="flex justify-between">Zeit &lt; 90 % <b className="tnum text-tx">{ins.spo2_time_below_90_pct} %</b></div>
              {ins.perfusion_index != null && <div className="flex justify-between">Perfusion <b className="tnum text-tx">{(ins.perfusion_index * 100).toFixed(1)} %</b></div>}
            </div>
          )}
        </Card>
        <Card title="HRV (RMSSD)">
          <div className="tnum mb-1 flex items-center gap-1.5 text-[30px] font-extrabold">
            <HeartPulse size={19} className="text-readiness" />{num(d.readiness.hrv_rmssd_ms)}
            <span className="text-[13px] font-medium text-mut">ms</span>
          </div>
          <Sparkline data={d.hrv_trend_ms} color="var(--color-readiness)" />
          {ins.hrv_rmssd_ibi_ms != null && (
            <div className="mt-1 text-[10.5px] text-faint">Gegenprobe aus Roh-IBI: {ins.hrv_rmssd_ibi_ms} ms</div>
          )}
        </Card>
      </div>

      {d.series?.skin_temp && d.series.skin_temp.length > 1 && (
        <Card title="Hauttemperatur (Nacht)">
          <DayChart data={d.series.skin_temp} color="var(--color-coral)" unit="°" />
          <div className="mt-1 text-[12px] text-mut">Nacht-Temp <b className="tnum text-tx">{num(d.sleep.skin_temp_c)} °C</b>
            {d.readiness.temp_deviation_c != null && <> · Abw. <b className="tnum text-tx">{d.readiness.temp_deviation_c > 0 ? '+' : ''}{d.readiness.temp_deviation_c} °C</b></>}</div>
        </Card>
      )}

      {hasIns && (
        <Card title="Biohacking-Analyse">
          {ins.recovery_index != null && (
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[13px] text-tx">Recovery-Index</div>
                <div className="text-[10.5px] text-faint">z-basiert · über Oura hinaus</div>
              </div>
              <div className="tnum text-[30px] font-extrabold" style={{ color: status(ins.recovery_index).color }}>{ins.recovery_index}</div>
            </div>
          )}
          {ins.nocturnal_hr_dip_bpm != null && <Row k="Nächtlicher HF-Abfall">{ins.nocturnal_hr_dip_bpm}<Unit>bpm</Unit></Row>}
          {ins.hrv_recovery_slope_ms != null && <Row k="HRV-Verlauf (Nacht)">{ins.hrv_recovery_slope_ms > 0 ? '+' : ''}{ins.hrv_recovery_slope_ms}<Unit>ms</Unit></Row>}
          {ins.temp_z_score != null && <Row k="Temp z-Score">{ins.temp_z_score}</Row>}
        </Card>
      )}

      {(ins.vo2max != null || ins.bmr_kcal != null) && (
        <Card title="Stoffwechsel & Fitness">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-line bg-card2 py-3">
              <div className="tnum text-[22px] font-extrabold text-activity">{num(ins.vo2max)}</div>
              <div className="mt-0.5 text-[10.5px] text-mut">VO₂max</div>
            </div>
            <div className="rounded-xl border border-line bg-card2 py-3">
              <div className="tnum text-[22px] font-extrabold text-sleep">{num(ins.bmr_kcal)}</div>
              <div className="mt-0.5 text-[10.5px] text-mut">Grundumsatz</div>
            </div>
            <div className="rounded-xl border border-line bg-card2 py-3">
              <div className="tnum text-[22px] font-extrabold text-readiness">{num(ins.active_kcal)}</div>
              <div className="mt-0.5 text-[10.5px] text-mut">Aktiv-kcal</div>
            </div>
          </div>
        </Card>
      )}
    </>
  );
}

const SEV_COLOR: Record<string, string> = {
  watch: 'var(--color-coral)', good: 'var(--color-activity)', info: 'var(--color-readiness)',
};

type TrendMetrik = { key: string; label: string; unit: string; zeroBase?: boolean; nd?: number; pick: (d: RingData, h: DayHead) => number | null };
const TREND_GRUPPEN: { name: string; color: string; metriken: TrendMetrik[] }[] = [
  { name: 'Schlaf', color: 'var(--color-sleep)', metriken: [
    { key: 'sleep', label: 'Schlaf-Score', unit: '', zeroBase: true, pick: (_d, h) => h.sleep },
    { key: 'tst', label: 'Gesamtschlaf', unit: ' h', nd: 1, pick: (d) => d.sleep.total_sleep_h ?? null },
    { key: 'tib', label: 'Zeit im Bett', unit: ' h', nd: 1, pick: (d) => d.sleep.total_h },
    { key: 'eff', label: 'Effizienz', unit: ' %', pick: (d) => d.sleep.efficiency ?? null },
    { key: 'lat', label: 'Einschlaflatenz', unit: ' min', pick: (d) => d.sleep.latency_min ?? null },
    { key: 'rem', label: 'REM-Schlaf', unit: ' h', nd: 1, pick: (d) => d.sleep.stages_h.rem || null },
    { key: 'deep', label: 'Tiefschlaf', unit: ' h', nd: 1, pick: (d) => d.sleep.stages_h.deep || null },
    { key: 'shr', label: 'HF im Schlaf', unit: ' bpm', pick: (d) => d.sleep.hr_bpm },
    { key: 'breath', label: 'Atemfrequenz', unit: '/min', nd: 1, pick: (d) => d.sleep.breath_per_min },
    { key: 'waso', label: 'Wach nach Einschlafen', unit: ' min', pick: (d) => d.sleep.waso_min ?? null },
  ] },
  { name: 'Tagesform', color: 'var(--color-readiness)', metriken: [
    { key: 'readiness', label: 'Tagesform', unit: '', zeroBase: true, pick: (_d, h) => h.readiness },
    { key: 'cva', label: 'Gefäßalter (Nacht)', unit: ' J.', nd: 1, pick: (d) => d.insights?.cva_years ?? null },
    { key: 'pwv', label: 'Pulswellengeschw.', unit: ' m/s', nd: 2, pick: (d) => d.insights?.pwv_ms ?? null },
    { key: 'rhr', label: 'Ruhepuls', unit: ' bpm', pick: (_d, h) => h.resting_hr },
    { key: 'hrv', label: 'HRV (RMSSD)', unit: ' ms', pick: (_d, h) => h.hrv_ms },
    { key: 'temp', label: 'Temperaturabweichung', unit: ' °C', nd: 2, pick: (_d, h) => h.temp_dev_c },
    { key: 'skin', label: 'Hauttemperatur', unit: ' °C', nd: 2, pick: (_d, h) => h.skin_temp_c },
    { key: 'rec', label: 'Erholungsindex', unit: ' min', pick: (d) => d.insights?.recovery_index ?? null },
  ] },
  { name: 'Aktivität', color: 'var(--color-activity)', metriken: [
    { key: 'activity', label: 'Aktivitäts-Score', unit: '', zeroBase: true, pick: (_d, h) => h.activity },
    { key: 'steps', label: 'Schritte', unit: '', zeroBase: true, pick: (d) => d.insights?.steps ?? null },
    { key: 'akcal', label: 'Aktive Kalorien', unit: ' kcal', zeroBase: true, pick: (d) => d.insights?.active_kcal ?? null },
    { key: 'tkcal', label: 'Gesamtverbrauch', unit: ' kcal', pick: (d) => d.insights?.total_kcal ?? null },
    { key: 'amin', label: 'Aktive Zeit', unit: ' min', zeroBase: true, pick: (d) => d.activity.active_min },
    { key: 'sed', label: 'Inaktive Zeit', unit: ' min', zeroBase: true, pick: (d) => d.activity.sedentary_min },
    { key: 'alerts', label: 'Inaktivitäts-Warnungen', unit: '', zeroBase: true, pick: (d) => d.activity.ecore_inputs?.inactivity_alerts ?? null },
    { key: 'dist', label: 'Gehstrecke (äquiv.)', unit: ' km', nd: 1, zeroBase: true, pick: (d) => d.insights?.eq_distance_8m != null ? d.insights.eq_distance_8m / 1000 : null },
  ] },
  { name: 'Herz & Körper', color: '#e05c5c', metriken: [
    { key: 'hrmax', label: 'Maximale HF', unit: ' bpm', pick: (_d, h) => h.hr_max },
    { key: 'spo2', label: 'SpO₂', unit: ' %', nd: 1, pick: (_d, h) => h.spo2_pct ?? null },
    { key: 'wear', label: 'Tragezeit', unit: ' h', nd: 1, zeroBase: true, pick: (d) => d.insights?.wear_hours ?? null },
    { key: 'dip', label: 'Nächtlicher HF-Abfall', unit: ' bpm', pick: (d) => d.insights?.nocturnal_hr_dip_bpm ?? null },
  ] },
];
type TrendPeriode = 'tag' | 'woche' | 'monat' | 'jahr';

function trendSerie(days: DayHead[], allDays: Record<string, RingData>, m: TrendMetrik, periode: TrendPeriode): { label: string; v: number | null; n: number }[] {
  const punkte = days.map((h) => ({ date: h.date, v: allDays[h.date] ? m.pick(allDays[h.date], h) : null }));
  if (periode === 'tag') return punkte.slice(-30).map((p) => ({ label: `${p.date.slice(8)}.${p.date.slice(5, 7)}`, v: p.v, n: 1 }));
  const gruppen = new Map<string, { sum: number; n: number; label: string }>();
  for (const p of punkte) {
    if (p.v == null) continue;
    const [y, mo, da] = p.date.split('-').map(Number);
    let key: string, label: string;
    if (periode === 'woche') {
      const dt = new Date(Date.UTC(y, mo - 1, da)); const day = (dt.getUTCDay() + 6) % 7; dt.setUTCDate(dt.getUTCDate() - day + 3);
      const jan4 = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4)); const kw = 1 + Math.round(((dt.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
      key = `${dt.getUTCFullYear()}-W${String(kw).padStart(2, '0')}`; label = `KW ${kw}`;
    } else { key = `${y}-${String(mo).padStart(2, '0')}`; label = new Date(y, mo - 1, 1).toLocaleDateString('de-DE', { month: 'short' }); }
    const g = gruppen.get(key) ?? { sum: 0, n: 0, label }; g.sum += p.v; g.n++; gruppen.set(key, g);
  }
  if (periode === 'jahr') {

    const letzte = punkte.length ? punkte[punkte.length - 1].date : null; if (!letzte) return [];
    const [ly, lm] = letzte.split('-').map(Number); const out: { label: string; v: number | null; n: number }[] = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(ly, lm - 1 - i, 1); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; const g = gruppen.get(k); out.push({ label: d.toLocaleDateString('de-DE', { month: 'short' }), v: g ? g.sum / g.n : null, n: g?.n ?? 0 }); }
    return out;
  }
  return [...gruppen.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-16).map(([, g]) => ({ label: g.label, v: g.sum / g.n, n: g.n }));
}

function TrendSerie({ serie, color, unit, nd = 0, zeroBase }: { serie: { label: string; v: number | null; n: number }[]; color: string; unit: string; nd?: number; zeroBase?: boolean }) {
  const vals = serie.map((p) => p.v).filter((x): x is number => x != null);
  if (!vals.length) return <p className="text-[12px] text-mut">Keine Werte für diese Auswahl.</p>;
  const mx = maxOf(vals), lo = minOf(vals);
  const mn = zeroBase ? Math.min(lo, 0) : lo - (mx - lo || 1) * 0.15; const rng = mx - mn || 1;
  const fmt = (v: number) => v.toFixed(nd);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-[12px] text-mut">
        <span>Ø <b className="tnum text-tx">{fmt(mean)}{unit}</b> · zuletzt <b className="tnum text-tx">{fmt(vals[vals.length - 1])}{unit}</b></span>
        <span className="tnum">min {fmt(lo)} · max {fmt(mx)}</span>
      </div>
      <div className="flex h-28 items-end gap-1">
        {serie.map((p, i) => {
          const h = p.v == null ? 0 : ((p.v - mn) / rng) * 100;
          return (
            <div key={i} className="flex flex-1 flex-col items-center gap-1" title={p.v == null ? '' : `${fmt(p.v)}${unit}`}>
              <div className="flex w-full items-end" style={{ height: 88 }}>
                <div className="w-full rounded-t-md" style={{ height: `${Math.max(3, h)}%`, background: p.v == null ? '#222a3a' : color, opacity: p.v == null ? 0.5 : 1 }} />
              </div>
              <span className="text-[8px] text-faint">{serie.length > 20 && i % 2 ? '' : p.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TagStatistikCard({ days, tags }: { days: DayHead[]; tags: Record<string, store.TagEintrag[]> }) {
  const codes = new Map<string, { label: string; tage: Set<string> }>();
  for (const [day, list] of Object.entries(tags)) for (const t of list) {
    if (t.code === 'notiz') continue;
    const label = TAG_KATALOG.find((k) => k.code === t.code)?.label ?? t.custom ?? t.code.replace('custom:', '');
    const e = codes.get(t.code) ?? { label, tage: new Set<string>() }; e.tage.add(day); codes.set(t.code, e);
  }
  const zeilen = [...codes.values()].filter((c) => c.tage.size >= 5).map((c) => {
    const eff = (pick: (h: DayHead) => number | null) => {
      const mit = days.filter((h) => c.tage.has(h.date)).map(pick).filter((v): v is number => v != null);
      const ohne = days.filter((h) => !c.tage.has(h.date)).map(pick).filter((v): v is number => v != null);
      if (mit.length < 3 || ohne.length < 3) return null;
      return mit.reduce((a, b) => a + b, 0) / mit.length - ohne.reduce((a, b) => a + b, 0) / ohne.length;
    };

    const next = (dte: string) => { const [y, m, d] = dte.split('-').map(Number); const x = new Date(y, m - 1, d + 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const folge = new Set([...c.tage].map(next));
    const effFolge = (pick: (h: DayHead) => number | null) => {
      const mit = days.filter((h) => folge.has(h.date)).map(pick).filter((v): v is number => v != null);
      const ohne = days.filter((h) => !folge.has(h.date)).map(pick).filter((v): v is number => v != null);
      if (mit.length < 3 || ohne.length < 3) return null;
      return mit.reduce((a, b) => a + b, 0) / mit.length - ohne.reduce((a, b) => a + b, 0) / ohne.length;
    };
    return { label: c.label, n: c.tage.size, schlaf: effFolge((h) => h.sleep), tagesform: effFolge((h) => h.readiness), hrv: effFolge((h) => h.hrv_ms), rhr: effFolge((h) => h.resting_hr), akt: eff((h) => h.activity) };
  });
  if (!zeilen.length) return (
    <Card title="Tag-Wirkung">
      <p className="text-[12px] text-mut">Sobald ein Tag an mindestens 5 Tagen gesetzt ist, erscheint hier, wie Schlaf, Tagesform, HRV und Ruhepuls der Folgenacht an solchen Tagen im Vergleich abweichen (Ouras Discovery-Idee, lokal gerechnet).</p>
    </Card>
  );
  const f = (v: number | null, nd = 0, unit = '') => v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(nd)}${unit}`;
  return (
    <Card title="Tag-Wirkung (Folgenacht)">
      <div className="tabelle" style={{ overflowX: 'auto' }}>
        <table className="w-full text-[12px]"><thead><tr className="text-[10px] uppercase tracking-wider text-mut"><th className="text-left py-1">Tag</th><th>n</th><th>Schlaf</th><th>Tagesform</th><th>HRV</th><th>Ruhepuls</th><th>Aktivität</th></tr></thead>
        <tbody>{zeilen.map((z) => (
          <tr key={z.label} className="tnum"><td className="py-1 text-tx">{z.label}</td><td className="text-center text-mut">{z.n}</td><td className="text-center">{f(z.schlaf)}</td><td className="text-center">{f(z.tagesform)}</td><td className="text-center">{f(z.hrv, 1, ' ms')}</td><td className="text-center">{f(z.rhr, 1)}</td><td className="text-center">{f(z.akt)}</td></tr>
        ))}</tbody></table>
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">Mittel an Tagen mit Tag minus Mittel ohne Tag; Schlaf/Tagesform/HRV/Ruhepuls beziehen sich auf die Nacht nach dem Tag. Beobachtung, keine Kausalität.</p>
    </Card>
  );
}

function tagLabelVon(t: store.TagEintrag): string {
  if (t.code === 'notiz') return 'Notiz';
  return t.code.startsWith('custom:') ? (t.custom ?? t.code.slice(7)) : (TAG_KATALOG.find((k) => k.code === t.code)?.label ?? t.code);
}

function WochenberichtCard({ days, allDays, tags }: { days: DayHead[]; allDays: Record<string, RingData>; tags?: Record<string, store.TagEintrag[]> }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [art, setArt] = useState<BerichtArt>('woche');
  const b = useMemo(() => berechneBericht(art, days, allDays, tags, tagLabelVon), [art, days, allDays, tags]);
  if (!b) return null;
  const w = b.woche;
  const teilen = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await exportWochenberichtPdf(wochenberichtHtml(b), `${art}_${w.bis.replace(/-/g, '')}`);
      setMsg(r.ok ? `PDF erzeugt${r.bytes ? ` (${Math.round(r.bytes / 1024)} kB)` : ''}` : r.message ?? 'Fehler');
    } finally { setBusy(false); }
  };
  return (
    <Card title="Bericht">
      <div className="mb-2 flex gap-1 rounded-lg bg-card2/60 p-0.5 text-[11px]">
        {(Object.keys(BERICHT_ART_LABEL) as BerichtArt[]).map((k) => (
          <button key={k} onClick={() => setArt(k)} className={`flex-1 rounded-md px-2 py-1 ${k === art ? 'bg-card2 font-semibold text-tx' : 'text-mut'}`}>{BERICHT_ART_LABEL[k]}</button>
        ))}
      </div>
      <div className="mb-1 text-[13px] font-semibold text-tx">{b.titel}</div>
      <div className="mb-2 grid grid-cols-3 gap-2 text-center">
        {[['Tagesform', w.tagesform], ['Schlaf', w.schlaf], ['Aktivität', w.aktivitaet]].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl bg-card2 py-2"><div className="text-lg font-semibold">{v == null ? '—' : Math.round(v as number)}</div><div className="text-[10.5px] text-faint">{l} Ø</div></div>
        ))}
      </div>
      <div className="mb-2 text-[12px] text-mut">Schlaf je Nacht {hmStrWoche(w.tstMin)} · {w.schritte == null ? '—' : Math.round(w.schritte).toLocaleString('de-DE')} Schritte · {w.kronen} {w.kronen === 1 ? 'Krone' : 'Kronen'}</div>
      {b.saetze.map((x, i) => <p key={i} className="mb-1.5 text-[12.5px] leading-snug text-tx">{x}</p>)}
      <div className="mt-2 flex gap-2">
        <button onClick={() => { void teilen(); }} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-50">
          <Share2 size={16} /> {busy ? 'wird erzeugt …' : 'Als PDF teilen'}
        </button>
        <button onClick={() => { void (async () => { setBusy(true); setMsg(null); try { const r = await exportBildPng(berichtBildHtml(b), `${art}_${w.bis.replace(/-/g, '')}`); setMsg(r.ok ? `Bild erzeugt${r.bytes ? ` (${Math.round(r.bytes / 1024)} kB)` : ''}` : r.message ?? 'Fehler'); } finally { setBusy(false); } })(); }} disabled={busy}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-50">
          <Share2 size={16} /> Als Bild teilen
        </button>
      </div>
      {msg && <p className="mt-1 text-[11px] text-faint">{msg}</p>}
      {art !== 'woche' && b.abschnitte.length > 1 && (
        <div className="tabelle mt-2" style={{ overflowX: 'auto' }}>
          <table className="w-full text-[11.5px]"><thead><tr className="text-[10px] uppercase tracking-wider text-mut"><th className="py-1 text-left">{art === 'jahr' ? 'Monat' : 'Woche'}</th><th>Schlaf</th><th>Tagesform</th><th>Aktivität</th><th>Schritte</th></tr></thead>
            <tbody>{b.abschnitte.map((a) => (
              <tr key={a.label} className="tnum"><td className="py-0.5 text-tx">{a.label}</td><td className="text-center">{a.schlaf == null ? '—' : Math.round(a.schlaf)}</td><td className="text-center">{a.tagesform == null ? '—' : Math.round(a.tagesform)}</td><td className="text-center">{a.aktivitaet == null ? '—' : Math.round(a.aktivitaet)}</td><td className="text-center">{a.schritte == null ? '—' : Math.round(a.schritte).toLocaleString('de-DE')}</td></tr>
            ))}</tbody></table>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-faint">Ouras Wochen-/Monats-/Quartals-/Jahresbericht, lokal und regelbasiert aus deinem Tages-Index — Vergleiche beziehen sich auf den gleich langen Vorzeitraum.</p>
    </Card>
  );
}

function TrendsTab({ days, allDays, tags }: { days: DayHead[]; allDays: Record<string, RingData>; tags?: Record<string, store.TagEintrag[]> }) {
  const [gruppe, setGruppe] = useState(0);
  const [metrik, setMetrik] = useState('sleep');
  const [periode, setPeriode] = useState<TrendPeriode>('tag');
  if (!days.length) return <div className="text-mut">Noch keine Verlaufsdaten.</div>;
  const insights = buildInsights(days);
  const g = TREND_GRUPPEN[gruppe];
  const m = g.metriken.find((x) => x.key === metrik) ?? g.metriken[0];
  const serie = trendSerie(days, allDays, m, periode);
  return (
    <>
      <Card title="Trends">
        <div className="mb-2 flex gap-1.5">
          {TREND_GRUPPEN.map((x, i) => (
            <button key={x.name} onClick={() => { setGruppe(i); setMetrik(x.metriken[0].key); }}
              className={`rounded-full px-3 py-1 text-[12px] ${i === gruppe ? 'bg-card2 text-tx font-semibold' : 'text-mut'}`} style={i === gruppe ? { boxShadow: `inset 0 0 0 1px ${x.color}` } : undefined}>{x.name}</button>
          ))}
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {g.metriken.map((x) => (
            <button key={x.key} onClick={() => setMetrik(x.key)} className={`rounded-lg border px-2 py-0.5 text-[11.5px] ${x.key === m.key ? 'border-line bg-card2 text-tx' : 'border-transparent text-mut'}`}>{x.label}</button>
          ))}
        </div>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[12px] font-bold uppercase tracking-wider text-mut">{m.label}</span>
          <div className="flex gap-1 text-[11px]">
            {(['tag', 'woche', 'monat', 'jahr'] as TrendPeriode[]).map((p) => (
              <button key={p} onClick={() => setPeriode(p)} className={`rounded-md px-2 py-0.5 ${p === periode ? 'bg-card2 text-tx font-semibold' : 'text-mut'}`}>{p === 'tag' ? 'Tag' : p === 'woche' ? 'Woche' : p === 'monat' ? 'Monat' : 'Jahr'}</button>
            ))}
          </div>
        </div>
        <TrendSerie serie={serie} color={g.color} unit={m.unit} nd={m.nd} zeroBase={m.zeroBase} />
        <p className="mt-2 text-[11px] leading-snug text-faint">{periode === 'tag' ? 'Letzte 30 Tage.' : periode === 'woche' ? 'Wochenmittel (Mo–So), letzte 16 Wochen.' : 'Monatsmittel.'} {TREND_GRUPPEN.reduce((a, x) => a + x.metriken.length, 0)} Metriken aus deinem lokalen Verlauf.</p>
      </Card>
      <WochenberichtCard days={days} allDays={allDays} tags={tags} />
      {tags && <TagStatistikCard days={days} tags={tags} />}
      <>
      <p className="mb-3 text-[12.5px] leading-relaxed text-mut">
        Verlauf über {days.length} Tag{days.length > 1 ? 'e' : ''}. Wächst mit jedem Auslesen.
      </p>
      {insights.length > 0 && (
        <Card title="Was auffällt">
          {insights.map((i) => (
            <div key={i.key} className="my-3 border-l-2 pl-3" style={{ borderColor: SEV_COLOR[i.severity] }}>
              <div className="text-[13.5px] font-semibold text-tx">{i.title}</div>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-mut">{i.body}</p>
            </div>
          ))}
          <p className="mt-3 text-[11px] leading-snug text-faint">{DISCLAIMER}</p>
        </Card>
      )}
      <Card><TrendBars days={days} pick={(x) => x.readiness} color="var(--color-readiness)" label="Readiness" zeroBase /></Card>
      <Card><TrendBars days={days} pick={(x) => x.sleep} color="var(--color-sleep)" label="Schlaf-Score" zeroBase /></Card>
      <Card><TrendBars days={days} pick={(x) => x.resting_hr} color="#4aa8ff" unit=" bpm" label="Ruhepuls" /></Card>
      <Card><TrendBars days={days} pick={(x) => x.hrv_ms} color="var(--color-readiness)" unit=" ms" label="HRV (RMSSD)" /></Card>
      <Card><TrendBars days={days} pick={(x) => x.spo2_pct ?? null} color="#22c58b" unit=" %" label="SpO₂" /></Card>
      <Card><TrendBars days={days} pick={(x) => x.skin_temp_c} color="var(--color-coral)" unit=" °C" label="Hauttemperatur" /></Card>
      </>
    </>
  );
}

function PanelHead({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <>
      <button onClick={onBack} className="mb-2 flex items-center gap-1 text-[13px] text-mut">
        <ChevronLeft size={16} /> Zurück
      </button>
      <h2 className="mb-3 text-[17px] font-bold">{title}</h2>
    </>
  );
}

function ProfilePanel({ onSaveProfile, profileConfigured, keyHex, keyOk, onKey, token, onToken, calcBusy, syncing, onCloudLoad, onCloudSeed, onCloudSeedStress, onBack }: {
  onSaveProfile: (p: UserProfile) => Promise<void>; profileConfigured: boolean;
  keyHex: string; keyOk: boolean; onKey: (v: string) => void;
  token: string; onToken: (v: string) => void; calcBusy: boolean; syncing: boolean;
  onCloudLoad: () => void; onCloudSeed: () => Promise<string>;
  onCloudSeedStress: () => Promise<string>; onBack: () => void;
}) {
  const tokenSet = token.trim().length > 0;

  const [seedBusy, setSeedBusy] = useState(false);
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const runCloudSeed = async () => {
    setSeedBusy(true); setSeedMsg(null);
    try { setSeedMsg(await onCloudSeed()); }
    catch (e) { setSeedMsg(`❌ ${e instanceof Error ? e.message : String(e)}`); }
    finally { setSeedBusy(false); }
  };

  const [stressBusy, setStressBusy] = useState(false);
  const [stressMsg, setStressMsg] = useState<string | null>(null);
  const runCloudStress = async () => {
    setStressBusy(true); setStressMsg(null);
    try { setStressMsg(await onCloudSeedStress()); }
    catch (e) { setStressMsg(`❌ ${e instanceof Error ? e.message : String(e)}`); }
    finally { setStressBusy(false); }
  };
  return (
    <div>
      <PanelHead title="Mein Profil" onBack={onBack} />
      <Card title="Körperdaten">
        {!profileConfigured && <p className="mb-3 text-sm">Bitte zuerst dein Profil einrichten. Die vorbelegten Werte sind nur Beispiele.</p>}
        <ProfileEditor disabled={calcBusy || syncing} onSave={onSaveProfile} />
      </Card>
      <Card title="Auth-Key">
        <label className="text-[12px] text-mut">Ring-Schlüssel (32 Hex-Zeichen)</label>
        <input value={keyHex} onChange={(e) => onKey(e.target.value)}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="793c…"
          className="tnum mt-1.5 w-full min-w-0 rounded-xl border border-line bg-card2 p-3 text-[14px] text-tx" />
        <p className="mt-1 text-[11px] text-faint">
          {keyOk ? 'Gespeichert ✓ — bleibt auf dem Gerät.' : `${keyHex.replace(/[^0-9a-fA-F]/g, '').length}/32 Zeichen`}
        </p>
      </Card>
      <Card title="Oura-Cloud (nur zum Vergleich)">
        <label className="text-[12px] text-mut">Personal Access Token</label>
        <input value={token} onChange={(e) => onToken(e.target.value)}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="z. B. KMTB…"
          className="tnum mt-1.5 w-full min-w-0 rounded-xl border border-line bg-card2 p-3 text-[14px] text-tx" />
        <p className="mt-1 text-[11px] leading-snug text-faint">
          {tokenSet ? 'Gespeichert ✓ — bleibt lokal, geht nur an api.ouraring.com.' : 'Leer = rein lokal (cloud-frei).'}
          {' '}Fehlende Nächte holt die App selbst per Bluetooth nach („Lücken nachlesen" beim
          Auslesen) — das hier ist nur ein Notnagel zum Gegenprüfen, falls der Ring ein Fenster
          wirklich nicht mehr hergibt. Token: ouraring.com → Personal Access Tokens.
        </p>
        <button onClick={onCloudLoad} disabled={!tokenSet || calcBusy || syncing}
          className="mt-3 w-full rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-40">
          {calcBusy ? 'Lädt …' : 'Zum Vergleich aus Cloud laden'}
        </button>
      </Card>
      <Card title="Aktivitäten aus Oura-Cloud übernehmen">
        <p className="text-[11.5px] leading-snug text-faint">
          Holt deine in Oura bestätigten Aktivitäten (v. a. Radfahren) und merkt sie sich dauerhaft
          als Verlauf. Dieser Verlauf ist genau das, was Ouras Erkennungs-Modell braucht, um echtes
          Radfahren nicht mehr als Gehen einzuordnen. Einmalig nötig; manuelle Bestätigungen lernt die
          App danach weiter dazu.
        </p>
        <button onClick={() => void runCloudSeed()} disabled={!tokenSet || seedBusy || calcBusy || syncing}
          className="mt-3 w-full rounded-xl py-2.5 text-[13px] font-bold text-black disabled:opacity-40"
          style={{ background: 'var(--color-activity)' }}>
          {seedBusy ? 'Übernehme …' : 'Aktivitäten übernehmen'}
        </button>
        {seedMsg && <p className="mt-2 break-words text-[11.5px] leading-snug text-mut">{seedMsg}</p>}
        {!tokenSet && <p className="mt-2 text-[11px] text-faint">Dafür oben zuerst den Oura-Token eintragen.</p>}
      </Card>
      <Card title="Stress-Historie aus Oura-Cloud übernehmen">
        <p className="text-[11.5px] leading-snug text-faint">
          Holt deine fertigen Tages-Stress-Summen (Stress- und Ruhezeit + Tageseinschätzung) aus Ouras
          Cloud und merkt sie dauerhaft. Unser lokaler Tages-Stress ist bit-genau, aber der Ring funkt
          tagsüber zu wenig Ruhe-HRV — deshalb bleiben die Minuten lokal fast überall bei 0. Diese
          Cloud-Werte füllen die Stress-/Ruhe-Karten und das „Letzte Tage"-Diagramm. Belastbare lokale
          Werte behalten Vorrang; Cloud-Tage sind klar mit „aus Oura-Cloud" markiert.
        </p>
        <button onClick={() => void runCloudStress()} disabled={!tokenSet || stressBusy || calcBusy || syncing}
          className="mt-3 w-full rounded-xl py-2.5 text-[13px] font-bold text-black disabled:opacity-40"
          style={{ background: '#ff5fa2' }}>
          {stressBusy ? 'Übernehme …' : 'Stress aus Oura-Cloud übernehmen'}
        </button>
        {stressMsg && <p className="mt-2 break-words text-[11.5px] leading-snug text-mut">{stressMsg}</p>}
        {!tokenSet && <p className="mt-2 text-[11px] text-faint">Dafür oben zuerst den Oura-Token eintragen.</p>}
      </Card>
      <LocationCard />
    </div>
  );
}

function LocationCard() {
  const [on, setOn] = useState(false);
  const [days, setDays] = useState<{ day: string; n: number }[]>([]);

  const refreshDays = async () => { try { setDays(await trackedDays()); } catch { /* egal */ } };
  useEffect(() => {
    void (async () => { setOn(await isTrackingEnabled()); await refreshDays(); })();
  }, []);

  const toggle = async () => {
    const next = !on;
    setOn(next);
    await setTrackingEnabled(next);
    await refreshDays();
  };

  const total = days.reduce((s, d) => s + d.n, 0);
  return (
    <Card title="Strecke aufzeichnen (nur lokal)">
      <button onClick={() => void toggle()}
        className={`w-full rounded-xl border py-2.5 text-[13px] ${on ? 'border-activity text-activity' : 'border-line text-mut'}`}>
        {on ? 'Aufzeichnung an ✓' : 'Aufzeichnung aus'}
      </button>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        Der Ring kennt keine Position. Ohne sie hält die Erkennung Radfahren für Gehen —
        mit Strecke steigt die Radfahren-Wahrscheinlichkeit deutlich mit dem Tempo.
        Die Punkte bleiben auf dem Gerät und werden nirgendwohin gesendet; nach 14 Tagen
        werden sie verworfen.
      </p>
      {total > 0 && (
        <p className="tnum mt-2 text-[11px] text-mut">
          {total} Punkte an {days.length} {days.length === 1 ? 'Tag' : 'Tagen'}
          <button onClick={() => void (async () => { await clearLocations(); await refreshDays(); })()}
            className="ml-2 underline text-faint">löschen</button>
        </p>
      )}
    </Card>
  );
}

/** Runder Akku-Ring im Oura-Stil (SVG-Bogen um das Ring-Symbol). */
function BatteryRing({ pct }: { pct: number | null }) {
  const R = 58, C = 2 * Math.PI * R;
  const frac = pct == null ? 0 : Math.max(0, Math.min(100, pct)) / 100;
  const col = pct == null ? 'var(--color-line)' : pct <= 20 ? 'var(--color-warn)' : 'var(--color-activity)';
  return (
    <div className="relative mx-auto my-1 grid h-[148px] w-[148px] place-items-center">
      <svg width="148" height="148" viewBox="0 0 148 148" className="absolute inset-0 -rotate-90">
        <circle cx="74" cy="74" r={R} fill="none" stroke="var(--color-line)" strokeWidth="7" opacity="0.5" />
        <circle cx="74" cy="74" r={R} fill="none" stroke={col} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
      </svg>
      <div className="grid place-items-center text-center">
        <CircleDot size={30} className="mb-1 text-sleep" />
        <div className="tnum text-[26px] font-extrabold leading-none">{pct != null ? `${Math.round(pct)}` : '—'}<span className="text-[15px] font-bold">%</span></div>
        <div className="mt-0.5 text-[10.5px] uppercase tracking-wide text-faint">Akku</div>
      </div>
    </div>
  );
}

/** Ouras Produktcode-Regel (GetProductInfo): Zeichen 0–1 = Farbe, Zeichen 2–3 = Ringgröße. Unbekannte Farbcodes bleiben roh. */
function produktDeutung(code: string): string | null {
  const farbe: Record<string, string> = { SB: 'Stealth Black', GB: 'Glossy Black', GW: 'Glossy White', SL: 'Silver', MS: 'Matt Silver', RS: 'Rose', GG: 'Glossy Gold', MG: 'Matt Gold', BS: 'Brushed Silver', MN: 'Midnight', PT: 'Petal', TD: 'Tide', CL: 'Cloud', LG: 'Light Gold' };
  const f = farbe[code.slice(0, 2).toUpperCase()]; const g = /^\d{2}$/.test(code.slice(2, 4)) ? parseInt(code.slice(2, 4), 10) : null;
  const teile = [f ? `Farbe ${f}` : null, g ? `Größe ${g}` : null].filter(Boolean);
  return teile.length ? teile.join(' · ') : null;
}

function RingPanel({ akkuRestH, d, devInfo, diag, cursorRt, recCount, gaps, onBack, onFullSync, syncing, finden, onFinden, letzterOrt,
  onFlightMode, flightBusy, flightMsg, keyOk, onCaptureExt }: {
  akkuRestH?: number | null;
  finden?: { an: boolean; rssi: number | null; msg: string | null }; onFinden?: () => void; letzterOrt?: { t: number; lat: number; lon: number; hAcc: number | null } | null;
  d: RingData | null; devInfo: { firmware: string; mac: string; api?: string; bootloader?: string; bt?: string; serial?: string; hardware?: string; code?: string } | null;
  diag: ReturnType<typeof timeDiagnostics> | null; cursorRt: number; recCount: number;
  gaps?: ReturnType<typeof findHistoryGaps>; onBack: () => void;
  onFullSync?: () => void; syncing?: boolean;
  onFlightMode?: () => void; flightBusy?: boolean; flightMsg?: string | null; keyOk?: boolean;
  onCaptureExt?: () => void;
}) {
  const [confirmFlight, setConfirmFlight] = useState(false);
  const batt = d?.device.battery_pct ?? null;
  return (
    <div>
      <PanelHead title="Meine Geräte" onBack={onBack} />
      <Card title="Oura Ring 4">
        <BatteryRing pct={batt} />
        {akkuRestH != null && <div className="mt-1 text-center text-[11px] text-faint">etwa {akkuRestH >= 48 ? `${Math.round(akkuRestH / 24)} Tage` : `${akkuRestH} h`} verbleibend · lokal geschätzt aus dem Akkuverlauf</div>}
        <div className="mb-1 text-center text-[12px] text-mut">
          {devInfo ? <>Firmware {devInfo.firmware}{devInfo.api ? ` · API ${devInfo.api}` : ''}</> : 'noch nicht ausgelesen — Ring auslesen'}
        </div>
        <div className="mt-2 border-t border-line pt-1">
          {devInfo?.serial && <Row k="Seriennummer">{devInfo.serial}</Row>}
          {devInfo?.hardware && <Row k="Hardware-ID">{devInfo.hardware}</Row>}
          {devInfo?.code && <Row k="Produktcode">{devInfo.code}{produktDeutung(devInfo.code) ? ` · ${produktDeutung(devInfo.code)}` : ''}</Row>}
          {devInfo && <Row k="Ring-MAC">{devInfo.mac}</Row>}
          {devInfo?.bootloader && <Row k="Bootloader">{devInfo.bootloader}</Row>}
          {devInfo?.bt && <Row k="BT-Version">{devInfo.bt}</Row>}
          {d?.device.battery_mv != null && <Row k="Spannung">{d.device.battery_mv} mV</Row>}
          <Row k="Gespeicherte Records">{recCount.toLocaleString('de-DE')}</Row>
          <Row k="Lese-Zeiger">{cursorRt || '—'}</Row>
        </div>
      </Card>

      {/* ---- Ring-Flugzeugmodus (Ouras echter EnableFlightMode-Befehl) ---------- */}
        <Card title="Ring finden">
          {(() => {
            const r = finden?.rssi ?? null;
            const stufe = r == null ? null : r >= -55 ? 'hier' : r >= -70 ? 'sehr nah' : r >= -85 ? 'in der Nähe' : 'schwach';
            const balken = r == null ? 0 : r >= -55 ? 4 : r >= -70 ? 3 : r >= -85 ? 2 : 1;
            return (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[15px] font-semibold text-tx">{finden?.an ? (stufe ?? 'Suche …') : 'Signalstärke per Bluetooth'}</div>
                    <div className="text-[11px] text-faint">{finden?.an && r != null ? `${r} dBm` : 'schwach · in der Nähe · sehr nah · hier'}</div>
                  </div>
                  <div className="flex items-end gap-0.5" aria-label="Signalstufe">
                    {[1, 2, 3, 4].map((i) => <div key={i} className="w-2 rounded-sm" style={{ height: 6 + i * 5, background: i <= balken ? 'var(--color-readiness)' : '#222a3a' }} />)}
                  </div>
                </div>
                <button onClick={onFinden} disabled={syncing} className="mt-2 w-full rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-50">
                  {finden?.an ? 'Suche beenden' : 'Ring suchen'}
                </button>
                {finden?.msg && <p className="mt-1 text-[11px] text-faint">{finden.msg}</p>}
                {letzterOrt && (
                  <p className="mt-1 text-[11px] leading-snug text-faint">
                    Letzter aufgezeichneter Standort: {new Date(letzterOrt.t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {letzterOrt.hAcc != null ? ` (±${Math.round(letzterOrt.hAcc)} m)` : ''} ·{' '}
                    <a className="underline" href={`https://maps.apple.com/?ll=${letzterOrt.lat.toFixed(5)},${letzterOrt.lon.toFixed(5)}&q=Oura%20Ring`} target="_blank" rel="noreferrer">in Karten öffnen</a>
                  </p>
                )}
                {!letzterOrt && <p className="mt-1 text-[11px] leading-snug text-faint">Kein Standort aufgezeichnet — Standort-Aufzeichnung in den Einstellungen liefert den letzten Verbindungsort.</p>}
              </>
            );
          })()}
        </Card>
      {onFlightMode && (
        <Card title="Flugzeugmodus des Rings">
          {!confirmFlight ? (
            <>
              <p className="mb-2 text-[12px] leading-snug text-mut">
                Trennt das Funkmodul des Rings von jeder App. <b className="text-tx">Dein Ring erfasst und
                speichert weiter</b> — nur die Bluetooth-Verbindung ruht. Spart Ring-Akku, z. B. auf Reisen.
              </p>
              <div className="mb-2 flex items-start gap-2 rounded-xl bg-card2 p-2.5 text-[11.5px] leading-snug text-mut">
                <BatteryCharging size={15} className="mt-0.5 shrink-0 text-activity" />
                <span>Beenden: einfach auf das <b className="text-tx">Ladegerät</b> legen — dann geht Bluetooth
                  sofort wieder an. Falls nicht, endet der Modus nach <b className="text-tx">3 Tagen</b> von
                  selbst. Man kann sich also nicht aussperren.</span>
              </div>
              {flightMsg && <p className="mb-2 text-[12px] leading-snug text-tx">{flightMsg}</p>}
              <button onClick={() => setConfirmFlight(true)} disabled={flightBusy || !keyOk}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-line py-2.5 text-[14px] font-bold text-tx disabled:opacity-40">
                <Plane size={16} /> {flightBusy ? 'Läuft …' : 'Flugzeugmodus aktivieren'}
              </button>
              {!keyOk && <p className="mt-1 text-center text-[11px] text-faint">Erst Ring-Key in „Mein Profil" eintragen.</p>}
            </>
          ) : (
            <>
              <div className="mb-2 flex items-start gap-2 rounded-xl border border-warn bg-card2 p-2.5 text-[12px] leading-snug text-tx">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                <span>Der Ring wird jetzt für bis zu <b>3 Tage</b> von Bluetooth getrennt. Zum vorzeitigen
                  Beenden auf das Ladegerät legen. Fortfahren?</span>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setConfirmFlight(false)} disabled={flightBusy}
                  className="flex-1 rounded-full border border-line py-2.5 text-[14px] font-medium text-mut disabled:opacity-50">
                  Abbrechen
                </button>
                <button onClick={() => { setConfirmFlight(false); onFlightMode(); }} disabled={flightBusy}
                  className="flex-1 rounded-full py-2.5 text-[14px] font-bold disabled:opacity-50"
                  style={{ background: 'var(--color-warn)', color: '#000' }}>
                  {flightBusy ? 'Läuft …' : 'Ja, aktivieren'}
                </button>
              </div>
            </>
          )}
        </Card>
      )}

      {onFullSync && (
        <Card title="Alles neu auslesen">
          <p className="mb-2 text-[12px] leading-snug text-mut">
            Der Ring liefert jedes Ereignis nur EINMAL — nach der Quittung rückt sein Zeiger vor.
            Hat zwischendurch eine andere App (z. B. die offizielle Oura-App) gelesen, fehlen genau
            deren Zeiträume dauerhaft. Das hier setzt den Zeiger auf 0 und holt alles, was der Ring
            noch gespeichert hat. Dauert länger als ein normaler Sync.
          </p>
          <button onClick={onFullSync} disabled={syncing}
            className="w-full rounded-full py-2.5 text-[14px] font-bold disabled:opacity-50"
            style={{ background: 'var(--color-activity)', color: '#000' }}>
            {syncing ? 'Läuft …' : 'Zeiger zurücksetzen & alles auslesen'}
          </button>
        </Card>
      )}
      {onCaptureExt && (
        <Card title="Rohpuffer sichern (Diagnose)">
          <p className="mb-2 text-[12px] leading-snug text-mut">
            Fehlt eine Nacht auch nach „Alles neu auslesen", liegt sie im Ring als „long event".
            Diesen Puffer entschlüsselt Oura nur in einer eigenen Programmbibliothek. Hier wird er
            unverändert als Datei gesichert, damit das Format nachgebaut werden kann. Es wird nur
            gelesen — am Ring ändert sich nichts.
          </p>
          <button onClick={onCaptureExt} disabled={flightBusy || syncing || !keyOk}
            className="w-full rounded-full border border-line py-2.5 text-[14px] font-semibold text-tx disabled:opacity-40">
            {flightBusy ? 'Läuft …' : 'Rohpuffer sichern & teilen'}
          </button>
        </Card>
      )}
      {diag && diag.firstMs && diag.lastMs && (
        <Card title="Zeit-Diagnose">
          <Row k="Zeitraum">
            {new Date(diag.firstMs).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}
            {' – '}
            {new Date(diag.lastMs).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}
          </Row>
          <Row k="Neuester Wert">
            {new Date(diag.lastMs).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </Row>
          <Row k="Zeitanker">{diag.anchors} ({diag.exact} genau)</Row>
          <Row k="Sync-Zeiger">{cursorRt ? cursorRt.toLocaleString('de-DE') : 'nicht gesetzt'}</Row>
          <Row k="Verlauf">{!gaps || gaps.length === 0 ? 'lückenlos ✓' : `${gaps.length} Lücke${gaps.length > 1 ? 'n' : ''}`}</Row>
          {!!gaps?.length && (
            <p className="mt-1 text-[11px] leading-snug text-mut">
              Übersprungen: {gaps.map((g) => `${g.hours.toFixed(1)} h`).join(', ')}. Solche Fenster
              entstehen, wenn zwischendurch eine andere App (z. B. die offizielle Oura-App) den Ring
              ausgelesen und quittiert hat. Beim nächsten Auslesen werden sie automatisch nachgeholt.
            </p>
          )}
          {diag.spreadS > 600 && (
            <p className="mt-1 text-[11px] leading-snug text-warn">
              Die Zeitanker streuen um {Math.round(diag.spreadS / 60)} min — der Ring wurde in
              diesem Zeitraum neu gestartet oder seine Uhr gestellt. Zeitstempel werden lokal
              je Abschnitt aufgelöst.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}

function ResidentTageZeile() {
  const [wert, setWert] = useState<store.ResidentTage | null>(null);
  const [meta, setMeta] = useState(store.getHistoryMeta());
  useEffect(() => { void store.getResidentTage().then(setWert); setMeta(store.getHistoryMeta()); }, []);
  const wahl: store.ResidentTage[] = [21, 35, 60, 'alle'];
  return (
    <div>
      <div className="flex gap-2">
        {wahl.map((w) => (
          <button key={String(w)} onClick={() => { setWert(w); void store.setResidentTage(w); }}
            className={`flex-1 rounded-xl border py-2 text-[13px] ${wert === w ? 'border-acc bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>
            {w === 'alle' ? 'alle' : `${w} Tage`}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        Nur die neuesten Tage werden aus den Rohdaten im Speicher gehalten und laufend neu berechnet; ältere Tage kommen
        unverändert aus dem Archiv-Cache. Weniger Tage = weniger Speicher (1 Tag ≈ 21.000 Records ≈ 15 MB). Gilt ab dem
        nächsten Start. „alle" = altes Verhalten (gesamte Historie im Speicher).
        {meta.modus === 'fenster' && meta.residentStartDay ? ` Aktuell resident ab ${meta.residentStartDay.slice(8)}.${meta.residentStartDay.slice(5, 7)}. · gesamt ${meta.total.toLocaleString('de-DE')} Records.` : ''}
      </p>
    </div>
  );
}

function CoremlEinheitenZeile() {
  const [wert, setWert] = useState<store.CoremlEinheiten | null>(null);
  useEffect(() => { void store.getCoremlEinheiten().then(setWert); }, []);
  const wahl: { k: store.CoremlEinheiten; t: string }[] = [
    { k: 'alle', t: 'Alle (Neural Engine)' }, { k: 'cpu_gpu', t: 'CPU + GPU' }, { k: 'cpu', t: 'Nur CPU' },
  ];
  return (
    <div>
      <div className="flex gap-2">
        {wahl.map((w) => (
          <button key={w.k}
            onClick={() => {
              setWert(w.k);
              // Sofort wirksam: geladene Modelle freigeben, der nächste Aufruf lädt mit den neuen Einheiten.
              void store.setCoremlEinheiten(w.k).then(() => import('./coremlBridge')).then((m) => m.unloadCoreMLModels([])).catch(() => {});
            }}
            className={`flex-1 rounded-xl border py-2 text-[13px] ${wert === w.k ? 'border-acc bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>
            {w.t}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-faint">
        Womit die Oura-Modelle (Schlaf, Atmung, HF-Rekonstruktion …) auf dem iPhone rechnen. Standard „Alle" nutzt die
        Neural Engine. Stürzt die App beim Rechnen ab: auf „CPU + GPU" wechseln und erneut rechnen — der Debug-Bericht
        hält fest, in welcher nativen Stufe und mit welchen Einheiten die App zuletzt starb. Wirkt sofort.
      </p>
    </div>
  );
}

/** „Einstellungen" — Neu berechnen, berechnete Nächte, Sync-Protokoll, löschen. */
function SettingsPanel({ computed, calcBusy, syncing, syncLog, onRecalc, onClear, onExportHistory, onExportComputed, onBack, papierkorb, onRestore, onExportNutzerdaten, onImportNutzerdaten, sicherung, sicherungStat, onSicherungOrdner, onSicherungChange, onSicherungJetzt, notify, onNotifyChange, onHealthExport, zielKcal, onZielKcal, theme, onTheme }: {
  zielKcal?: number | null; onZielKcal?: (kcal: number | null) => void; theme?: store.ThemeWahl; onTheme?: (t: store.ThemeWahl) => void;
  papierkorb: store.PapierkorbInfo | null; onRestore: () => void;
  onExportNutzerdaten: (mitSchluessel: boolean) => void; onImportNutzerdaten: () => void;
  sicherung: SicherungEinstellungen; sicherungStat: SicherungStatus | null;
  onSicherungOrdner: () => void; onSicherungChange: (e: SicherungEinstellungen) => void; onSicherungJetzt: () => void;
  notify: NotifyEinstellungen; onNotifyChange: (e: NotifyEinstellungen) => void;
  onHealthExport: () => void;
  computed: store.ComputedStore; calcBusy: boolean; syncing: boolean; syncLog: string[];
  onRecalc: () => void; onClear: () => void;
  onExportHistory: () => void; onExportComputed: () => void; onBack: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmRecalc, setConfirmRecalc] = useState(false);
  const [mitSchluessel, setMitSchluessel] = useState(false);

  const naechte = Object.keys(computed.nights).length;
  const vollLaufMin = Math.max(1, Math.round((naechte * 12) / 60));
  const fmtDatum = (ms: number) => new Date(ms).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const restTage = papierkorb ? Math.max(0, Math.ceil((papierkorb.at + store.PAPIERKORB_TAGE * 86400_000 - Date.now()) / 86400_000)) : 0;
  return (
    <div>
      <PanelHead title="Einstellungen" onBack={onBack} />
      <Card title="Berechnung">
        <Row k="Berechnete Nächte">{Object.keys(computed.nights).length}</Row>
        {computed.steps && <Row k="Schritt-Fenster">{computed.steps.windows.toLocaleString('de-DE')}</Row>}
        {}
        {!confirmRecalc ? (
          <button onClick={() => setConfirmRecalc(true)} disabled={calcBusy || syncing}
            className="mt-2 w-full rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-50">
            {calcBusy ? 'Rechnet …' : 'Alles neu berechnen'}
          </button>
        ) : (
          <div className="mt-2 rounded-xl border border-line p-3">
            <p className="text-[13px] font-semibold text-tx">Alles neu berechnen?</p>
            <p className="mt-1 text-[11px] leading-snug text-faint">
              Verwirft alle gespeicherten Ergebnisse und rechnet {naechte} Nächte samt Tagen neu — dauert etwa {vollLaufMin} min
              und braucht viel Arbeitsspeicher. Am besten am Ladegerät, App im Vordergrund lassen. Nach einem Import ist das
              nicht nötig: Geändertes wird automatisch nachgerechnet.
            </p>
            <div className="mt-2 flex gap-2">
              <button onClick={() => { setConfirmRecalc(false); onRecalc(); }}
                className="flex-1 rounded-xl bg-card2 py-2 text-[13px] font-semibold text-tx">Ja, alles neu rechnen</button>
              <button onClick={() => setConfirmRecalc(false)}
                className="flex-1 rounded-xl border border-line py-2 text-[13px] text-mut">Abbrechen</button>
            </div>
          </div>
        )}
        <p className="mt-1 text-[11px] leading-snug text-faint">
          Normalerweise nicht nötig: nach jedem Auslesen wird automatisch gerechnet und
          gespeichert. Dieser Knopf verwirft die gespeicherten Ergebnisse und rechnet die
          gesamte Historie neu (am Gerät etwa 12 s je Nacht, Rückfrage mit Dauer-Schätzung).
        </p>
      </Card>
      <Card title="Rohdaten teilen">
        <button onClick={onExportHistory}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-[13px] text-mut">
          <Share2 size={16} /> Rohdaten (Historie)
        </button>
        <button onClick={onExportComputed}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-[13px] text-mut">
          <Share2 size={16} /> Berechnete Werte
        </button>
        <p className="mt-2 text-[11px] leading-snug text-faint">
          Öffnet das iOS-Teilen-Menü (z. B. AirDrop an den Mac). Es wird nichts hochgeladen —
          du wählst selbst, wohin die Datei geht. Deine Daten gehören dir.
        </p>
      </Card>
      <Card title="Im Speicher gehaltene Tage">
        <ResidentTageZeile />
      </Card>
      <Card title="Rechenwerk (CoreML)">
        <CoremlEinheitenZeile />
      </Card>
      <Card title="Aktivitätsziel">
        <div className="flex flex-wrap gap-1.5">
          {[null, 300, 400, 450, 500, 550, 600, 700, 800].map((k) => (
            <button key={String(k)} onClick={() => onZielKcal?.(k)} className={`rounded-full border px-2.5 py-1 text-[12px] ${(zielKcal ?? null) === k ? 'border-transparent bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>{k == null ? 'Automatisch (Oura)' : `${k} kcal`}</button>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-faint">
          Automatisch = Ouras Stufe nach Tagesform (300 / 450 / 550 / 600 kcal). Ein eigenes Ziel verschiebt wie in Ouras App den
          Score-Eingang daily_target (Aktivitäts-Score und Ziel-Ring) — ohne eigenes Ziel bleibt alles Cloud-identisch.
        </p>
      </Card>
      <Card title="Darstellung">
        <div className="flex gap-1.5">
          {(['dunkel', 'hell', 'system'] as store.ThemeWahl[]).map((t) => (
            <button key={t} onClick={() => onTheme?.(t)} className={`flex-1 rounded-xl border py-2 text-[12.5px] ${theme === t ? 'border-transparent bg-card2 font-semibold text-tx' : 'border-line text-mut'}`}>{t === 'dunkel' ? 'Dunkel' : t === 'hell' ? 'Hell' : 'System'}</button>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-snug text-faint">Helle Palette für Karten, Text und Scores; Diagramme behalten ihre Farben.</p>
      </Card>
      <Card title="Erinnerungen">
        {([['akku', 'Ring laden', 'Abends, wenn der Akku unter 20 % liegt (mit geschätzter Restlaufzeit).'],
           ['sync', 'Ring auslesen', 'Wenn 36 Stunden nicht ausgelesen wurde — der Ring puffert nur etwa vier Wochen.'],
           ['bettzeit', 'Bettzeit', '30 Minuten vor deiner üblichen Bettzeit (Mittel der letzten 14 Nächte).']] as const).map(([k, titel, text]) => (
          <label key={k} className="mb-2 flex items-start gap-3">
            <input type="checkbox" className="mt-1" checked={notify[k]} onChange={(ev) => onNotifyChange({ ...notify, [k]: ev.target.checked })} />
            <span><span className="block text-[13px] text-tx">{titel}</span><span className="block text-[11px] leading-snug text-faint">{text}</span></span>
          </label>
        ))}
        <p className="text-[11px] leading-snug text-faint">Lokale Mitteilungen des iPhones, geplant nach jedem Auslesen. Kein Server, kein Hintergrund-Bluetooth.</p>
      </Card>
      <Card title="Apple Health">
        <p className="mb-2 text-[11px] leading-snug text-faint">
          Schreibt Schlafphasen, Ruhepuls, HF im Schlaf, Atemfrequenz, SpO₂, Schritte, aktive Kalorien und erkannte Workouts in Apple Health.
          Ein erneuter Export ersetzt die eigenen Einträge (Sync-IDs), es entstehen keine Duplikate. Gelesen wird nichts.
        </p>
        <button onClick={onHealthExport} disabled={calcBusy || syncing}
          className="w-full rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-50">
          Nach Apple Health exportieren
        </button>
      </Card>
      <Card title="Nutzerdaten sichern">
        <p className="mb-2 text-[11px] leading-snug text-faint">
          Tags, bearbeitete Bettzeiten, bestätigte Aktivitäten, Workout-Korrekturen, Cloud-Stress-Werte und
          Standortspuren stecken nicht in den Rohdaten des Rings — diese Datei ist ihre einzige Sicherung.
        </p>
        <label className="mb-2 flex items-center gap-2 text-[12px] text-mut">
          <input type="checkbox" checked={mitSchluessel} onChange={(e) => setMitSchluessel(e.target.checked)} />
          Ring-Schlüssel und Token mitsichern (nur für den eigenen Gebrauch)
        </label>
        <button onClick={() => onExportNutzerdaten(mitSchluessel)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-[13px] text-mut">
          <Share2 size={16} /> Nutzerdaten sichern
        </button>
        <button onClick={onImportNutzerdaten}
          className="mt-2 w-full rounded-xl border border-line py-2.5 text-[13px] text-mut">
          Nutzerdaten-Sicherung einspielen
        </button>
      </Card>
      <Card title="Automatische Sicherung">
        <p className="mb-2 text-[11px] leading-snug text-faint">
          Legt Nutzerdaten und Rechenstand nach jedem Auslesen in einen Ordner deiner Wahl — iCloud Drive oder „Auf meinem iPhone" —
          und behält je drei Stände. Rohdaten des Rings auf Wunsch täglich dazu (~60 MB, zwei Stände). Gelesen wird nichts.
        </p>
        <button onClick={onSicherungOrdner} className="w-full rounded-xl border border-line py-2.5 text-[13px] text-mut">
          {sicherungStat?.gewaehlt ? `Ordner: ${sicherungStat.ordner ?? '…'} · ändern` : 'Ordner wählen …'}
        </button>
        <label className="mt-2 flex items-center gap-2 text-[12px] text-mut">
          <input type="checkbox" checked={sicherung.aktiv} onChange={(e) => onSicherungChange({ ...sicherung, aktiv: e.target.checked })} />
          Automatisch nach jedem Auslesen
        </label>
        <label className="mt-1 flex items-center gap-2 text-[12px] text-mut">
          <input type="checkbox" checked={sicherung.rohdaten} onChange={(e) => onSicherungChange({ ...sicherung, rohdaten: e.target.checked })} />
          Rohdaten des Rings mitsichern (täglich, ~60 MB)
        </label>
        <label className="mt-1 flex items-center gap-2 text-[12px] text-mut">
          <input type="checkbox" checked={sicherung.mitSchluessel} onChange={(e) => onSicherungChange({ ...sicherung, mitSchluessel: e.target.checked })} />
          Ring-Schlüssel und Token mitsichern (nur für den eigenen Gebrauch)
        </label>
        <button onClick={onSicherungJetzt} disabled={!sicherungStat?.gewaehlt || calcBusy || syncing}
          className="mt-2 w-full rounded-xl border border-line py-2.5 text-[13px] text-mut disabled:opacity-50">
          Jetzt sichern
        </button>
        <p className="mt-2 text-[11px] leading-snug text-faint">
          {sicherungStat?.letzte
            ? `Zuletzt ${new Date(sicherungStat.letzte.zeitMs).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · ${sicherungStat.letzte.dateien.length} Dateien · ${Math.round(sicherungStat.letzte.bytes / 1024 / 1024 * 10) / 10} MB`
            : sicherungStat?.gewaehlt ? 'Noch keine Sicherung geschrieben.' : 'Kein Ordner gewählt.'}
          {sicherung.letzterFehler ? ` · Fehler: ${sicherung.letzterFehler}` : ''}
          {sicherungStat?.gewaehlt && sicherungStat.erreichbar === false ? ' · Ordner derzeit nicht erreichbar.' : ''}
        </p>
      </Card>
      <Card title="Daten">
        {!confirmClear ? (
          <button onClick={() => setConfirmClear(true)}
            className="w-full rounded-xl border border-line py-2.5 text-[13px] text-coral">
            Historie löschen
          </button>
        ) : (
          <div className="rounded-xl border border-coral/40 p-3">
            <p className="text-[13px] font-semibold text-coral">Wirklich löschen?</p>
            <p className="mt-1 text-[11px] leading-snug text-faint">
              Der Ring sendet jedes Ereignis nur einmal — gelöschte Rohdaten kommen nicht zurück. Historie und
              berechnete Werte wandern für {store.PAPIERKORB_TAGE} Tage in den Papierkorb und lassen sich von dort wiederherstellen.
            </p>
            <div className="mt-2 flex gap-2">
              <button onClick={() => { setConfirmClear(false); onClear(); }}
                className="flex-1 rounded-xl bg-coral/20 py-2 text-[13px] font-semibold text-coral">Ja, in den Papierkorb</button>
              <button onClick={() => setConfirmClear(false)}
                className="flex-1 rounded-xl border border-line py-2 text-[13px] text-mut">Abbrechen</button>
            </div>
          </div>
        )}
        {papierkorb && (
          <div className="mt-3 rounded-xl border border-line p-3">
            <p className="text-[12px] text-mut">Papierkorb: Historie vom {fmtDatum(papierkorb.at)} · {(papierkorb.bytes / 1_048_576).toFixed(1)} MB · wird in {restTage} Tagen geleert</p>
            <button onClick={onRestore} className="mt-2 w-full rounded-xl border border-line py-2 text-[13px] text-mut">Wiederherstellen</button>
          </div>
        )}
        <p className="mt-2 text-[11px] leading-snug text-faint">
          Alles bleibt auf diesem iPhone. Kein Server, keine Cloud.
        </p>
      </Card>
      {syncLog.length > 0 && (
        <Card title="Letztes Auslesen">
          <div className="max-h-56 overflow-y-auto rounded-xl bg-[#0d1119] p-2">
            {syncLog.map((l, i) => (
              <div key={i} className="tnum whitespace-pre-wrap break-all text-[10.5px] leading-snug text-faint">{l}</div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

/** „Über" — kurze Einordnung der App. */
function AboutPanel({ onBack }: { onBack: () => void }) {
  return (
    <div>
      <PanelHead title="Über" onBack={onBack} />
      <Card>
        <div className="mb-3 flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-readiness to-sleep">
            <CircleDot size={20} className="text-white" />
          </span>
          <div>
            <div className="text-[16px] font-bold leading-tight">Ring Reader</div>
            <div className="text-[11.5px] text-faint">Cloud-frei · on-device</div>
          </div>
        </div>
        <p className="text-[13px] leading-relaxed text-mut">
          Deine Oura-Ring-Daten, komplett auf dem iPhone: direkt per Bluetooth ausgelesen und
          mit Ouras echten Modellen on-device gerechnet. Kein Server, keine Cloud, kein Oura-Account.
        </p>
        <p className="mt-2 text-[11.5px] leading-snug text-faint">
          Scores und Gesundheitswerte sind Näherungen zur Orientierung — kein Medizinprodukt.
        </p>
      </Card>
    </div>
  );
}
