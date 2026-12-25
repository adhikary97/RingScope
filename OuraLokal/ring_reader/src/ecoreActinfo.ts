import { activityRawContributors, activityScoreFromRaw, actinfoDefaultMetValues, emptyActivityDay, type ActivityDay } from './ecoreActivityScore.ts';
import { eqMetersProMinute } from './ouraEqDistance.ts';

const f32 = Math.fround;
const i32 = (x: number): number => x | 0;
const u16 = (x: number): number => x & 0xffff;
const s16 = (x: number): number => ((x & 0xffff) << 16) >> 16;

export function met32FromU8(x: number): number {
  return x < 128 ? Math.trunc((x * 32 + 5) / 10) : Math.trunc(((2 * x - 128) * 32 + 9) / 10);
}
export function met10FromU8(x: number): number { return x < 128 ? x : u16(2 * x - 128); }
export function met32ToU8(v: number): number {
  v >>>= 0;
  if (v <= 0x19a) return ((u16(v * 10 + 16)) >>> 5) & 0xff;
  if (v > 0x4c5) return 255;
  return (((u16(v * 5 + 0x180e)) >>> 5) ^ 0x80) & 0xff;
}
const eff = (x: number): number => (x === 1 ? 12 : x);

export function metActCalories(x: number, bmr: number): number {
  let r0: number;
  if (x < 128) {
    r0 = x * 32 + 4;
    if (r0 < 0x1ea) return 0;
    r0 = (r0 * 0x199a) >>> 16;
  } else {
    r0 = u16(x * 64 - 8187);
    r0 = (r0 * 0xcccd) >>> 19;
    r0 += 0x19a;
  }
  let t = i32(u16(r0) * 1000 - 48000);
  t = Math.imul(t, bmr);
  t = (t + 0x5a00) >>> 10;
  return Math.floor(t * 0x05b05b06 / 4294967296);
}

export function metToEqMetersF(met: number): number {
  let s0: number;
  if (met <= f32(1.8)) s0 = 0;
  else if (met >= f32(3.3)) s0 = f32(f32(met + 0) / 60);
  else s0 = f32(f32(f32(-3.96) + f32(met * f32(2.2))) / 60);
  return f32(s0 * 1000);
}

const SCHOFIELD_M: readonly (readonly number[])[] = [[59.512, -30.4], [22.706, 504.3], [17.686, 658.2], [15.057, 692.2], [11.472, 873.1], [11.711, 587.7]];
const SCHOFIELD_F: readonly (readonly number[])[] = [[58.317, -31.1], [20.315, 485.9], [13.384, 692.6], [14.818, 486.6], [8.126, 845.6], [9.082, 658.5]];
const SCHOFIELD_T: readonly number[] = [0, 3, 13, 28, 48, 90, 1000];
function schofieldOne(age: number, w: number, tab: readonly (readonly number[])[]): number {
  const v = (k: number): number => tab[k - 1][1] + w * tab[k - 1][0];
  if (age < 2) return v(1);
  const ip = age * 2;
  const r0 = ip < 14 ? 2 : ip < 29 ? 3 : ip < 49 ? 4 : ip <= 90 ? 5 : 6;
  const r3 = r0 - 1;
  let d16 = v(r0) - v(r3);
  d16 = d16 * (ip - SCHOFIELD_T[r3]);
  d16 = d16 / (SCHOFIELD_T[r0] - SCHOFIELD_T[r3]);
  return v(r3) + d16;
}
export function ecoreBmr(age: number, weightKg: number, gender: number): number {
  const m = schofieldOne(age, weightKg, SCHOFIELD_M);
  const f = schofieldOne(age, weightKg, SCHOFIELD_F);
  const d = gender === 2 ? m : gender === 1 ? f : gender === 3 ? (m + f) * 0.5 : 0;
  return Math.round(d) >>> 0;
}

