import {
  SIGNAL_LEN, EVENT_LEN, EPOCH_LEN, HIGH_RES_STEP, LOW_RES_STEP, N_STAGES,
  arange, interpolateWithGaps, standardScaleInPlace, roundHalfEven, cropOrPad,
  type IbiBeat,
} from './sleepnet.ts';

const f32 = Math.fround;
const NaNv = Number.NaN;

export const BDI_HIGH_RES_CH = 2;
export const APNEA_EVENT_THRESHOLD = 0.5;

export const BDI_VERSION = 2;
export const BDI_ELEVATED_THRESHOLD = 15;
const ODI_MULTIPLIER = 100;

const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

function bdiReferenceMs(bedStartMs: number, bedEndMs: number): number {
  const bsF = Math.floor(bedStartMs / 1000) * 1000;
  const beF = Math.floor(bedEndMs / 1000) * 1000;
  const mid = Math.floor((bsF + beF) / 2);
  return Math.floor(mid / 60000) * 60000;
}

const relS = (ms: number, refMs: number): number => f32(f32(ms - refMs) / 1000);

export interface BdiInput {
  bedStartMs: number;
  bedEndMs: number;
  ibi: IbiBeat[];
}

export interface BdiModelInput {

  highRes: Float32Array;
  refMs: number;
  padLeft: number;
  eventLen: number;

  lowResTimestamps: Float64Array;

  highResTimeRel: Float64Array;

  ibiInterpRaw: Float64Array;
}

function buildBdiHighRes(ibi: IbiBeat[], refMs: number, highResTime: Float64Array): {
  ibiInterp: Float64Array; ampInterp: Float64Array; ibiInterpRaw: Float64Array;
} {

  const rows = ibi
    .map((b) => ({ t: relS(b.tMs, refMs), ibi: f32(b.ibiMs), amp: f32(b.amp), valid: b.valid }));
  let run = -Infinity;
  for (const r of rows) { run = r.t > run ? r.t : run; r.t = run; }

  const tsIbi: number[] = [], vIbi: number[] = [], tsAmp: number[] = [], vAmp: number[] = [];
  for (const r of rows) {
    if (r.valid !== 1 || !(r.ibi < 2000)) continue;
    tsIbi.push(r.t); vIbi.push(r.ibi);
    tsAmp.push(r.t); vAmp.push(r.amp === 0 ? NaNv : r.amp);
  }

  const ibiInterp = interpolateWithGaps(highResTime, tsIbi, vIbi, 5);
  const ampInterp = interpolateWithGaps(highResTime, tsAmp, vAmp, 5);

  for (let i = 0; i < ibiInterp.length; i++) ibiInterp[i] = roundHalfEven(ibiInterp[i], 0);
  for (let i = 0; i < ampInterp.length; i++) ampInterp[i] = roundHalfEven(ampInterp[i], 0);

  const ibiInterpRaw = Float64Array.from(ibiInterp);

  for (let i = 0; i < ibiInterp.length; i++) {
    if (Number.isNaN(ibiInterp[i])) continue;
    const c = clamp(ibiInterp[i], 300, 1875);
    ibiInterp[i] = f32(60000 / c);
  }
  standardScaleInPlace(ibiInterp);
  for (let i = 0; i < ampInterp.length; i++) ampInterp[i] = Number.isNaN(ampInterp[i]) ? NaNv : clamp(ampInterp[i], 0, 5000);
  standardScaleInPlace(ampInterp);

  return { ibiInterp, ampInterp, ibiInterpRaw };
}

