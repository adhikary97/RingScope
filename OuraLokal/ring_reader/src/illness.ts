
export const N_DAYS = 30;
export const N_SLEEP = 5, N_ACTIVITY = 2, N_SCALAR = 4;

export const SLEEP_VALIDATION_MIN = [0, 0, 0, 0, -7];
export const SLEEP_VALIDATION_MAX = [100, 254, 254, 254, 7];
export const SLEEP_MIN_VALS = [13, 50, 30, 15, -0.5];
export const SLEEP_MAX_VALS = [18, 80, 70, 75, 0.6000000238418579];
export const ACTIVITY_VALIDATION_MIN = [1, 1];
export const ACTIVITY_VALIDATION_MAX = [86400, 86400];
export const ACTIVITY_MIN_VALS = [0, 20000];
export const ACTIVITY_MAX_VALS = [10000, 40000];
export const SCALAR_MIN_VALS = [0, 20, 25, -1];
export const SCALAR_MAX_VALS = [6, 35, 45, 2];

export const LEVELS = [0, 0.7799999713897705, 0.8500000238418579];
export const TARGET_THRESHOLDS = [
  [0, 0.1093926802277565, 0.16728177666664124, 0.2571979761123657, 0.4707867503166199, 0.6658885478973389, 0.7226205468177795, 1],
  [0, 0.15834303200244904, 0.23978160321712494, 0.3524448871612549, 0.5707208514213562, 0.7334250807762146, 0.7771369814872742, 1],
  [0, 0.18547946214675903, 0.2654728889465332, 0.3748781681060791, 0.5787102580070496, 0.7265477180480957, 0.7668065428733826, 1],
  [0, 0.24831679463386536, 0.35504889488220215, 0.4941007196903229, 0.7167205810546875, 0.8395021557807922, 0.8681218028068542, 1],
];
export const SLOPES = [
  [0.9141379594802856, 3.4548821449279785, 2.2242932319641113, 0.9363787770271301, 0.41004234552383423, 0.3525347411632538, 0.3548150360584259, 1.0992155075073242],
  [0.6315402388572693, 2.455838680267334, 1.7752012014389038, 0.9162712693214417, 0.4916897416114807, 0.4575413167476654, 0.4873170852661133, 1.24729323387146],
  [0.5391432642936707, 2.5002055168151855, 1.8280653953552246, 0.9811998009681702, 0.5411348342895508, 0.4967854917049408, 0.503026008605957, 1.1211179494857788],
  [0.4027113914489746, 1.8738504648208618, 1.4383126497268677, 0.8983924388885498, 0.6515635848045349, 0.6988206505775452, 0.8023905158042908, 2.1562752723693848],
];
export const INTERCEPTS = [
  [0, -0.2779388129711151, -0.0720837339758873, 0.2591652572154999, 0.506957471370697, 0.5452511310577393, 0.5436033606529236, -0.09921548515558243],
  [0, -0.28886497020721436, -0.12566059827804565, 0.17706486582756042, 0.4193824231624603, 0.4444277286529541, 0.42128786444664, -0.24729318916797638],
  [0, -0.36373674869537354, -0.1853017956018448, 0.13216963410377502, 0.38683971762657166, 0.4190616309642792, 0.4142763614654541, -0.12111793458461761],
  [0, -0.365308552980423, -0.2106713205575943, 0.056103650480508804, 0.23301099240779877, 0.1933385729789734, 0.10342727601528168, -1.1562752723693848],
];

export const GROUP_MALE = 0, GROUP_FEMALE_NON_CYCLER = 1, GROUP_FOLLICULAR = 2, GROUP_LUTEAL = 3;
export const REASON_CYCLE_MAPPING = 0, REASON_ON_HORMONES = 1, REASON_PREGNANT = 2,
  REASON_CYCLE_TOO_LONG = 3, REASON_CALL_ERROR = 4, REASON_NOT_ENOUGH_DATA = 5;

export const BIOMARKER_CONFIG: { name: string; threshold: number; sign: number }[] = [
  { name: 'average_breath', threshold: 1.457, sign: 0 },
  { name: 'average_heart_rate', threshold: 1.457, sign: 1 },
  { name: 'lowest_heart_rate', threshold: 1.3, sign: 1 },
  { name: 'average_hrv', threshold: 1.11, sign: -1 },
  { name: 'temperature_deviation', threshold: 1.0, sign: 1 },
  { name: 'sedentary_time', threshold: 1.5, sign: 1 },
  { name: 'resting_time', threshold: 1.16, sign: 1 },
];

export interface IllnessInput {

  averageBreath: number[];
  averageHeartRate: number[];
  lowestHeartRate: number[];
  averageHrv: number[];
  temperatureDeviation: number[];
  sedentaryTime: number[];
  restingTime: number[];
  age: number;
  bmi: number;

  sex: number;

  dayOfWeek: number;

  restingHrAvg: number; restingHrDev: number;
  hrvAvg: number; hrvDev: number;
  temperatureAvg: number; temperatureDev: number;
  sedentaryActivityAvg: number; sedentaryActivityDev: number;

  cyclePhase?: number;
  reasonForNoCyclePhase?: number;
  predictedPeriodStart?: number;
  predictedOvulation?: number;
}

export interface Biomarker {
  name: string;

  flag: number;
  value: number;
  low: number;
  high: number;
}

export interface IllnessResult {

  score: number;

  decision: number;

  raw: number;
  group: number;
  biomarkers: Biomarker[];
}

