
export function rmssd(ibiMs: number[]): number | null {
  if (ibiMs.length < 2) return null;
  let sumSq = 0;
  for (let i = 1; i < ibiMs.length; i++) {
    const d = ibiMs[i] - ibiMs[i - 1];
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / (ibiMs.length - 1));
}

const WINDOW = 30;
const RANGE_THRESHOLD = 250;
const MIN_WINDOWS = 4;

function median7(buf: number[]): number {
  return [...buf].sort((a, b) => a - b)[3];
}

export function nightlyTemperature(samples: number[]): number | null {
  const ring = new Array(7).fill(0);
  let idx = 0;
  let winMin = 0xffff;
  let winMax = 0;
  const maxima: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    ring[idx] = samples[i] & 0xffff;
    idx = idx === 6 ? 0 : idx + 1;
    const m = median7(ring);
    if (m !== 0) {
      winMin = Math.min(winMin, m);
      winMax = Math.max(winMax, m);
    }
    if ((i + 1) % WINDOW === 0) {
      if (winMax >= winMin && winMax !== 0 && winMax - winMin < RANGE_THRESHOLD && maxima.length < 40) maxima.push(winMax);
      winMin = 0xffff;
      winMax = 0;
    }
  }
  if (maxima.length < MIN_WINDOWS) return null;

  let best = 0, second = 0;
  for (const v of maxima) {
    if (v > best) { second = best; best = v; } else if (v > second) second = v;
  }
  return second;
}

export function temperatureDeviation(nightlyCenti: number, baselineMeanCenti: number): number {
  return nightlyCenti - baselineMeanCenti;
}

export const INVALID = 0x7eb6;

function ashrRound(t: number, shift: number): number {
  const adj = t < 0 ? t + ((1 << shift) - 1) : t;
  return adj >> shift;
}

export class Baseline {
  meanX8 = 0;
  devX8 = 0;

  update(sample: number, ageDays: number): void {
    const sampleX8 = sample << 3;
    const delta = sampleX8 - this.meanX8;

    if (ageDays > 14) {
      const bias = delta !== 0 && this.meanX8 <= sampleX8 ? 16 : -16;
      this.meanX8 += ashrRound(delta + bias, 5);
    } else if (ageDays >= 4) {
      const bias = delta > 0 ? 4 : -4;
      this.meanX8 += ashrRound(delta + bias, 3);
    } else {
      const t = delta > 0 ? delta + 1 : delta - 1;
      this.meanX8 += ashrRound(t, 1);
    }

    const absd = Math.abs(sampleX8 - this.meanX8);
    let mag: number, shift: number;
    if (ageDays > 14) { mag = 32; shift = 6; }
    else if (ageDays >= 4) { mag = 8; shift = 4; }
    else { mag = 4; shift = 3; }
    const bias2 = absd !== this.devX8 && this.devX8 <= absd ? mag : -mag;
    this.devX8 += ashrRound(absd - this.devX8 + bias2, shift);
  }

  mean(): number { return this.meanX8 / 8; }
  deviation(): number { return this.devX8 / 8; }
  z(sample: number): number | null {
    if (this.devX8 === 0) return null;
    return (sample - this.mean()) / this.deviation();
  }
}

export function spo2Simple(r: number, a: number, b: number, c: number): number {
  return Math.max(0, Math.min(120, a + b * r + c * r * r));
}
export const SPO2_GEN4: [number, number, number] = [105.2, -5.1, -13.4];
export function spo2PctGen4(r: number): number {
  return Math.max(85, Math.min(100, spo2Simple(r, ...SPO2_GEN4)));
}

export const EPOCH_SECONDS = 30;

export function decodeStages(packed: Uint8Array): number[] {
  const out: number[] = [];
  for (const b of packed) {
    const lo = b & 0x0f;
    out.push(lo < 5 ? lo : 0);
    if (b < 0x10) break;
    const hi = b >> 4;
    out.push(hi < 5 ? hi : 0);
  }
  return out;
}