export function classLimits(age: number, gender: number): [number, number] {
  let d = age > 24 ? age - 25 : 25 - age;
  d = ((d + 128) & 0xff) - 128;
  const r5 = 0x1fffcd;
  const ip = u16((0x1ef1 + d * r5) >>> 5);
  const lr = u16((0x1081 + d * (r5 + 0x1f)) >>> 5);
  if (gender === 1) return [lr, ip];
  const r2 = u16((0x2224 + d * (r5 + 9)) >>> 5);
  const r3 = u16((0x11aa + d * (r5 + 0x22)) >>> 5);
  if (gender === 3) return [u16((r3 + lr + 1) >>> 1), u16((r2 + ip + 1) >>> 1)];
  if (gender === 2) return [r3, r2];
  return [0, 128];
}
export function metToClass(single2: number, sum2: number, lo: number, hi: number): number {
  if (10 * hi < sum2 || single2 > 2 * hi) return 4;
  if (10 * lo < sum2 || single2 > 2 * lo) return 3;
  if (single2 > 0x73 || sum2 > 0x240) return 2;
  return (sum2 >>> 4) > 20 ? 1 : 0;
}

interface St {
  met: Uint8Array;
  comb: Uint8Array;
  combMax: number;
  metCount: number;
  steps: number;
  nonWearBase: number;
  alerts: number;
  hourly: Uint8Array;
  hourIdx: number;
  sleepStartMin: number;
  sleepEndMin: number;
  dayStartS: number;
  tzMin: number;
  lastEditedS: number;
  f6a0: number; f6a4: number;
  classCount: number;
  classStr: Uint8Array;
  target5: number;
  lo: number; hi: number;
}

function newState(lo: number, hi: number): St {
  return {
    met: new Uint8Array(1440), comb: new Uint8Array(1440), combMax: 0, metCount: 0, steps: 0, nonWearBase: 0, alerts: 0,
    hourly: new Uint8Array(24), hourIdx: 0, sleepStartMin: 0, sleepEndMin: 0, dayStartS: 0, tzMin: 0, lastEditedS: 0,
    f6a0: 0, f6a4: 0, classCount: 0, classStr: new Uint8Array(292), target5: 0, lo, hi,
  };
}

const metX = (st: St, i: number): number => met32FromU8(eff(st.comb[i]));

function get5MinClass(st: St, block: number): number {
  const base = u16(block * 5);
  if ((base >>> 3) > 0xb2) return 0;
  const c: number[] = [0, 0, 0, 0, 0];
  for (let sb = 0; sb < 5; sb++) {
    const m = base + sb;
    const single = metX(st, m);
    const sum = metX(st, m) + metX(st, m + 1) + metX(st, m + 2) + metX(st, m + 3) + metX(st, m + 4);
    c[sb] = metToClass(u16(2 * single), u16(2 * sum), st.lo, st.hi);
  }

  let r6 = c[0], r0 = c[1], r3 = c[2], r2 = c[3], r1 = c[4], r4 = 0, r5: number;
  r5 = r6 < 0 ? 0 : r6;
  r6 = r0 < r5 ? r0 : r5;
  if (r0 > 0) r4 = r6;
  r6 = r0 > r5 ? r0 : r5;
  if (r0 <= 0) r6 = r5;
  r0 = r3 > r6 ? r3 : r6;
  if (r3 <= r4) r0 = r6;
  r5 = r2 > r0 ? r2 : r0;
  if (r3 < r6) r6 = r3;
  if (r3 <= r4) r6 = r4;
  if (r2 <= r6) r5 = r0;
  if (r1 < r5) r5 = r1;
  if (r2 < r0) r0 = r2;
  if (r2 <= r6) r0 = r6;
  if (r1 > r0) r0 = r5;
  return r0;
}

function update5Min(st: St, reset = false): void {
  if (reset) st.classCount = 0;
  let count = st.classCount;
  while (count < Math.trunc(st.metCount / 5)) {
    const base = count * 5;
    let nonWear = 0;
    for (let k = 0; k < 5; k++) {
      const m = base + k;
      nonWear += st.metCount <= m ? 1 : (st.comb[m] === 1 ? 1 : 0);
    }
    st.classStr[count] = nonWear <= 3 ? 0x31 + get5MinClass(st, count) : 0x30;
    count++;
    st.classCount = count;
    st.classStr[count] = 0;
  }
}

