
export const RESOLUTION_MIN = 10;
export const MIN_HOURS_DAYTIME = 4;
export const MODERATE_TO_HIGH_COEF = 0.7;
export const LOW_TO_MODERATE_COEF = 0.3;
export const HIGH_W = 4, MODERATE_W = 3, LOW_W = 2, NEUTRAL_W = 1;
export const PERCENT = 100;
export const SLEEP_SCORE_W = 0.4, HRV_BALANCE_W = 0.2, RECOVERY_INDEX_W = 0.2, RESTING_HR_W = 0.2;
export const SLEEP_RECOVERY_SCALER = [8.030000026337802e-5, 0.005347200203686953, -0.18351469933986664, -0.3320901095867157];
export const WINDOW_DAYS = 14;
export const TODAY_WEIGHT = 2, LAST_PERIOD_WEIGHT = 1;
export const DAYTIME_RECOVERY_W = 0.3, SLEEP_RECOVERY_W = 0.7;
export const PLANE_FIT_COEF = [-0.0017900000093504786, -0.1912900060415268, 65.39100646972656];
export const PCA_MINOR_AXIS = 16;
export const LEVEL_MULTIPLIER = [-0.9, -0.3, 0.3, 0.9];

export const LADDER_STRESS = [1, 39, 46, 51, 60, 68, 76, 82, 90];
export const LADDER_RESTORATIVE = [1, 7, 13, 17, 24, 31, 40, 45, 53];
export const LADDER_SLEEP_RECOVERY = [1, 34, 39, 43, 48, 53, 58, 62, 67];

export function stufe(wert: number, leiter: number[]): number {
  if (!Number.isFinite(wert) || wert > 100) return 0;
  let s = 0;
  for (let i = 0; i < leiter.length; i++) if (wert >= leiter[i]) s = i + 1;
  return s;
}

export function polyval(coefs: number[], x: number): number {
  let r = 0;
  for (const c of coefs) r = r * x + c;
  return r;
}

export interface ResilienceInput {

  sleepStartMs: number[]; sleepEndMs: number[];

  sleepScore: number; hrvBalance: number; recoveryIndex: number; restingHeartRate: number;

  stress: number[]; stressMs: number[];

  stressLim: number; recoveryLim: number; satStress: number; satRecovery: number;

  dailyStressList: number[]; dailyRestorativeList: number[]; dailySleepRecoveryList: number[];
}

export interface ResilienceResult {
  dailyStress: number; dailyRestorative: number; dailySleepRecovery: number;
  levelRestorative: number; levelStress: number; levelSleepRecovery: number;
  longTermStress: number; longTermRestorative: number; longTermSleepRecovery: number;
  longTermRecovery: number;

  resilienceLevel: number;

  granularLevel: number;
}

export function omitSleepValues(stress: number[], ms: number[], startMs: number[], endMs: number[]):
  { werte: number[]; zeiten: number[] } {
  const werte: number[] = [], zeiten: number[] = [];
  const n = Math.min(startMs.length, endMs.length);
  for (let i = 0; i < ms.length; i++) {
    let imSchlaf = false;
    for (let p = 0; p < n; p++) if (ms[i] >= startMs[p] && ms[i] <= endMs[p]) { imSchlaf = true; break; }
    if (!imSchlaf) { werte.push(stress[i]); zeiten.push(ms[i]); }
  }
  return { werte, zeiten };
}

export function resampleStress(stress: number[], ms: number[], satStress: number, satRecovery: number): number[] {
  const gueltig = stress.filter(Number.isFinite);
  if (!gueltig.length || !stress.length) return [];
  const intervall = RESOLUTION_MIN * 60;
  const f = Math.fround;
  const sek = ms.map((t) => Math.trunc(f(f(t) / 1000)));

  const geklemmt = stress.map((v) => {
    const x = f(v);
    return x < satStress ? satStress : x > satRecovery ? satRecovery : x;
  });

  const eimer = new Map<number, number[]>();
  for (let i = 0; i < Math.min(sek.length, geklemmt.length); i++) {
    const block = sek[i] - ((sek[i] % intervall) + intervall) % intervall;
    const a = eimer.get(block); if (a) a.push(geklemmt[i]); else eimer.set(block, [geklemmt[i]]);
  }
  const keys = [...eimer.keys()].sort((a, b) => a - b);
  if (!keys.length) return [];
  const mittel = new Map<number, number>();
  for (const k of keys) {
    const v = eimer.get(k)!.filter(Number.isFinite);
    if (!v.length) { mittel.set(k, NaN); continue; }

    let s = 0;
    for (let j = 0; j < v.length; j++) s = f(s + v[j]);
    mittel.set(k, f(s / v.length));
  }

  const out: number[] = [];
  for (let t = keys[0]; t < keys[keys.length - 1] + intervall; t += intervall)
    out.push(mittel.has(t) ? mittel.get(t)! : NaN);
  return out;
}

export function quantizeStressRecovery(
  stress: number[], stressLim: number, recoveryLim: number, satStress: number, satRecovery: number,
): number[] {
  const v = stress.filter(Number.isFinite);
  const spanneStress = satStress - stressLim;
  const spanneErholung = satRecovery - recoveryLim;
  const sHoch = stressLim + spanneStress * MODERATE_TO_HIGH_COEF;
  const sMittel = stressLim + spanneStress * LOW_TO_MODERATE_COEF;
  const eHoch = recoveryLim + spanneErholung * MODERATE_TO_HIGH_COEF;
  const eMittel = recoveryLim + spanneErholung * LOW_TO_MODERATE_COEF;
  const zaehle = (f: (x: number) => boolean) => v.filter(f).length;
  return [
    zaehle((x) => x < sHoch),
    zaehle((x) => x >= sHoch && x < sMittel),
    zaehle((x) => x >= sMittel && x < stressLim),
    zaehle((x) => x >= stressLim && x <= recoveryLim),
    zaehle((x) => x > recoveryLim && x <= eMittel),
    zaehle((x) => x > eMittel && x <= eHoch),
    zaehle((x) => x > eHoch),
  ];
}