export interface SleepSummary {
  totalSleepS: number; deepS: number; lightS: number; remS: number; awakeS: number;
  onsetLatencyS: number; wakeCount: number; efficiency: number;
}

export function summarize(stageCodes: number[], timeInBedS?: number): SleepSummary {
  let deep = 0, light = 0, rem = 0, awake = 0, wakeCount = 0;
  let firstSleep: number | null = null;
  let prevAwake = true;
  stageCodes.forEach((c, i) => {
    if (c === 0) deep += EPOCH_SECONDS;
    else if (c === 1) light += EPOCH_SECONDS;
    else if (c === 2) rem += EPOCH_SECONDS;
    else if (c === 3) awake += EPOCH_SECONDS;
    const asleep = c === 0 || c === 1 || c === 2;
    if (asleep && firstSleep === null) firstSleep = i;
    if (firstSleep !== null) {
      const isAwake = c === 3;
      if (isAwake && !prevAwake) wakeCount++;
      prevAwake = isAwake;
    }
  });
  const total = deep + light + rem;
  const denom = Math.max(1, timeInBedS ?? stageCodes.length * EPOCH_SECONDS);
  return {
    totalSleepS: total, deepS: deep, lightS: light, remS: rem, awakeS: awake,
    onsetLatencyS: firstSleep !== null ? firstSleep * EPOCH_SECONDS : 0,
    wakeCount, efficiency: total / denom,
  };
}

const SENTINEL = 2 ** 31 - 1;
export function sleepDebt(
  actualS: number[], needS: number[],
  minValidDays = 5, maxDebtS = 36000, roundingStepS = 2700,
): { debtS: number; recentShortfallS: number; valid: boolean } {
  const n = Math.min(actualS.length, needS.length);
  if (n === 0) return { debtS: SENTINEL, recentShortfallS: SENTINEL, valid: false };
  const shortfall = (d: number): number | null => {
    const a = actualS[d], need = needS[d];
    if (a === 0 || a === SENTINEL || need === 0 || need === SENTINEL) return null;
    return need - a;
  };
  const decay = n === 1 ? 0 : 0.75 / (n - 1);
  let debt = 0, valid = 0;
  for (let d = 0; d < n; d++) {
    const sf = shortfall(d);
    if (sf !== null) { valid++; debt += (1 - decay * d) * sf; }
  }
  const r0 = shortfall(0);
  if (r0 === null) return { debtS: 0, recentShortfallS: SENTINEL, valid: false };
  debt = Math.min(Math.max(debt, 0), maxDebtS);
  if (roundingStepS !== 0) debt = Math.round(debt / roundingStepS) * roundingStepS;
  return { debtS: Math.trunc(debt), recentShortfallS: Math.trunc(r0), valid: valid >= minValidDays };
}