function completeClass5Min(st: St, tzArg: number): void {
  const diff = i32(tzArg - st.tzMin);
  let r2: number;
  if (diff < 1) r2 = 288;
  else if (diff <= 1440) r2 = Math.trunc(u16(1440 - diff) / 5);
  else r2 = st.classCount;
  let r1 = st.classCount;
  if (r1 < r2 && r1 !== 0) {
    while (r1 < r2) { st.classStr[r1] = 0x31; r1++; st.classCount = r1; }
  }
  if (r1 < 0x124) st.classStr[r1] = 0;
}

function classMinutes(st: St, cls: number, from: number, to: number, sleeps: ActinfoSleepPeriod[] | null, flag: number): number {
  if (to < 1) return 0;
  const useSleep = sleeps !== null && sleeps.length > 0;
  const n = u16(to);
  let count = 0, sum = 0;
  for (let sb = 0; sb < n; sb++) {
    const v = metX(st, sb);
    sum += v;
    let r0: number;
    if (sb >= 5) { sum -= metX(st, sb - 5); r0 = sum; }
    else r0 = Math.trunc(((u16(sum) * 4 + sum) >>> 0) / (sb + 1));
    let c = metToClass(u16(2 * v), u16(2 * r0), st.lo, st.hi);
    if (c === 1) {
      if (sleeps !== null) {
        if (useSleep) {
          const dayStart = st.dayStartS;
          let r = 1;
          for (const p of sleeps) {
            let b = p.bedtimeEndS; if (dayStart - b >= 0) b = dayStart;
            let a = p.bedtimeStartS; if (dayStart - a >= 0) a = dayStart;
            const xb = b - dayStart, xa = a - dayStart;
            const bMin = (xb >= 1 && xb <= 86399) ? Math.trunc(xb / 60) : 0xffff;
            const aMin = (xa >= 1 && xa <= 86399) ? Math.trunc(xa / 60) : 0xffff;
            st.sleepEndMin = bMin; st.sleepStartMin = aMin;
            const r2 = sb < s16(bMin) ? 0 : r;
            if (sb > s16(aMin)) r = r2;
          }
          c = r;
        }
      } else {

        if (sb > s16(st.sleepStartMin)) c = sb >= s16(st.sleepEndMin) ? 1 : 0;
        else c = 1;
      }
    }
    if (sb < from) continue;
    if (c !== cls) continue;
    if (flag !== 0) {
      if (sb >= st.metCount) continue;
      if (st.comb[sb] === 1) continue;
    }
    count++;
  }
  return u16(count);
}

function metMinutesTimes32(st: St, cls: number): number {
  let n = Math.min(st.combMax, 1440); if (st.metCount > n) n = st.metCount;
  if (n === 0) return 0;
  n = Math.min(n, 1440);
  let r5 = 0, fp = 0;
  for (let r6 = 0; r6 < n; r6++) {
    const r4 = metX(st, r6);
    fp += r4;
    let r0: number;
    if (r6 >= 5) { fp -= metX(st, r6 - 5); r0 = fp; }
    else r0 = Math.trunc((fp * 5) / (r6 + 1));
    const c = metToClass(u16(2 * r4), u16(2 * r0), st.lo, st.hi);
    if (c === cls && r4 > 0x30) r5 += r4 - 0x30;
  }
  return r5;
}

function addNonWear(st: St, t: number, len: number): void {
  t = u16(t); len = u16(len);
  const start = s16(t - len);
  const cnt = u16(len + (start < 0 ? start : 0));
  const sb = start < 0 ? 0 : start;
  for (let i = 0; i <= cnt; i++) {
    const m = sb + i; if (m >= 1440) break;
    st.met[m] = 1;
    if (st.comb[m] <= 9) st.comb[m] = 1;
  }
  const r2 = Math.min(t, 1439);
  if (r2 > st.metCount) st.metCount = r2;
  update5Min(st);
}