export function estimateDailyIndices(q: number[], inp: ResilienceInput): {
  dailyStress: number; dailyRestorative: number; dailySleepRecovery: number;
} {
  const sStress = q[0] * HIGH_W + q[1] * MODERATE_W + q[2] * LOW_W;
  const sErholung = q[6] * HIGH_W + q[5] * MODERATE_W + q[4] * LOW_W;
  const sNeutral = q[3] * NEUTRAL_W;
  const gesamt = sStress + sErholung + sNeutral;

  const ohneHrv = !Number.isFinite(inp.hrvBalance);
  const zaehler = ohneHrv
    ? inp.sleepScore * SLEEP_SCORE_W + inp.recoveryIndex * RECOVERY_INDEX_W + inp.restingHeartRate * RESTING_HR_W
    : inp.sleepScore * SLEEP_SCORE_W + inp.hrvBalance * HRV_BALANCE_W
      + inp.recoveryIndex * RECOVERY_INDEX_W + inp.restingHeartRate * RESTING_HR_W;
  const nenner = ohneHrv
    ? SLEEP_SCORE_W + RECOVERY_INDEX_W + RESTING_HR_W
    : SLEEP_SCORE_W + HRV_BALANCE_W + RECOVERY_INDEX_W + RESTING_HR_W;

  const roh = zaehler / nenner;
  const skaliert = Math.min(100, Math.max(0, polyval(SLEEP_RECOVERY_SCALER, roh)));
  return {
    dailyStress: (PERCENT * sStress) / gesamt,
    dailyRestorative: (PERCENT * sErholung) / gesamt,
    dailySleepRecovery: skaliert,
  };
}

function langzeit(liste: number[], heute: number): number {
  const werte = [...liste, heute];
  const n = werte.length;
  const gewichte = Array.from({ length: n }, (_, i) =>
    n === 1 ? TODAY_WEIGHT : LAST_PERIOD_WEIGHT + ((TODAY_WEIGHT - LAST_PERIOD_WEIGHT) * i) / (n - 1));
  let summe = 0, gsumme = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(werte[i])) continue;
    summe += werte[i] * gewichte[i];
    gsumme += gewichte[i];
  }
  return gsumme ? summe / gsumme : NaN;
}

export function labelResilienceLevel(recovery: number, stress: number): number {
  const basis = polyval(PLANE_FIT_COEF, stress);
  for (let i = 0; i < LEVEL_MULTIPLIER.length; i++)
    if (recovery < basis + PCA_MINOR_AXIS * LEVEL_MULTIPLIER[i]) return i + 1;
  return LEVEL_MULTIPLIER.length + 1;
}

export function granularResilienceLevel(recovery: number, stress: number, level: number): number {
  const basis = polyval(PLANE_FIT_COEF, stress);
  const untenIdx = level - 2, obenIdx = level - 1;
  const unten = untenIdx >= 0 ? basis + PCA_MINOR_AXIS * LEVEL_MULTIPLIER[untenIdx] : basis - PCA_MINOR_AXIS * 1.5;
  const oben = obenIdx < LEVEL_MULTIPLIER.length ? basis + PCA_MINOR_AXIS * LEVEL_MULTIPLIER[obenIdx] : basis + PCA_MINOR_AXIS * 1.5;
  const anteil = oben > unten ? (recovery - unten) / (oben - unten) : 0;
  return level + Math.min(1, Math.max(0, anteil));
}

export function stressResilience(inp: ResilienceInput): ResilienceResult | null {
  const { werte, zeiten } = omitSleepValues(inp.stress, inp.stressMs, inp.sleepStartMs, inp.sleepEndMs);
  if (!werte.length) return null;
  const resampled = resampleStress(werte, zeiten, inp.satStress, inp.satRecovery);
  const gueltig = resampled.filter(Number.isFinite).length;
  if (gueltig * RESOLUTION_MIN < MIN_HOURS_DAYTIME * 60) return null;

  const q = quantizeStressRecovery(resampled, inp.stressLim, inp.recoveryLim, inp.satStress, inp.satRecovery);
  const tag = estimateDailyIndices(q, inp);

  const longStress = langzeit(inp.dailyStressList, tag.dailyStress);
  const longRest = langzeit(inp.dailyRestorativeList, tag.dailyRestorative);
  const longSleep = langzeit(inp.dailySleepRecoveryList, tag.dailySleepRecovery);
  const longRecovery = DAYTIME_RECOVERY_W * longRest + SLEEP_RECOVERY_W * longSleep;
  const level = labelResilienceLevel(longRecovery, longStress);

  return {
    ...tag,
    levelRestorative: stufe(tag.dailyRestorative, LADDER_RESTORATIVE),
    levelStress: stufe(tag.dailyStress, LADDER_STRESS),
    levelSleepRecovery: stufe(tag.dailySleepRecovery, LADDER_SLEEP_RECOVERY),
    longTermStress: longStress, longTermRestorative: longRest,
    longTermSleepRecovery: longSleep, longTermRecovery: longRecovery,
    resilienceLevel: level,
    granularLevel: granularResilienceLevel(longRecovery, longStress, level),
  };
}