export function breathingRateFromHr(samples: { t: number; v: number }[]): number | null {
  if (samples.length < 60) return null;
  const s = [...samples].sort((a, b) => a.t - b.t);
  const FS = 2, WIN_S = 120, STEP_S = 60;
  const nS = WIN_S * FS;
  const loLag = Math.round(2.5 * FS), hiLag = Math.round(10 * FS);
  const t0 = s[0].t, tN = s[s.length - 1].t;
  const rates: number[] = [];
  let base = 0;
  for (let ws = t0; ws + WIN_S * 1000 <= tN; ws += STEP_S * 1000) {
    const we = ws + WIN_S * 1000;
    while (base < s.length && s[base].t < ws) base++;

    const seg: { t: number; v: number }[] = [];
    for (let i = base; i < s.length && s[i].t <= we; i++) seg.push(s[i]);
    if (seg.length < 30) continue;

    const rs = new Array<number>(nS);
    let j = 0;
    for (let i = 0; i < nS; i++) {
      const tt = ws + (i / FS) * 1000;
      while (j < seg.length - 1 && seg[j + 1].t < tt) j++;
      const a = seg[j], b = seg[Math.min(j + 1, seg.length - 1)];
      rs[i] = b.t === a.t ? a.v : a.v + (b.v - a.v) * ((tt - a.t) / (b.t - a.t));
    }

    let m = 0; for (let i = 0; i < nS; i++) m += rs[i]; m /= nS;
    for (let i = 0; i < nS; i++) rs[i] -= m;

    const accs = new Array<number>(hiLag + 1).fill(0);
    let bestLag = -1, bestVal = -Infinity;
    for (let lag = loLag; lag <= hiLag; lag++) {
      let acc = 0; for (let i = 0; i + lag < nS; i++) acc += rs[i] * rs[i + lag];
      accs[lag] = acc;
      if (acc > bestVal) { bestVal = acc; bestLag = lag; }
    }

    if (bestLag > loLag && bestLag < hiLag && bestVal > 0) {

      const ym = accs[bestLag - 1], y0 = accs[bestLag], yp = accs[bestLag + 1];
      const den = ym - 2 * y0 + yp;
      const delta = den !== 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (ym - yp) / den)) : 0;
      const br = 60 / ((bestLag + delta) / FS);
      if (br >= 8 && br <= 22) rates.push(br);
    }
  }
  if (rates.length < 3) return null;
  rates.sort((a, b) => a - b);
  return Math.round(rates[Math.floor(rates.length / 2)] * 10) / 10;
}

export function breathingRateZeroCross(beats: { t: number; ibi: number }[]): number | null {
  if (beats.length < 60) return null;
  const FS = 4, WIN_S = 30, STEP_S = 15;
  const s = [...beats].sort((a, b) => a.t - b.t);
  const t0 = s[0].t, tN = s[s.length - 1].t;
  const n = Math.floor(((tN - t0) / 1000) * FS);
  if (n < 120) return null;

  const y = new Array<number>(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const tt = t0 + (i / FS) * 1000;
    while (j < s.length - 1 && s[j + 1].t < tt) j++;
    const a = s[j], b = s[Math.min(j + 1, s.length - 1)];
    y[i] = b.t === a.t ? a.ibi : a.ibi + (b.ibi - a.ibi) * ((tt - a.t) / (b.t - a.t));
  }
  const nWin = Math.round(WIN_S * FS), nStep = Math.round(STEP_S * FS);
  const rates: number[] = [];
  for (let ws = 0; ws + nWin <= y.length; ws += nStep) {
    const seg = y.slice(ws, ws + nWin);

    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < nWin; i++) { sx += i; sy += seg[i]; sxx += i * i; sxy += i * seg[i]; }
    const den = nWin * sxx - sx * sx;
    const slope = den !== 0 ? (nWin * sxy - sx * sy) / den : 0;
    const icpt = (sy - slope * sx) / nWin;
    for (let i = 0; i < nWin; i++) seg[i] -= icpt + slope * i;

    let zc = 0;
    for (let i = 1; i < nWin; i++) if ((seg[i - 1] <= 0) !== (seg[i] <= 0)) zc++;
    const bpm = ((zc / 2) / (nWin / FS)) * 60;
    if (bpm >= 6 && bpm <= 30) rates.push(bpm);
  }
  if (rates.length < 3) return null;
  return rates.reduce((a, b) => a + b, 0) / rates.length;
}

