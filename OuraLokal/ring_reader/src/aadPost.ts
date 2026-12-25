
import { classifySegments } from './aadClassify.ts';

const TOP_K = 3;
const IS_WORKOUT_PROBA_THRESHOLD = 0.5;
const IS_SLEEP_PROBA_THRESHOLD = 0.5;
const MIN_WORKOUT_DURATION_MINUTES = 10;
const MIN_SLEEP_DURATION_MINUTES = 15;
const MERGE_WITH_NEXT_PROBA_THRESHOLD = 0.5;
const COSINE_SIMILARITY_THRESHOLD = 0.6;
const CROSS_PAUSE_COSINE_SIMILARITY_THRESHOLD = 0.6;
const MAX_PAUSE_DURATION_MINUTES = 10;
const MAX_PAUSE_DURATION_PERCENT = 0.5;
const NON_WEAR_MET_THRESHOLD = 0.8;
const NON_WEAR_MET_FRACTION_THRESHOLD = 0.6;
const FAST_PAUSE_MAX_SPEED_KMPH = 6.0;
const FAST_PAUSE_SPEED_BUFFER_PCT = 0.15;
const FAST_PAUSE_HAS_LOCATION_THRESHOLD = 0.1;
const FAST_PAUSE_NO_GPS_POLICY = 'allow';
const MERGE_SAME_ACTIVITY_ID = true;
const SECOND_PASS = true;
const DROP_SLEEPS = true;
const USE_ACTIVE_DURATION = true;
const PREVENT_MERGING_FAST_PAUSES = true;
const ALLOW_NON_WEAR_SEGMENTS = false;
const ACTIVITY_ID_BLACKLIST: readonly number[] = [-1];
const SLEEP_BEHAVIOR_IDS: readonly number[] = [65537, 65536];

const PREDICTED_ACTIVITY_PROBA_THRESHOLD = 0;

const isBlacklisted = (id: number): boolean => ACTIVITY_ID_BLACKLIST.includes(id);

function pairCosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let d = 0; d < a.length; d++) {
    dot += a[d] * b[d];
    na += a[d] * a[d];
    nb += b[d] * b[d];
  }
  const den = Math.max(Math.sqrt(na) * Math.sqrt(nb), 1e-8);
  return dot / den;
}

function top1Ids(embs: number[][], anchors: number[][], mapping: number[]): number[] {
  if (embs.length === 0) return [];
  return classifySegments(embs, anchors, mapping, 1).map((t) => t.ids[0]);
}

function shouldMerge(
  e1: number[], e2: number[], mergeWithNext: number, mergeWithPrev: number,
  cosThr: number | null, id1: number, id2: number,
): boolean {
  const chosenThr = cosThr === null ? COSINE_SIMILARITY_THRESHOLD : cosThr;
  const cosineSimOk = pairCosine(e1, e2) >= chosenThr;
  const mergeProbaOk =
    mergeWithNext >= MERGE_WITH_NEXT_PROBA_THRESHOLD && mergeWithPrev >= MERGE_WITH_NEXT_PROBA_THRESHOLD;
  const sameActivityId = id1 === id2;
  const notBlacklisted = !isBlacklisted(id1) && !isBlacklisted(id2);
  if (MERGE_SAME_ACTIVITY_ID) {
    return (sameActivityId || (cosineSimOk && mergeProbaOk)) && notBlacklisted;
  }
  return cosineSimOk && mergeProbaOk && notBlacklisted;
}

function canMergeAcrossFastPause(sPrev: number[], sCur: number[], sNext: number[]): boolean {
  const pauseSpeed = sCur[8], prevSpeed = sPrev[8], nextSpeed = sNext[8];
  const pauseLoc = sCur[9], prevLoc = sPrev[9], nextLoc = sNext[9];
  const hasGps = (loc: number): boolean => !Number.isNaN(loc) && loc >= FAST_PAUSE_HAS_LOCATION_THRESHOLD;
  const pauseHasGps = hasGps(pauseLoc);
  const prevHasGps = hasGps(prevLoc);
  const nextHasGps = hasGps(nextLoc);
  if (!pauseHasGps && !prevHasGps && !nextHasGps) {
    return FAST_PAUSE_NO_GPS_POLICY === 'allow';
  }
  const z = (s: number): number => (Number.isNaN(s) ? 0 : s);
  const surroundingMaxSpeed = Math.max(z(prevSpeed), z(nextSpeed));
  const effectiveThreshold = Math.max(
    FAST_PAUSE_MAX_SPEED_KMPH, surroundingMaxSpeed * (1 + FAST_PAUSE_SPEED_BUFFER_PCT),
  );
  return z(pauseSpeed) <= effectiveThreshold;
}

