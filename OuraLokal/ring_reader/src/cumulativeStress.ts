
export const CS = {
  minDaysRequired: 21,
  feverLimit: 38,
  lutealPhaseCorrection: 0.2,
  minSleepLengthS: 480 * 60,
  minHrvCoverage: 0.2,
  dimToDrop: 0,
  positiveClusters: [1, 3],
} as const;

export const FA_MEAN = [
  0.10457482188940048, 0.9930444955825806, 0.24977049231529236, 1.1226540803909302,
  0.881184458732605, 1.4996731281280518, 0.39188283681869507, 0.9997258186340332, 0.9669352173805237,
];
export const FA_STD = [
  0.04387037828564644, 0.026454640552401543, 0.05905554071068764, 0.04571321979165077,
  0.05036284029483795, 0.15016557276248932, 0.11123973876237869, 0.04801531881093979, 0.009087339974939823,
];
export const FA_WEIGHTS: number[][] = [
  [-0.07036223262548447, 0.4358504116535187, -0.13883548974990845, 0.3559507429599762, 0.43046554923057556, -0.6998152136802673],
  [0.7935368418693542, -0.01859617978334427, -0.1079961434006691, 0.1495688110589981, 0.2647556662559509, 0.07283797115087509],
  [0.09056272357702255, 0.6134832501411438, 0.08736150711774826, -0.11270169913768768, 0.027195919305086136, 0.27540236711502075],
  [0.2001131922006607, -0.15452834963798523, 0.6029432415962219, -0.21117737889289856, 0.1400648057460785, -0.37224218249320984],
  [-0.00461251987144351, -0.012503179721534252, 0.10093201696872711, 0.6878532767295837, -0.01876858063042164, 0.17109200358390808],
  [0.05462959036231041, -0.023679440841078758, -0.00126781000290066, -0.000839599990285933, -0.3645865023136139, -0.11662832647562027],
  [0.013042760081589222, 0.02447034977376461, 0.4578036069869995, 0.0902371034026146, -0.004588770214468241, 0.08094818890094757],
  [-0.057359740138053894, -0.030803119763731956, 0.00673930998891592, -0.003534170100465417, 0.06425642222166061, 0.00819034967571497],
  [-0.016307249665260315, 0.03185049816966057, 0.019090309739112854, 0.05693652108311653, 0.07533381879329681, 0.22117199003696442],
];
export const CLUSTER_CENTROIDS: number[][] = [
  [-0.1535000056028366, -0.8428000211715698, -1.2050000429153442, -0.7878999710083008, 0.12139999866485596],
  [1.0157999992370605, 0.3264999985694885, 0.6563000082969666, 1.2821999788284302, -1.423699975013733],
  [0.7879999876022339, -0.3499000072479248, 0.039500001817941666, 0.4097999930381775, 0.10140000283718109],
  [-0.3693000078201294, 1.0161999464035034, -0.035100001841783524, 0.09700000286102295, 0.008999999612569809],
  [-0.6065999865531921, -0.26499998569488525, 0.33889999985694885, -0.5015000104904175, 0.47110000252723694],
];
export const CONTRIB_MEANS = [0.5884000062942505, -0.2734000086784363, 0.13609999418258667, -0.06360000371932983, 0.20810000598430634];
export const CONTRIB_01P = [-2.0299999713897705, -1.809999942779541, -3.799999952316284, -1.9500000476837158, -3.5399999618530273];
export const CONTRIB_99P = [5.260000228881836, 2.7799999713897705, 1.850000023841858, 2.799999952316284, 1.7200000286102295];
export const CONTRIB_LEVELS: number[][] = [
  [100.0, -100.0, -100.0, -100.0, -100.0, -100.0],
  [85.0, -17.0, -7.0, -1.0, -10.0, -20.0],
  [70.0, -10.0, 8.0, 8.0, 4.0, -3.0],
  [60.0, 21.0, 35.0, 30.0, 25.0, 24.0],
  [0.0, 100.0, 100.0, 100.0, 100.0, 100.0],
];

