import { BleClient } from '@capacitor-community/bluetooth-le';
import aesjs from 'aes-js';
import {
  parseInnerRecords, parseFetchStatus, getEventCmd, anchorRecords,
  extGetEventCmd, parseExtConfirmation, isExtUnsupported, TICK_MS,
  ExtEnvelopeReader, parseLongEvents,
  type RingRecord, type FetchStatus, type ExtStatus,
} from './ouraFraming';

export const SERVICE = '98ed0001-a541-11e4-b6a0-0002a5d5c51b';
export const CHAR_WRITE = '98ed0002-a541-11e4-b6a0-0002a5d5c51b';
export const CHAR_NOTIFY = '98ed0003-a541-11e4-b6a0-0002a5d5c51b';

export const FLIGHT_MINUTES_RING4 = 4320;
export const FLIGHT_MINUTES_DEFAULT = 10080;

export type Log = (msg: string) => void;

const hex = (b: Uint8Array) => Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join(' ');
const dv = (bytes: number[] | Uint8Array) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return new DataView(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength));
};
const toU8 = (d: DataView) => new Uint8Array(d.buffer, d.byteOffset, d.byteLength);

export function parseKeyHex(s: string): Uint8Array {
  const clean = s.trim().replace(/[^0-9a-fA-F]/g, '');
  if (clean.length !== 32) throw new Error(`Auth-Key muss 32 Hex-Zeichen sein (hat ${clean.length})`);
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}

export function computeProof(key: Uint8Array, nonce: Uint8Array): Uint8Array {
  const pt = new Uint8Array(32);
  pt.set(nonce.slice(0, 15), 0);
  pt[15] = 0x01;
  for (let i = 16; i < 32; i++) pt[i] = 0x10;
  const ecb = new (aesjs as any).ModeOfOperation.ecb(key);
  const enc: Uint8Array = ecb.encrypt(pt);
  return enc.slice(0, 16);
}

export class OuraRing {
  deviceId = '';
  private log: Log;
  private waiters: Array<(v: Uint8Array) => boolean> = [];

  constructor(log: Log) { this.log = log; }

  onFrame?: (v: Uint8Array) => void;

  verbose = true;

  private onNotify = (value: DataView) => {
    const v = toU8(value);
    if (this.verbose) this.log(`<- ${hex(v)}`);
    this.onFrame?.(v);

    for (let i = 0; i < this.waiters.length; i++) {
      if (this.waiters[i](v)) { this.waiters.splice(i, 1); break; }
    }
  };