interface GroupAgg {
  data: number[][];
  emb: number[][];
  isWorkout: boolean[];
  isSleep: boolean[];
}

interface Behaviors {
  data: number[][];
  emb: number[][];
  groups: number[];
}

function aggregateGroup(
  rows: number[][], embs: number[][], durations: number[], totalDuration: number,
  speeds: number[], hasLoc: number[],
): { data: number[]; emb: number[] } {
  const dim = embs[0].length;
  let wWorkout = 0, wSleep = 0, minPrev = Infinity, minNext = Infinity;
  const meanEmb = new Array<number>(dim).fill(0);
  for (let k = 0; k < rows.length; k++) {
    const d = durations[k];
    wWorkout += rows[k][2] * d;
    wSleep += rows[k][5] * d;
    if (rows[k][4] < minPrev) minPrev = rows[k][4];
    if (rows[k][3] < minNext) minNext = rows[k][3];
    const e = embs[k];
    for (let c = 0; c < dim; c++) meanEmb[c] += e[c] * d;
  }
  for (let c = 0; c < dim; c++) meanEmb[c] /= totalDuration;

  let maxSpeed = NaN;
  for (const s of speeds) if (!Number.isNaN(s)) maxSpeed = Number.isNaN(maxSpeed) ? s : Math.max(maxSpeed, s);

  let locNum = 0, locDen = 0, anyLoc = false;
  for (let k = 0; k < hasLoc.length; k++) {
    if (!Number.isNaN(hasLoc[k])) { locNum += hasLoc[k] * durations[k]; locDen += durations[k]; anyLoc = true; }
  }
  const hasLocation = anyLoc ? locNum / locDen : NaN;

  const start = rows[0][0];
  const end = rows[rows.length - 1][1];
  return {
    data: [start, end, totalDuration, wWorkout / totalDuration, wSleep / totalDuration,
      minPrev, minNext, totalDuration, maxSpeed, hasLocation],
    emb: meanEmb,
  };
}