const isNum = (x: number): boolean => Number.isFinite(x);
function nanFilter(xs: number[]): number[] { const o: number[] = []; for (const x of xs) if (isNum(x)) o.push(x); return o; }
function sum(xs: number[]): number { let s = 0; for (const x of xs) s += x; return s; }
function nanmean(xs: number[]): number { const v = nanFilter(xs); return v.length ? sum(v) / v.length : NaN; }
function maxOf(xs: number[]): number { let m = xs[0]; for (let i = 1; i < xs.length; i++) if (xs[i] > m) m = xs[i]; return m; }

function lowerMedian(sorted: number[]): number { return sorted[Math.floor((sorted.length - 1) / 2)]; }

export function numpyMedian(xs: number[]): number {
  const v = nanFilter(xs);
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b);
  const withMax = [...s, maxOf(s)].sort((a, b) => a - b);
  return (lowerMedian(withMax) + lowerMedian(s)) / 2;
}

function stdUnbiased(xs: number[]): number {
  const n = xs.length;
  if (n < 2) return NaN;
  const m = sum(xs) / n;
  let ss = 0; for (const x of xs) { const d = x - m; ss += d * d; }
  return Math.sqrt(ss / (n - 1));
}

export function quantileLinear(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return NaN;
  if (n === 1) return s[0];
  const pos = q * (n - 1);
  const lo = Math.floor(pos);
  const frac = pos - lo;
  const hi = lo + 1 < n ? lo + 1 : n - 1;
  return s[lo] + frac * (s[hi] - s[lo]);
}

function roundHalfEven(x: number): number {
  const r = Math.round(x);

  if (Math.abs(x - Math.trunc(x) - 0.5) < 1e-9 || Math.abs(x - Math.trunc(x) + 0.5) < 1e-9) {
    const fl = Math.floor(x);
    if (Math.abs(x - fl - 0.5) < 1e-9) return fl % 2 === 0 ? fl : fl + 1;
  }
  return r;
}

function softmin(xs: number[]): number[] {
  const neg = xs.map((x) => -x);
  const m = maxOf(neg);
  const ex = neg.map((y) => Math.exp(y - m));
  const s = sum(ex);
  return ex.map((e) => e / s);
}

export function torchHuber(tensor: number[], c = 1.5, tol = 1e-5, maxIter = 50, eps = 1e-8): number {
  const valid = nanFilter(tensor);
  if (valid.length === 0) return NaN;
  const mu = numpyMedian(valid);
  const scale = stdUnbiased(valid);
  const p90 = quantileLinear(valid, 0.9);
  const r80 = p90 - quantileLinear(valid, 0.1);
  const outlierScale = scale > r80 ? scale : r80;
  const cutoff = mu + outlierScale * 3.4;
  const vv: number[] = [];
  for (const v of valid) if (v <= cutoff || v < p90 + 7) vv.push(v);

  let scale0 = scale, mu0 = mu, i = 0;
  let cont = maxIter > 0;
  while (cont) {
    let contFlag: boolean, newScale: number, newMu: number;
    if (scale0 < eps) {
      contFlag = false; newScale = scale0; newMu = mu0;
    } else {
      const threshold = scale0 * c;
      const weights = vv.map((x) => { const ar = Math.abs(x - mu0); return ar <= threshold ? 1 : threshold / (ar + eps); });
      let wsum = 0, wxsum = 0;
      for (let k = 0; k < vv.length; k++) { wsum += weights[k]; wxsum += weights[k] * vv[k]; }
      const mu1 = wxsum / wsum;
      let wr2 = 0;
      for (let k = 0; k < vv.length; k++) { const r = vv[k] - mu1; wr2 += weights[k] * r * r; }
      const scaleNew = Math.sqrt(wr2 / wsum);
      if (Math.abs(scaleNew - scale0) < tol) { contFlag = false; newScale = scale0; newMu = mu1; }
      else { contFlag = true; newScale = scaleNew; newMu = mu1; }
    }
    i = i + 1;
    cont = i < maxIter && contFlag;
    scale0 = newScale; mu0 = newMu;
  }
  return scale0;
}

export interface CumulativeStressInput {

