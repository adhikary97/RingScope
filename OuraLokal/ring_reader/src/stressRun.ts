import type { RingRecord } from './ouraFraming';
import { rmssd } from './ouraAnalysis';
import {
  daytimeSensing, astdEventDetection, binPassesGate, ASTD,
  type StressEvent,
} from './stress';
import { weightedAverage, nightHrvBaseline, type NightRow } from './stBaselines';
import { imputeDhrv } from './dhrv';

const TAG_HRV = 0x5d;
const TAG_IBI = 0x60;
const TAG_ACTIVITY = 0x50;
const TAG_TEMP = 0x46;
const HRV_INTERVAL_MS = 5 * 60_000;
const MET_INTERVAL_MS = 60_000;
const BIN_MS = ASTD.binWidthMs;

export interface NightWindow { bedStartMs: number; bedEndMs: number }
export type NightsInput = Record<string, { sleep: NightWindow | null } | undefined>;

export interface StressDay {

  date: string;
  stressedMin: number;
  restoredMin: number;

  curve: { m: number; v: number }[];
  events: StressEvent[];

  binsTotal: number;
  binsValid: number;

  dhrvBaseline: number | null;
  nightHrvBaseline: number | null;

  baselineApprox: true;
}

export interface StressResultOk {
  status: 'ok';
  source: 'regel-modell';
  days: StressDay[];
}
export type StressOutcome =
  | StressResultOk
  | { status: 'no-data'; message: string };

const dayKey = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sleepDayKey = (t: number): string => dayKey(t + 6 * 3600_000);

const floorBin = (t: number): number => Math.floor(t / BIN_MS) * BIN_MS;

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < xs.length; i++) sum += xs[i];
  return sum / xs.length;
}
function pct10(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(0.1 * (s.length - 1))];
}

interface Sample { tMs: number; rmssd: number }

function extractHrvSamples(records: RingRecord[]): Sample[] {
  const out: Sample[] = [];
  for (const r of records) {
    if (r.tag !== TAG_HRV || r.tEventMs === null || !r.decoded) continue;
    const rm = (r.decoded as Record<string, unknown>).rmssd_ms as number[] | undefined;
    if (!rm || rm.length === 0) continue;
    const n = rm.length;
    for (let i = 0; i < n; i++) {
      const t = r.tEventMs - (n - 1 - i) * HRV_INTERVAL_MS;
      if (rm[i] > 0) out.push({ tMs: t, rmssd: rm[i] });
    }
  }
  out.sort((a, b) => a.tMs - b.tMs);
  return out;
}

function extractHrvFromIbi(records: RingRecord[]): Sample[] {
  const byWin = new Map<number, number[]>();
  for (const r of records) {
    if (r.tag !== TAG_IBI || r.tEventMs === null || !r.decoded) continue;
    const ibis = (r.decoded as Record<string, unknown>).ibi_ms as number[] | undefined;
    if (!ibis || ibis.length < 4) continue;

    const clean: number[] = [];
    for (const v of ibis) if (v >= 500 && v <= 1500) clean.push(v);
    if (clean.length < 4) continue;
    const rm = rmssd(clean);
    if (rm === null || rm <= 0 || rm > 200) continue;
    const win = Math.floor(r.tEventMs / HRV_INTERVAL_MS) * HRV_INTERVAL_MS;
    const arr = byWin.get(win); if (arr) arr.push(rm); else byWin.set(win, [rm]);
  }
  const out: Sample[] = [];
  for (const [win, rms] of byWin.entries()) {
    rms.sort((a, b) => a - b);
    out.push({ tMs: win + HRV_INTERVAL_MS / 2, rmssd: rms[rms.length >> 1] });
  }
  out.sort((a, b) => a.tMs - b.tMs);
  return out;
}

function extractMet(records: RingRecord[]): Sample[] {
  const out: Sample[] = [];
  for (const r of records) {
    if (r.tag !== TAG_ACTIVITY || r.tEventMs === null || !r.decoded) continue;
    const met = (r.decoded as Record<string, unknown>).met as number[] | undefined;
    if (!met || met.length === 0) continue;
    const n = met.length;
    for (let i = 0; i < n; i++) {
      const t = r.tEventMs - (n - 1 - i) * MET_INTERVAL_MS;
      out.push({ tMs: t, rmssd: met[i] });
    }
  }
  out.sort((a, b) => a.tMs - b.tMs);
  return out;
}

function inAnySleep(t: number, windows: NightWindow[]): boolean {
  for (const w of windows) if (t >= w.bedStartMs && t <= w.bedEndMs) return true;
  return false;
}

