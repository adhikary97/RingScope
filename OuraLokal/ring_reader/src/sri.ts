
const BLOCKS = 144;

interface SleepV2Like {
  hypnogram?: string | (number | string)[] | null;
  bedStartMs?: number | null;
  epochSec?: number | null;
}

const localDay = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const localBlock = (ms: number): number => {
  const d = new Date(ms);
  return Math.floor((d.getHours() * 60 + d.getMinutes()) / 10);
};

export function computeSriByDay(
  nights: Record<string, { sleepV2?: SleepV2Like | null } | undefined> | undefined,
): Record<string, number> {
  const matrix = new Map<string, Uint8Array>();
  if (nights) {
    for (const key of Object.keys(nights)) {
      const sv = nights[key]?.sleepV2;
      if (!sv?.hypnogram || sv.bedStartMs == null) continue;
      const hyp = sv.hypnogram;
      const es = (sv.epochSec ?? 30) * 1000;
      for (let i = 0; i < hyp.length; i++) {
        const t = sv.bedStartMs + i * es;
        const day = localDay(t);
        let row = matrix.get(day);
        if (!row) { row = new Uint8Array(BLOCKS); matrix.set(day, row); }
        const st = Number(hyp[i]);
        if (st >= 1 && st <= 3) row[localBlock(t)] = 1;
      }
    }
  }
  const allDays = [...matrix.keys()].sort();
  const out: Record<string, number> = {};
  for (const target of allDays) {
    const win = allDays.filter((d) => d <= target).slice(-14);
    let acc = 0;
    let invalid = false;
    for (let b = 0; b < BLOCKS; b++) {
      let num = 0, den = 0, valid = 0;
      for (let i = 0; i < win.length; i++) {
        const v = matrix.get(win[i])![b];
        const w = i + 1;
        num += w * v; den += w; valid++;
      }
      if (valid < 5) { invalid = true; break; }
      const p = num / den;
      acc += (2 * p - 1) * (2 * p - 1);
    }
    out[target] = invalid ? 0 : Math.max(1, Math.min(100, Math.round(100 * acc / BLOCKS)));
  }
  return out;
}
