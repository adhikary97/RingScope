import type { RingRecord } from './ouraFraming';
import { buildAnchor, stampWithAnchor } from './ouraFraming';
import { toRecord, fromHex } from './ouraStore';

export const SLICE_MARGIN_MS = 6 * 3600_000;

export const GROB_RAND_MS = 3600_000;

export interface RohRow { t: number; rt: number; b: string }

function baueRecords(rows: RohRow[]): RingRecord[] {
  return rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b)));
}

export function fensterAusRows(
  windowRows: RohRow[], anchorRows: RohRow[], bedStartMs: number, bedEndMs: number,
): RingRecord[] {
  const anchor = buildAnchor(baueRecords(anchorRows));

  const win = baueRecords(windowRows)
    .filter((r) => r.ringTime >= 0 && r.ringTime < 0x8000_0000)
    .sort((a, b) => a.ringTime - b.ringTime);
  stampWithAnchor(win, anchor);
  win.sort((a, b) => (a.tEventMs ?? 0) - (b.tEventMs ?? 0));

  const lo = bedStartMs - SLICE_MARGIN_MS, hi = bedEndMs + SLICE_MARGIN_MS;
  return win.filter((r) => r.tEventMs != null && r.tEventMs >= lo && r.tEventMs < hi);
}

export function letzterVorAusRows(
  kandidatenRows: RohRow[], anchorRows: RohRow[], beforeMs: number,
): RingRecord | null {
  const anchor = buildAnchor(baueRecords(anchorRows));
  const recs = baueRecords(kandidatenRows)
    .filter((r) => r.ringTime >= 0 && r.ringTime < 0x8000_0000);
  stampWithAnchor(recs, anchor);
  let best: RingRecord | null = null;
  for (const r of recs) {
    if (r.tEventMs == null || r.tEventMs >= beforeMs) continue;
    if (!best || r.tEventMs > best.tEventMs!) best = r;
  }
  return best;
}