function extractTemp(records: RingRecord[]): Sample[] {
  const out: Sample[] = [];
  for (const r of records) {
    if (r.tag !== TAG_TEMP || r.tEventMs === null || !r.decoded) continue;
    const t = (r.decoded as Record<string, unknown>).temps_c as number[] | undefined;
    if (t && t.length) out.push({ tMs: r.tEventMs, rmssd: t.reduce((a, b) => a + b, 0) / t.length });
  }
  out.sort((a, b) => a.tMs - b.tMs);
  return out;
}
function extractHrSeries(records: RingRecord[]): Sample[] {
  const out: Sample[] = [];
  for (const r of records) {
    if ((r.tag !== TAG_IBI && r.tag !== 0x80) || r.tEventMs === null || !r.decoded) continue;
    const h = (r.decoded as Record<string, unknown>).hr_bpm as number[] | undefined;
    if (h && h.length) { const s = [...h].sort((a, b) => a - b); out.push({ tMs: r.tEventMs, rmssd: s[s.length >> 1] }); }
  }
  out.sort((a, b) => a.tMs - b.tMs);
  return out;
}
function windowVals(ser: Sample[], endMs: number, spanMs: number, maxN: number): number[] {
  const lo = endMs - spanMs;
  const out: number[] = [];
  for (const s of ser) { if (s.tMs <= lo) continue; if (s.tMs > endMs) break; out.push(s.rmssd); }
  return out.length > maxN ? out.slice(out.length - maxN) : out;
}
function binHrAgg(hrSer: Sample[], binStart: number): number[] | null {
  const inBin: number[] = [];
  for (const s of hrSer) { if (s.tMs < binStart) continue; if (s.tMs >= binStart + BIN_MS) break; inBin.push(s.rmssd); }
  if (!inBin.length) return null;
  inBin.sort((a, b) => a - b);
  return [inBin[0], inBin[inBin.length >> 1], inBin[inBin.length - 1]];
}