  gotUps: number[]; lowestHeartRate: number[]; averageHrv: number[]; restingHrAverage: number[];
  longSleepHrv: number[]; highestTemperature: number[]; temperatureDev: number[]; temperatureDevBaseline: number[];
  totalSleepDuration: number[]; cyclePhase: number[];

  interpretedCyclePhase: number[]; sleepFragmentationIndex: number[]; normHrvMedianHR5min: number[];
  medianHrvQuality5min: number[]; normalisedIqr: number[]; normTempWake: number[]; averageMetMinutes: number[];

  sleepPhase30Sec: number[]; hrvItems: number[]; hrvMedianHR5min: number[]; hrvQuality5min: number[]; tempSkin: number[];

  temperatureAvg: number; nDaysToOvulation: number; nDaysToPeriod: number;

  bedtimeStartMs: number; tempSkinTimestampsMs: number[];
}

export interface CumulativeStressResult {
  status: 'ok' | 'insufficient';

  score: number;

  contributors: { fragmentation: number; heart: number; sleepMotions: number; activity: number; temperature: number };

  ui: { fragmentation: number; heart: number; sleepMotions: number; activity: number; temperature: number };

  latest: { sfi: number; normHrvMedianHR5min: number; medianHrvQuality5min: number; normalisedIqr: number; normTempWake: number };
  clusterProba: number[];

  validDays: number;
  hrvCoverage: number;
  sufficientSleep: boolean;
  interpretedCyclePhaseLatest: number;
}

function determineCyclePhase(
  interpretedCyclePhase: number[], cyclePhase: number[], nDaysToOvulation: number, nDaysToPeriod: number,
): { finalInterpreted: number[]; latest: number } {

  const rev = [...cyclePhase].reverse();
  const filled: number[] = [];
  for (let i = 0; i < interpretedCyclePhase.length; i++) {
    let v = interpretedCyclePhase[i];
    if (!isNum(v)) v = rev[i];
    if (!isNum(v)) v = 0;
    filled.push(v);
  }
  let latest: number;
  const ovNan = !isNum(nDaysToOvulation);
  const perNan = !isNum(nDaysToPeriod);
  if (ovNan || Math.abs(nDaysToOvulation) > 40 || perNan || Math.abs(nDaysToPeriod) > 40) {
    latest = cyclePhase[cyclePhase.length - 1];
  } else {
    latest = (nDaysToOvulation < 0 || nDaysToOvulation > nDaysToPeriod) ? 1 : 0;
  }
  return { finalInterpreted: [...filled, latest], latest };
}

function calculateSfi(hypnogram: number[]): number {
  let allNan = true; for (const x of hypnogram) if (isNum(x)) { allNan = false; break; }
  if (allNan) return NaN;
  let c1 = 0, c2 = 0, c3 = 0, c4 = 0;
  for (const x of hypnogram) { if (x === 1) c1++; else if (x === 2) c2++; else if (x === 3) c3++; else if (x === 4) c4++; }
  const totalSleep = c1 + c2 + c3;
  if (totalSleep === 0) return NaN;
  let transitions = 0;
  for (let i = 1; i < hypnogram.length; i++) if (hypnogram[i] !== hypnogram[i - 1]) transitions++;
  transitions -= 1;
  const sfi = (c4 + transitions) / (totalSleep / 120);
  return sfi < 100 ? sfi : 100;
}

function calculateNormIqr(hrvItems: number[]): { value: number; coverage: number } {
  let nonNan = 0; for (const x of hrvItems) if (isNum(x)) nonNan++;
  const coverage = hrvItems.length ? nonNan / hrvItems.length : NaN;
  if (coverage < CS.minHrvCoverage) return { value: NaN, coverage };
  const v = nanFilter(hrvItems);
  if (!v.length) return { value: NaN, coverage };
  const iqr = quantileLinear(v, 0.75) - quantileLinear(v, 0.25);
  return { value: iqr / nanmean(v), coverage };
}

function removeTempOutliers(tempWake: number[]): number[] {
  const belowFever = tempWake.filter((x) => x < CS.feverLimit);
  let allNan = true; for (const x of belowFever) if (isNum(x)) { allNan = false; break; }
  if (allNan) return [NaN];
  const q95 = quantileLinear(nanFilter(belowFever), 0.95);
  const q05 = quantileLinear(nanFilter(belowFever), 0.05);
  const out: number[] = [];
  for (const x of belowFever) if (x >= q05 && x <= q95) out.push(x);
  return out;
}

