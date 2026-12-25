
import { bmrSchofieldInterp } from './ouraAnalysis';

export interface CalProfile { age: number; sex: number; weightKg: number }

export const MET_BIN_SEC = 60;
const MIN_PER_DAY = 1440;
export const ACTIVE_MET_THRESHOLD = 1.5;
export const TOTAL_MET_THRESHOLD = 1;

export const kcalPerMetMin = (weightKg: number): number => weightKg * 0.0175;
export const kcalPerMetMinTotal = kcalPerMetMin;

export interface CalorieBreakdown {

  totalKcal: number;

  activeKcal: number;

  bmrKcal: number;

  bmrCoveredKcal: number;

  capturedMin: number;

  coverage: number;

  peakMet: number;

  activeMin: number;
}

export function caloriesFromMet(metBins: number[], profile: CalProfile): CalorieBreakdown {
  const bmr = bmrSchofieldInterp(profile.age, profile.sex, profile.weightKg);
  const perMin = kcalPerMetMin(profile.weightKg);
  const perMinTotal = kcalPerMetMinTotal(profile.weightKg);
  const totalThr = TOTAL_MET_THRESHOLD;
  const binMin = MET_BIN_SEC / 60;

  let energySum = 0, activeSum = 0, peak = 0, activeMin = 0;
  for (let i = 0; i < metBins.length; i++) {
    const m = metBins[i];
    if (m > peak) peak = m;
    if (m >= 3) activeMin++;
    const overRest = m - totalThr;
    if (overRest > 0) energySum += overRest;
    const overActive = m - ACTIVE_MET_THRESHOLD;
    if (overActive > 0) activeSum += overActive;
  }

  const capturedMin = metBins.length * binMin;
  const activeKcal = Math.round(activeSum * perMin * binMin);
  const energyKcal = Math.round(energySum * perMinTotal * binMin);
  const bmrKcal = Math.round(bmr);
  const bmrCoveredKcal = Math.round((bmr / MIN_PER_DAY) * capturedMin);

  return {
    totalKcal: bmrKcal + energyKcal,
    activeKcal, bmrKcal, bmrCoveredKcal,
    capturedMin: Math.round(capturedMin),
    coverage: Math.round((capturedMin / MIN_PER_DAY) * 1000) / 1000,
    peakMet: Math.round(peak * 10) / 10,
    activeMin: Math.round(activeMin * binMin),
  };
}

export function runCalorieSelfTests(): { pass: boolean; lines: string[] } {
  const lines: string[] = [];
  let ok = true;
  const check = (name: string, cond: boolean) => { lines.push(`${cond ? 'PASS' : 'FAIL'}  ${name}`); ok = ok && cond; };
  const profile: CalProfile = { age: 35, sex: 0, weightKg: 80 };
  const rest = caloriesFromMet(new Array(60).fill(1), profile);
  check('Resting MET adds no activity or excess energy', rest.activeKcal === 0 && rest.totalKcal === rest.bmrKcal);
  check('An hour has 0.042 day coverage at display precision', rest.capturedMin === 60 && rest.coverage === 0.042);
  const activity = caloriesFromMet(new Array(60).fill(2), profile);
  check('One excess MET for an hour at 80 kg adds 84 kcal', activity.totalKcal - activity.bmrKcal === 84);
  check('Active energy uses the separate light-activity threshold', activity.activeKcal === 42);
  check('Peak and moderate-activity minutes follow the input bins', activity.peakMet === 2 && activity.activeMin === 0);
  const empty = caloriesFromMet([], profile);
  check('Empty inputs retain BMR and report no measured coverage', empty.totalKcal === empty.bmrKcal && empty.activeKcal === 0 && empty.coverage === 0);
  return { pass: ok, lines };
}
