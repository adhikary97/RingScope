
export const MALE_PARAMS = [0.161263637, -0.00202955818, 1.44036404e-5, 3.0];
export const FEMALE_PARAMS = [0.16937677, -0.00277361094, 2.15952243e-5, 3.0];
export const SEX_MALE = 1, SEX_FEMALE = -1;

export const MIN_DAYS_FOR_SMOOTHING = 14;
export const SMOOTHING_WINDOW = 30;
export const DEFAULT_FREEZE_DAYS = 14;
export const LOOKBACK_S = 30 * 86400;

export function pulseWaveVelocity(cva: number, sex: number): number {
  const p = sex === SEX_MALE ? MALE_PARAMS : FEMALE_PARAMS;
  return p[0] * cva + p[1] * cva ** 2 + p[2] * cva ** 3 + p[3];
}

function torchMedian(a: number[]): number {
  const v = a.filter(Number.isFinite);
  if (!v.length) return NaN;
  const s = [...v].sort((x, y) => x - y);
  return s[Math.floor((s.length - 1) / 2)];
}

export interface CvaCalibratorInput {

  dailyCva: number;

  hwSerialChangeS: number;

  calibratedValues: number[];

  offsets: number[];

  isOffsetFrozen: number[];

  timestampsS: number[];

  sexAtBirth: number;
  freezeOffsetDays?: number;

  resetBaseline?: boolean;
}

export interface CvaCalibratorResult {
  calibratedCva: number;
  offset: number;
  isOffsetFrozen: number;
  pwv: number;

  smoothedCva: number;
  smoothedPwv: number;
}

export function cvaCalibrate(inp: CvaCalibratorInput): CvaCalibratorResult {
  const freezeDays = inp.freezeOffsetDays ?? DEFAULT_FREEZE_DAYS;

  const n = inp.timestampsS.length;
  const jetzt = n ? inp.timestampsS[n - 1] : 0;
  const aktuellesHw: boolean[] = inp.timestampsS.map((t) => t >= inp.hwSerialChangeS);

  const imFenster = inp.calibratedValues.filter((_, i) =>
    aktuellesHw[i] && inp.timestampsS[i] >= jetzt - LOOKBACK_S);
  const smoothedCva = imFenster.length >= MIN_DAYS_FOR_SMOOTHING
    ? torchMedian(imFenster.slice(-SMOOTHING_WINDOW)) : NaN;
  const smoothedPwv = Number.isFinite(smoothedCva) ? pulseWaveVelocity(smoothedCva, inp.sexAtBirth) : NaN;

  if (inp.resetBaseline) {
    return { calibratedCva: inp.dailyCva, offset: 0, isOffsetFrozen: 0,
             pwv: pulseWaveVelocity(inp.dailyCva, inp.sexAtBirth), smoothedCva, smoothedPwv };
  }

  const frozenFlags = [...inp.isOffsetFrozen];

  if (aktuellesHw.filter(Boolean).length === 1 && frozenFlags.length) frozenFlags[frozenFlags.length - 1] = 0;

  let offset = 0, frozen = 0;
  if (frozenFlags.length && frozenFlags[frozenFlags.length - 1] === 1) {

    offset = inp.offsets[inp.offsets.length - 1];
    frozen = 1;
  } else {

    const vorher = inp.calibratedValues.filter((_, i) => !aktuellesHw[i]);
    const vorherGeglättet = vorher.length >= MIN_DAYS_FOR_SMOOTHING
      ? torchMedian(vorher.slice(-SMOOTHING_WINDOW)) : NaN;
    if (Number.isFinite(vorherGeglättet)) {
      const aktuelleVersaetze = inp.offsets.filter((_, i) => aktuellesHw[i]);
      const belegte = aktuelleVersaetze.filter((v) => v !== 0);
      if (freezeDays <= belegte.length) {

        frozen = 1;
        offset = torchMedian(belegte.slice(0, freezeDays));
      } else {
        offset = vorherGeglättet - inp.dailyCva;
        frozen = 0;
      }
    } else {
      offset = 0; frozen = 0;
    }
  }

  const calibratedCva = inp.dailyCva + offset;

  return { calibratedCva, offset, isOffsetFrozen: frozen,
           pwv: pulseWaveVelocity(calibratedCva, inp.sexAtBirth), smoothedCva, smoothedPwv };
}
