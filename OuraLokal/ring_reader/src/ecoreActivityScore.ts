
export const ACTIVITY_WEIGHTS: readonly number[] = [25, 15, 10, 10, 15, 10, 15];

export const ACT_Y: readonly number[] = [0, 25, 95, 100];

export const ACT_X: Record<number, readonly number[]> = {
  0: [0, 1, 5, 6],
  1: [1020, 955, 400, 300],
  2: [10, 5, 1, 0],
  3: [0, 0.5, 2.8, 4],
  4: [0, 150, 850, 2000],
  5: [0, 0.5, 1, 2],
  6: [9, 7, 3, 2],
};

export const ACT_VOLUME_WEIGHTS: readonly number[] = [19, 42, 77, 109, 134, 153, 166];

export const ACTIVITY_LABELS: readonly string[] = [
  'Ziele erreicht', 'Aktiv bleiben', 'Stündlich bewegen', 'Trainings-Frequenz',
  'Trainings-Volumen', 'Ruhetage', 'Tage seit Ruhetag',
];

export interface ActivityDay {

  targetProgress: number;

  dailyTarget: number;

  inactiveMinutes: number;

  metMinMedium: number;

  metMinHigh: number;

  inactivityAlerts: number;

  targetReference: number;

  minutesMedium: number;

  minutesHigh: number;

  goalMetFlag: number;
}

export const emptyActivityDay = (): ActivityDay => ({
  targetProgress: 0, dailyTarget: 0, inactiveMinutes: 0, metMinMedium: 0, metMinHigh: 0,
  inactivityAlerts: 0, targetReference: 0, minutesMedium: 0, minutesHigh: 0, goalMetFlag: 0,
});

export function actinfoDefaultMetValues(age: number, gender: number): number[] {
  const a = Math.abs(age - 25);
  let v: number, m: number;
  if (gender === 1) { v = 7.72 - 0.050 * a; m = 4.11 - 0.020 * a; }
  else if (gender === 2) { v = 8.52 - 0.041 * a; m = 4.40 - 0.017 * a; }
  else if (gender === 3) {
    v = ((7.72 - 0.050 * a) + (8.52 - 0.041 * a)) * 0.5;
    m = ((4.11 - 0.020 * a) + (4.40 - 0.017 * a)) * 0.5;
  } else return [0, 0, 0];
  return [
    1.8 + (m - 1.8) * 0.275,
    m + (v - m) * 0.2,
    1.8 + (v - 1.8) * 1.25,
  ];
}

export function actInterp(idx: number, x: number): number {
  const xs = ACT_X[idx];
  const ys = ACT_Y;
  const asc = xs[3] > xs[0];
  let seg = -1;
  for (let i = 1; i < 4; i++) {
    const hi = xs[i];
    if ((asc && x <= hi) || (!asc && x >= hi)) { seg = i; break; }
  }
  if (seg < 0) return 100;
  if ((asc && x <= xs[0]) || (!asc && x >= xs[0])) return ys[0];
  const y = ys[seg - 1] + ((ys[seg] - ys[seg - 1]) * (x - xs[seg - 1])) / (xs[seg] - xs[seg - 1]);
  return Math.min(y, 100);
}

export function actHasData(d: ActivityDay): boolean {
  return (d.targetProgress + d.inactiveMinutes + d.metMinMedium + d.metMinHigh
    + d.minutesMedium + d.minutesHigh) !== 0;
}

export function actCoverage(validDays: number): number {
  let c = validDays * (1 / 7);
  if (c > 1) c = 1;
  if (c < 0) c = 0;
  return c !== 0 ? c : 1;
}

export function actIsRestDay(d: ActivityDay): boolean {
  if (d.minutesHigh > 14) return false;
  if (d.minutesMedium + d.minutesHigh > 84) return false;
  return 2 * d.targetProgress < d.targetReference;
}