function hourlyLoop(st: St, sleeps: ActinfoSleepPeriod[] | null, limit: number): void {
  let i = st.hourIdx;
  if (i > 1440 || i === limit) return;
  while (true) {
    if (i >= 60 && i % 60 === 0) {
      const r6 = Math.trunc(i / 60);
      st.hourly[r6 - 1] = classMinutes(st, 1, i - 60, i, sleeps, 1);
    }
    i++; st.hourIdx = i;
    if (i > 1440 || i === limit) break;
  }
}

function addActivity(st: St, tEnd: number, steps: number, count: number, met: Uint8Array): void {
  let r6 = s16(tEnd - count);
  let cnt = count;
  if (tEnd >= 1440) {
    const cut = Math.max(1439 - r6, 0) >>> 0;
    cnt = count - cut;
    tEnd = 1439;
  }
  const start = r6 < 0 ? 0 : r6;
  const total = u16((r6 < 0 ? r6 : 0) + cnt);
  for (let i = 0; i < total; i++) {
    const m = start + i; if (m >= 1440) break;
    const v = met[(r6 < 0 ? -r6 : 0) + i];
    st.met[m] = v;
    if (v > st.comb[m]) st.comb[m] = v;
  }
  let r1 = tEnd;
  if (r1 <= st.metCount) r1 = st.metCount;
  if (r1 > st.metCount || r1 === 1440) { if (r1 === 1440) r1 = 1439; st.metCount = r1; }
  st.steps = Math.min(st.steps + steps, 0xffffff);
  hourlyLoop(st, null, st.metCount);
  update5Min(st);
}

function fill24hr(st: St, sleeps: ActinfoSleepPeriod[]): void {
  const saved = st.metCount;
  let r0 = Math.min(st.combMax, 1440);
  if (saved > r0) r0 = saved;
  st.hourIdx = 0; st.metCount = r0;
  if (r0 !== 0) {
    let i = 0;
    while (true) {
      if (i >= 60 && i % 60 === 0) st.hourly[Math.trunc(i / 60) - 1] = classMinutes(st, 1, i - 60, i, sleeps, 1);
      i++; st.hourIdx = i;
      if (i >= r0) break;
    }
  }
  st.metCount = saved;
}

function startNewDay(st: St): void {
  st.met.fill(9); st.comb.fill(9); st.combMax = 0;
  st.metCount = 0; st.steps = 0; st.nonWearBase = 0; st.alerts = 0;
  st.classStr[0] = 0; st.hourIdx = 0; st.sleepStartMin = 0; st.sleepEndMin = 0; st.classCount = 0;
  st.f6a0 = st.f6a4;
}

export interface ActinfoUser { age: number; weightKg: number; gender: number; targetType?: number; targetMultiplier?: number }
export interface ActinfoHistoryDay {
  eqDistance: number; eqDistanceTarget: number; eqDistanceAverage: number; moderateMetMinutes: number; vigorousMetMinutes: number;
  sedentaryTimeMinutes: number; moderateTimeMinutes: number; vigorousTimeMinutes: number; sitAlerts: number; targetReached: number;
}
export interface ActinfoSleepPeriod { bedtimeStartS: number; bedtimeEndS: number }
export interface ActinfoInput {
  dayStartUtcS: number; tzMin: number; readiness: number; sitAlerts: number;
  metCount: number; ringMet: Uint8Array; previousDayMet?: Uint8Array | null;
  stepCount: number; isCompletedDay: boolean; distanceAverage: number; vigorousTimeAverage: number;
  history: ActinfoHistoryDay[]; sleepPeriods: ActinfoSleepPeriod[]; user: ActinfoUser;
}
export interface ActinfoOutput {
  score: number; equivalentWalkingDistanceInMeters: number; nonWearTimeInMinutes: number; restingTimeInMinutes: number;
  sedentaryTimeInMinutes: number; lightActivityTimeInMinutes: number; moderateActivityTimeInMinutes: number; vigorousActivityTimeInMinutes: number;
  steps: number; activeCalories: number; totalCalories: number; targetCalories: number;
  metMinSedentary: number; metMinLightActivity: number; metMinModerateActivity: number; metMinVigorousActivity: number;
  inactivityAlertCount: number; targetDistanceInMeters: number; metersToTarget: number; targetType: number; targetMultiplier: number; targetSteps: number;
  sevenDayTargetScore: number; twentyFourHourInactiveTimeScore: number; twentyFourHourInactiveAlertScore: number;
  sevenDayExerciseFrequencyScore: number; sevenDayExerciseAmountScore: number; sevenDayRestScore: number;
  progressPercent: number; averageMet: number; inactive24h: number; classPer5Min: string; scoreRaw: number[]; scoreTotalFx: number; today: ActivityDay; history9: ActivityDay[];