export function computeStressFromRecords(records: RingRecord[], nights: NightsInput): StressOutcome {

  const hrv5d = extractHrvSamples(records);
  const hrv = hrv5d.length ? hrv5d : extractHrvFromIbi(records);
  if (hrv.length === 0) {
    return {
      status: 'no-data',
      message: 'Keine Tages-HRV-Daten (0x60/0x5d) in der Historie. Der Ring liefert sie beim Tragen — '
        + 'nach etwas Tragezeit erneut synchronisieren.',
    };
  }
  const met = extractMet(records);
  const tempSer = extractTemp(records);
  const hrSer = extractHrSeries(records);

  const windows: NightWindow[] = [];
  for (const k of Object.keys(nights)) {
    const s = nights[k]?.sleep;
    if (s && s.bedEndMs > s.bedStartMs) windows.push({ bedStartMs: s.bedStartMs, bedEndMs: s.bedEndMs });
  }
  const nightHrvByDay = new Map<string, number>();
  const allNightRmssd: number[] = [];
  for (const w of windows) {
    const inWin: number[] = [];
    for (const s of hrv) {
      if (s.tMs < w.bedStartMs) continue;
      if (s.tMs > w.bedEndMs) break;
      inWin.push(s.rmssd);
    }
    if (inWin.length) {
      nightHrvByDay.set(sleepDayKey(w.bedEndMs), mean(inWin));
      for (const v of inWin) allNightRmssd.push(v);
    }
  }
  const globalNightBaseline = allNightRmssd.length ? mean(allNightRmssd) : null;

  const dayHrv = new Map<string, Sample[]>();
  for (const s of hrv) {
    if (inAnySleep(s.tMs, windows)) continue;
    const k = dayKey(s.tMs);
    (dayHrv.get(k) ?? dayHrv.set(k, []).get(k)!).push(s);
  }
  if (dayHrv.size === 0) {
    return { status: 'no-data', message: 'Tages-HRV vorhanden, aber alle Samples fielen in Schlaffenster.' };
  }

  const sortedDates = [...dayHrv.keys()].sort();
  const dhrvMedianByDay = new Map<string, number>();
  for (const d of sortedDates) dhrvMedianByDay.set(d, median((dayHrv.get(d) ?? []).map((s) => s.rmssd)));

  const nightRows: NightRow[] = [];
  for (const w of windows) {
    const inWin: number[] = [];
    for (const s of hrv) {
      if (s.tMs < w.bedStartMs) continue;
      if (s.tMs > w.bedEndMs) break;
      inWin.push(s.rmssd);
    }
    if (inWin.length) {
      nightRows.push({
        totalSleepS: Math.round((w.bedEndMs - w.bedStartMs) / 1000),
        lowestHr: 60, highestTempC: 34,
        averageHrv: mean(inWin),
      });
    }
  }
  const nightBase = nightHrvBaseline(nightRows);

  const wornDays = new Set<string>(dayHrv.keys());
  for (const s of hrSer) if (!inAnySleep(s.tMs, windows)) wornDays.add(dayKey(s.tMs));

  const allDhrvMed = [...dhrvMedianByDay.values()].filter((v) => Number.isFinite(v) && v > 0);
  const globalDhrv = allDhrvMed.length ? median(allDhrvMed) : null;

  const days: StressDay[] = [];
  for (const date of [...wornDays].sort()) {
    const samples = dayHrv.get(date) ?? [];

    const win = [...dhrvMedianByDay.entries()]
      .filter(([d]) => d <= date).sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14).map(([, v]) => v).filter((v) => Number.isFinite(v) && v > 0);
    const wavg = weightedAverage(win);
    const dhrvBaseline = Number.isFinite(wavg) && wavg > 0 ? wavg
      : samples.length ? median(samples.map((s) => s.rmssd)) : globalDhrv;
    if (dhrvBaseline == null || !Number.isFinite(dhrvBaseline) || dhrvBaseline <= 0) continue;
    const nightHrvBaseline = (Number.isFinite(nightBase) && nightBase > 0 ? nightBase : null)
      ?? nightHrvByDay.get(date) ?? globalNightBaseline ?? dhrvBaseline;

    const dayLoMs = new Date(date + 'T00:00:00').getTime();
    const dayHiMs = dayLoMs + 24 * 3600_000;
    let rangeLo = samples.length ? samples[0].tMs : Infinity;
    let rangeHi = samples.length ? samples[samples.length - 1].tMs : -Infinity;
    for (const s of hrSer) {
      if (s.tMs < dayLoMs || s.tMs >= dayHiMs) continue;
      if (inAnySleep(s.tMs, windows)) continue;
      if (s.tMs < rangeLo) rangeLo = s.tMs;
      if (s.tMs > rangeHi) rangeHi = s.tMs;
    }
    if (!Number.isFinite(rangeLo) || !Number.isFinite(rangeHi) || rangeHi < rangeLo) continue;
    const firstBin = floorBin(rangeLo);
    const lastBin = floorBin(rangeHi);
    const nBins = Math.round((lastBin - firstBin) / BIN_MS) + 1;

    const binSamples: number[][] = Array.from({ length: nBins }, () => []);
    for (const s of samples) {
      const idx = Math.round((floorBin(s.tMs) - firstBin) / BIN_MS);
      if (idx >= 0 && idx < nBins) binSamples[idx].push(s.rmssd);
    }

    const dsaArr: number[] = new Array(nBins);
    const tsArr: number[] = new Array(nBins);
    const curve: { m: number; v: number }[] = [];
    let binsValid = 0;
    let binsImputed = 0;
    const dayStartMs = new Date(date + 'T00:00:00').getTime();

    const dayHr = hrSer.filter((s) => s.tMs >= firstBin && s.tMs <= lastBin + BIN_MS).map((s) => s.rmssd);
    const dayTemp = tempSer.filter((s) => s.tMs >= firstBin && s.tMs <= lastBin + BIN_MS).map((s) => s.rmssd);
    const hrBase = dayHr.length ? pct10(dayHr) : null;
    const tempBase = dayTemp.length ? median(dayTemp) : null;

    for (let b = 0; b < nBins; b++) {
      const binStart = firstBin + b * BIN_MS;
      tsArr[b] = binStart;
      const vals = binSamples[b];
      let dhrvValue: number | null = vals.length ? mean(vals) : null;
      let imputed = false;

      if (dhrvValue == null && hrBase != null && hrBase > 0 && tempBase != null) {
        const end = binStart + BIN_MS;
        const tempW = windowVals(tempSer, end, 30 * 60_000, 30);
        const metW = windowVals(met, end, 60 * 60_000, 60);
        const hrAgg = binHrAgg(hrSer, binStart);
        if (tempW.length && metW.length && hrAgg) {
          const imp = imputeDhrv(
            { tempSkin: tempW, met: metW, hr: hrAgg },
            { dhrv: dhrvBaseline, hr: hrBase, temp: tempBase },
          );
          if (imp != null) { dhrvValue = imp; imputed = true; }
        }
      }
      if (dhrvValue == null) { dsaArr[b] = Number.NaN; continue; }

      const ringMet = binMet(met, binStart);
      if (!binPassesGate(ringMet, dhrvValue, dhrvBaseline, nightHrvBaseline)) {
        dsaArr[b] = Number.NaN;
        continue;
      }
      const dsa = daytimeSensing(dhrvValue, dhrvBaseline, nightHrvBaseline).dsa;
      dsaArr[b] = dsa;
      binsValid++;
      if (imputed) binsImputed++;
      curve.push({ m: Math.round((binStart - dayStartMs) / 60_000), v: dsa });
    }
    void binsImputed;

    const astd = astdEventDetection(dsaArr, tsArr);
    days.push({
      date,
      stressedMin: astd.totalStressedMin,
      restoredMin: astd.totalRestoredMin,
      curve,
      events: astd.events,
      binsTotal: nBins,
      binsValid,
      dhrvBaseline: Math.round(dhrvBaseline * 10) / 10,
      nightHrvBaseline: nightHrvBaseline == null ? null : Math.round(nightHrvBaseline * 10) / 10,
      baselineApprox: true,
    });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  return { status: 'ok', source: 'regel-modell', days };
}

function binMet(met: Sample[], binStart: number): number {
  const lo = binStart, hi = binStart + BIN_MS;
  const vals: number[] = [];
  for (const m of met) {
    if (m.tMs < lo) continue;
    if (m.tMs >= hi) break;
    vals.push(m.rmssd);
  }
  return vals.length ? mean(vals) : 0;
}
