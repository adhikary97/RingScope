import type { DayHead, RingData, EcoreActivityInputs } from './types';
import { ecoreSleepScoreFromNight, sleepInitLimits, sleepContributor, sleepTimingSubscore, SLEEP_BP_STATIC, type EcoreNight, type EcoreSleepResult } from './ecoreSleepScore';
import { actinfoCalculate, type ActinfoOutput, type ActinfoHistoryDay } from './ecoreActinfo';
import {
  activityScoreEndToEnd, actIsRestDay, actHasData, emptyActivityDay,
  ACTIVITY_WEIGHTS, ACTIVITY_LABELS, type ActivityDay, type EcoreActivityResult,
} from './ecoreActivityScore';
import {
  readinessScoreEndToEnd, afWeightedMean, READINESS_W_NORMAL, READINESS_SLOT2W,
  READINESS_LABELS, type EcoreReadinessFull, type EcoreRecoveryInput,
} from './ecoreReadinessScore';
import { newBaselineState, stepBaseline, baselineMeanReal } from './ecoreBaseline';

export const ACTINFO_DEBUG: { metOverride?: (day: string, met: Uint8Array) => Uint8Array; sink?: (day: string, eng: ActinfoOutput) => void } = {};

export type StageSource = 'exact' | 'estimated' | 'none' | 'cloud';

export interface Contributor {
  key: string;
  label: string;

  score: number | null;

  weight: number;

  value: string;

  note?: string;

  estimated?: boolean;
}

export interface ScoreResult {
  score: number | null;

  completeness: number;

  partial: boolean;
  contributors: Contributor[];

  confidence?: Confidence;
  baselineDays?: number;

  exact?: boolean;

  exactNote?: string;

  engine?: ActinfoView;
}

export interface ActinfoView {
  eqM: number; targetM: number; toTargetM: number; activeKcal: number; totalKcal: number; targetKcal: number; targetSteps: number; steps: number;
  sedentaryMin: number; restingMin: number; nonWearMin: number; lowMin: number; medMin: number; highMin: number;
  metMin: [number, number, number, number]; inactive24h: number; alerts: number; avgMet: number; classPer5Min: string; bmr: number;
  distanceAverage: number; vigorousTimeAverage: number; complete: boolean;
}

export interface AllScores {
  sleep: ScoreResult;
  readiness: ScoreResult;
  activity: ScoreResult;
}