function normalize(data: number[], minVal: number, maxVal: number, valMin: number, valMax: number): number[] {
  return data.map((v) => {
    const ok = Number.isFinite(v) && v >= valMin && v <= valMax;
    if (!ok) return 0.5;
    return (v - minVal) / (maxVal - minVal);
  });
}

export function preprocess(inp: IllnessInput): { scalars: number[]; series: number[][] } {

  const rawScalars = [inp.dayOfWeek, inp.bmi, inp.age, (inp.sex + 1) / 2];
  const scalars = rawScalars.map((v, i) => {
    const s = (v - SCALAR_MIN_VALS[i]) / (SCALAR_MAX_VALS[i] - SCALAR_MIN_VALS[i]);
    return Number.isFinite(s) ? s : 0.5;
  });

  const sleep = [inp.averageBreath, inp.averageHeartRate, inp.lowestHeartRate, inp.averageHrv, inp.temperatureDeviation];
  const act = [inp.sedentaryTime, inp.restingTime];
  const series: number[][] = [];
  for (let i = 0; i < N_SLEEP; i++)
    series.push(normalize(sleep[i], SLEEP_MIN_VALS[i], SLEEP_MAX_VALS[i], SLEEP_VALIDATION_MIN[i], SLEEP_VALIDATION_MAX[i]));
  for (let i = 0; i < N_ACTIVITY; i++)
    series.push(normalize(act[i], ACTIVITY_MIN_VALS[i], ACTIVITY_MAX_VALS[i], ACTIVITY_VALIDATION_MIN[i], ACTIVITY_VALIDATION_MAX[i]));

  series.push(inp.temperatureDeviation.map((v) => (Number.isFinite(v) ? 0 : 1)));
  return { scalars, series };
}

export function checkEnoughData(temperatureDeviation: number[]): string | null {
  if (!Number.isFinite(temperatureDeviation[0])) return 'Für heute fehlt die Temperaturabweichung';
  const fehlend = temperatureDeviation.slice(0, 14).filter((v) => !Number.isFinite(v)).length;
  if (fehlend > 7) return `In den letzten 14 Tagen fehlen ${fehlend} Temperaturwerte (höchstens 7 erlaubt)`;
  return null;
}

export function demographicGroup(inp: IllnessInput): number {
  if (inp.sex >= 1) return GROUP_MALE;
  const hatPhase = Number.isFinite(inp.cyclePhase);
  const grund = inp.reasonForNoCyclePhase;
  const period = inp.predictedPeriodStart, ovul = inp.predictedOvulation;
  if (Number.isFinite(period) && Number.isFinite(ovul))
    return (ovul as number) < 0 || (ovul as number) > (period as number) ? GROUP_LUTEAL : GROUP_FOLLICULAR;
  if (!hatPhase) {
    if (grund === REASON_NOT_ENOUGH_DATA || grund === REASON_CYCLE_TOO_LONG || grund === REASON_PREGNANT)
      return GROUP_LUTEAL;
    return GROUP_FEMALE_NON_CYCLER;
  }
  return GROUP_FEMALE_NON_CYCLER;
}

export function linearCalibration(pred: number, group: number): number {
  const th = TARGET_THRESHOLDS[group], sl = SLOPES[group], ic = INTERCEPTS[group];
  for (let i = 0; i + 1 < th.length; i++)
    if (pred >= th[i] && pred <= th[i + 1]) return pred * sl[i] + ic[i];
  return pred;
}

export function calcDecision(score: number): number {
  let out = 0;
  for (let i = 0; i < LEVELS.length; i++) if (score >= LEVELS[i]) out = i;
  return out;
}

const nanMean = (a: number[]) => {
  const v = a.filter(Number.isFinite);
  return v.length ? v.reduce((x, y) => x + y, 0) / v.length : NaN;
};
const nanStd = (a: number[]) => {
  const v = a.filter(Number.isFinite);
  if (!v.length) return NaN;
  const m = v.reduce((x, y) => x + y, 0) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length);
};

export const BASELINE_SKIP_DAYS = 5;

export function computeBiomarkers(inp: IllnessInput): Biomarker[] {
  const reihen = [inp.averageBreath, inp.averageHeartRate, inp.lowestHeartRate, inp.averageHrv,
                  inp.temperatureDeviation, inp.sedentaryTime, inp.restingTime];

  const ausBaseline: (readonly [number, number] | null)[] = [
    null,
    null,
    [inp.restingHrAvg, inp.restingHrDev],
    null,
    [0, inp.temperatureDev],
    [inp.sedentaryActivityAvg, inp.sedentaryActivityDev],
    null,
  ];
  return BIOMARKER_CONFIG.map((cfg, i) => {
    const serie = reihen[i];
    const val = serie[0];
    const bl = ausBaseline[i];
    const fenster = serie.slice(BASELINE_SKIP_DAYS);
    const mean = bl ? bl[0] : nanMean(fenster);
    const std = bl ? bl[1] : nanStd(fenster);
    const low = mean - cfg.threshold * std, high = mean + cfg.threshold * std;
    let flag = 0;
    if (!Number.isFinite(val) || !Number.isFinite(low)) flag = NaN;
    else {
      if (cfg.sign <= 0 && val < low) flag = 1;
      if (cfg.sign >= 0 && val > high) flag = 1;
    }
    return { name: cfg.name, flag, value: val, low, high };
  });
}

export function postprocess(raw: number, inp: IllnessInput): IllnessResult {
  const group = demographicGroup(inp);
  const score = linearCalibration(raw, group);
  return { raw, score, decision: calcDecision(score), group, biomarkers: computeBiomarkers(inp) };
}