  private expect(pred: (v: Uint8Array) => boolean, timeoutMs = 8000, what = 'Antwort'): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w !== waiter);
        reject(new Error(`Timeout beim Warten auf ${what}`));
      }, timeoutMs);
      const waiter = (v: Uint8Array) => {
        if (!pred(v)) return false;
        clearTimeout(timer); resolve(v); return true;
      };
      this.waiters.push(waiter);
    });
  }

  private async write(bytes: number[]) {
    if (this.verbose) this.log(`-> ${hex(new Uint8Array(bytes))}`);
    await BleClient.writeWithoutResponse(this.deviceId, SERVICE, CHAR_WRITE, dv(bytes));
  }

  private async syncVorspann(): Promise<void> {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    await this.write([0x16, 0x01, 0x02]); await sleep(150);
    await this.subscribeCategories();
    await this.write([0x2f, 0x0b, 0x29, 0x04, 0x3c, 0x19, 0x03, 0x1e, 0x18, 0x00, 0x00, 0x00, 0x00]);
    await sleep(150);
    await this.write([0x1c, 0x01, 0xbf]); await sleep(150);
    await this.forceSleepAnalysis();
    await sleep(150);
  }

  async syncExt(startCursor: number, onProgress?: (count: number) => void, signal?: AbortSignal): Promise<RingRecord[] | null> {
    if (startCursor <= 0) return null;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    this.log(`--- Ext-Sync ab rt=${startCursor} ---`);
    await this.syncVorspann();

    const all: RingRecord[] = [];
    let unsupported = false;
    this.verbose = false;
    const fetchFrom = async (fromRt: number) => {
      const env = new ExtEnvelopeReader();
      const recs: RingRecord[] = [];
      const st: { status: ExtStatus | null; unsupported: boolean } = { status: null, unsupported: false };
      let last = Date.now();
      this.onFrame = (v) => {
        last = Date.now();
        if (isExtUnsupported(v)) { st.unsupported = true; return; }
        const c = parseExtConfirmation(v);
        if (c) { st.status = c; return; }
        if (v.length >= 3 && v[0] === 0x2f && v[2] === 0x43) {
          const end = Math.min(v.length, (v[1] & 0xff) + 2);
          for (const payload of env.feed(v.subarray(3, end))) {
            for (const r of parseLongEvents(payload)) recs.push(r);
          }
          onProgress?.(all.length + recs.length);
        }
      };
      try {
        await this.write(extGetEventCmd(Math.round(fromRt * TICK_MS)));
        const t0 = Date.now();
        while (Date.now() - t0 < 180_000) {
          if (signal?.aborted || st.unsupported) break;
          if (st.status && Date.now() - last > 400) break;
          if (Date.now() - last > 4000) break;
          await sleep(25);
        }
      } finally { this.onFrame = undefined; }
      return { recs, ...st };
    };

    try {
      let cursor = startCursor, rounds = 0;
      const t0 = Date.now();
      while (rounds < 40) {
        if (signal?.aborted) break;
        if (Date.now() - t0 > 180_000) break;
        rounds++;
        const res = await fetchFrom(cursor);
        if (res.unsupported) { unsupported = true; break; }
        if (!res.recs.length) break;
        let maxRt = cursor;
        for (const r of res.recs) {

          if (r.ringTime > startCursor) { all.push(r); if (r.ringTime > maxRt) maxRt = r.ringTime; }
        }
        onProgress?.(all.length);
        if (maxRt <= cursor) break;
        cursor = maxRt;
        if (!res.status || res.status.bytesLeft === 0) break;
        this.log(`${all.length} Records · noch ${Math.round(res.status.bytesLeft / 1024)} KB`);
      }
    } finally {
      this.onFrame = undefined;
      this.verbose = true;
    }

    if (unsupported) { this.log('Ext-Kanal nicht verfügbar — klassische Pumpe übernimmt'); return null; }
    if (!all.length) { this.log('Ext-Kanal lieferte nichts — klassische Pumpe prüft nach'); return null; }

    const maxRt = Math.floor(all.reduce((m, r) => Math.max(m, r.ringTime), startCursor));
    try { await this.write(getEventCmd(maxRt, 0x00)); } catch {  }
    this.log(`Ext-Sync fertig: ${all.length} Records, Zeiger ${maxRt}`);
    return anchorRecords(all);
  }

  async sync(startCursor = 0, onProgress?: (count: number) => void, signal?: AbortSignal): Promise<RingRecord[]> {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const records: RingRecord[] = [];
    let maxRingTime = startCursor;

    const state: { lastStatus: FetchStatus | null } = { lastStatus: null };

    const clearStatus = () => { state.lastStatus = null; };
    const readStatus = (): FetchStatus | null => state.lastStatus;

    let lastData = Date.now();
    this.verbose = false;
    this.onFrame = (v) => {
      lastData = Date.now();
      const st = parseFetchStatus(v);
      if (st) { state.lastStatus = st; return; }
      const recs = parseInnerRecords(v);
      for (const r of recs) {
        records.push(r);
        if (r.ringTime > maxRingTime) maxRingTime = r.ringTime;
      }
      if (recs.length) onProgress?.(records.length);
    };

    const EVENTS_PER_FETCH = 255;
    const awaitBatch = async (before: number, quietMs: number, maxMs: number) => {
      const start = Date.now();
      while (Date.now() - start < maxMs) {
        if (signal?.aborted) return;
        if (records.length - before >= EVENTS_PER_FETCH) return;
        if (Date.now() - lastData >= quietMs) return;
        await sleep(10);
      }
    };

    this.log(`--- Sync ab rt=${startCursor} ${startCursor === 0 ? '(Voll-Dump)' : '(nur Zuwachs)'} ---`);
    await this.syncVorspann();

    let empty = 0, round = 0, stalled = 0, maxBytes = 0, lastFlush = Date.now();
    const t0 = Date.now();

    const NEED_EMPTY = 5;

    const IDLE_LIMIT = 45_000;
    let prevMaxRt = maxRingTime, lastAdvanceMs = Date.now();
    while (round < 4000) {
      if (signal?.aborted) { this.log('Sync abgebrochen (App im Hintergrund) — bereits Gelesenes wird verarbeitet'); break; }
      if (Date.now() - lastAdvanceMs > IDLE_LIMIT) { this.log(`${Math.round(IDLE_LIMIT / 1000)} s keine neuen Daten — Sync beendet`); break; }
      round++;
      const before = records.length;

      clearStatus();
      await this.write(getEventCmd(maxRingTime, 0xff));
      lastData = Date.now();
      await awaitBatch(before, 250, 60_000);
      const got = records.length - before;
      if (maxRingTime > prevMaxRt) { prevMaxRt = maxRingTime; lastAdvanceMs = Date.now(); }

      await this.write(getEventCmd(maxRingTime, 0x00));

      const st = readStatus();
      const s = Math.round((Date.now() - t0) / 1000);

      if (st && st.bytesLeft > maxBytes) maxBytes = st.bytesLeft;
      const left = st?.bytesLeft ?? 0;
      const pct = maxBytes > 0 ? Math.min(99, Math.round((1 - left / maxBytes) * 100)) : 100;

      const progressed = st ? st.eventsReceived > 0 : got > 0;

      if (progressed) {
        empty = 0; stalled = 0;
        onProgress?.(records.length);
        this.log(left > 0
          ? `${pct}% · ${records.length} Records · noch ${Math.round(left / 1024)} KB`
          : `${records.length} Records · ${s}s`);

        if (Date.now() - lastFlush > 15_000) {
          lastFlush = Date.now();
          await this.write([0x28, 0x01, 0x00]);
        }
        continue;
      }

      if (left > 0 && stalled < 40) {
        stalled++;
        this.log(`${pct}% · warte auf Ring · noch ${Math.round(left / 1024)} KB`);
        await this.write([0x28, 0x01, 0x00]); await sleep(400);
        continue;
      }

      empty++;
      if (empty >= NEED_EMPTY) break;

      await this.write([0x28, 0x01, 0x00]); await sleep(250);
      if (empty % 2 === 0) {
        await this.write([0x16, 0x01, 0x00]); await sleep(500);
        await this.write([0x16, 0x01, 0x02]); await sleep(250);
      }
    }

    try { await this.write(getEventCmd(maxRingTime, 0x00)); } catch {  }
    this.log(`Fertig: ${records.length} Records in ${Math.round((Date.now() - t0) / 1000)}s, Zeiger ${maxRingTime}`);

    this.onFrame = undefined;
    this.verbose = true;
    return anchorRecords(records);
  }

  async captureExtEnvelopes(
    startRt: number,
    onProgress?: (bytes: number) => void,
    maxMs = 120_000,
  ): Promise<{ lines: string[]; packets: number; bytes: number; status: ExtStatus | null; unsupported: boolean }> {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const hexOf = (b: Uint8Array) => Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
    const lines: string[] = [];
    const st: { status: ExtStatus | null; unsupported: boolean } = { status: null, unsupported: false };
    let bytes = 0, last = Date.now();

    this.verbose = false;
    this.onFrame = (v) => {
      last = Date.now();
      if (isExtUnsupported(v)) { st.unsupported = true; return; }
      const c = parseExtConfirmation(v);
      if (c) { st.status = c; lines.push(`CNF ${hexOf(v)}`); return; }
      if (v.length >= 3 && v[0] === 0x2f && v[2] === 0x43) {
        const end = Math.min(v.length, (v[1] & 0xff) + 2);
        const payload = v.subarray(3, end);
        bytes += payload.length;
        lines.push(`PKT ${hexOf(payload)}`);
        onProgress?.(bytes);
        return;
      }
      lines.push(`OTH ${hexOf(v)}`);
    };

    try {
      await this.write(extGetEventCmd(Math.round(startRt * TICK_MS)));
      const t0 = Date.now();
      while (Date.now() - t0 < maxMs) {
        if (st.unsupported) break;
        if (st.status && Date.now() - last > 400) break;
        if (Date.now() - last > 3000) break;
        if (bytes > 4_000_000) break;
        await sleep(25);
      }
    } finally {
      this.onFrame = undefined;
      this.verbose = true;
    }
    return { lines, packets: lines.filter((l) => l.startsWith('PKT')).length, bytes, status: st.status, unsupported: st.unsupported };
  }

  async backfillGaps(
    gaps: { startRt: number; endRt: number }[],
    ackRt: number,
    onProgress?: (n: number) => void,
    signal?: AbortSignal,
  ): Promise<RingRecord[]> {
    if (!gaps.length) return [];
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const globalMax = gaps.reduce((m, g) => Math.max(m, g.endRt), ackRt);
    const all: RingRecord[] = [];
    this.verbose = false;

    const fetchFrom = async (fromRt: number) => {
      const env = new ExtEnvelopeReader();
      const recs: RingRecord[] = [];
      const st: { status: ExtStatus | null; unsupported: boolean } = { status: null, unsupported: false };
      let last = Date.now();
      this.onFrame = (v) => {
        last = Date.now();
        if (isExtUnsupported(v)) { st.unsupported = true; return; }
        const c = parseExtConfirmation(v);
        if (c) { st.status = c; return; }
        if (v.length >= 3 && v[0] === 0x2f && v[2] === 0x43) {
          const end = Math.min(v.length, (v[1] & 0xff) + 2);
          for (const payload of env.feed(v.subarray(3, end))) {
            for (const r of parseLongEvents(payload)) recs.push(r);
          }
          onProgress?.(all.length + recs.length);
        }
      };
      try {
        await this.write(extGetEventCmd(Math.round(fromRt * TICK_MS)));
        const t0 = Date.now();
        while (Date.now() - t0 < 180_000) {
          if (signal?.aborted || st.unsupported) break;
          if (st.status && Date.now() - last > 400) break;
          if (Date.now() - last > 4000) break;
          await sleep(25);
        }
      } finally { this.onFrame = undefined; }
      return { recs, ...st };
    };

    const BUDGET_MS = 4 * 60_000;
    const tStart = Date.now();

    try {
      for (const g of gaps) {
        if (signal?.aborted) break;
        if (Date.now() - tStart > BUDGET_MS) {
          this.log('Zeitbudget fürs Nachlesen erreicht — Rest beim nächsten Auslesen');
          break;
        }
        this.log(`Lücke nachlesen: ${((g.endRt - g.startRt) / 36_000).toFixed(1)} h`);
        let cursor = g.startRt, rounds = 0, got = 0;
        while (rounds < 20) {
          if (signal?.aborted || Date.now() - tStart > BUDGET_MS) break;
          rounds++;
          const res = await fetchFrom(cursor);
          if (res.unsupported) { this.log('Ring kennt die erweiterte Sync-API nicht'); return anchorRecords(all); }
          if (!res.recs.length) break;
          let maxRt = cursor;
          for (const r of res.recs) { all.push(r); got++; if (r.ringTime > maxRt) maxRt = r.ringTime; }
          onProgress?.(all.length);
          if (maxRt <= cursor) break;
          cursor = maxRt;
          if (!res.status || res.status.bytesLeft === 0) break;
        }
        this.log(got ? `… ${got} Records gelesen` : '… nichts nachzulesen');
      }
    } catch (e) {
      this.log(`Nachlesen abgebrochen: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.onFrame = undefined;
      this.verbose = true;

      try { if (globalMax > 0) await this.write(getEventCmd(globalMax, 0x00)); } catch {  }
    }

    const RAND = 36_000;
    const keep = all.filter((r) => gaps.some(
      (g) => r.ringTime >= g.startRt - RAND && r.ringTime <= g.endRt + RAND,
    ));
    this.log(`Nachgelesen: ${keep.length} Records in den Lücken (${all.length} gesamt gelesen)`);
    return anchorRecords(keep);
  }

  async connect(knownId?: string): Promise<string> {
    await BleClient.initialize({ androidNeverForLocation: true });

    let id = '';

    try {
      const live = await BleClient.getConnectedDevices([SERVICE]);
      if (live.length) {
        id = live[0].deviceId;
        try { await BleClient.disconnect(id); await new Promise((r) => setTimeout(r, 300)); } catch {  }
        this.log('Ring war verbunden — Verbindung neu aufgebaut');
      }
    } catch {  }

    if (!id && knownId) {
      try {
        const known = await BleClient.getDevices([knownId]);
        if (known.length) { id = known[0].deviceId; this.log('Bekannter Ring gefunden'); }
      } catch {  }
    }

    if (!id) {
      this.log('Suche Ring … (Auswahl-Dialog erscheint)');
      const device = await BleClient.requestDevice({ services: [SERVICE] });
      id = device.deviceId;
      this.log(`Gewählt: ${device.name ?? '(ohne Name)'}`);
    }

    this.deviceId = id;
    await BleClient.connect(id, () => this.log('!! Verbindung getrennt'));
    this.log('Verbunden ✅ — abonniere Notifications …');
    await BleClient.startNotifications(id, SERVICE, CHAR_NOTIFY, this.onNotify);
    this.log('Notifications aktiv ✅');
    return id;
  }

  async subscribeCategories(): Promise<void> {
    const cats: [number, number][] = [
      [0x14, 0x1000], [0x18, 0x1000], [0x28, 0x0900],
      [0x34, 0x0400], [0x04, 0x1000], [0x08, 0x1000],
    ];
    for (const [cat, flags] of cats) {
      await this.write([0x18, 0x03, cat, flags & 0xff, (flags >> 8) & 0xff]);
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  async readCapabilities(): Promise<void> {
    for (const id of [0x02, 0x03, 0x04, 0x0b]) {
      await this.write([0x2f, 0x02, 0x20, id]);
      await new Promise((r) => setTimeout(r, 80));
    }
  }

  async authenticate(key: Uint8Array): Promise<void> {
    this.log('--- Auth-Handshake ---');
    const nonceP = this.expect((v) => v.length >= 18 && v[0] === 0x2f && v[1] === 0x10 && v[2] === 0x2c, 8000, 'Nonce');
    await this.write([0x2f, 0x01, 0x2b]);
    const pkt = await nonceP;
    const nonce = pkt.slice(3, 18);
    this.log(`Nonce erhalten (${nonce.length} B)`);

    const proof = computeProof(key, nonce);
    const okP = this.expect((v) => v.length >= 4 && v[0] === 0x2f && v[2] === 0x2e, 8000, 'Auth-Ergebnis');
    await this.write([0x2f, 0x11, 0x2d, ...Array.from(proof)]);
    const res = await okP;
    const status = res[3];
    if (status !== 0x00) throw new Error(`Auth abgelehnt (Status 0x${status.toString(16)})`);
    this.log('AUTH OK ✅ — der Ring akzeptiert unseren Key!');
  }

  async readBattery(): Promise<string> {
    const p = this.expect((v) => v.length >= 3 && v[0] === 0x0d, 8000, 'Batterie');
    await this.write([0x0c, 0x00]);
    const v = await p;
    const pct = v[2];
    const mv = v.length >= 6 ? (v[4] | (v[5] << 8)) : null;
    const s = `Batterie: ${pct}%${mv ? ` (${mv} mV)` : ''}`;
    this.log(s + ' ✅');
    return s;
  }

  async enableFlightMode(durationMin: number): Promise<boolean> {
    const lsb = durationMin & 0xff, msb = (durationMin >> 8) & 0xff;
    const p = this.expect((v) => v.length >= 3 && v[0] === 0x27, 8000, 'Flugzeugmodus');
    await this.write([0x26, 0x02, lsb, msb]);
    const v = await p;
    const ok = v[2] === 0;
    this.log(ok ? `Ring-Flugzeugmodus aktiviert (${durationMin} min) ✅` : `Flugzeugmodus abgelehnt (Code ${v[2]})`);
    return ok;
  }

  async forceSleepAnalysis(): Promise<boolean> {
    const p = this.expect((v) => v.length >= 3 && v[0] === 0x29, 15_000, 'Schlafanalyse');
    await this.write([0x28, 0x01, 0x01]);
    try {
      const v = await p;
      const ok = v[2] === 0;
      this.log(ok ? 'Schlafanalyse erzwungen ✅' : `Schlafanalyse: Ring-Code ${v[2]}`);
      return ok;
    } catch { this.log('Schlafanalyse: keine Antwort (Timeout)'); return false; }
  }

  async syncTime(): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    const b: number[] = [0x12, 0x09];
    for (let i = 0; i < 8; i++) b.push(Math.floor(now / 2 ** (8 * i)) & 0xff);
    b.push(0x00);
    await this.write(b);
    this.log('Ringuhr gestellt');
  }

  async setNotification(flags = 0x3f): Promise<void> {
    await this.write([0x1c, 0x01, flags]);
  }

  async deviceInfo(): Promise<{ api: string; firmware: string; bootloader: string; bt: string; mac: string } | null> {
    const p = this.expect((v) => v.length >= 20 && v[0] === 0x09, 6000, 'Geräteinfo');
    await this.write([0x08, 0x03, 0x00, 0x00, 0x00]);
    try {
      const v = await p;
      const sem = (o: number) => `${v[o]}.${v[o + 1]}.${v[o + 2]}`;
      const mac = Array.from(v.slice(14, 20)).map((x) => x.toString(16).padStart(2, '0')).join(':');
      const info = { api: sem(2), firmware: sem(5), bootloader: sem(8), bt: sem(11), mac };
      this.log(`Firmware ${info.firmware} · API ${info.api}`);
      return info;
    } catch { return null; }
  }

  async productInfo(kind: 'serial' | 'hardware' | 'code' = 'serial'): Promise<string | null> {
    const req = { serial: [0x18, 0x03, 0x08, 0x00, 0x10], hardware: [0x18, 0x03, 0x18, 0x00, 0x10], code: [0x18, 0x03, 0x28, 0x00, 0x09] }[kind];
    const p = this.expect((v) => v.length >= 3 && v[0] === 0x19, 6000, 'Produktinfo');
    await this.write(req);
    try {
      const v = await p;
      return new TextDecoder().decode(v.slice(2)).replace(/[^\x20-\x7e]/g, '').trim();
    } catch { return null; }
  }

  async featureStatus(feature: number): Promise<{ mode: number; status: number; state: number } | null> {
    const p = this.expect((v) => v.length >= 7 && v[0] === 0x2f && v[2] === 0x21, 6000, 'Feature-Status');
    await this.write([0x2f, 0x02, 0x20, feature]);
    try {
      const v = await p;
      return { mode: v[4], status: v[5], state: v[6] };
    } catch { return null; }
  }

  async setFeatureMode(feature: number, mode: number): Promise<void> {
    await this.write([0x2f, 0x03, 0x22, feature, mode]);
  }

  async setFeatureSubMode(feature: number, sub: number): Promise<void> {
    await this.write([0x2f, 0x03, 0x26, feature, sub]);
  }

  async liveHeartRate(seconds: number, onSample: (bpm: number, ibiMs: number) => void): Promise<void> {
    const DHR = 0x02, BURST = 0x03, SUB_BURST = 0x02, OFF = 0x00;

    const win: number[] = [];
    const median = (a: number[]) => {
      const s = [...a].sort((x, y) => x - y);
      return s[Math.floor(s.length / 2)];
    };
    const emit = (ibi: number) => {
      if (ibi < 300 || ibi > 2000) return;
      if (win.length >= 4) {
        const m = median(win);
        if (Math.abs(ibi - m) > m * 0.4) return;
      }
      win.push(ibi);
      if (win.length > 10) win.shift();

      if (win.length >= 4) onSample(Math.round(60000 / median(win)), ibi);
    };

    this.verbose = false;
    this.onFrame = (v) => {

      if (v.length >= 10 && v[0] === 0x2f && v[2] === 0x28 && v[3] === DHR) {
        const ibi = ((v[9] & 0x0f) << 8) | v[8];

        const q = (v[9] >> 4) & 0x0f;
        if (q === 1 || q === 2) emit(ibi);
        return;
      }

      for (const r of parseInnerRecords(v)) {
        const d = r.decoded as Record<string, unknown> | null;
        if (!d) continue;
        if (r.tag === 0x60) (d.ibi_ms as number[])?.forEach(emit);
        else if (r.tag === 0x80) {
          const ibis = (d.ibi_ms as number[]) ?? [];
          const q = (d.quality as number[]) ?? [];
          ibis.forEach((x, i) => { if (q[i] === 1) emit(x); });
        }
      }
    };

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    await this.write([0x16, 0x01, 0x02]); await sleep(150);
    await this.subscribeCategories();
    await this.setNotification(); await sleep(120);
    await this.readCapabilities();
    await this.write([0x28, 0x01, 0x00]); await sleep(120);

    this.log(`Live-Puls für ${seconds}s …`);
    const until = Date.now() + seconds * 1000;
    try {
      while (Date.now() < until) {

        await this.setFeatureMode(DHR, BURST);
        await this.setFeatureSubMode(DHR, SUB_BURST);
        for (let i = 0; i < 3 && Date.now() < until; i++) {
          await sleep(Math.min(1700, Math.max(0, until - Date.now())));
          await this.write([0x28, 0x01, 0x00]);
        }
      }
    } finally {
      await this.setFeatureMode(DHR, OFF);
      try { await this.write([0x16, 0x01, 0x00]); } catch {  }
      this.onFrame = undefined;
      this.verbose = true;
      this.log('Live-Puls beendet');
    }
  }

  async rssi(): Promise<number | null> {
    try { const r = await BleClient.readRssi({ deviceId: this.deviceId } as never); const v = parseInt(String((r as { value?: string | number }).value), 10); return Number.isFinite(v) ? v : null; } catch { return null; }
  }

  async disconnect() {
    try { await BleClient.stopNotifications(this.deviceId, SERVICE, CHAR_NOTIFY); } catch {  }
    try { await BleClient.disconnect(this.deviceId); } catch {  }
    this.log('Getrennt.');
  }
}