export function activityRawContributors(
  today: ActivityDay, history: ActivityDay[], metMedium: number, metHigh: number,
  baseline?: { distanceAverage: number; vigorousTimeAverage: number },
  feature23 = true,
): number[] {
  const win = history.slice(3).concat([today]);

  let met = 0, nval = 0;
  for (let i = 3; i < history.length; i++) {
    const d = history[i];
    if (!actHasData(d)) continue;
    nval++;
    const f = d.goalMetFlag;
    if (f === 1) met++;
    else if (f === 0 && d.targetProgress >= d.dailyTarget) met++;
  }
  if (actHasData(today)) {
    const f = today.goalMetFlag;
    const okToday = f === 1 || (f === 0 && today.targetProgress >= today.dailyTarget);
    if (okToday) { met++; nval++; }
    else if (nval <= 1 && met === 0) { nval++; met++; nval++; }
    else nval++;
  }
  const x0 = nval > 0 ? met / actCoverage(nval) : met;
  const c0 = x0 <= 0 ? 0 : actInterp(0, x0);

  const v1 = today.inactiveMinutes;
  const c1 = (v1 >> 2) > 0xfe ? 0 : actInterp(1, v1);

  const a2 = today.inactivityAlerts;
  const c2 = a2 > 9 ? 0 : actInterp(2, a2);

  const thrMed = (metMedium - 1.5) * 45;
  const thrHigh = (metHigh - 1.5) * 10;
  const isTraining = (d: ActivityDay): boolean =>
    d.metMinMedium + d.metMinHigh >= thrMed || d.metMinHigh >= thrHigh;
  let tdays = 0; nval = 0;
  for (let i = 3; i < history.length; i++) {
    const d = history[i];
    if (!actHasData(d)) continue;
    nval++;
    if (isTraining(d)) tdays++;
  }
  if (actHasData(today)) {
    if (isTraining(today)) { tdays++; nval++; }
    else if (nval <= 1 && tdays === 0) { nval++; tdays++; nval++; }
    else nval++;
  }
  const x3 = nval > 0 ? tdays / actCoverage(nval) : tdays;
  const c3 = x3 <= 0 ? 0 : actInterp(3, x3);

  let acc = 0, k = 0;
  for (let i = 0; i < win.length; i++) {
    const d = win[i];
    if (!actHasData(d)) continue;
    acc += (d.metMinMedium + d.metMinHigh) * ACT_VOLUME_WEIGHTS[k];
    k++;
  }
  let x4 = acc / 100;
  if (k > 0) x4 /= actCoverage(k);

  const c4 = !actHasData(today) ? 100 : x4 <= 0 ? 0 : actInterp(4, x4);

  const fdist = Math.fround(baseline?.distanceAverage ?? today.targetReference);
  const fvig = Math.fround(baseline?.vigorousTimeAverage ?? 20);
  const distInt = Math.trunc(Math.fround(fdist + 0.5));
  const vigLim = Math.max(15, Math.fround(Math.fround(fvig * 0.75) * 0.125));
  const restFeat = (d: ActivityDay): boolean => {
    const k = distInt === 32438 ? (d.targetProgress > 16219 ? Math.fround(1.01) : 1) : 1;
    const distLim = Math.max(4000, Math.fround(fdist * k));
    return distLim >= 2 * d.targetProgress && vigLim >= d.minutesHigh;
  };

  const isRest = feature23 ? restFeat : actIsRestDay;
  let rest = 0;
  for (let i = 3; i < history.length; i++) if (isRest(history[i])) rest++;
  if (isRest(today)) rest++;
  const c5 = rest === 0 ? 0 : actInterp(5, rest);

  let since = 1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (isRest(history[i])) break;
    since++;
  }
  if (since > 10) since = 10;
  const c6 = since > 8 ? 0 : actInterp(6, since);

  return [c0, c1, c2, c3, c4, c5, c6];
}

export interface ActivityCombine {

  totalFx: number;

  total: number;

  contributors: number[];
}

export function activityScoreFromRaw(raw: number[], feature23 = true): ActivityCombine {
  let totalFxF = 0;
  for (let i = 0; i < 7; i++) totalFxF += raw[i] * ACTIVITY_WEIGHTS[i];
  const totalFx = Math.trunc(totalFxF + 0.5);
  const dispFx: number[] = [];
  for (let i = 0; i < 5; i++) dispFx.push(Math.max(Math.trunc(raw[i] * 100), 100));
  const v = feature23 ? (raw[6] * 15 + raw[5] * 10) / 25 : (raw[5] + raw[6]) * 0.5;
  dispFx.push(Math.max(Math.trunc(v * 100), 100));
  return {
    totalFx,
    total: totalFx / 100,
    contributors: dispFx.map((c) => c / 100),
  };
}

export interface EcoreActivityResult {

  score: number;

  scoreExact: number;

  totalFx: number;

  raw: number[];

  display: number[];
}

export function activityScoreEndToEnd(o: {
  today: ActivityDay;
  history: ActivityDay[];
  metMedium?: number;
  metHigh?: number;
  age?: number;
  gender?: number;
  feature23?: boolean;
  baseline?: { distanceAverage: number; vigorousTimeAverage: number };
}): EcoreActivityResult {
  let mm = o.metMedium, mh = o.metHigh;
  if (mm === undefined || mh === undefined) {
    const mv = actinfoDefaultMetValues(o.age ?? 34, o.gender ?? 1);
    mm = mv[1]; mh = mv[2];
  }

  const hist: ActivityDay[] = [];
  for (let i = 0; i < 9; i++) {
    const src = o.history[o.history.length - 9 + i];
    hist.push(src ?? emptyActivityDay());
  }
  const raw = activityRawContributors(o.today, hist, mm, mh, o.baseline, o.feature23 ?? true);
  const c = activityScoreFromRaw(raw, o.feature23 ?? true);
  return {
    score: Math.round(c.total), scoreExact: c.total, totalFx: c.totalFx,
    raw, display: c.contributors,
  };
}

export function ecoreActivitySelfTest(): number {
  const mkday = (rest: boolean, train = true): ActivityDay => rest
    ? {
      targetProgress: 300, dailyTarget: 400, inactiveMinutes: 420, metMinMedium: 40,
      metMinHigh: 5, inactivityAlerts: 0, targetReference: 700, minutesMedium: 40,
      minutesHigh: 5, goalMetFlag: 0,
    }
    : {
      targetProgress: 560, dailyTarget: 400, inactiveMinutes: 380,
      metMinMedium: train ? 190 : 60, metMinHigh: train ? 95 : 10, inactivityAlerts: 0,
      targetReference: 700, minutesMedium: 120, minutesHigh: 45, goalMetFlag: 1,
    };
  const hist: ActivityDay[] = [];
  for (let i = 0; i < 9; i++) hist.push(mkday(i === 7));
  return activityScoreEndToEnd({
    today: mkday(false), history: hist, metMedium: 4, metHigh: 7,
  }).scoreExact;
}