  distanceAverageUsed?: number; metPerMinute: Uint8Array; ringMetPerMinute: Uint8Array;
  bmr: number; classLimits: [number, number];
}

function activityTargetF(readiness: number, age: number, gender: number): number {
  const mv = actinfoDefaultMetValues(age, gender);
  const low = f32(mv[0]), mod = f32(mv[1]), high = f32(mv[2]);
  let s16v = f32(0);
  s16v = f32(s16v + f32(metToEqMetersF(low) * 180));
  s16v = f32(s16v + f32(metToEqMetersF(mod) * 45));
  s16v = f32(s16v + f32(metToEqMetersF(high) * 5));
  if (readiness <= 0x45) s16v = f32(f32(f32(readiness) / 100) * s16v);
  else if (readiness >= 0x55) s16v = f32(f32(f32(f32(f32(readiness) + f32(readiness)) / 100) + f32(-0.5)) * s16v);
  return s16v;
}

function targetToSteps(x: number, user: ActinfoUser, bmr: number): number {
  const s16v = f32(f32(f32(x >>> 0) * 60) / 5000);
  const cal = metActCalories(met32ToU8(0xa0), bmr);
  const s8 = f32(f32(s16v * f32(cal >>> 0)) / 1000);
  const d16 = s8;
  const s4 = user.gender === 3 ? 1 : 0, s6 = user.gender === 1 ? 1 : 0;
  let s2: number, w4: number, w6: number;
  const set = (b: number, c8: number, c6: number, c4: number, ww4: number, ww6: number): void => {
    s2 = f32(b); s2 = f32(s2 + f32(s8 * f32(c8))); s2 = f32(s2 + f32(s6 * f32(c6))); s2 = f32(s2 + f32(s4 * f32(c4))); w4 = f32(ww4); w6 = f32(ww6);
  };
  s2 = 0; w4 = 0; w6 = 0;
  if (d16 <= 508.84764358745565) {
    if (d16 <= 219.8440342176652) set(903.4296875, 23.34464454650879, 519.19384765625, 32.85787582397461, 18.47695541381836, 8.281420707702637);
    else set(2901.34228515625, 20.28394889831543, 1139.9879150390625, 22.7435359954834, 42.634254455566406, 16.95040512084961);
  } else if (d16 <= 776.8511438242949) set(6756.6953125, 13.613761901855469, 1173.736572265625, -53.95029830932617, 56.84345245361328, 27.833515167236328);
  else set(13122.8388671875, 5.455174922943115, 1129.717041015625, 133.9705810546875, 56.76999282836914, 28.5350341796875);
  s2 = f32(s2 + f32(w6 * f32(user.age >>> 0)));
  s2 = f32(s2 - f32(w4 * f32(user.weightKg >>> 0)));
  if (s2 < 0) s2 = 0;
  const s0 = f32(s2 / 500);
  return Math.trunc(s0 + 0.5) * 500;
}

const smmul = (a: number, b: number): number => Number((BigInt(i32(a)) * BigInt(i32(b))) >> 32n);
const umulHi = (a: number, b: number): number => Number((BigInt(a >>> 0) * BigInt(b >>> 0)) >> 32n);

