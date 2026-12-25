import { EVENT_NAMES, type Decoded } from './ouraDecoders';
import { decodeAny, EVENT_NAMES_EXT } from './ouraDecodersExt';
import { minOf, maxOf } from './util';

export const OUTER = new Set([0x0d, 0x0f, 0x11, 0x13, 0x17, 0x19, 0x1d, 0x1f, 0x29, 0x2b, 0x2c, 0x2f]);

export interface RingRecord {
  tag: number;
  name: string;
  ringTime: number;
  body: Uint8Array;
  decoded: Decoded | null;
  tEventMs: number | null;
}

export const MAX_RECORD_LEN = 18;

export function parseInnerRecords(v: Uint8Array): RingRecord[] {
  const out: RingRecord[] = [];
  if (v.length === 0 || v[0] < 0x41) return out;
  let o = 0;
  while (o + 6 <= v.length) {
    const tag = v[o];
    if (tag < 0x41) break;
    const len = v[o + 1];

    if (len < 4 || len > MAX_RECORD_LEN || o + 2 + len > v.length) break;
    const ctr = v[o + 2] | (v[o + 3] << 8);
    const sess = v[o + 4] | (v[o + 5] << 8);
    const ringTime = (sess << 16 >>> 0) | ctr;
    const body = v.slice(o + 6, o + 2 + len);
    out.push({
      tag, name: EVENT_NAMES[tag] ?? EVENT_NAMES_EXT[tag] ?? `unknown_0x${tag.toString(16)}`,
      ringTime, body, decoded: decodeAny(tag, body), tEventMs: null,
    });
    o += 2 + len;
  }
  return out;
}

export function getEventCmd(cursor: number, maxEvents = 0xff): number[] {
  return [
    0x10, 0x09,
    cursor & 0xff, (cursor >> 8) & 0xff, (cursor >> 16) & 0xff, (cursor >>> 24) & 0xff,
    maxEvents & 0xff, 0xff, 0xff, 0xff, 0xff,
  ];
}

export const TICK_MS = 100;

export const EXT_BUFFER_NORMAL = 0;

export function extGetEventCmd(startMs: number, maxEvents = 0xffff, bufferId = EXT_BUFFER_NORMAL): number[] {
  const ms = Math.max(0, Math.floor(startMs));
  const out = [0x2f, 0x0c, 0x41, bufferId & 0xff];

  const lo = ms >>> 0, hi = Math.floor(ms / 4294967296) >>> 0;
  for (const w of [lo, hi]) out.push(w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff, (w >>> 24) & 0xff);
  const m = Math.max(0, Math.min(0xffff, maxEvents));
  out.push(m & 0xff, (m >>> 8) & 0xff);
  return out;
}

export const LONG_EVENT_MAX_LEN = 0xf0;

export function parseLongEvents(env: Uint8Array): RingRecord[] {
  const out: RingRecord[] = [];
  let o = 0, ms = 0, idx = 0;
  while (o + 3 <= env.length) {
    const tag = env[o + 1];
    const len = env[o + 2];
    if (len === 0 || len > LONG_EVENT_MAX_LEN || o + 3 + len > env.length) break;
    let vb = 0, v = 0, sh = 0, done = false;
    while (vb < len) {
      const b = env[o + 3 + vb];
      if (b === undefined) break;
      v += (b & 0x7f) * 2 ** sh;
      vb++;
      if (!(b & 0x80)) { done = true; break; }
      sh += 7;
      if (sh > 63) break;
    }
    if (!done) break;
    ms = idx === 0 ? v : ms + v;
    const body = env.slice(o + 3 + vb, o + 3 + len);
    out.push({
      tag, name: EVENT_NAMES[tag] ?? EVENT_NAMES_EXT[tag] ?? `unknown_0x${tag.toString(16)}`,
      ringTime: Math.round(ms / TICK_MS), body, decoded: decodeAny(tag, body), tEventMs: null,
    });
    idx++;
    o += 3 + len;
  }
  return out;
}

export interface ExtStatus {
  eventsReceived: number;
  sleepAnalysisProgress: number;
  bytesLeft: number;
  bufferId: number;
  resultCode: number;
}

export function parseExtConfirmation(v: Uint8Array): ExtStatus | null {
  if (v.length < 12 || v[0] !== 0x2f || v[2] !== 0x42) return null;
  return {
    eventsReceived: v[3] | (v[4] << 8),
    sleepAnalysisProgress: v[5],
    bytesLeft: (v[6] | (v[7] << 8) | (v[8] << 16) | (v[9] << 24)) >>> 0,
    bufferId: v[10],
    resultCode: v[11],
  };
}