export function buildBdiInput(inp: BdiInput): BdiModelInput {
  const bsF = Math.floor(inp.bedStartMs / 1000) * 1000;
  const beF = Math.floor(inp.bedEndMs / 1000) * 1000;
  const refMs = bdiReferenceMs(inp.bedStartMs, inp.bedEndMs);
  const bsRel = relS(bsF, refMs);
  const beRel = relS(beF, refMs);
  const highResTime = arange(bsRel, beRel - 1e-9, HIGH_RES_STEP);
  const lowResTime = arange(bsRel, beRel - 1e-9, LOW_RES_STEP);

  const { ibiInterp, ampInterp, ibiInterpRaw } = buildBdiHighRes(inp.ibi, refMs, highResTime);

  const signalLen = highResTime.length;
  const eventLen = lowResTime.length;
  const paddingSignals = SIGNAL_LEN - signalLen;
  const isSignalOdd = signalLen % 2;
  const isEventOdd = eventLen % 2;
  const hrPadLeft = Math.floor(paddingSignals / 2) + isSignalOdd + EPOCH_LEN * isEventOdd;
  const hrPadRight = Math.floor(paddingSignals / 2) - EPOCH_LEN * isEventOdd;
  const paddingEvent = EVENT_LEN - eventLen;
  const lrPadLeft = isEventOdd + Math.floor(paddingEvent / 2);
  const lrPadRight = Math.floor(paddingEvent / 2);

  const padIbi = cropOrPad(ibiInterp, hrPadLeft, hrPadRight, SIGNAL_LEN);
  const padAmp = cropOrPad(ampInterp, hrPadLeft, hrPadRight, SIGNAL_LEN);
  const highRes = new Float32Array(SIGNAL_LEN * 2);
  for (let t = 0; t < SIGNAL_LEN; t++) { highRes[t * 2] = padIbi[t]; highRes[t * 2 + 1] = padAmp[t]; }

  let realLrt = lowResTime;
  let padLeftEff = lrPadLeft;
  if (lrPadLeft < 0) { realLrt = realLrt.subarray(-lrPadLeft); padLeftEff = 0; }
  if (lrPadRight < 0) realLrt = realLrt.subarray(0, realLrt.length + lrPadRight);

  return {
    highRes, refMs,
    padLeft: padLeftEff, eventLen: realLrt.length,
    lowResTimestamps: Float64Array.from(realLrt),
    highResTimeRel: highResTime,
    ibiInterpRaw,
  };
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

export type BdiSignalQuality = 1 | 3 | 4;

export interface BdiResult {

  bdiIndex: number;

  bdiStatus: 0 | 2 | null;

  signalQuality: BdiSignalQuality;

  tstMin: number;

  odiNrem: number;
  odiRem: number;

  pCoverageIbi: number;

  apneaEpochs: number;
  sleepEpochs: number;

  meanApneaProb: number;

  stages: number[];

  apneaProb: number[];

  apneaEvents: number[];

  timestampsMs: number[];

  metrics: number[];
}

export function computeBdiMetrics(
  staging: Float32Array | number[],
  apnea: Float32Array | number[],
  mi: BdiModelInput,
): BdiResult {
  const { padLeft, eventLen, refMs, lowResTimestamps } = mi;

  const stages = new Array<number>(eventLen);
  const apneaProb = new Array<number>(eventLen);
  const apneaEvents = new Array<number>(eventLen);
  const timestampsMs = new Array<number>(eventLen);

  for (let e = 0; e < eventLen; e++) {
    const col = padLeft + e;

    let bestK = 0, bestV = -Infinity;
    for (let k = 0; k < N_STAGES; k++) {
      const v = staging[k * EVENT_LEN + col];
      if (v > bestV) { bestV = v; bestK = k; }
    }
    stages[e] = bestK + 1;
    const p = sigmoid(apnea[col]);
    apneaProb[e] = p;
    apneaEvents[e] = p >= APNEA_EVENT_THRESHOLD ? 1 : 0;
    const relEnd = lowResTimestamps[e] + 30;
    timestampsMs[e] = Math.round(relEnd * 1000) + refMs;
  }

  let nSleep = 0, nNrem = 0, nRem = 0, apneaSleep = 0, apneaNrem = 0, apneaRem = 0, meanProb = 0;
  for (let e = 0; e < eventLen; e++) {
    const s = stages[e];
    const isNrem = s === 1 || s === 2;
    const isRem = s === 3;
    meanProb += apneaProb[e];
    if (isNrem) { nNrem++; nSleep++; if (apneaEvents[e]) { apneaNrem++; apneaSleep++; } }
    else if (isRem) { nRem++; nSleep++; if (apneaEvents[e]) { apneaRem++; apneaSleep++; } }
  }
  meanProb = eventLen ? meanProb / eventLen : 0;
  const tst = nSleep / 2;
  const odi = (apneaSleep / (tst * 2)) * ODI_MULTIPLIER;
  const odiNrem = (apneaNrem / nNrem) * ODI_MULTIPLIER;
  const odiRem = (apneaRem / nRem) * ODI_MULTIPLIER;
  let bdiStatusNum: number = odi >= BDI_ELEVATED_THRESHOLD ? 2 : 0;

  const tstModel = tst;
  const sqTst = tstModel >= 180 ? 1 : 0;
  let pCoverageIbi = NaNv;
  let sqCov = 0;
  if (sqTst) {

    let firstSleep = -1, lastSleep = -1;
    for (let e = 0; e < eventLen; e++) {
      const s = stages[e];
      if (s === 1 || s === 2 || s === 3) { if (firstSleep < 0) firstSleep = e; lastSleep = e; }
    }
    if (firstSleep >= 0) {
      const sptStart = lowResTimestamps[firstSleep];
      const sptStop = lowResTimestamps[lastSleep] + 30;
      let nIn = 0, nValid = 0;
      const hrt = mi.highResTimeRel, ibiRaw = mi.ibiInterpRaw;
      for (let i = 0; i < hrt.length; i++) {
        if (hrt[i] >= sptStart && hrt[i] < sptStop) { nIn++; if (!Number.isNaN(ibiRaw[i])) nValid++; }
      }
      pCoverageIbi = nIn > 0 ? (nValid / nIn) * 100 : NaNv;
      sqCov = pCoverageIbi >= 70 ? 1 : 0;
    }
  }
  let signalQuality: BdiSignalQuality = 1;
  let bdiStatus: 0 | 2 | null = bdiStatusNum === 2 ? 2 : 0;
  if (!(sqTst === 1 && sqCov === 1)) {

    signalQuality = ((sqTst <= sqCov ? 0 : 1) + 3) as BdiSignalQuality;
    bdiStatus = null;
    bdiStatusNum = NaNv;
  }

  const metrics = [bdiStatusNum, signalQuality, tst, odi, odiNrem, odiRem];

  return {
    bdiIndex: odi,
    bdiStatus,
    signalQuality,
    tstMin: tst,
    odiNrem, odiRem,
    pCoverageIbi,
    apneaEpochs: apneaSleep,
    sleepEpochs: nSleep,
    meanApneaProb: meanProb,
    stages, apneaProb, apneaEvents, timestampsMs,
    metrics,
  };
}