function behaviorsFromSegments(
  raw: number[][], ringMet: number[], speeds: number[], hasLoc: number[],
  segTop1: number[], segEmb: number[][], anchors: number[][], mapping: number[],
): Behaviors {
  const N = raw.length;
  if (N === 0) return { data: [], emb: [], groups: [] };

  const isWorkout = new Array<boolean>(N);
  const isSleep = new Array<boolean>(N);
  const isBehavior = new Array<boolean>(N);
  for (let i = 0; i < N; i++) {
    const isWp = raw[i][2], isSp = raw[i][5];
    isWorkout[i] = isWp >= IS_WORKOUT_PROBA_THRESHOLD && isWp > isSp && !isBlacklisted(segTop1[i]);
    isSleep[i] = isSp >= IS_SLEEP_PROBA_THRESHOLD && isSp > isWp;
    isBehavior[i] = isWorkout[i] || isSleep[i];
  }

  const groups = new Array<number>(N).fill(0);
  let gidx = 0;
  for (let i = 1; i < N; i++) {
    const ip = i - 1;
    if (!isBehavior[ip] && !isBehavior[i]) {

    } else if (isWorkout[ip] !== isWorkout[i]) {
      gidx += 1;
    } else if (isSleep[ip] !== isSleep[i]) {
      gidx += 1;
    } else if (isWorkout[ip] && isWorkout[i]) {
      if (!shouldMerge(segEmb[ip], segEmb[i], raw[ip][3], raw[i][4], null, segTop1[ip], segTop1[i])) gidx += 1;
    } else if (isSleep[ip] && isSleep[i]) {
      if (!shouldMerge(segEmb[ip], segEmb[i], raw[ip][3], raw[i][4], null, segTop1[ip], segTop1[i])) gidx += 1;
    }
    groups[i] = gidx;
  }
  const numGroups = gidx + 1;

  const fp: GroupAgg = { data: [], emb: [], isWorkout: [], isSleep: [] };
  for (let g = 0; g < numGroups; g++) {
    const idx: number[] = [];
    for (let i = 0; i < N; i++) if (groups[i] === g) idx.push(i);
    const start = raw[idx[0]][0];
    const end = raw[idx[idx.length - 1]][1];
    const total = end + 1 - start;
    const durations = idx.map((i) => raw[i][1] + 1 - raw[i][0]);
    const { data, emb } = aggregateGroup(
      idx.map((i) => raw[i]), idx.map((i) => segEmb[i]), durations, total,
      idx.map((i) => speeds[i]), idx.map((i) => hasLoc[i]),
    );
    fp.data.push(data);
    fp.emb.push(emb);
    fp.isWorkout.push(isWorkout[idx[0]]);
    fp.isSleep.push(isSleep[idx[0]]);
  }

  let groupData = fp.data;
  let groupEmb = fp.emb;

  if (SECOND_PASS) {
    const groupTop1 = top1Ids(fp.emb, anchors, mapping);
    const git = Array.from({ length: numGroups }, (_, i) => i);
    let i = 1;
    while (i < numGroups - 1) {
      const ip = i - 1, inx = i + 1;
      const shouldMergePrevNext = shouldMerge(
        fp.emb[ip], fp.emb[inx], fp.data[ip][6], fp.data[inx][5],
        CROSS_PAUSE_COSINE_SIMILARITY_THRESHOLD, groupTop1[ip], groupTop1[inx],
      );
      let canMergePause =
        !fp.isWorkout[i] && !fp.isSleep[i] &&
        fp.isWorkout[ip] && fp.isWorkout[inx] &&
        fp.data[i][2] <= MAX_PAUSE_DURATION_MINUTES &&
        fp.data[i][2] <= MAX_PAUSE_DURATION_PERCENT * (fp.data[ip][2] + fp.data[inx][2]) &&
        fp.data[i][6] >= MERGE_WITH_NEXT_PROBA_THRESHOLD &&
        fp.data[i][5] >= MERGE_WITH_NEXT_PROBA_THRESHOLD;
      if (canMergePause && PREVENT_MERGING_FAST_PAUSES) {
        canMergePause = canMergeAcrossFastPause(fp.data[ip], fp.data[i], fp.data[inx]);
      }
      if (shouldMergePrevNext && canMergePause) {
        git[i] = git[ip];
        git[inx] = git[ip];
        i += 2;
      } else {
        i += 1;
      }
    }

    const uniqGit = [...new Set(git)].sort((a, b) => a - b);
    const mergedData: number[][] = [];
    const mergedEmb: number[][] = [];
    const dim = fp.emb[0].length;
    for (const gi of uniqGit) {
      const maskIdx: number[] = [];
      for (let k = 0; k < numGroups; k++) if (git[k] === gi) maskIdx.push(k);
      const behaviorMask = maskIdx.map((k) => fp.isWorkout[k] || fp.isSleep[k]);
      let nothingDuration = 0, behaviorDuration = 0;
      for (let k = 0; k < maskIdx.length; k++) {
        if (behaviorMask[k]) behaviorDuration += fp.data[maskIdx[k]][2];
        else nothingDuration += fp.data[maskIdx[k]][2];
      }
      const totalDuration = behaviorDuration + nothingDuration;
      let mWorkout = 0, mSleep = 0;
      const mEmb = new Array<number>(dim).fill(0);
      for (let k = 0; k < maskIdx.length; k++) {
        if (!behaviorMask[k]) continue;
        const row = fp.data[maskIdx[k]];
        mWorkout += row[3] * row[2];
        mSleep += row[4] * row[2];
        const e = fp.emb[maskIdx[k]];
        for (let c = 0; c < dim; c++) mEmb[c] += e[c] * row[2];
      }
      let mergedEmbedding: number[];
      if (behaviorDuration > 0) {
        mergedEmbedding = mEmb.map((v) => v / behaviorDuration);
      } else {

        mergedEmbedding = new Array<number>(dim).fill(0);
        for (const k of maskIdx) { const e = fp.emb[k]; for (let c = 0; c < dim; c++) mergedEmbedding[c] += e[c]; }
        for (let c = 0; c < dim; c++) mergedEmbedding[c] /= maskIdx.length;
      }
      const start = fp.data[maskIdx[0]][0];
      const end = fp.data[maskIdx[maskIdx.length - 1]][1];

      let maxSpeed = NaN;
      for (const k of maskIdx) { const s = fp.data[k][8]; if (!Number.isNaN(s)) maxSpeed = Number.isNaN(maxSpeed) ? s : Math.max(maxSpeed, s); }
      let locNum = 0, locDen = 0, anyLoc = false;
      for (const k of maskIdx) {
        const l = fp.data[k][9];
        if (!Number.isNaN(l)) { locNum += l * fp.data[k][2]; locDen += fp.data[k][2]; anyLoc = true; }
      }
      const hasLocation = anyLoc ? locNum / locDen : NaN;
      const mWorkoutProba = behaviorDuration > 0 ? mWorkout / behaviorDuration : NaN;
      const mSleepProba = behaviorDuration > 0 ? mSleep / behaviorDuration : NaN;
      mergedData.push([
        start, end, totalDuration, mWorkoutProba, mSleepProba,
        fp.data[maskIdx[0]][5], fp.data[maskIdx[maskIdx.length - 1]][6],
        behaviorDuration, maxSpeed, hasLocation,
      ]);
      mergedEmb.push(mergedEmbedding);
    }
    groupData = mergedData;
    groupEmb = mergedEmb;
  }

  const behaviorId = top1Ids(groupEmb, anchors, mapping);
  const validData: number[][] = [];
  const validEmb: number[][] = [];
  const durIdx = USE_ACTIVE_DURATION ? 7 : 2;
  for (let gi = 0; gi < groupData.length; gi++) {
    if (isBlacklisted(behaviorId[gi])) continue;
    const gd = groupData[gi];
    const validWorkout = gd[3] >= IS_WORKOUT_PROBA_THRESHOLD && gd[3] >= gd[4] && gd[durIdx] >= MIN_WORKOUT_DURATION_MINUTES;
    const validSleep = gd[4] >= IS_SLEEP_PROBA_THRESHOLD && gd[4] >= gd[3] && gd[durIdx] >= MIN_SLEEP_DURATION_MINUTES;
    let isValid = validWorkout || validSleep;
    if (isValid && !ALLOW_NON_WEAR_SEGMENTS && ringMet.length > 0) {

      let nonWearDuration = 0;
      for (let s = 0; s < N; s++) {
        if (groups[s] !== gi) continue;
        if (ringMet[s] < NON_WEAR_MET_THRESHOLD) nonWearDuration += Math.trunc(raw[s][1] + 1 - raw[s][0]);
      }
      const fractionNonWear = nonWearDuration / gd[2];
      if (NON_WEAR_MET_FRACTION_THRESHOLD <= fractionNonWear) isValid = false;
    }
    if (isValid) { validData.push(gd); validEmb.push(groupEmb[gi]); }
  }
  return { data: validData, emb: validEmb, groups };
}