export function actinfoCalculate(inp: ActinfoInput): ActinfoOutput {
  const user = inp.user;
  const bmr = ecoreBmr(user.age, user.weightKg, user.gender);
  const [lo, hi] = classLimits(user.age, user.gender);
  const st = newState(lo, hi);
  const sleeps = inp.sleepPeriods.slice(0, 40);
  const metCountIn = Math.min(inp.metCount, 1440);

  const prev = inp.previousDayMet ?? null;
  if (prev && prev.length >= 1440 && prev[0] !== 0) {
    const tmp = newState(lo, hi);
    tmp.metCount = 1439; tmp.hourIdx = 0;
    tmp.met.set(prev.subarray(0, 1440));
    for (let i = 0; i < 1440; i++) tmp.comb[i] = tmp.met[i];
    tmp.combMax = 0;
    fill24hr(tmp, sleeps);
    startNewDay(st);
    st.hourly.set(tmp.hourly);
  } else startNewDay(st);

  st.dayStartS = inp.dayStartUtcS; st.tzMin = inp.tzMin;
  const t1 = Math.min(metCountIn, 1439);
  const timeLastMinuteS = inp.dayStartUtcS + 60 * metCountIn - 60;
  st.metCount = t1;

  for (let i = 0; i < metCountIn; i++) if (inp.ringMet[i] === 1) addNonWear(st, i, 0);

  if (metCountIn !== 0) addActivity(st, t1, inp.stepCount, t1, inp.ringMet);
  st.alerts = inp.sitAlerts & 0xff;

  let r5 = Math.min(t1, 1439), r3 = 0, r6 = 0, r2 = 60 * r5, endIdx = r5;
  while (true) {
    const r1 = r5; const v = inp.ringMet[r5];
    if (v === 1) r3 = r1;
    if (u16(r3 | r6) !== 0) {
      if (v >= 2 && u16(r3) !== 0) {
        st.lastEditedS = inp.dayStartUtcS + r2;
        if (u16(r6) === 0) endIdx = r1;
        break;
      }
    } else { r6 = 0; if (v > 9) r6 = r1; }
    r2 -= 60; r5 = r1 - 1;
    if (r1 <= 0) break;
  }
  st.f6a4 = u16(endIdx) === t1 ? 1 : 0;

  const hist9: ActivityDay[] = [];
  const last9 = inp.history.slice(-9);
  for (let i = 0; i < 9 - last9.length; i++) hist9.push(emptyActivityDay());
  for (const h of last9) hist9.push({
    targetProgress: u16(h.eqDistance >>> 1), dailyTarget: u16(h.eqDistanceTarget >>> 1), inactiveMinutes: u16(h.sedentaryTimeMinutes),
    metMinMedium: u16(h.moderateMetMinutes), metMinHigh: u16(h.vigorousMetMinutes), inactivityAlerts: h.sitAlerts & 0xff,
    targetReference: u16(h.eqDistanceAverage), minutesMedium: u16(h.moderateTimeMinutes), minutesHigh: u16(h.vigorousTimeMinutes),
    goalMetFlag: h.targetReached & 0xff,
  });

  let lim = t1; const gm = Math.min(st.combMax, 1440); if (lim < gm) lim = gm;
  st.hourIdx = 0;
  if (lim !== 0) {
    let i = 0;
    while (true) {
      if (i >= 60 && i % 60 === 0) st.hourly[Math.trunc(i / 60) - 1] = classMinutes(st, 1, i - 60, i, sleeps, 1);
      i++; st.hourIdx = i;
      if (i >= lim) break;
    }
  }
  update5Min(st, true);
  st.target5 = u16(Math.trunc(f32(activityTargetF(inp.readiness, user.age, user.gender) * f32(0.5))));

  if (inp.isCompletedDay || metCountIn >= 1440) {
    st.metCount = 1440;
    if (st.f6a4 === 0) addNonWear(st, 1439, u16(1438 - endIdx));
    if (timeLastMinuteS - st.dayStartS >= 0) completeClass5Min(st, inp.tzMin);
  }
  return fillOutput(st, inp, sleeps, hist9, bmr);
}

function classString(st: St): string {
  let s = '';
  for (let i = 0; i < st.classCount; i++) s += String.fromCharCode(st.classStr[i]);
  return s;
}

