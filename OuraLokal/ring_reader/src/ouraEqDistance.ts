const SMMUL_K = 458129845;

export function eqMetersProMinute(met10: number): number {
  if (met10 < 19) return 0;
  const v = met10 < 33 ? 2200 * met10 - 39300 : 1000 * met10 + 300;

  const q = Math.floor((v * SMMUL_K) / 4294967296);
  return (q >> 6) + (q < 0 ? 1 : 0);
}

export function met10Von(met: number): number { return Math.round(met * 10); }

export function eqMetersTag(mets: Iterable<number>): number {
  let s = 0;
  for (const m of mets) s += eqMetersProMinute(met10Von(m));
  return s;
}