function normaliseTemperatureWake(
  tempSkin: number[], temperatureAvg: number, sleepPhase30Sec: number[], bedtimeStartSec: number, tempSkinTsSec: number[],
): number {
  let allNan = true; for (const x of tempSkin) if (isNum(x)) { allNan = false; break; }
  if (allNan) return NaN;
  if (bedtimeStartSec === -1) return NaN;
  if (tempSkinTsSec.length === 1 && tempSkinTsSec[0] === -1) return NaN;
  const bedtimeStart30s = Math.floor(bedtimeStartSec / 30) * 30;
  let n1min = Math.trunc(sleepPhase30Sec.length / 2);
  let sp = sleepPhase30Sec;
  if (n1min * 2 < sleepPhase30Sec.length) { n1min += 1; sp = [...sleepPhase30Sec, -1]; }

  const maxPerMin: number[] = [];
  for (let i = 0; i < n1min; i++) { const a = sp[2 * i], b = sp[2 * i + 1]; maxPerMin.push(a > b ? a : b); }
  const spTs: number[] = [];
  for (let i = 0; i < n1min; i++) spTs.push(i * 60 + bedtimeStart30s);

  const matchMask: boolean[] = [];
  const tempIdx: number[] = [];
  for (let i = 0; i < n1min; i++) {
    let best = 0, bestD = Infinity, anyMatch = false;
    for (let j = 0; j < tempSkinTsSec.length; j++) {
      const d = Math.abs(spTs[i] - tempSkinTsSec[j]);
      if (d < bestD) { bestD = d; best = j; }
      if (d < 5) anyMatch = true;
    }
    tempIdx.push(best); matchMask.push(anyMatch);
  }
  const matched: number[] = [];
  for (let i = 0; i < n1min; i++) if (maxPerMin[i] === 4 && matchMask[i]) matched.push(tempSkin[tempIdx[i]]);
  if (matched.length === 0) return NaN;
  const clean = removeTempOutliers(matched);
  let allNanC = true; for (const x of clean) if (isNum(x)) { allNanC = false; break; }
  if (allNanC) return NaN;
  return nanmean(clean) / temperatureAvg;
}

function factorAnalysis(X: number[]): number[] {
  const xScale = X.map((v, i) => (v - FA_MEAN[i]) / FA_STD[i]);
  const scores: number[] = new Array(6).fill(0);
  for (let j = 0; j < 6; j++) { let s = 0; for (let i = 0; i < 9; i++) s += xScale[i] * FA_WEIGHTS[i][j]; scores[j] = s; }

  const out: number[] = [];
  for (let j = 0; j < 6; j++) if (j !== CS.dimToDrop) out.push(scores[j]);
  return out;
}

function clusterProba(faOutput: number[]): { positive: number; proba: number[] } {
  const dist: number[] = [];
  for (const centroid of CLUSTER_CENTROIDS) {
    let ss = 0; for (let k = 0; k < 5; k++) { const d = centroid[k] - faOutput[k]; ss += d * d; }
    dist.push(Math.sqrt(ss));
  }
  const proba = softmin(dist);
  let positive = 0; for (const idx of CS.positiveClusters) positive += proba[idx];
  return { positive, proba };
}

function scaleContributors(faOutput: number[]): number[] {
  return faOutput.map((v, i) => {
    const x = v - CONTRIB_MEANS[i];
    let y = x > 0 ? x / CONTRIB_99P[i] : x / (-CONTRIB_01P[i]);
    if (y < -1) y = -1; else if (y > 1) y = 1;
    return y * 100;
  });
}