export const SLEEP_DEBT_INVALID = 2147483647;
export function sleepDebtOura(daily: number[], avg: number[]): { dailyS: number; cumulativeS: number; persistent: boolean; valid: number } {
  const n = Math.min(daily.length, avg.length);
  const INV = SLEEP_DEBT_INVALID;
  if (n === 0) return { dailyS: INV, cumulativeS: INV, persistent: false, valid: 0 };
  const diff: (number | null)[] = [];
  for (let i = 0; i < n; i++) {
    const a = daily[i], b = avg[i];
    diff.push(a === 0 || a === INV || b === 0 || b === INV ? null : b - a);
  }
  let sum = 0, valid = 0, heavy = 0;
  for (let i = 0; i < n; i++) {
    const d = diff[i]; if (d === null) continue;
    const w = n === 1 ? 1 : 1 - i * (0.75 / (n - 1));
    sum += d * w; valid++; if (d > 2700) heavy++;
  }
  const rundC = (x: number) => (x >= 0 ? Math.floor(x + 0.5) : -Math.floor(-x + 0.5));
  let dailyS: number, cum: number;
  if (diff[0] === null) { dailyS = INV; cum = INV; }
  else {
    const sC = Math.min(36000, Math.max(0, sum));
    cum = rundC(sC); dailyS = rundC(diff[0]);
    const q = cum + 300; cum = q - (q % 600);
  }
  let persistent = false;
  if (valid < 5) cum = INV;
  else persistent = cum !== INV && cum >= 14400 && valid >= 7 && Math.fround(heavy / valid) * 100 >= 70;
  return { dailyS, cumulativeS: cum, persistent, valid };
}

export function sleepNeedHours(age: number): number {
  if (age < 14) return 9;
  if (age < 18) return 8.5;
  if (age >= 65) return 7.5;
  return 8;
}

export function vo2maxJackson(ageYears: number, female: boolean, weightKg: number): number {
  const weightLb = weightKg * 2.20462;
  return Math.max(0, 79.9 - 0.39 * ageYears - 13.7 * (female ? 1 : 0) - 0.127 * weightLb);
}

const BMR_MALE: [number, number, number][] = [
  [3, 59.512, -30.4], [10, 22.706, 504.3], [18, 17.686, 658.2],
  [30, 15.057, 692.2], [60, 11.472, 873.1], [Infinity, 11.711, 587.7],
];
const BMR_FEMALE: [number, number, number][] = [
  [3, 58.317, -31.1], [10, 20.315, 485.9], [18, 13.384, 692.6],
  [30, 14.818, 486.6], [60, 8.126, 845.6], [Infinity, 9.082, 658.5],
];
function band(coeffs: [number, number, number][], age: number, kg: number): number {
  for (const [hi, s, i] of coeffs) if (age < hi) return s * kg + i;
  const last = coeffs[coeffs.length - 1];
  return last[1] * kg + last[2];
}
export function bmrSchofield(ageYears: number, sex: number, weightKg: number): number {
  if (sex === 0) return band(BMR_MALE, ageYears, weightKg);
  if (sex === 1) return band(BMR_FEMALE, ageYears, weightKg);
  return (band(BMR_MALE, ageYears, weightKg) + band(BMR_FEMALE, ageYears, weightKg)) / 2;
}

const BMR_MIDPOINTS: readonly number[] = [1.5, 6.5, 14, 24, 45, 500];
function bandInterp(coeffs: [number, number, number][], age: number, kg: number): number {
  const val = (j: number): number => coeffs[j][1] * kg + coeffs[j][2];
  const m = BMR_MIDPOINTS;
  if (age <= m[0]) return val(0);
  if (age >= m[m.length - 1]) return val(m.length - 1);
  let j = 0; while (age > m[j + 1]) j++;
  const f = (age - m[j]) / (m[j + 1] - m[j]);
  return val(j) + f * (val(j + 1) - val(j));
}
export function bmrSchofieldInterp(ageYears: number, sex: number, weightKg: number): number {
  if (sex === 0) return bandInterp(BMR_MALE, ageYears, weightKg);
  if (sex === 1) return bandInterp(BMR_FEMALE, ageYears, weightKg);
  return (bandInterp(BMR_MALE, ageYears, weightKg) + bandInterp(BMR_FEMALE, ageYears, weightKg)) / 2;
}
export function stepsToMeters(steps: number): number { return Math.trunc(steps * 0.762); }

