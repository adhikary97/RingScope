import { cumulativeStress, CS, type CumulativeStressInput, type CumulativeStressResult } from './cumulativeStress';
import type { ComputedNight } from './ouraStore';

export interface CumulativeStressStatus {

  result: CumulativeStressResult | null;

  availableNights: number;

  neededDays: number;
}

const NEUTRAL_HIGHEST_TEMP = 34.5;
const NEUTRAL_TEMP_DEV_BASELINE = 0.4;

export function computeCumulativeStress(nights: Record<string, ComputedNight | undefined>): CumulativeStressStatus {
  const neededDays = CS.minDaysRequired;
  const keys = Object.keys(nights)
    .filter((k) => nights[k]?.sleep)
    .sort();
  const use = keys.slice(-31);
  const n = use.length;
  if (n < 2) return { result: null, availableNights: n, neededDays };

  const num = (v: number | null | undefined): number => (v == null || !Number.isFinite(v) ? Number.NaN : v);

  const gotUps: number[] = [];
  const lowestHeartRate: number[] = [];
  const averageHrv: number[] = [];
  const restingHrAverage: number[] = [];
  const longSleepHrv: number[] = [];
  const highestTemperature: number[] = [];
  const temperatureDev: number[] = [];
  const temperatureDevBaseline: number[] = [];
  const totalSleepDuration: number[] = [];
  const cyclePhase: number[] = [];
  for (const k of use) {
    const night = nights[k]!;
    const s = night.sleep!;
    const cl = night.cloud;
    gotUps.push(num(s.wakeCount));
    lowestHeartRate.push(num(cl?.hrSleep));
    averageHrv.push(num(cl?.hrvMs));
    restingHrAverage.push(num(cl?.hrSleep));
    longSleepHrv.push(num(cl?.hrvMs));
    highestTemperature.push(NEUTRAL_HIGHEST_TEMP);
    temperatureDev.push(cl?.tempDevC != null && Number.isFinite(cl.tempDevC) ? cl.tempDevC : 0);
    temperatureDevBaseline.push(NEUTRAL_TEMP_DEV_BASELINE);
    totalSleepDuration.push(num(s.totalSleepH) * 3600);
    cyclePhase.push(0);
  }

  const nan30 = new Array(n - 1).fill(Number.NaN);
  const zero30 = new Array(n - 1).fill(0);

  const lastNight = nights[use[n - 1]]!;
  const hyp = lastNight.sleep!.hypnogram || '';
  const sleepPhase30Sec: number[] = [];
  for (const ch of hyp) { const c = Number(ch); sleepPhase30Sec.push(Number.isFinite(c) ? c : Number.NaN); }
  if (sleepPhase30Sec.length === 0) sleepPhase30Sec.push(Number.NaN);

  const input: CumulativeStressInput = {
    gotUps, lowestHeartRate, averageHrv, restingHrAverage, longSleepHrv,
    highestTemperature, temperatureDev, temperatureDevBaseline, totalSleepDuration, cyclePhase,
    interpretedCyclePhase: zero30, sleepFragmentationIndex: nan30, normHrvMedianHR5min: nan30,
    medianHrvQuality5min: nan30, normalisedIqr: nan30, normTempWake: nan30, averageMetMinutes: nan30,
    sleepPhase30Sec, hrvItems: [Number.NaN], hrvMedianHR5min: [Number.NaN], hrvQuality5min: [Number.NaN],
    tempSkin: [Number.NaN], temperatureAvg: 35, nDaysToOvulation: Number.NaN, nDaysToPeriod: Number.NaN,
    bedtimeStartMs: lastNight.sleep!.bedStartMs, tempSkinTimestampsMs: [lastNight.sleep!.bedStartMs],
  };

  let result: CumulativeStressResult | null = null;
  try { result = cumulativeStress(input); } catch { result = null; }
  return { result, availableNights: n, neededDays };
}