export function isExtUnsupported(v: Uint8Array): boolean {
  return v.length >= 3 && v[0] === 0x2f && v[2] === 0x00;
}

export class ExtEnvelopeReader {
  private expected = -1;
  private received = 0;
  private acc: number[] = [];

  feed(data: Uint8Array): Uint8Array[] {
    const out: Uint8Array[] = [];
    let o = 0;
    while (o < data.length) {
      const before = o;
      if (this.expected < 0) {
        const need = 2 - this.acc.length;
        const take = Math.min(need, data.length - o);
        for (let i = 0; i < take; i++) this.acc.push(data[o + i]);
        o += take;
        if (this.acc.length === 2) {
          this.expected = this.acc[0] | (this.acc[1] << 8);
          this.received = 0;
          if (this.expected === 0) this.reset();
        }
      } else {
        const take = Math.min(this.expected - this.received, data.length - o);
        for (let i = 0; i < take; i++) this.acc.push(data[o + i]);
        o += take;
        this.received += take;
        if (this.received >= this.expected) {
          out.push(new Uint8Array(this.acc.slice(2)));
          this.reset();
        }
      }
      if (o === before) break;
    }
    return out;
  }

  reset(): void { this.acc = []; this.expected = -1; this.received = 0; }
}

export class TimeAnchor {
  private pts: { ring: number; offset: number; exact: boolean; regime: number }[] = [];
  private sorted = false;

  private static readonly WINDOW = 15;

  private static readonly REGIME_SPRUNG_MS = 30 * 60_000;
  private hibernate: number[] = [];

  private trenner: number[] = [];

  feed(rec: RingRecord): void {

    if (rec.tag === 0x45 && rec.decoded && rec.decoded['text'] === 'hibernate' && rec.ringTime > 0) {
      this.hibernate.push(rec.ringTime); this.sorted = false; return;
    }
    if ((rec.tag !== 0x42 && rec.tag !== 0x85) || !rec.decoded) return;
    const unix = rec.decoded['unix_time'] as number | undefined;
    if (!unix || unix <= 0 || rec.ringTime <= 0) return;
    this.pts.push({
      ring: rec.ringTime,
      offset: unix * 1000 - TICK_MS * rec.ringTime,
      exact: rec.tag === 0x85,
      regime: 0,
    });
    this.sorted = false;
  }

  private ensureSorted(): void {
    if (this.sorted) return;
    this.pts.sort((a, b) => a.ring - b.ring);
    this.hibernate.sort((a, b) => a - b);

    this.trenner = [];
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1], b = this.pts[i];
      if (Math.abs(b.offset - a.offset) <= TimeAnchor.REGIME_SPRUNG_MS) continue;
      const hib = this.hibernate.find((h) => h > a.ring && h <= b.ring);
      this.trenner.push(hib !== undefined ? hib : (a.ring + b.ring) / 2);
    }
    if (this.trenner.length) {
      for (const p of this.pts) p.regime = this.regimeVon(p.ring);

      const groesse = new Map<number, number>();
      for (const p of this.pts) groesse.set(p.regime, (groesse.get(p.regime) ?? 0) + 1);
      if ([...groesse.values()].some((n) => n < 2)) {
        this.pts = this.pts.filter((p) => (groesse.get(p.regime) ?? 0) >= 2);
        this.trenner = [];
        for (let i = 1; i < this.pts.length; i++) {
          const a = this.pts[i - 1], b = this.pts[i];
          if (Math.abs(b.offset - a.offset) <= TimeAnchor.REGIME_SPRUNG_MS) continue;
          const hib = this.hibernate.find((h) => h > a.ring && h <= b.ring);
          this.trenner.push(hib !== undefined ? hib : (a.ring + b.ring) / 2);
        }
        for (const p of this.pts) p.regime = this.regimeVon(p.ring);
      }
    }
    this.sorted = true;
  }

  private regimeVon(ring: number): number {
    let n = 0;
    for (const t of this.trenner) { if (ring >= t) n++; else break; }
    return n;
  }

  toUtcMs(ringTime: number): number | null {
    if (!this.pts.length || ringTime <= 0) return null;
    this.ensureSorted();

    let lo = 0, hi = this.pts.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.pts[mid].ring < ringTime) lo = mid + 1; else hi = mid;
    }
    let l = lo - 1, r = lo;
    const near: typeof this.pts = [];

    const reg = this.trenner.length ? this.regimeVon(ringTime) : 0;
    const passt = (p: { regime: number }) => !this.trenner.length || p.regime === reg;
    while (near.length < TimeAnchor.WINDOW && (l >= 0 || r < this.pts.length)) {
      if (l >= 0 && !passt(this.pts[l])) { l = -1; continue; }
      if (r < this.pts.length && !passt(this.pts[r])) { r = this.pts.length; continue; }
      if (l < 0 && r >= this.pts.length) break;
      if (l < 0) near.push(this.pts[r++]);
      else if (r >= this.pts.length) near.push(this.pts[l--]);
      else if (ringTime - this.pts[l].ring <= this.pts[r].ring - ringTime) near.push(this.pts[l--]);
      else near.push(this.pts[r++]);
    }
    if (!near.length) return null;

    const exact = near.filter((p) => p.exact);
    const use = exact.length ? exact : near;
    const offs = use.map((p) => p.offset).sort((a, b) => a - b);
    const m = offs.length >> 1;
    const offset = offs.length % 2 ? offs[m] : (offs[m - 1] + offs[m]) / 2;
    return offset + TICK_MS * ringTime;
  }

  get ready(): boolean { return this.pts.length > 0; }
  get anchorCount(): number { return this.pts.length; }

  get exactCount(): number { return this.pts.filter((p) => p.exact).length; }

  get offsetSpreadS(): number {
    if (this.pts.length < 2) return 0;
    const o = this.pts.map((p) => p.offset);
    return Math.round((maxOf(o) - minOf(o)) / 1000);
  }
}

