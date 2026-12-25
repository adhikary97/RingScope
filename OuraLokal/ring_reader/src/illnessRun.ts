import { registerPlugin } from '@capacitor/core';
import {
  preprocess, postprocess, checkEnoughData, N_DAYS,
  type IllnessInput, type IllnessResult,
} from './illness';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }):
    Promise<{ outputs: Record<string, CoreMLTensor> }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');
const MODEL = 'illness_net';

export type IllnessOutcome =
  | ({ status: 'ok' } & IllnessResult)
  | { status: 'unavailable'; message: string }
  | { status: 'no-data'; message: string };

export const BIOMARKER_NAME_DE: Record<string, string> = {
  average_breath: 'Atemfrequenz',
  average_heart_rate: 'Durchschnittspuls',
  lowest_heart_rate: 'Tiefstpuls',
  average_hrv: 'Herzratenvariabilität',
  temperature_deviation: 'Körpertemperatur',
  sedentary_time: 'Sitzzeit',
  resting_time: 'Ruhezeit',
};

export const DECISION_TEXT_DE = [
  'Keine Auffälligkeiten',
  'Leicht erhöhte Werte',
  'Deutlich erhöhte Werte',
];

interface TagesWerte {
  readiness: { resting_hr_bpm: number | null; hrv_rmssd_ms: number | null; temp_deviation_c: number | null };
  sleep: { hr_bpm: number | null; breath_per_min: number | null; total_sleep_h?: number | null };
  activity: { sedentary_min: number | null };
}

const zahl = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

export function buildIllnessInput(
  days: Record<string, TagesWerte>, bisTag: string,
  demografie: { age: number; bmi: number; sex: number },
): IllnessInput {
  const reihen = {
    averageBreath: [] as number[], averageHeartRate: [] as number[], lowestHeartRate: [] as number[],
    averageHrv: [] as number[], temperatureDeviation: [] as number[],
    sedentaryTime: [] as number[], restingTime: [] as number[],
  };
  const ende = new Date(`${bisTag}T12:00:00`);
  for (let i = 0; i < N_DAYS; i++) {
    const d = new Date(ende); d.setDate(d.getDate() - i);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = days[k];
    reihen.averageBreath.push(zahl(t?.sleep.breath_per_min));
    reihen.averageHeartRate.push(zahl(t?.sleep.hr_bpm));
    reihen.lowestHeartRate.push(zahl(t?.readiness.resting_hr_bpm));
    reihen.averageHrv.push(zahl(t?.readiness.hrv_rmssd_ms));
    reihen.temperatureDeviation.push(zahl(t?.readiness.temp_deviation_c));
    const sitz = zahl(t?.activity.sedentary_min);
    reihen.sedentaryTime.push(Number.isFinite(sitz) ? sitz * 60 : NaN);
    const schlafH = zahl(t?.sleep.total_sleep_h);
    reihen.restingTime.push(Number.isFinite(schlafH) ? schlafH * 3600 : NaN);
  }
  const wochentag = (() => { const d = new Date(`${bisTag}T12:00:00`); return (d.getDay() + 6) % 7; })();

  const stat = (a: number[]) => {
    const v = a.slice(5).filter(Number.isFinite);
    if (!v.length) return [NaN, NaN] as const;
    const m = v.reduce((x, y) => x + y, 0) / v.length;
    return [m, Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length)] as const;
  };
  const [rhrA, rhrD] = stat(reihen.lowestHeartRate);
  const [hrvA, hrvD] = stat(reihen.averageHrv);
  const [tA, tD] = stat(reihen.temperatureDeviation);
  const [sA, sD] = stat(reihen.sedentaryTime);

  return {
    ...reihen, age: demografie.age, bmi: demografie.bmi, sex: demografie.sex, dayOfWeek: wochentag,
    restingHrAvg: rhrA, restingHrDev: rhrD, hrvAvg: hrvA, hrvDev: hrvD,
    temperatureAvg: tA, temperatureDev: tD,
    sedentaryActivityAvg: sA, sedentaryActivityDev: sD,
    reasonForNoCyclePhase: 3,
  };
}

export async function runIllness(inp: IllnessInput): Promise<IllnessOutcome> {
  for (const [name, serie] of Object.entries({
    averageBreath: inp.averageBreath, averageHeartRate: inp.averageHeartRate,
    lowestHeartRate: inp.lowestHeartRate, averageHrv: inp.averageHrv,
    temperatureDeviation: inp.temperatureDeviation,
    sedentaryTime: inp.sedentaryTime, restingTime: inp.restingTime,
  })) {
    if (serie.length !== N_DAYS) return { status: 'no-data', message: `${name} braucht genau ${N_DAYS} Werte (hat ${serie.length})` };
  }
  const mangel = checkEnoughData(inp.temperatureDeviation);
  if (mangel) return { status: 'no-data', message: mangel };

  const { scalars, series } = preprocess(inp);

  const flach: number[] = [];
  for (const kanal of series) flach.push(...kanal);

  try {
    const { outputs } = await CoreMLRunner.run({
      model: MODEL,
      inputs: {
        scalars: { data: scalars, shape: [1, scalars.length] },
        series: { data: flach, shape: [1, series.length, N_DAYS] },
      },
    });
    const o = outputs.prob ?? Object.values(outputs)[0];
    const raw = o.data[0];
    if (!Number.isFinite(raw)) return { status: 'no-data', message: 'Netz lieferte keinen gültigen Wert' };
    return { status: 'ok', ...postprocess(raw, inp) };
  } catch (e) {
    return { status: 'unavailable', message: e instanceof Error ? e.message : String(e) };
  }
}