export interface PostProcessResult { workouts: number[][]; segments: number[][] }

export function postProcess(
  rawSegments: number[][], ringMet: number[], speeds: number[], hasLoc: number[],
  anchors: number[][], mapping: number[],
): PostProcessResult {
  const N = rawSegments.length;
  const segEmb = rawSegments.map((r) => r.slice(6));

  const segTopK = N > 0 ? classifySegments(segEmb, anchors, mapping, TOP_K) : [];
  const segTop1 = segTopK.map((t) => t.ids[0]);

  const nSegCols = 7 + 2 * TOP_K;
  const segments: number[][] = [];
  for (let i = 0; i < N; i++) {
    const r = rawSegments[i];
    const row = new Array<number>(nSegCols).fill(0);
    row[0] = r[0];
    row[1] = r[1];
    row[2] = r[2];
    row[3] = r[5];
    row[4] = r[4];
    row[5] = r[3];
    row[6] = i < N - 1 ? pairCosine(segEmb[i], segEmb[i + 1]) : 0;
    for (let j = 0; j < TOP_K; j++) {
      row[7 + 2 * j] = segTopK[i].ids[j];
      row[8 + 2 * j] = segTopK[i].sims[j];
    }
    segments.push(row);
  }

  const beh = behaviorsFromSegments(rawSegments, ringMet, speeds, hasLoc, segTop1, segEmb, anchors, mapping);
  let predData = beh.data;
  let predEmb = beh.emb;

  let topKActivities = predEmb.length > 0 ? classifySegments(predEmb, anchors, mapping, TOP_K) : [];

  if (DROP_SLEEPS) {
    const keep: boolean[] = predData.map((row, i) => {
      const sleepDominates = row[4] > row[3];
      let isSleep = row[4] >= IS_SLEEP_PROBA_THRESHOLD && sleepDominates;
      if (SLEEP_BEHAVIOR_IDS.includes(topKActivities[i].ids[0])) isSleep = true;
      return !isSleep;
    });
    predData = predData.filter((_, i) => keep[i]);
    predEmb = predEmb.filter((_, i) => keep[i]);
    topKActivities = topKActivities.filter((_, i) => keep[i]);
  }

  if (PREDICTED_ACTIVITY_PROBA_THRESHOLD > 0 && predData.length > 0) {
    const passes = topKActivities.map((t) => t.sims[0] >= PREDICTED_ACTIVITY_PROBA_THRESHOLD);
    predData = predData.filter((_, i) => passes[i]);
    predEmb = predEmb.filter((_, i) => passes[i]);
    topKActivities = topKActivities.filter((_, i) => passes[i]);
  }

  const workouts: number[][] = [];
  for (let i = 0; i < predData.length; i++) {
    const row = new Array<number>(9).fill(0);
    row[0] = predData[i][0];
    row[1] = predData[i][1];
    row[2] = predData[i][3];
    for (let j = 0; j < TOP_K; j++) {
      row[3 + 2 * j] = topKActivities[i].ids[j];
      row[4 + 2 * j] = topKActivities[i].sims[j];
    }
    workouts.push(row);
  }

  return { workouts, segments };
}