export function estimateChronicStress(s: {
  gotUps: number[]; totalSleepDuration: number[]; normHrMin: number[]; sleepFragmentationIndex: number[];
  normHrvMedianHR5min: number[]; medianHrvQuality5min: number[]; averageMetMinutes: number[];
  normalisedIqr: number[]; medianbaselineRatioNhrv: number[]; normTempWake: number[];
}): { score: number; scaledContributors: number[]; clusterProba: number[] } {
  const normGotUpsHuber = torchHuber(s.gotUps) / (nanmean(s.totalSleepDuration) / 60 / 60);
  const X = [
    normGotUpsHuber,
    numpyMedian(s.normHrMin),
    numpyMedian(s.sleepFragmentationIndex),
    numpyMedian(s.normHrvMedianHR5min),
    numpyMedian(s.medianHrvQuality5min),
    numpyMedian(s.averageMetMinutes),
    numpyMedian(s.normalisedIqr),
    numpyMedian(s.medianbaselineRatioNhrv),
    numpyMedian(s.normTempWake),
  ];
  const faOutput = factorAnalysis(X);
  const { positive, proba } = clusterProba(faOutput);
  const scaled = scaleContributors(faOutput);
  const score = roundHalfEven(positive * 100);
  return { score, scaledContributors: scaled, clusterProba: proba };
}

function getUiContributors(fwdContributors: number[]): number[] {

  const uiUpper = [0, 1, 2, 3].map((r) => CONTRIB_LEVELS[r][0]);
  const uiLower = [1, 2, 3, 4].map((r) => CONTRIB_LEVELS[r][0]);
  const rawUpper = [0, 1, 2, 3].map((r) => CONTRIB_LEVELS[r].slice(1));
  const rawLower = [1, 2, 3, 4].map((r) => CONTRIB_LEVELS[r].slice(1));
  const out: number[] = new Array(5).fill(NaN);
  for (let i = 0; i < 5; i++) {
    const rawInput0 = fwdContributors[i] * -1;
    let acc = 0;
    for (let seg = 0; seg < 4; seg++) {
      const ru = rawUpper[seg][i], rl = rawLower[seg][i];
      const inSeg = rawInput0 >= ru && rawInput0 < rl;
      const slope = (uiLower[seg] - uiUpper[seg]) / (rl - ru);
      const intercept = uiLower[seg] - slope * rl;
      const val = rawInput0 * slope + intercept;
      if (inSeg) acc += val;
    }
    out[i] = acc;
  }
  return out;
}