export interface FetchStatus {
  eventsReceived: number;
  sleepAnalysisProgress: number;
  bytesLeft: number;
}

export function parseFetchStatus(v: Uint8Array): FetchStatus | null {
  if (v.length < 4 || v[0] !== 0x11) return null;
  return {
    eventsReceived: v[2],
    sleepAnalysisProgress: v[3],
    bytesLeft: v.length >= 8
      ? (v[4] | (v[5] << 8) | (v[6] << 16) | (v[7] << 24)) >>> 0 : 0,
  };
}

function nachRingzeit(records: RingRecord[]): RingRecord[] {

  return [...records]
    .filter((r) => r.ringTime >= 0 && r.ringTime < 0x8000_0000)
    .sort((a, b) => a.ringTime - b.ringTime);
}

export function buildAnchor(records: RingRecord[]): TimeAnchor {
  const anchor = new TimeAnchor();
  for (const r of nachRingzeit(records)) anchor.feed(r);
  return anchor;
}

export function stampWithAnchor(records: RingRecord[], anchor: TimeAnchor): void {
  for (const r of records) {
    r.tEventMs = anchor.toUtcMs(r.ringTime);

    if (r.tag === 0x76 && r.decoded) {
      const sDs = r.decoded['bedtime_start_ds'] as number;
      const eDs = r.decoded['bedtime_end_ds'] as number;
      const s = anchor.toUtcMs(sDs);
      const e = anchor.toUtcMs(eDs);
      if (s !== null && eDs > sDs) {

        const ringSpanMs = (eDs - sDs) * TICK_MS;
        const eFix = e !== null && Math.abs((e - s) - ringSpanMs) <= 10 * 60_000 ? e : s + ringSpanMs;
        r.decoded['bedtime_start_ms'] = s;
        r.decoded['bedtime_end_ms'] = eFix;
      }
    }
  }
}

export function anchorRecords(records: RingRecord[]): RingRecord[] {
  const sorted = nachRingzeit(records);
  const anchor = new TimeAnchor();
  for (const r of sorted) anchor.feed(r);
  stampWithAnchor(sorted, anchor);

  sorted.sort((a, b) => (a.tEventMs ?? 0) - (b.tEventMs ?? 0));
  return sorted;
}

export function timeDiagnostics(records: RingRecord[]): {
  anchors: number; exact: number; spreadS: number; firstMs: number | null; lastMs: number | null;
} {
  const a = new TimeAnchor();
  for (const r of records) a.feed(r);
  const ts = records.map((r) => r.tEventMs).filter((x): x is number => x !== null);
  return {
    anchors: a.anchorCount, exact: a.exactCount, spreadS: a.offsetSpreadS,
    firstMs: ts.length ? minOf(ts) : null,
    lastMs: ts.length ? maxOf(ts) : null,
  };
}