export function curve(x: number, pts: [number, number][]): number {
  if (x <= pts[0][0]) return pts[0][1];
  const last = pts[pts.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return last[1];
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

export function robust(xs: number[]): { med: number; sigma: number } | null {
  if (xs.length < 3) return null;
  const med = median(xs);
  const mad = median(xs.map((x) => Math.abs(x - med)));

  return { med, sigma: Math.max(1.4826 * mad, 1e-6) };
}

export function balanceScore(
  value: number, history: number[], direction: 1 | -1,
): number | null {
  const r = robust(history);
  if (!r) return null;
  const z = ((value - r.med) / r.sigma) * direction;
  return Math.round(Math.max(1, Math.min(100, curve(z, [
    [-3, 5], [-2, 25], [-1, 50], [-0.25, 70], [0, 75], [0.5, 85], [1, 92], [2, 100],
  ]))));
}

export type Confidence = 'low' | 'medium' | 'high';

export function blend(absolute: number | null, personal: number | null, days: number):
  { score: number | null; confidence: Confidence } {
  const confidence: Confidence = days < 4 ? 'low' : days >= 21 ? 'high' : 'medium';
  if (absolute === null && personal === null) return { score: null, confidence };
  if (personal === null) return { score: absolute, confidence: 'low' };
  if (absolute === null) return { score: personal, confidence };
  const w = days >= 21 ? 1 : days < 4 ? 0 : (days - 4) / 17;
  return { score: Math.round((1 - w) * absolute + w * personal), confidence };
}

export const CONFIDENCE_TEXT: Record<Confidence, string> = {
  high: 'Gemessen an deiner eigenen Baseline.',
  medium: 'Mischung aus deiner entstehenden Baseline und allgemeinen Richtwerten.',
  low: 'Noch auf allgemeinen Richtwerten — ein paar Tage mehr, dann wird es persönlich.',
};

const r1 = (x: number) => Math.round(x * 10) / 10;
const fmtH = (h: number) => `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`;

function combine(contributors: Contributor[]): ScoreResult {
  const have = contributors.filter((c) => c.score !== null);
  const wTotal = contributors.reduce((s, c) => s + c.weight, 0);
  const wHave = have.reduce((s, c) => s + c.weight, 0);
  if (!wHave) return { score: null, completeness: 0, partial: true, contributors };
  const score = Math.round(
    have.reduce((s, c) => s + c.score! * c.weight, 0) / wHave,
  );
  const completeness = wHave / wTotal;
  return {
    score: Math.max(1, Math.min(100, score)),
    completeness,
    partial: completeness < 0.999 || have.some((c) => c.estimated),
    contributors,
  };
}

export interface SleepInput {

  ageYears?: number;
  totalSleepH: number | null;
  timeInBedH: number | null;
  efficiencyPct: number | null;
  latencyMin: number | null;
  wakeCount: number | null;
  deepH: number | null;
  remH: number | null;
  stageSource: StageSource;
  restlessness: number | null;
  restlessnessHistory: number[];

  midSleepMin: number | null;
}

export function sleepScore(inp: SleepInput): ScoreResult {
  const est = inp.stageSource === 'estimated';
  const limits = inp.ageYears != null && Number.isFinite(inp.ageYears) ? sleepInitLimits(inp.ageYears) : null;
  const cs: Contributor[] = [];

  cs.push({
    key: 'total_sleep', label: 'Gesamtschlaf', weight: 0.35,
    score: inp.totalSleepH === null || !limits ? null : sleepContributor(Math.round(inp.totalSleepH * 60), limits[0]),
    value: inp.totalSleepH === null ? '—' : fmtH(inp.totalSleepH),
    note: 'Altersabhängige Referenzformel',
  });

  cs.push({
    key: 'efficiency', label: 'Effizienz', weight: 0.10,
    score: inp.efficiencyPct === null ? null : sleepContributor(inp.efficiencyPct, SLEEP_BP_STATIC[3]),
    value: inp.efficiencyPct === null ? '—' : `${r1(inp.efficiencyPct)} %`,
    note: 'Referenzformel', estimated: est,
  });

  const restScore = inp.restlessness === null ? null
    : balanceScore(inp.restlessness, inp.restlessnessHistory, -1);
  cs.push({
    key: 'restfulness', label: 'Erholsamkeit', weight: 0.15,
    score: restScore,
    value: inp.restlessness === null ? '—' : `Unruhe ${r1(inp.restlessness * 100) / 100}`,
    note: inp.wakeCount !== null ? `${inp.wakeCount} Wachphasen` : 'Bewegung im Schlaf',
    estimated: est,
  });

  const remPct = inp.remH !== null && inp.totalSleepH ? (inp.remH / inp.totalSleepH) * 100 : null;
  cs.push({
    key: 'rem', label: 'REM-Schlaf', weight: 0.10,
    score: inp.remH === null || !limits ? null : sleepContributor(Math.round(inp.remH * 60), limits[2]),
    value: inp.remH === null ? '—'
      : `${fmtH(inp.remH)}${remPct !== null ? ` (${Math.round(remPct)} %)` : ''}`,
    note: 'Altersabhängige Referenzformel', estimated: est,
  });

  const deepPct = inp.deepH !== null && inp.totalSleepH ? (inp.deepH / inp.totalSleepH) * 100 : null;
  cs.push({
    key: 'deep', label: 'Tiefschlaf', weight: 0.10,
    score: inp.deepH === null || !limits ? null : sleepContributor(Math.round(inp.deepH * 60), limits[1]),
    value: inp.deepH === null ? '—'
      : `${fmtH(inp.deepH)}${deepPct !== null ? ` (${Math.round(deepPct)} %)` : ''}`,
    note: 'Altersabhängige Referenzformel', estimated: est,
  });

  cs.push({
    key: 'latency', label: 'Einschlafdauer', weight: 0.10,
    score: inp.latencyMin === null ? null : sleepContributor(Math.abs(inp.latencyMin - 15), SLEEP_BP_STATIC[4]),
    value: inp.latencyMin === null ? '—' : `${Math.round(inp.latencyMin)} min`,
    note: 'Referenzformel', estimated: est,
  });

  const mid = inp.midSleepMin;
  cs.push({
    key: 'timing', label: 'Rhythmus', weight: 0.10,
    score: mid === null ? null : Math.max(1, sleepTimingSubscore(0, 0, mid)),
    value: mid === null ? '—'
      : `Schlafmitte ${String(Math.floor((((mid % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String(Math.round((((mid % 1440) + 1440) % 1440) % 60)).padStart(2, '0')}`,
    note: 'Referenzformel',
  });

  return combine(cs);
}

function ecoreToScoreResult(eco: EcoreSleepResult, n: EcoreNight): ScoreResult {
  const mid = n.midSleepMin;
  const midStr = mid === null ? '—'
    : `${String(Math.floor((((mid % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String(Math.round((((mid % 1440) + 1440) % 1440) % 60)).padStart(2, '0')}`;
  const c = eco.display;
  const contributors: Contributor[] = [
    { key: 'total_sleep', label: 'Gesamtschlaf', weight: 0.35, score: c[0],
      value: n.totalSleepH === null ? '—' : fmtH(n.totalSleepH), note: 'Ouras Formel · 35 %' },
    { key: 'rem', label: 'REM-Schlaf', weight: 0.10, score: c[1],
      value: n.remH === null ? '—' : fmtH(n.remH), note: '10 %' },
    { key: 'deep', label: 'Tiefschlaf', weight: 0.10, score: c[2],
      value: n.deepH === null ? '—' : fmtH(n.deepH), note: '10 %' },
    { key: 'efficiency', label: 'Effizienz', weight: 0.10, score: c[3],
      value: n.efficiencyPct === null ? '—' : `${r1(n.efficiencyPct)} %`, note: '10 %' },
    { key: 'latency', label: 'Einschlafdauer', weight: 0.10, score: c[4],
      value: n.latencyMin === null ? '—' : `${Math.round(n.latencyMin)} min`, note: 'ideal 15 min · 10 %' },
    { key: 'restfulness', label: 'Erholsamkeit', weight: 0.15, score: c[5],
      value: 'genähert', note: 'ohne Bewegungs-Rohdaten geschätzt · 15 %', estimated: true },
    { key: 'timing', label: 'Rhythmus', weight: 0.10, score: c[6],
      value: `Schlafmitte ${midStr}`, note: 'Optimal 02:15–03:30 · 10 %' },
  ];

  return {
    score: Math.max(1, Math.min(100, eco.score)),
    completeness: 1,
    partial: true,
    contributors,
    exact: true,
    exactNote: 'Referenzformel · Erholsamkeit (15 %) als Effizienz-Proxy',
  };
}

export interface ReadinessInput {
  restingHr: number | null;
  restingHrHistory: number[];
  hrv: number | null;
  hrvHistory: number[];
  tempDeviationC: number | null;

  nocturnalHrDip: number | null;
  hrvRecoverySlope: number | null;
  sleepScoreToday: number | null;
  sleepScoreYesterday: number | null;

  sleepHistoryH: number[];
  activityScoreYesterday: number | null;

  activityHistoryMin: number[];
  activeMinToday: number | null;
}

export function readinessScore(inp: ReadinessInput): ScoreResult {
  const cs: Contributor[] = [];

  const rhrDays = inp.restingHrHistory.length;
  const rhr = inp.restingHr === null ? { score: null, confidence: 'low' as Confidence }
    : blend(
      Math.round(curve(inp.restingHr, [
        [38, 100], [45, 95], [50, 88], [55, 78], [60, 66], [68, 48], [78, 28], [90, 10],
      ])),
      balanceScore(inp.restingHr, inp.restingHrHistory, -1),
      rhrDays,
    );
  cs.push({
    key: 'resting_hr', label: 'Ruhepuls', weight: 0.20, score: rhr.score,
    value: inp.restingHr === null ? '—' : `${r1(inp.restingHr)} bpm`,
    note: CONFIDENCE_TEXT[rhr.confidence],
  });

  const hrvDays = inp.hrvHistory.length;
  const hrvB = inp.hrv === null ? { score: null, confidence: 'low' as Confidence }
    : blend(
      Math.round(curve(inp.hrv, [
        [10, 15], [20, 35], [30, 55], [45, 75], [60, 88], [80, 97], [110, 100],
      ])),
      balanceScore(inp.hrv, inp.hrvHistory, 1),
      hrvDays,
    );
  cs.push({
    key: 'hrv_balance', label: 'HRV-Balance', weight: 0.20, score: hrvB.score,
    value: inp.hrv === null ? '—' : `${r1(inp.hrv)} ms`,
    note: CONFIDENCE_TEXT[hrvB.confidence],
  });

  cs.push({
    key: 'body_temp', label: 'Körpertemperatur', weight: 0.15,
    score: inp.tempDeviationC === null ? null : Math.round(curve(Math.abs(inp.tempDeviationC), [
      [0, 100], [0.15, 98], [0.3, 90], [0.5, 74], [0.8, 52], [1.2, 30], [2, 10],
    ])),
    value: inp.tempDeviationC === null ? '—'
      : `${inp.tempDeviationC >= 0 ? '+' : ''}${r1(inp.tempDeviationC * 100) / 100} °C`,
    note: 'Abweichung von deiner Baseline',
  });

  const dipPart = inp.nocturnalHrDip === null ? null : curve(inp.nocturnalHrDip, [
    [-5, 20], [0, 40], [4, 62], [8, 80], [12, 92], [18, 100], [30, 100],
  ]);
  const slopePart = inp.hrvRecoverySlope === null ? null : curve(inp.hrvRecoverySlope, [
    [-20, 25], [-8, 50], [0, 70], [5, 85], [12, 96], [25, 100],
  ]);
  const recParts = [dipPart, slopePart].filter((x): x is number => x !== null);
  cs.push({
    key: 'recovery_index', label: 'Erholungs-Index', weight: 0.15,
    score: recParts.length ? Math.round(recParts.reduce((a, b) => a + b, 0) / recParts.length) : null,
    value: inp.nocturnalHrDip === null ? '—' : `Puls −${r1(inp.nocturnalHrDip)} bpm nachts`,
    note: inp.hrvRecoverySlope !== null
      ? `HRV-Verlauf ${inp.hrvRecoverySlope >= 0 ? '+' : ''}${r1(inp.hrvRecoverySlope)} ms` : undefined,
  });

  cs.push({
    key: 'sleep', label: 'Schlaf', weight: 0.10,
    score: inp.sleepScoreToday,
    value: inp.sleepScoreToday === null ? '—' : `Score ${inp.sleepScoreToday}`,
    note: 'letzte Nacht',
  });

  cs.push({
    key: 'previous_night', label: 'Vornacht', weight: 0.05,
    score: inp.sleepScoreYesterday,
    value: inp.sleepScoreYesterday === null ? '—' : `Score ${inp.sleepScoreYesterday}`,
  });

  let balance: number | null = null; let debtH = 0;
  if (inp.sleepHistoryH.length >= 3) {
    const recent = inp.sleepHistoryH.slice(-14);
    debtH = recent.reduce((s, h) => s + (8 - h), 0);
    balance = Math.round(curve(debtH, [
      [-8, 92], [-3, 100], [0, 100], [3, 92], [6, 80], [10, 62], [16, 40], [25, 18],
    ]));
  }
  cs.push({
    key: 'sleep_balance', label: 'Schlafbilanz', weight: 0.05,
    score: balance,
    value: balance === null ? '—'
      : `${debtH > 0 ? 'Defizit' : 'Überschuss'} ${fmtH(Math.abs(debtH))}`,
    note: 'letzte 14 Nächte',
  });

  cs.push({
    key: 'prev_day_activity', label: 'Aktivität gestern', weight: 0.05,
    score: inp.activityScoreYesterday,
    value: inp.activityScoreYesterday === null ? '—' : `Score ${inp.activityScoreYesterday}`,
  });

  let actBal: number | null = null;
  if (inp.activityHistoryMin.length >= 3 && inp.activeMinToday !== null) {
    const r = robust(inp.activityHistoryMin);
    if (r) {
      const z = (inp.activeMinToday - r.med) / r.sigma;

      actBal = Math.round(curve(z, [
        [-3, 45], [-1.5, 65], [-0.5, 85], [0.3, 100], [1.2, 88], [2.5, 62], [4, 35],
      ]));
    }
  }
  cs.push({
    key: 'activity_balance', label: 'Aktivitätsbilanz', weight: 0.05,
    score: actBal,
    value: inp.activeMinToday === null ? '—' : `${inp.activeMinToday} aktive min`,
    note: 'gegen deine Wochennorm',
  });

  const out = combine(cs);
  out.confidence = hrvB.confidence;
  out.baselineDays = Math.max(rhrDays, hrvDays);
  return out;
}

export interface ActivityInput {
  activeMin: number | null;
  sedentaryMin: number | null;
  activeKcal: number | null;

  targetKcal: number | null;
  metPeak: number | null;

  movingHours: number | null;
  trackedHours: number | null;

  weekActiveMin: number[];
}

export function activityScore(inp: ActivityInput): ScoreResult {
  const cs: Contributor[] = [];

  cs.push({
    key: 'stay_active', label: 'Aktiv bleiben', weight: 0.25,
    score: inp.sedentaryMin === null ? null : Math.round(curve(inp.sedentaryMin, [
      [180, 100], [300, 96], [420, 86], [540, 72], [660, 55], [780, 38], [960, 18],
    ])),
    value: inp.sedentaryMin === null ? '—'
      : `${fmtH(inp.sedentaryMin / 60)} sitzend`,
    note: 'Unter 7 h sitzend ist gut',
  });

  const hourly = inp.movingHours !== null && inp.trackedHours
    ? (inp.movingHours / Math.max(1, inp.trackedHours)) * 100 : null;
  cs.push({
    key: 'move_every_hour', label: 'Stündlich bewegen', weight: 0.15,
    score: hourly === null ? null : Math.round(curve(hourly, [
      [20, 15], [40, 40], [55, 60], [70, 80], [82, 93], [90, 100],
    ])),
    value: inp.movingHours === null ? '—'
      : `${inp.movingHours} von ${inp.trackedHours} Stunden`,
  });

  const ratio = inp.activeKcal !== null && inp.targetKcal ? inp.activeKcal / inp.targetKcal : null;
  cs.push({
    key: 'daily_target', label: 'Tagesziel', weight: 0.25,
    score: ratio === null ? null : Math.round(curve(ratio, [
      [0, 5], [0.3, 32], [0.55, 58], [0.75, 76], [0.9, 90], [1, 100], [1.6, 100], [2.2, 92],
    ])),
    value: inp.activeKcal === null ? '—'
      : `${inp.activeKcal} von ${inp.targetKcal ?? '?'} kcal`,
  });

  let freq: number | null = null; let freqDays = 0;
  if (inp.weekActiveMin.length >= 2) {
    freqDays = inp.weekActiveMin.filter((m) => m >= 30).length;
    const per7 = (freqDays / inp.weekActiveMin.length) * 7;
    freq = Math.round(curve(per7, [[0, 10], [1, 35], [2, 58], [3, 78], [4, 92], [5, 100], [7, 100]]));
  }
  cs.push({
    key: 'training_frequency', label: 'Trainingshäufigkeit', weight: 0.15,
    score: freq,
    value: inp.weekActiveMin.length >= 2 ? `${freqDays} Tage aktiv` : '—',
    note: 'letzte 7 Tage, ≥ 30 min',
  });

  let vol: number | null = null; let weekMin = 0;
  if (inp.weekActiveMin.length >= 2) {
    weekMin = inp.weekActiveMin.reduce((a, b) => a + b, 0) + (inp.activeMin ?? 0);
    vol = Math.round(curve(weekMin, [
      [0, 8], [60, 30], [120, 52], [180, 72], [250, 88], [350, 100], [700, 100], [900, 88],
    ]));
  }
  cs.push({
    key: 'training_volume', label: 'Trainingsvolumen', weight: 0.20,
    score: vol,
    value: inp.weekActiveMin.length >= 2 ? `${weekMin} min diese Woche` : '—',
    note: inp.metPeak !== null ? `Spitze ${r1(inp.metPeak)} MET` : undefined,
  });

  return combine(cs);
}

function dayBefore(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(y, m - 1, d);
  t.setDate(t.getDate() - n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function toActivityDay(i: EcoreActivityInputs | undefined): ActivityDay {
  if (!i) return emptyActivityDay();
  return {
    targetProgress: i.target_progress, dailyTarget: i.daily_target,
    inactiveMinutes: i.inactive_minutes, metMinMedium: i.met_min_medium,
    metMinHigh: i.met_min_high, inactivityAlerts: i.inactivity_alerts,
    targetReference: i.target_reference, minutesMedium: i.minutes_medium,
    minutesHigh: i.minutes_high, goalMetFlag: i.goal_met_flag,
  };
}

function ecoreActivityToScoreResult(
  res: EcoreActivityResult, today: ActivityDay, history: ActivityDay[],
  approx: string[],
): ScoreResult {
  const win = history.slice(3).concat([today]);
  let restDays = 0;
  for (let i = 0; i < win.length; i++) if (actIsRestDay(win[i])) restDays++;
  let since = 1;
  for (let i = history.length - 1; i >= 0; i--) { if (actIsRestDay(history[i])) break; since++; }
  const volume = today.metMinMedium + today.metMinHigh;
  const vals = [
    `${today.targetProgress} von ${today.dailyTarget} kcal`,
    `${today.inactiveMinutes} min inaktiv`,
    `${today.inactivityAlerts} Alarme`,
    `${today.minutesMedium + today.minutesHigh} min Training`,
    `${volume} MET-min heute`,
    `${restDays} in 7 Tagen`,
    since > 9 ? 'länger als 9 Tage' : `${since} Tage`,
  ];
  const notes = [
    'Ziel aus dem Grundumsatz genähert · 25 %', 'wache Minuten unter 1,5 MET · 15 %',
    'aus Bewegungslücken genähert · 10 %', 'Schwellen aus Alter/Geschlecht · 10 %',
    'recency-gewichtete Woche · 15 %', 'Referenz genähert · 10 %', 'Referenz genähert · 15 %',
  ];
  const estimated = [true, false, true, false, false, true, true];
  const contributors: Contributor[] = ACTIVITY_LABELS.map((label, i) => ({
    key: `act${i}`, label, weight: ACTIVITY_WEIGHTS[i] / 100,
    score: Math.round(res.raw[i]), value: vals[i], note: notes[i], estimated: estimated[i],
  }));
  return {
    score: Math.max(1, Math.min(100, res.score)),
    completeness: 1, partial: true, contributors, exact: true,
    exactNote: approx.length
      ? `Ouras Formel · genähert: ${approx.join(', ')}` : 'Ouras Formel',
  };
}

function ecoreReadinessToScoreResult(
  res: EcoreReadinessFull, inp: EcoreRecoveryInput, tempDevC: number | null,
): ScoreResult {
  const c = res.contributors;
  const sleepMeanH = inp.sleepMinutes14d.length
    ? Math.round((afWeightedMean(inp.sleepMinutes14d) / 60) * 10) / 10 : null;
  const eqMeanKm = inp.eqDistance14d.length
    ? Math.round((afWeightedMean(inp.eqDistance14d) * 8) / 100) / 10 : null;
  const vals = [
    inp.sleepScore == null ? '—' : `Schlaf-Score ${inp.sleepScore}`,
    sleepMeanH == null ? '—' : `Ø ${sleepMeanH} h (14 Tage)`,
    inp.prevVigorousMin == null ? '—' : `gestern ${inp.prevVigorousMin} min ab moderat`,
    eqMeanKm == null ? '—' : `Ø ${eqMeanKm} km/Tag`,
    inp.restingHr == null ? '—' : `${r1(inp.restingHr)} bpm`,
    tempDevC == null ? '—' : `${tempDevC >= 0 ? '+' : ''}${Math.round(tempDevC * 100) / 100} °C`,
    inp.rhrTimeMin == null ? '—' : `${inp.rhrTimeMin} min vor dem Aufwachen`,
    inp.hrvRmssdMs == null ? '—' : `${r1(inp.hrvRmssdMs)} ms`,
    'im Ring abgeschaltet',
  ];
  const notes = [
    'Baseline 90 ± 10', 'Baseline 506 − 1,77 · Alter min', 'mehr Last gestern kostet Punkte',
    'Optimum bei 75 % des Mittels', 'Baseline 60 ± 20 bpm',
    'Anker 36,70 ± 0,50 °C · wirkt nur als Abwertung', 'Baseline 360 ± 60 min',
    'Baseline log₂(RMSSD)·100 = 550 ± 250', 'Gewicht 0 — auch bei Oura aus',
  ];

  const estimated = [false, false, true, true, false, false, true, false, false];
  const contributors: Contributor[] = READINESS_LABELS.map((label, i) => ({
    key: `rdy${i}`, label, weight: READINESS_W_NORMAL[READINESS_SLOT2W[i]],
    score: c[i] >= 1 ? c[i] : null, value: c[i] >= 1 ? vals[i] : '—',
    note: notes[i], estimated: estimated[i],
  }));
  const wHave = contributors.reduce((s, x) => s + (x.score !== null ? x.weight : 0), 0);
  return {
    score: Math.max(1, Math.min(100, res.score)),
    completeness: Math.min(1, wHave), partial: true, contributors, exact: true,
    exactNote: res.seedBaselines
      ? 'Ouras Formel · Baselines noch nicht personalisiert — mit mehr Historie genauer'
      : 'Ouras Formel',
  };
}

export function aktivitaetsZiel(input: {
  nativeKcal?: number | null; nativeMeter?: number | null;
  operatorKcal?: number | null; bmrKcal?: number | null;
}): { kcal: number | null; meter: number | null } {
  const positive = (v: number | null | undefined): number | null =>
    v != null && Number.isFinite(v) && v > 0 ? v : null;
  const bmr = positive(input.bmrKcal);
  return {
    kcal: positive(input.nativeKcal) ?? positive(input.operatorKcal) ?? (bmr === null ? null : Math.round(bmr * 0.35)),
    meter: positive(input.nativeMeter),
  };
}

export function computeAllScores(
  days: Record<string, RingData>,
  index: DayHead[],
  opts: { bmrKcal?: number | null; age?: number; female?: boolean; weightKg?: number; sriByDay?: Record<string, number>; zielKcal?: number | null } = {},
): Record<string, AllScores> {

  const engineOut: Record<string, ActinfoOutput> = {};

  const langzeitBaseline = (out: Record<string, ActinfoOutput>, k: string) => {
    const ks = Object.keys(out).filter((x) => x < k).sort().slice(-90);
    if (ks.length < 7) return null;
    const stat = (f: (o: ActinfoOutput) => number, floor: number) => {
      let s = 0; for (const x of ks) s += f(out[x]); const m = s / ks.length;
      let v = 0; for (const x of ks) { const d = f(out[x]) - m; v += d * d; }
      return { mean: m, dev: Math.max(floor, Math.sqrt(v / ks.length)) };
    };
    const eq = stat((o) => o.equivalentWalkingDistanceInMeters / 8, 250);
    const vig = stat((o) => o.vigorousActivityTimeInMinutes, 2);
    const sed = stat((o) => o.sedentaryTimeInMinutes, 90);
    return { eqMean: eq.mean, eqDev: eq.dev, vigMean: vig.mean, vigDev: vig.dev, sedMean: sed.mean, sedDev: sed.dev };
  };
  const heuteAkt = (() => { const t = new Date(Date.now() - 4 * 3600_000); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; })();
  const keys = Object.keys(days).sort();
  const out: Record<string, AllScores> = {};
  const age = opts.age ?? 25;

  const gender = opts.female ? 1 : 2;

  const actDay = (key: string): ActivityDay => toActivityDay(days[key]?.activity.ecore_inputs);
  const sleepMinOf = (key: string): number => {
    const d = days[key];
    const h = d?.sleep.total_sleep_h ?? d?.sleep.total_h ?? null;
    return h ? Math.round(h * 60) : 0;
  };
  const eqDistOf = (key: string): number => days[key]?.insights?.eq_distance_8m ?? 0;

  const hrvHist: number[] = [];
  const rhrHist: number[] = [];
  const restHist: number[] = [];
  const sleepHist: number[] = [];
  const activeHist: number[] = [];
  const sleepScoreHist: number[] = [];
  const rhrTimeHist: number[] = [];

  const bstate = newBaselineState(age);
  let prevSleep: number | null = null;
  let prevActivity: number | null = null;

  for (const k of keys) {
    const d = days[k];
    const ins = d.insights ?? {};
    const st = d.sleep.stages_h;
    const stageSource: StageSource = d.sleep.stages_exact ? 'exact'
      : (d.sleep.stage_source ?? (st.deep > 0 || st.rem > 0 ? 'estimated' : 'none'));
    const total = d.sleep.total_sleep_h ?? d.sleep.total_h;

    let midSleep: number | null = null;
    if (d.sleep.bedtime && total) {
      const [bh, bm] = d.sleep.bedtime.split(':').map(Number);
      let start = bh * 60 + bm;
      if (start > 720) start -= 1440;
      midSleep = start + (total * 60) / 2;
    }

    const sl = sleepScore({
      ageYears: opts.age,
      totalSleepH: total,
      timeInBedH: d.sleep.total_h,
      efficiencyPct: d.sleep.efficiency ?? null,
      latencyMin: d.sleep.latency_min ?? null,
      wakeCount: d.sleep.wake_count ?? null,
      deepH: stageSource === 'none' ? null : st.deep,
      remH: stageSource === 'none' ? null : st.rem,
      stageSource,
      restlessness: ins.restlessness ?? null,
      restlessnessHistory: [...restHist],
      midSleepMin: midSleep,
    });

    const ecoNight: EcoreNight = {
      totalSleepH: d.sleep.total_sleep_h ?? total,
      timeInBedH: d.sleep.total_h,
      remH: stageSource === 'none' ? null : st.rem,
      deepH: stageSource === 'none' ? null : st.deep,
      latencyMin: d.sleep.latency_min ?? null,
      midSleepMin: midSleep,
      wakeCount: d.sleep.wake_count ?? null,
      wasoMin: d.sleep.waso_min ?? null,
      efficiencyPct: d.sleep.efficiency ?? null,
    };
    const eco = ecoreSleepScoreFromNight(ecoNight, { age });

    const slDisplay = stageSource === 'none'
      ? { ...sl, score: null, exact: false }
      : (eco ? ecoreToScoreResult(eco, ecoNight) : sl);

    const ac = activityScore({
      activeMin: d.activity.active_min,
      sedentaryMin: d.activity.sedentary_min,
      activeKcal: ins.active_kcal ?? null,
      targetKcal: aktivitaetsZiel({ operatorKcal: opts.zielKcal, bmrKcal: opts.bmrKcal }).kcal,
      metPeak: d.activity.met_peak ?? null,
      movingHours: d.activity.moving_hours ?? null,

      trackedHours: d.activity.moving_hours != null ? 16 : null,
      weekActiveMin: activeHist.slice(-7),
    });

    const rd = readinessScore({
      restingHr: d.readiness.resting_hr_bpm,
      restingHrHistory: [...rhrHist],
      hrv: d.readiness.hrv_rmssd_ms,
      hrvHistory: [...hrvHist],
      tempDeviationC: d.readiness.temp_deviation_c,
      nocturnalHrDip: ins.nocturnal_hr_dip_bpm ?? null,
      hrvRecoverySlope: ins.hrv_recovery_slope_ms ?? null,
      sleepScoreToday: sl.score,
      sleepScoreYesterday: prevSleep,
      sleepHistoryH: [...sleepHist],
      activityScoreYesterday: prevActivity,
      activityHistoryMin: activeHist.slice(-7),
      activeMinToday: d.activity.active_min,
    });

    const tempDev = d.readiness.temp_deviation_c;
    const sleep14: number[] = []; const eq14: number[] = [];
    for (let i = 13; i >= 0; i--) {
      const key = i === 0 ? k : dayBefore(k, i);
      sleep14.push(sleepMinOf(key)); eq14.push(eqDistOf(key));
    }

    const enough = (xs: number[]): number[] => {
      let n = 0;
      for (let i = 0; i < xs.length; i++) if (xs[i] >= 1) n++;
      return n >= 3 ? xs : [];
    };
    const prevKey = dayBefore(k, 1);
    const prev = days[prevKey];
    const prevIn = prev?.activity.ecore_inputs;

    const prevOk = !!prevIn && prevIn.coverage >= 0.33;

    const PB_GATE = 4;
    const avg = (a: number[]): number | undefined => {
      const s = a.slice(-14);
      if (s.length < PB_GATE) return undefined;
      let sum = 0; for (let i = 0; i < s.length; i++) sum += s[i];
      return sum / s.length;
    };
    const hrvLog2 = hrvHist.map((v) => Math.log2(v) * 100);
    const personalMeans = {
      sleepScore: avg(sleepScoreHist),
      restingHr: avg(rhrHist),
      rhrTimeMin: avg(rhrTimeHist),
      hrvLog2x100: avg(hrvLog2),
    };

    const RHR_DEV_GATE = 10, RHR_DEV_FLOOR = 3;
    const rhrWin = rhrHist.slice(-14);
    let rhrDev: number | undefined;
    if (rhrWin.length >= RHR_DEV_GATE) {
      const srt = [...rhrWin].sort((a, b) => a - b);
      const med = (xs: number[]): number => {
        const n = xs.length; return n % 2 ? xs[(n - 1) / 2] : (xs[n / 2 - 1] + xs[n / 2]) / 2;
      };
      const m = med(srt);
      const mad = med([...rhrWin.map((x) => Math.abs(x - m))].sort((a, b) => a - b));
      rhrDev = Math.max(RHR_DEV_FLOOR, 1.4826 * mad);
    }
    const personalDevs = rhrDev == null ? undefined : { restingHr: rhrDev };
    const recIn: EcoreRecoveryInput = {
      age,
      sleepScore: slDisplay.score,
      sleepMinutes14d: enough(sleep14),
      eqDistance14d: enough(eq14),
      prevEqDistance: prevOk ? (prev?.insights?.eq_distance_8m ?? null) : null,

      prevVigorousMin: prevOk ? (engineOut[dayBefore(k, 1)]?.vigorousActivityTimeInMinutes ?? prevIn!.minutes_high) : null,
      prevSedentaryMin: prevOk ? (engineOut[dayBefore(k, 1)]?.sedentaryTimeInMinutes ?? prevIn!.inactive_minutes) : null,
      langzeit: langzeitBaseline(engineOut, k),
      restingHr: d.readiness.resting_hr_bpm,

      tempC100: d.sleep.highest_temp_c != null && d.sleep.highest_temp_c > 0 ? Math.round(d.sleep.highest_temp_c * 100)
        : tempDev === null ? null : Math.round((36.70 + tempDev) * 100),
      rhrTimeMin: ins.rhr_time_min ?? null,
      hrvRmssdMs: d.readiness.hrv_rmssd_ms,

      hrvTrendLog2x100: (() => {
        const xs = hrvHist.slice(-13).concat(d.readiness.hrv_rmssd_ms != null && d.readiness.hrv_rmssd_ms > 0 ? [d.readiness.hrv_rmssd_ms] : []);
        if (xs.length < 4) return null;
        const logs: number[] = []; for (let i = 0; i < xs.length; i++) logs.push(Math.log2(xs[i]) * 100);
        return afWeightedMean(logs);
      })(),
      personalMeans,
      personalDevs,
      baselines: { meanRaw: [...bstate.meanRaw], devRaw: [...bstate.devRaw] },
      sri: opts.sriByDay?.[k] ?? null,
    };
    const resRdy = readinessScoreEndToEnd(recIn);

    let nHave = 0; let wHave = 0;
    for (let i = 0; i < 9; i++) {
      if (resRdy.contributors[i] >= 1) { nHave++; wHave += READINESS_W_NORMAL[READINESS_SLOT2W[i]]; }
    }
    const rdDisplay = nHave >= 3 && wHave >= 0.5 && resRdy.score > 0
      ? ecoreReadinessToScoreResult(resRdy, recIn, tempDev) : rd;

    let acDisplay = ac;

    const ai = d.activity.actinfo;
    let engineHit = false;
    if (ai && ai.lastMin >= 0) {
      const [y, mo, da] = k.split('-').map(Number);
      const t0 = new Date(y, mo - 1, da, 4, 0);
      const prevMet = days[dayBefore(k, 1)]?.activity.actinfo?.met;
      const histKeys = Array.from({ length: 9 }, (_, i) => dayBefore(k, 9 - i));
      const last7 = histKeys.map((hk) => engineOut[hk]).filter((x): x is ActinfoOutput => !!x).slice(-7);

      const distAvg = last7.length ? Math.round(last7.reduce((a, o) => a + o.equivalentWalkingDistanceInMeters, 0) / last7.length) : 8000;
      const vigAvg = last7.length ? Math.round(last7.reduce((a, o) => a + o.vigorousActivityTimeInMinutes, 0) / last7.length) : 20;
      const history: ActinfoHistoryDay[] = histKeys.map((hk) => {
        const o = engineOut[hk];
        if (!o) return { eqDistance: 0, eqDistanceTarget: 0, eqDistanceAverage: 0, moderateMetMinutes: 0, vigorousMetMinutes: 0, sedentaryTimeMinutes: 0, moderateTimeMinutes: 0, vigorousTimeMinutes: 0, sitAlerts: 0, targetReached: 0 };
        return {
          eqDistance: o.equivalentWalkingDistanceInMeters, eqDistanceTarget: o.targetDistanceInMeters, eqDistanceAverage: o.distanceAverageUsed ?? 8000,
          moderateMetMinutes: o.metMinModerateActivity, vigorousMetMinutes: o.metMinVigorousActivity, sedentaryTimeMinutes: o.sedentaryTimeInMinutes,
          moderateTimeMinutes: o.moderateActivityTimeInMinutes, vigorousTimeMinutes: o.vigorousActivityTimeInMinutes, sitAlerts: o.inactivityAlertCount,
          targetReached: o.equivalentWalkingDistanceInMeters >= o.targetDistanceInMeters ? 1 : 2,
        };
      });
      const complete = k < heuteAkt || ai.lastMin >= 1439;
      const eng = actinfoCalculate({
        dayStartUtcS: Math.round(t0.getTime() / 1000), tzMin: -t0.getTimezoneOffset(), readiness: rdDisplay.score ?? 80, sitAlerts: ai.alerts,
        metCount: Math.min(1440, ai.lastMin + 1), ringMet: ACTINFO_DEBUG.metOverride ? ACTINFO_DEBUG.metOverride(k, Uint8Array.from(ai.met)) : Uint8Array.from(ai.met), previousDayMet: prevMet ? Uint8Array.from(prevMet) : null,
        stepCount: Math.round(d.insights?.steps ?? 0), isCompletedDay: complete, distanceAverage: distAvg, vigorousTimeAverage: vigAvg, history,
        sleepPeriods: ai.sleeps.map((w) => ({ bedtimeStartS: Math.round(w.s / 1000), bedtimeEndS: Math.round(w.e / 1000) })),

        user: { age, weightKg: opts.weightKg ?? 75, gender, targetType: 0, targetMultiplier: 100 },
      });
      eng.distanceAverageUsed = distAvg;
      engineOut[k] = eng;
      ACTINFO_DEBUG.sink?.(k, eng);
      const resAct: EcoreActivityResult = { score: eng.score, scoreExact: eng.scoreTotalFx / 100, totalFx: eng.scoreTotalFx, raw: eng.scoreRaw, display: [] };
      acDisplay = ecoreActivityToScoreResult(resAct, eng.today, eng.history9, []);
      const cv = acDisplay.contributors;
      if (cv.length >= 7) {
        cv[0].value = `${eng.equivalentWalkingDistanceInMeters.toLocaleString('de-DE')} von ${eng.targetDistanceInMeters.toLocaleString('de-DE')} m`;
        cv[1].value = `${eng.inactive24h} min inaktiv (24 h)`;
        cv[2].value = `${eng.inactivityAlertCount} Alarme`;
        cv[3].value = `${eng.moderateActivityTimeInMinutes + eng.vigorousActivityTimeInMinutes} min Training`;
        cv[4].value = `${eng.metMinModerateActivity + eng.metMinVigorousActivity} MET-min heute`;
        for (const x of cv) { x.estimated = false; x.note = (x.note ?? '').replace(/ genähert/g, ''); }
      }
      acDisplay.engine = {
        eqM: eng.equivalentWalkingDistanceInMeters, targetM: eng.targetDistanceInMeters, toTargetM: eng.metersToTarget, activeKcal: eng.activeCalories,
        totalKcal: eng.totalCalories, targetKcal: eng.targetCalories, targetSteps: eng.targetSteps, steps: eng.steps,
        sedentaryMin: eng.sedentaryTimeInMinutes, restingMin: eng.restingTimeInMinutes, nonWearMin: eng.nonWearTimeInMinutes,
        lowMin: eng.lightActivityTimeInMinutes, medMin: eng.moderateActivityTimeInMinutes, highMin: eng.vigorousActivityTimeInMinutes,
        metMin: [eng.metMinSedentary, eng.metMinLightActivity, eng.metMinModerateActivity, eng.metMinVigorousActivity],
        inactive24h: eng.inactive24h, alerts: eng.inactivityAlertCount, avgMet: eng.averageMet, classPer5Min: eng.classPer5Min, bmr: eng.bmr,
        distanceAverage: distAvg, vigorousTimeAverage: vigAvg, complete,
      };
      acDisplay.exactNote = last7.length >= 5
        ? 'Ouras Aktivitätsmotor bit-exakt (libappecore); Langzeit-Baselines als 7-Tage-Mittel genähert'
        : 'Ouras Aktivitätsmotor bit-exakt (libappecore); Historie noch im Aufbau (Ruhetag-Contributor vorläufig)';
      d.activity.class_5_min = eng.classPer5Min;
      engineHit = true;
    }
    const actToday = actDay(k);
    const nativeTarget = engineOut[k];
    const zielHeute = aktivitaetsZiel({
      nativeKcal: nativeTarget?.targetCalories, nativeMeter: nativeTarget?.targetDistanceInMeters,
      operatorKcal: opts.zielKcal, bmrKcal: opts.bmrKcal,
    });

    actToday.dailyTarget = zielHeute.kcal ?? 0;
    if (d.activity.ecore_inputs) {
      d.activity.ecore_inputs.daily_target = zielHeute.kcal ?? 0;
      d.activity.ecore_inputs.target_meters = zielHeute.meter ?? undefined;
    }
    if (!engineHit && d.activity.ecore_inputs && actHasData(actToday)) {
      const history: ActivityDay[] = [];
      for (let i = 9; i >= 1; i--) {
        const key = dayBefore(k, i);
        const h = actDay(key);
        history.push(h);
      }

      let filled = 0;
      for (let i = 0; i < history.length; i++) if (actHasData(history[i])) filled++;
      const hasReferences = Number.isFinite(actToday.targetReference) && actToday.targetReference > 0 &&
        history.every((h) => !actHasData(h) || (Number.isFinite(h.targetReference) && h.targetReference > 0));
      if (filled >= 5 && hasReferences) {

        const resAct = activityScoreEndToEnd({ today: actToday, history, age, gender });
        acDisplay = ecoreActivityToScoreResult(
          resAct, actToday, history, d.activity.ecore_inputs.approx,
        );
      } else if (!hasReferences) {

        acDisplay = { ...ac, partial: true, exact: false };
      }
    }

    out[k] = { sleep: slDisplay, readiness: rdDisplay, activity: acDisplay };

    d.sleep.score = slDisplay.score;
    d.sleep.score_exact = slDisplay.exact ?? false;
    d.sleep.score_approx = sl.score;
    d.readiness.score = rdDisplay.score;
    d.readiness.score_exact = rdDisplay.exact ?? false;
    d.readiness.score_approx = rd.score;
    d.activity.score = acDisplay.score;
    d.activity.score_exact = acDisplay.exact ?? false;
    d.activity.score_approx = ac.score;
    const row = index.find((r) => r.date === k);
    if (row) {
      row.sleep = slDisplay.score; row.readiness = rdDisplay.score; row.activity = acDisplay.score;

      row.sleep_time_avg_min = Math.round(baselineMeanReal(bstate, 1));

      row.resting_hr_avg = Math.round(baselineMeanReal(bstate, 2) * 10) / 10;
    }

    if (d.readiness.hrv_rmssd_ms !== null) hrvHist.push(d.readiness.hrv_rmssd_ms);

    const rhrPlausibel = d.readiness.resting_hr_bpm !== null && d.readiness.resting_hr_bpm >= 35 && d.readiness.resting_hr_bpm <= 100;
    if (rhrPlausibel) rhrHist.push(d.readiness.resting_hr_bpm!);
    if (ins.restlessness != null) restHist.push(ins.restlessness);
    if (total !== null) sleepHist.push(total);
    if (d.activity.active_min !== null) activeHist.push(d.activity.active_min);
    if (slDisplay.score !== null && slDisplay.score >= 1) sleepScoreHist.push(slDisplay.score);
    if (ins.rhr_time_min != null && ins.rhr_time_min > 0) rhrTimeHist.push(ins.rhr_time_min);

    if (slDisplay.score !== null && slDisplay.score >= 1) stepBaseline(bstate, 0, slDisplay.score);
    if (total !== null) stepBaseline(bstate, 1, Math.round(total * 60));
    if (rhrPlausibel) stepBaseline(bstate, 2, d.readiness.resting_hr_bpm!);
    if (ins.rhr_time_min != null && ins.rhr_time_min > 0) stepBaseline(bstate, 3, ins.rhr_time_min);
    { const ht = d.sleep.highest_temp_c; if (ht != null && ht > 0) stepBaseline(bstate, 7, Math.round(ht * 100)); }

    const eiVig = d.activity.ecore_inputs;
    if (eiVig?.minutes_high != null) stepBaseline(bstate, 5, eiVig.minutes_high);
    if (d.readiness.hrv_rmssd_ms !== null && d.readiness.hrv_rmssd_ms > 0) {
      stepBaseline(bstate, 8, Math.round(Math.log2(d.readiness.hrv_rmssd_ms) * 100));
    }
    prevSleep = sl.score;
    prevActivity = ac.score;
  }

  return out;
}