export function cumulativeStress(inp: CumulativeStressInput): CumulativeStressResult {

  const hrvMedianHR = inp.hrvMedianHR5min.map((x) => (x < 1 ? NaN : x));

  const bedtimeStartSec = Math.floor(inp.bedtimeStartMs / 1000);
  const tempSkinTsSec = inp.tempSkinTimestampsMs.map((x) => Math.floor(x / 1000));

  const cyc = determineCyclePhase(inp.interpretedCyclePhase, inp.cyclePhase, inp.nDaysToOvulation, inp.nDaysToPeriod);
  const tempDevLimit = inp.temperatureDevBaseline.map((b, i) => b + cyc.finalInterpreted[i] * CS.lutealPhaseCorrection);

  const feverMask31 = inp.highestTemperature.map((h, i) => h > CS.feverLimit || inp.temperatureDev[i] > tempDevLimit[i]);
  const feverLatest = feverMask31[feverMask31.length - 1];
  const maskNan = (arr: number[], mask: boolean[]) => arr.map((v, i) => (mask[i] ? NaN : v));
  const feverMask30 = feverMask31.slice(0, feverMask31.length - 1);
  const gotUps0 = maskNan(inp.gotUps, feverMask31);
  const lowestHr0 = maskNan(inp.lowestHeartRate, feverMask31);
  const averageHrv0 = maskNan(inp.averageHrv, feverMask31);
  const restingHr0 = maskNan(inp.restingHrAverage, feverMask31);
  const longSleepHrv0 = maskNan(inp.longSleepHrv, feverMask31);
  const totalSleep0 = maskNan(inp.totalSleepDuration, feverMask31);
  const avgMet0 = inp.averageMetMinutes.map((v, i) => (feverMask30[i] ? NaN : v));
  const sleepPhase = feverLatest ? inp.sleepPhase30Sec.map(() => NaN) : inp.sleepPhase30Sec;
  const hrvQual = feverLatest ? inp.hrvQuality5min.map(() => NaN) : inp.hrvQuality5min;
  const tempSkin = feverLatest ? inp.tempSkin.map(() => NaN) : inp.tempSkin;

  const tsdLatest = totalSleep0[totalSleep0.length - 1];
  const sufficientSleep = isNum(tsdLatest) && tsdLatest / 60 / 60 >= 4;

  let sfiLatest = NaN, nhrvLatest = NaN, mhqLatest = NaN, iqrLatest = NaN, ntwLatest = NaN, hrvCoverage = NaN;
  if (sufficientSleep) {
    sfiLatest = calculateSfi(sleepPhase);
    nhrvLatest = nanmean(hrvMedianHR) / restingHr0[restingHr0.length - 1];
    const iqr = calculateNormIqr(inp.hrvItems);
    iqrLatest = iqr.value; hrvCoverage = iqr.coverage;
    mhqLatest = nanmean(hrvQual) / 100;
    ntwLatest = normaliseTemperatureWake(tempSkin, inp.temperatureAvg, sleepPhase, bedtimeStartSec, tempSkinTsSec);
  }

  const normHrMin = lowestHr0.map((v, i) => v / restingHr0[i]);
  const medianbaselineRatioNhrv = averageHrv0.map((v, i) => v / longSleepHrv0[i]);

  const sfiSeries = [...inp.sleepFragmentationIndex, sfiLatest].map((v) => v / 100);
  const nhrvSeries = [...inp.normHrvMedianHR5min, nhrvLatest];
  const mhqSeries = [...inp.medianHrvQuality5min, mhqLatest];
  const iqrSeries = [...inp.normalisedIqr, iqrLatest];
  const ntwSeries = [...inp.normTempWake, ntwLatest];

  const checkTensors = [sfiSeries, nhrvSeries, mhqSeries, iqrSeries, ntwSeries, normHrMin, avgMet0, medianbaselineRatioNhrv, gotUps0];
  let enoughHistory = true;
  for (const arr of checkTensors) { let nn = 0; for (const x of arr) if (isNum(x)) nn++; if (nn < CS.minDaysRequired) { enoughHistory = false; break; } }
  const canProduceScore = enoughHistory;

  let validDays = 0; for (const x of gotUps0) if (isNum(x)) validDays++;

  const latest = {
    sfi: sfiLatest, normHrvMedianHR5min: nhrvLatest, medianHrvQuality5min: mhqLatest,
    normalisedIqr: iqrLatest, normTempWake: ntwLatest,
  };

  if (!canProduceScore) {
    return {
      status: 'insufficient', score: NaN,
      contributors: { fragmentation: NaN, heart: NaN, sleepMotions: NaN, activity: NaN, temperature: NaN },
      ui: { fragmentation: NaN, heart: NaN, sleepMotions: NaN, activity: NaN, temperature: NaN },
      latest, clusterProba: CLUSTER_CENTROIDS.map(() => NaN),
      validDays, hrvCoverage, sufficientSleep, interpretedCyclePhaseLatest: cyc.latest,
    };
  }

  const est = estimateChronicStress({
    gotUps: gotUps0, totalSleepDuration: totalSleep0, normHrMin, sleepFragmentationIndex: sfiSeries,
    normHrvMedianHR5min: nhrvSeries, medianHrvQuality5min: mhqSeries, averageMetMinutes: avgMet0,
    normalisedIqr: iqrSeries, medianbaselineRatioNhrv, normTempWake: ntwSeries,
  });
  const sc = est.scaledContributors;

  const fwd = [-sc[0], -sc[1], -sc[2], -sc[3], sc[4]];
  const ui = getUiContributors(fwd);

  return {
    status: 'ok', score: est.score,
    contributors: { fragmentation: fwd[0], heart: fwd[1], sleepMotions: fwd[2], activity: fwd[3], temperature: fwd[4] },
    ui: { fragmentation: ui[0], heart: ui[1], sleepMotions: ui[2], activity: ui[3], temperature: ui[4] },
    latest, clusterProba: est.clusterProba,
    validDays, hrvCoverage, sufficientSleep, interpretedCyclePhaseLatest: cyc.latest,
  };
}