export function runSelfTests(): { pass: boolean; lines: string[] } {
  const lines: string[] = [];
  let ok = true;
  const check = (name: string, cond: boolean) => {
    lines.push(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
    ok = ok && cond;
  };

  check('rmssd textbook 17.3205', Math.abs((rmssd([800, 820, 810, 830]) ?? 0) - 17.3205) < 1e-3);
  check('nightly constant_night 3500', nightlyTemperature(new Array(150).fill(3500)) === 3500);
  check('nightly too_few 60 -> null', nightlyTemperature(new Array(60).fill(3500)) === null);
  check('nightly too_few 50 -> null', nightlyTemperature(new Array(50).fill(3500)) === null);

  const b = new Baseline();
  b.update(100, 0); check('baseline warmup meanX8=400', b.meanX8 === 400);
  b.update(100, 0); check('baseline warmup meanX8=600', b.meanX8 === 600);
  for (let i = 0; i < 400; i++) b.update(100, 30);
  check('baseline settles ~100', Math.abs(b.mean() - 100) < 2.5);

  check('spo2 quadratic+clamp 90', spo2Simple(0.5, 100, -20, 0) === 90);
  check('spo2 clamp 0', spo2Simple(5, 100, -20, 0) === 0);

  check('decodeStages [0x21,0x03] -> [1,2,3]',
    JSON.stringify(decodeStages(new Uint8Array([0x21, 0x03]))) === JSON.stringify([1, 2, 3]));
  const s = summarize([1, 2, 3]);
  check('summary durations',
    s.lightS === 30 && s.remS === 30 && s.awakeS === 30 && s.totalSleepS === 60 &&
    s.wakeCount === 1 && Math.abs(s.efficiency - 60 / 90) < 1e-9);

  const d = sleepDebt(new Array(5).fill(25200), new Array(5).fill(28800));
  check('sleep_debt 10800', d.debtS === 10800 && d.recentShortfallS === 3600 && d.valid);

  const brSamples = Array.from({ length: 400 }, (_, i) => ({ t: i * 1000, v: 60 + 5 * Math.sin(2 * Math.PI * 0.25 * i) }));
  const br = breathingRateFromHr(brSamples);
  check('breathing rate ~15', br !== null && Math.abs(br - 15) < 2);

  const zcBeats: { t: number; ibi: number }[] = [];
  let zt = 0;
  for (let i = 0; i < 200; i++) {
    const ibi = 1000 + 60 * Math.sin(2 * Math.PI * 0.2 * (zt / 1000));
    zt += ibi;
    zcBeats.push({ t: zt, ibi });
  }
  const zbr = breathingRateZeroCross(zcBeats);
  check('zerocross breath ~12', zbr !== null && Math.abs(zbr - 12) < 1.5);
  check('sleepNeed adult 8h', sleepNeedHours(25) === 8 && sleepNeedHours(70) === 7.5);

  check('vo2max ~47', vo2maxJackson(30, false, 75) >= 44 && vo2maxJackson(30, false, 75) < 50);
  check('bmr adult male 1790.86', Math.abs(bmrSchofield(40, 0, 80) - 1790.86) < 0.01);
  check('stepsToMeters 7620', stepsToMeters(10000) === 7620);

  lines.push(ok ? '\nALL PASS ✅' : '\nSOME FAILED ❌');
  return { pass: ok, lines };
}

export function vo2maxUkk6MinWalk(age: number, weightKg: number, gender: number, distanceM: number, heightCm: number, hr: number): number {
  let v = 0;
  if (gender === 1) v = 22.506 + 0.051 * distanceM - 0.271 * weightKg - 0.065 * age;
  else if ((gender & ~1) === 2) v = 110.546 + 0.063 * distanceM - 0.25 * age - 0.486 * (weightKg / ((heightCm / 100) ** 2)) - 0.42 * heightCm - 0.109 * hr;
  return v < 0 ? 0 : v;
}