function fillOutput(st: St, inp: ActinfoInput, sleeps: ActinfoSleepPeriod[], hist9: ActivityDay[], bmr: number): ActinfoOutput {
  const user = inp.user;
  const mult = user.targetMultiplier ?? 1000;
  if (st.target5 === 0) st.target5 = u16(Math.trunc(f32(activityTargetF(inp.readiness === 0 ? 80 : inp.readiness, user.age, user.gender) * f32(0.5))));

  let n = Math.min(st.combMax, 1440); if (st.metCount > n) n = st.metCount;
  let eq = 0;
  for (let i = 0; i < Math.min(n, 1440); i++) eq += eqMetersProMinute(met10FromU8(eff(st.comb[i])));
  let nonWear = st.nonWearBase;
  for (let i = 0; i < Math.min(st.metCount, 1440); i++) if (st.comb[i] === 1) nonWear++;
  nonWear = u16(nonWear);
  const clsNoSleep = [0, 1, 2, 3, 4].map((c) => classMinutes(st, c, 0, s16(st.metCount), null, 1));
  let avgMet = eq;
  let n2 = Math.min(st.combMax, 1440); if (st.metCount > n2) n2 = st.metCount;
  if (n2 !== 0) {
    n2 = Math.min(n2, 1440);
    let s = 0; for (let i = 0; i < n2; i++) s += metX(st, i);
    avgMet = u16(Math.trunc(((s + (n2 >>> 1)) >>> 0) / n2));
  }
  let activeCal = 0, totalCal = 0;
  let n3 = Math.min(st.combMax, 1440); if (st.metCount > n3) n3 = st.metCount;
  if (n3 !== 0) {
    n3 = Math.min(n3, 1440);
    let r8 = 0;
    for (let i = 0; i < n3; i++) { const m = metX(st, i); if (m >= 0x31) r8 = (r8 + metActCalories(eff(st.comb[i]), bmr)) >>> 0; }
    activeCal = u16(umulHi(r8 + 0x1f4, 0x10624dd3) >>> 6);
    const fp = (bmr << 8) & 0xffff00;
    let t = fp;
    for (let i = 0; i < n3; i++) {
      const m = metX(st, i);
      if (m < 0x23) continue;
      let r0 = i32(Math.imul(m - 0x22, fp) + 0x5a00);
      r0 = i32(r0 + smmul(r0, 0xb60b60b7));
      const r1 = r0 >> 15;
      t = i32(t + (r1 + (r0 >>> 31)));
    }
    totalCal = ((t + 0x80) >>> 8) & 0xffff;
  } else totalCal = ((bmr << 8 & 0xffff00) + 0x80) >>> 8 & 0xffff;
  const metMin = [1, 2, 3, 4].map((c) => (metMinutesTimes32(st, c) + 16) >>> 5);

  let s0 = (mult - 25) >>> 0 <= 0xaf ? f32(f32(mult >>> 0) / 100) : 1;
  s0 = f32(s0 * f32(st.target5));
  const r0t = Math.trunc(s0) >>> 0;
  const r1a = u16(r0t);
  const targetM = 1000 * umulHi(999 + 2 * r1a, 0x00418938);
  let r1b = umulHi((804 + 20 * r1a) >>> 0, 0x0028bb1c) + 4;
  let r2b = (r1b * 0x3334) >>> 16; r2b = r2b * 5; r2b = u16(r1b - r2b); r1b = r1b - r2b;
  const s18 = f32(f32(f32(2 * r1a) * 60) / 5000);
  const cal5 = metActCalories(met32ToU8(0xa0), bmr);
  let sc = f32(f32(s18 * f32(cal5 >>> 0)) / 50000);
  const targetCal = umulHi(Math.trunc(sc + 0.5) * 50000, 0x10624dd3) >>> 6;
  const targetSteps = targetToSteps(2 * r1a, user, bmr);
  let toTarget = 0, out7c = 0, goal = 0;
  const targetType = user.targetType ?? 0;
  if (targetType === 1) {
    const r2 = Math.trunc(f32(f32(i32(targetSteps - st.steps)) * f32(0.762))) | 0;
    const q = smmul(r2 + 0x63, 0x51eb851f); toTarget = i32(((q >> 5) + (q >>> 31)) * 100);
    const q3 = smmul(i32(804 + 10 * r2), 0x5176370d); out7c = (q3 >> 9) + (q3 >>> 31);
    goal = targetSteps === 0 ? 0 : (targetSteps > st.steps ? 2 : 1);
  } else if (bmr !== 0) {
    const r1 = i32((targetCal - activeCal) * 1000);
    let f = f32(f32(f32(f32(r1) / f32(cal5 >>> 0)) * 5) * 1000); f = f32(f / 60);
    let x = Math.trunc(f + 0.5) | 0;
    x = x + 0x63; const q = smmul(x, 0x51eb851f); const q2 = (q >> 5) + (q >>> 31);
    toTarget = i32(q2 * 100);
    const r1n = i32((activeCal - targetCal) * 1000);
    let g = f32(f32(f32(f32(r1n) / f32(cal5 >>> 0)) * 5) * 1000); g = f32(g / 60);
    let y = Math.trunc(g + 0.5) | 0;
    y = i32(804 + 10 * y); const q3 = smmul(y, 0x5176370d); out7c = (q3 >> 9) + (q3 >>> 31);
  }
  if (targetType !== 1 && targetCal !== 0) goal = activeCal < targetCal ? 2 : 1;
  const inactive24 = u16(st.hourly.reduce((a, b) => a + b, 0));
  const today: ActivityDay = {
    targetProgress: u16(eq >>> 1),
    dailyTarget: Math.min(0xffff, Math.max(0, Math.trunc((toTarget + 1) / 2) + u16(eq >>> 1))),
    inactiveMinutes: inactive24, metMinMedium: u16(metMin[2]), metMinHigh: u16(metMin[3]), inactivityAlerts: st.alerts,
    targetReference: u16(inp.distanceAverage), minutesMedium: Math.min(clsNoSleep[3], 0xffff), minutesHigh: Math.min(clsNoSleep[4], 0xffff), goalMetFlag: goal,
  };

  const saved = st.metCount; let lim = Math.min(st.combMax, 1440); if (saved > lim) lim = saved;
  st.metCount = lim;
  const clsSleep = [0, 1, 2, 3, 4].map((c) => classMinutes(st, c, 0, s16(lim), sleeps, 1));
  st.metCount = saved;

  const mv = actinfoDefaultMetValues(user.age, user.gender);
  const raw = activityRawContributors(today, hist9, mv[1], mv[2], { distanceAverage: inp.distanceAverage, vigorousTimeAverage: inp.vigorousTimeAverage });
  const comb = activityScoreFromRaw(raw, true);
  const fx = (v: number): number => Math.trunc((v * 100 + 50) / 100);
  const c = comb.contributors;
  return {
    score: Math.trunc((comb.totalFx + 50) / 100),
    equivalentWalkingDistanceInMeters: eq, nonWearTimeInMinutes: nonWear, restingTimeInMinutes: clsSleep[0], sedentaryTimeInMinutes: clsSleep[1],
    lightActivityTimeInMinutes: clsSleep[2], moderateActivityTimeInMinutes: clsSleep[3], vigorousActivityTimeInMinutes: clsSleep[4],
    steps: st.steps, activeCalories: activeCal, totalCalories: totalCal, targetCalories: targetCal,
    metMinSedentary: metMin[0], metMinLightActivity: metMin[1], metMinModerateActivity: metMin[2], metMinVigorousActivity: metMin[3],
    inactivityAlertCount: st.alerts, targetDistanceInMeters: targetM, metersToTarget: toTarget, targetType, targetMultiplier: mult, targetSteps, progressPercent: out7c,
    sevenDayTargetScore: fx(c[0]), twentyFourHourInactiveTimeScore: fx(c[1]), twentyFourHourInactiveAlertScore: fx(c[2]),
    sevenDayExerciseFrequencyScore: fx(c[3]), sevenDayExerciseAmountScore: fx(c[4]), sevenDayRestScore: fx(c[5]),
    averageMet: avgMet, inactive24h: inactive24, scoreRaw: raw, scoreTotalFx: comb.totalFx, today, history9: hist9,
    classPer5Min: classString(st),
    metPerMinute: st.comb.slice(), ringMetPerMinute: st.met.slice(), bmr, classLimits: [st.lo, st.hi],
  };
}
