export interface ProfileInput {
  age: number; sex: 'M' | 'F'; weightKg: number; heightM: number;
  restingHr: number; hrvMs: number; ringSize: number;
}
export interface UserProfile extends Readonly<ProfileInput> {
  readonly bmi: number;
  readonly biologicalSex: 1 | 2;
}
export function validateProfile(value: unknown): UserProfile {
  if (!value || typeof value !== 'object') throw new Error('Bitte alle Körperdaten eingeben.');
  const p = value as Record<string, unknown>;
  if (p.sex !== 'M' && p.sex !== 'F') throw new Error('Bitte das vom Modell verwendete Geschlecht wählen.');
  const limits: [keyof ProfileInput, number, number, boolean][] = [
    ['age', 18, 120, true], ['weightKg', 25, 350, false], ['heightM', 1, 2.5, false],
    ['restingHr', 25, 150, false], ['hrvMs', 1, 300, false], ['ringSize', 4, 15, true],
  ];
  for (const [key, lo, hi, integer] of limits) {
    const n = p[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n < lo || n > hi || (integer && !Number.isInteger(n)))
      throw new Error(`Ungültiger Wert für ${key} (${lo}–${hi}).`);
  }
  const { age, sex, weightKg, heightM, restingHr, hrvMs, ringSize } = p as unknown as ProfileInput;
  return Object.freeze({ age, sex, weightKg, heightM, restingHr, hrvMs, ringSize,
    bmi: weightKg / (heightM * heightM), biologicalSex: sex === 'M' ? 2 : 1 });
}
export const USER_PROFILE_PLACEHOLDER = validateProfile({
  age: 35, sex: 'M', weightKg: 75, heightM: 1.75, restingHr: 60, hrvMs: 55, ringSize: 8,
});
let active = USER_PROFILE_PLACEHOLDER;
export function getUserProfile(): UserProfile { return active; }
export function setUserProfile(p: unknown): UserProfile { active = validateProfile(p); return active; }
export function profileKey(p: UserProfile = active): string {
  return JSON.stringify([1, p.age, p.sex, p.weightKg, p.heightM, p.restingHr, p.hrvMs, p.ringSize]);
}
export const algoSex = (p: UserProfile = active): 0 | 1 => p.sex === 'M' ? 1 : 0;
export function buildWhrDemo(p: UserProfile = active): number[] {
  return [algoSex(p), p.age, p.weightKg, p.heightM * 100, p.bmi, p.restingHr];
}
export function buildAadUser(p: UserProfile = active): number[] {
  return [p.age, NaN, p.heightM, p.weightKg, ...Array(10).fill(NaN)];
}
export function buildEcoreDemo(p: UserProfile = active): [number, number, number, number, number] {
  return [p.sex === 'M' ? 1 : -1, p.heightM, p.age, p.weightKg, p.ringSize];
}
export function buildV2Scalars(p: UserProfile = active): [number, number, number] {
  return [p.age, Math.round(p.bmi), algoSex(p)];
}
export function buildSleepNetScalars(p: UserProfile = active): [number, number, number, number, number] {
  return [p.age, p.weightKg, algoSex(p), -1, -1];
}
export function maxHrFromAge(p: UserProfile = active): number { return 220 - p.age; }
export function buildCvaDemo(p: UserProfile = active) {
  return { sex: p.sex === 'M' ? 'male' as const : 'female' as const,
    ageYears: p.age, heightM: p.heightM, weightKg: p.weightKg };
}
