import { profileKey } from './config/userProfile';
import { Preferences } from '@capacitor/preferences';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import type { RingRecord } from './ouraFraming';
import { EVENT_NAMES } from './ouraDecoders';
import { decodeAny, EVENT_NAMES_EXT } from './ouraDecodersExt';
import { anchorRecords, buildAnchor } from './ouraFraming';
import type { SleepSummary } from './sleepnet';
import type { ExactBdiResult } from './bdiRun';
import type { ExactCvaResult } from './cvaRun';
import type { ExactHaliteResult } from './haliteRun';
import type { StressDay } from './stressRun';

const LEGACY_FILE = 'oura_history.json';
const HISTORY_FILE = 'oura_history.ndjson';
const COMPUTED_FILE = 'oura_computed.json';
const K_LOG = 'oura_sync_log';
const K_CURSOR = 'oura_cursor';
const K_KEY = 'oura_auth_key';
const K_DEVICE = 'oura_device_id';
const K_TOKEN = 'oura_cloud_token';

const K_GAPS = 'oura_gap_tries_v2';

export interface StoredRec { t: number; rt: number; b: string }

export const toHex = (b: Uint8Array) => Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (s: string) => {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
};

export async function getAuthKey(): Promise<string> {
  return (await Preferences.get({ key: K_KEY })).value ?? '';
}
export async function setAuthKey(hex: string): Promise<void> {
  await Preferences.set({ key: K_KEY, value: hex.trim() });
}
export async function getDeviceId(): Promise<string> {
  return (await Preferences.get({ key: K_DEVICE })).value ?? '';
}
export async function setDeviceId(id: string): Promise<void> {
  if (id) await Preferences.set({ key: K_DEVICE, value: id });
}
export async function getOuraToken(): Promise<string> {
  return (await Preferences.get({ key: K_TOKEN })).value ?? '';
}
export async function setOuraToken(t: string): Promise<void> {
  await Preferences.set({ key: K_TOKEN, value: t.trim() });
}

export interface StoredCloudStress {
  stressMin: number;
  restoredMin: number;
  daySummary: string | null;
}
export interface TagEintrag { code: string; t: number; custom?: string; dauerMin?: number; kommentar?: string; stimmung?: number }
const K_TAGS = 'oura_tags_v1';
export interface Moment { t: number; dauerS: number; hr: { s: number; bpm: number }[]; meanHr: number | null; minHr: number | null; maxHr: number | null; rmssd: number | null; nIbi: number }
const K_MOMENTS = 'oura_moments_v1';
export interface WalkTest { t: number; dauerS: number; distanceM: number | null; gpsPunkte: number; hr: number | null; vo2max: number | null; qualitaet: string }
const K_WALK = 'oura_walktests_v1';
export async function getWalkTests(): Promise<WalkTest[]> {
  const v = (await Preferences.get({ key: K_WALK })).value; if (!v) return [];
  try { const o = JSON.parse(v); return Array.isArray(o) ? o : []; } catch { return []; }
}
export async function setWalkTests(m: WalkTest[]): Promise<void> { await Preferences.set({ key: K_WALK, value: JSON.stringify(m.slice(-100)) }); }
export interface ManualActivity { id: string; day: string; startMin: number; endMin: number; activityId: number; name: string; intensitaet: 1 | 2 | 3; note?: string; at: number }
const K_MANUAL = 'oura_manual_acts_v1';
export async function getManualActivities(): Promise<ManualActivity[]> {
  const v = (await Preferences.get({ key: K_MANUAL })).value; if (!v) return [];
  try { const o = JSON.parse(v); return Array.isArray(o) ? o : []; } catch { return []; }
}
export async function setManualActivities(m: ManualActivity[]): Promise<void> { await Preferences.set({ key: K_MANUAL, value: JSON.stringify(m) }); }
export type WorkoutEdits = Record<string, { startMin: number; endMin: number }>;
const K_WKEDIT = 'oura_workout_edits_v1';
export async function getWorkoutEdits(): Promise<WorkoutEdits> {
  const v = (await Preferences.get({ key: K_WKEDIT })).value; if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export async function setWorkoutEdits(m: WorkoutEdits): Promise<void> { await Preferences.set({ key: K_WKEDIT, value: JSON.stringify(m) }); }
const K_ZIEL = 'oura_activity_goal_v1';
export async function getZielKcal(): Promise<number | null> {
  const v = (await Preferences.get({ key: K_ZIEL })).value; const n = v ? Number(v) : NaN; return Number.isFinite(n) && n > 0 ? n : null;
}
export async function setZielKcal(kcal: number | null): Promise<void> { if (kcal == null) await Preferences.remove({ key: K_ZIEL }); else await Preferences.set({ key: K_ZIEL, value: String(kcal) }); }
export type ThemeWahl = 'system' | 'dunkel' | 'hell';
const K_THEME = 'oura_theme_v1';
export async function getTheme(): Promise<ThemeWahl> { const v = (await Preferences.get({ key: K_THEME })).value; return v === 'hell' || v === 'system' ? v : 'dunkel'; }
export async function setTheme(t: ThemeWahl): Promise<void> { await Preferences.set({ key: K_THEME, value: t }); }
export const MET_KATALOG: Record<number, [number, number, number]> = { 14: [3.0, 4.3, 6.0], 12: [7.0, 9.8, 12.8], 5: [5.8, 7.5, 10.0], 8: [3.0, 5.5, 6.0], 10: [2.0, 3.0, 4.0], 15: [2.0, 2.5, 4.0] };
export const MET_SONST: [number, number, number] = [3.5, 6.5, 9.5];
export const metVon = (activityId: number, intensitaet: 1 | 2 | 3): number => (MET_KATALOG[activityId] ?? MET_SONST)[intensitaet - 1];
export async function getMoments(): Promise<Moment[]> {
  const v = (await Preferences.get({ key: K_MOMENTS })).value; if (!v) return [];
  try { const o = JSON.parse(v); return Array.isArray(o) ? o : []; } catch { return []; }
}
export async function setMoments(m: Moment[]): Promise<void> { await Preferences.set({ key: K_MOMENTS, value: JSON.stringify(m.slice(-200)) }); }
export async function getTags(): Promise<Record<string, TagEintrag[]>> {
  const v = (await Preferences.get({ key: K_TAGS })).value;
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export async function setTags(m: Record<string, TagEintrag[]>): Promise<void> {
  await Preferences.set({ key: K_TAGS, value: JSON.stringify(m) });
}

export interface BedEdit { s: number; e: number; at: number }
const K_BED_EDITS = 'oura_bed_edits_v1';
export async function getBedEdits(): Promise<Record<string, BedEdit>> {
  const v = (await Preferences.get({ key: K_BED_EDITS })).value;
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export async function setBedEdits(m: Record<string, BedEdit>): Promise<void> {
  await Preferences.set({ key: K_BED_EDITS, value: JSON.stringify(m) });
}

const K_STRESS_CLOUD = 'oura_cloud_stress_v1';
export async function getCloudStress(): Promise<Record<string, StoredCloudStress>> {
  const v = (await Preferences.get({ key: K_STRESS_CLOUD })).value;
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export async function setCloudStress(m: Record<string, StoredCloudStress>): Promise<void> {
  await Preferences.set({ key: K_STRESS_CLOUD, value: JSON.stringify(m) });
}

export async function getGapTries(): Promise<Record<string, number>> {
  const v = (await Preferences.get({ key: K_GAPS })).value;
  if (!v) return {};
  try { return JSON.parse(v) as Record<string, number>; } catch { return {}; }
}
export async function setGapTries(m: Record<string, number>): Promise<void> {
  await Preferences.set({ key: K_GAPS, value: JSON.stringify(m) });
}

export async function getCursor(): Promise<number> {
  const v = (await Preferences.get({ key: K_CURSOR })).value;
  return v ? parseInt(v, 10) : 0;
}
export async function setCursor(c: number): Promise<void> {
  await Preferences.set({ key: K_CURSOR, value: String(c) });
}

async function schreibeAtomar(path: string, data: string): Promise<void> {
  const tmp = `${path}.tmp`;
  await Filesystem.writeFile({ path: tmp, directory: Directory.Data, encoding: Encoding.UTF8, data, recursive: true });
  try { await Filesystem.deleteFile({ path, directory: Directory.Data }); } catch {  }
  await Filesystem.rename({ from: tmp, to: path, directory: Directory.Data, toDirectory: Directory.Data });
}

const DISPLAY_FILE = 'oura_display_cache.json';
export const SNAPSHOT_FORMAT = 1;

export interface DisplaySnapshot {
  fmt: number;
  buildId: string;
  profileKey?: string;
  cv: number;

  at: number;
  recCount: number;
  days: Record<string, unknown>;
  index: unknown[];
  scores: Record<string, unknown>;
}

let snapshotKette: Promise<void> = Promise.resolve();

export function saveDisplaySnapshot(s: DisplaySnapshot): void {
  s = { ...s, profileKey: profileKey() };
  snapshotKette = snapshotKette
    .then(() => schreibeAtomar(DISPLAY_FILE, JSON.stringify(s)))
    .catch(() => {  });
}

export async function loadDisplaySnapshot(): Promise<DisplaySnapshot | null> {
  try {
    const r = await Filesystem.readFile({ path: DISPLAY_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
    const o = JSON.parse(r.data as string) as DisplaySnapshot;
    if (o && o.fmt === SNAPSHOT_FORMAT && o.buildId === __BUILD_ID__ && o.cv === COMPUTE_VERSION && o.profileKey === profileKey()
        && o.days && o.index && o.scores) return o;
  } catch {  }
  await clearDisplaySnapshot();
  return null;
}

export async function clearDisplaySnapshot(): Promise<void> {
  try { await Filesystem.deleteFile({ path: DISPLAY_FILE, directory: Directory.Data }); } catch {  }
  try { await Filesystem.deleteFile({ path: `${DISPLAY_FILE}.tmp`, directory: Directory.Data }); } catch {  }
}

const TAGESDOK_FILE = 'oura_tagesdoks.json';
const TAGESDOK_FORMAT = 2;
export const DOK_LOGIK_VERSION = 6;
interface TagesdokHuelle { profileKey?: string; fmt: number; dokLogik: number; cv: number; memo: unknown }
let tagesdokCache: unknown | null = null;

export async function ladeTagesdokMemo(): Promise<void> {
  try {
    const r = await Filesystem.readFile({ path: TAGESDOK_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
    const o = JSON.parse(r.data as string) as TagesdokHuelle;
    if (o && o.fmt === TAGESDOK_FORMAT && o.dokLogik === DOK_LOGIK_VERSION && o.cv === COMPUTE_VERSION && o.profileKey === profileKey() && o.memo) {
      tagesdokCache = o.memo;
      return;
    }
  } catch {  }
  tagesdokCache = null;
  await clearTagesdokMemo();
}

export function getTagesdokMemo(): unknown | null { return tagesdokCache; }

let tagesdokKette: Promise<void> = Promise.resolve();
export function speichereTagesdokMemo(memo: unknown): void {
  tagesdokCache = memo;
  const key = profileKey();
  tagesdokKette = tagesdokKette
    .then(() => schreibeAtomar(TAGESDOK_FILE, JSON.stringify(
      { profileKey: key, fmt: TAGESDOK_FORMAT, dokLogik: DOK_LOGIK_VERSION, cv: COMPUTE_VERSION, memo } satisfies TagesdokHuelle)))
    .catch(() => {  });
}

export async function clearTagesdokMemo(): Promise<void> {
  tagesdokCache = null;
  try { await Filesystem.deleteFile({ path: TAGESDOK_FILE, directory: Directory.Data }); } catch {  }
  try { await Filesystem.deleteFile({ path: `${TAGESDOK_FILE}.tmp`, directory: Directory.Data }); } catch {  }
}

async function leseHistorieText(): Promise<string | null> {
  try {
    const r = await Filesystem.readFile({
      path: HISTORY_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
    });
    return r.data as string;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!/not exist|not found|ENOENT/i.test(msg)) {
      throw new Error(`Historie nicht lesbar: ${msg}`);
    }

    try {
      const t = await Filesystem.readFile({ path: `${HISTORY_FILE}.tmp`, directory: Directory.Data, encoding: Encoding.UTF8 });
      if (typeof t.data === 'string' && t.data.length) {
        await schreibeAtomar(HISTORY_FILE, t.data);
        return t.data;
      }
    } catch {  }

    try {
      const old = await Filesystem.readFile({
        path: LEGACY_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
      });
      const arr = JSON.parse(old.data as string) as StoredRec[];
      if (Array.isArray(arr) && arr.length) {
        const data = arr.map((r) => JSON.stringify(r)).join('\n') + '\n';
        await Filesystem.writeFile({
          path: HISTORY_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
          data, recursive: true,
        });
        return data;
      }
    } catch {  }
    return null;
  }
}

let cacheRecs: RingRecord[] | null = null;
let cachePending: Promise<RingRecord[]> | null = null;

const DECODE_UEBERSPRINGEN = new Set([0x73, 0x74, 0x7e, 0x7f, 0x81,
  0x82, 0x83, 0x5b, 0x79, 0x56, 0x5c, 0x69]);

const LAZY_DECODE = new Set([0x60, 0x80, 0x8b,

  0x47, 0x46, 0x72]);

const recName = (tag: number) => EVENT_NAMES[tag] ?? EVENT_NAMES_EXT[tag] ?? `unknown_0x${tag.toString(16)}`;

class LazyRec {
  tag: number; name: string; ringTime: number; body: Uint8Array; tEventMs: number | null;
  constructor(tag: number, ringTime: number, body: Uint8Array) {
    this.tag = tag; this.name = recName(tag); this.ringTime = ringTime;
    this.body = body; this.tEventMs = null;
  }
  get decoded(): ReturnType<typeof decodeAny> { return decodeAny(this.tag, this.body); }
}

export const toRecord = (tag: number, ringTime: number, body: Uint8Array): RingRecord => {
  if (LAZY_DECODE.has(tag)) return new LazyRec(tag, ringTime, body) as unknown as RingRecord;
  return {
    tag, name: recName(tag),
    ringTime, body, decoded: DECODE_UEBERSPRINGEN.has(tag) ? null : decodeAny(tag, body), tEventMs: null,
  };
};

function isUsefulRecord(tag: number, decoded: RingRecord['decoded']): boolean {
  if (tag === 0x43) return false;
  if (tag === 0x61) return decoded != null && (decoded as Record<string, unknown>).battery_pct != null;
  return true;
}

function fromHexInto(s: string, out: Uint8Array): void {
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
}

export function dekodiereText(text: string): { recs: RingRecord[]; dropped: number } {
  const CHUNK = 4 * 1024 * 1024;
  let arena = new Uint8Array(CHUNK);
  let off = 0;
  const recs: RingRecord[] = [];
  let dropped = 0;
  let pos = 0;
  while (pos < text.length) {
    let ende = text.indexOf('\n', pos);
    if (ende === -1) ende = text.length;
    if (ende > pos) {
      const line = text.slice(pos, ende);
      try {
        const o = JSON.parse(line) as StoredRec;
        if (typeof o.t === 'number' && typeof o.rt === 'number' && typeof o.b === 'string') {
          const len = o.b.length >> 1;
          if (off + len > arena.length) { arena = new Uint8Array(Math.max(CHUNK, len)); off = 0; }
          const body = arena.subarray(off, off + len);
          fromHexInto(o.b, body);
          off += len;
          if (LAZY_DECODE.has(o.t)) {
            recs.push(new LazyRec(o.t, o.rt, body) as unknown as RingRecord);
          } else {
            const decoded = DECODE_UEBERSPRINGEN.has(o.t) ? null : decodeAny(o.t, body);
            if (!isUsefulRecord(o.t, decoded)) { dropped++; off -= len; }
            else recs.push({ tag: o.t, name: recName(o.t), ringTime: o.rt, body, decoded, tEventMs: null });
          }
        }
      } catch {  }
    }
    pos = ende + 1;
  }
  return { recs, dropped };
}

export const GLOBAL_TAGS = new Set([0x81, 0x5d]);
const ANKER_TAGS = new Set([0x42, 0x85, 0x45]);
export const RESIDENT_TAGE_KEY = 'oura_resident_tage_v1';
export type ResidentTage = 21 | 35 | 60 | 'alle';
export async function getResidentTage(): Promise<ResidentTage> {
  try {
    const v = (await Preferences.get({ key: RESIDENT_TAGE_KEY })).value;
    if (v === '21' || v === '35' || v === '60') return Number(v) as ResidentTage;
    if (v === 'alle') return 'alle';
  } catch {  }

  return 21;
}
export async function setResidentTage(v: ResidentTage): Promise<void> {
  await Preferences.set({ key: RESIDENT_TAGE_KEY, value: String(v) });
}

export type CoremlEinheiten = 'alle' | 'cpu_gpu' | 'cpu';
const COREML_EINHEITEN_KEY = 'oura_coreml_einheiten';
export async function getCoremlEinheiten(): Promise<CoremlEinheiten> {
  try {
    const v = (await Preferences.get({ key: COREML_EINHEITEN_KEY })).value;
    if (v === 'cpu_gpu' || v === 'cpu') return v;
  } catch {  }
  return 'alle';
}
export async function setCoremlEinheiten(v: CoremlEinheiten): Promise<void> {
  await Preferences.set({ key: COREML_EINHEITEN_KEY, value: v });
}

export function dekodiereTextFenster(text: string, nTage: number, bereich?: { loMs: number; hiMs: number }): { recs: RingRecord[]; dropped: number; index: KeyIndex; meta: HistoryMeta } {

  const anker: RingRecord[] = [];
  let pos = 0, zeilen = 0;
  while (pos < text.length) {
    let ende = text.indexOf('\n', pos); if (ende === -1) ende = text.length;
    if (ende > pos) {
      zeilen++;
      const kandidat = text.startsWith('{"t":66,', pos) || text.startsWith('{"t":133,', pos) || text.startsWith('{"t":69,', pos)
        || !text.startsWith('{"t":', pos);
      if (kandidat) {
        try {
          const o = JSON.parse(text.slice(pos, ende)) as StoredRec;
          if (typeof o.t === 'number' && typeof o.rt === 'number' && typeof o.b === 'string' && ANKER_TAGS.has(o.t)) {
            const r = toRecord(o.t, o.rt, fromHex(o.b));
            if (o.t !== 0x45 || (r.decoded && (r.decoded as Record<string, unknown>)['text'] === 'hibernate')) anker.push(r);
          }
        } catch {  }
      }
    }
    pos = ende + 1;
  }
  const anchor = buildAnchor(anker);
  let newestAnchorMs = -Infinity;
  for (const a of anker) { const t = anchor.toUtcMs(a.ringTime); if (t != null && t > newestAnchorMs) newestAnchorMs = t; }

  const RAND36 = 36 * 3_600_000;
  const residentLoMs = bereich ? bereich.loMs - RAND36
    : Number.isFinite(newestAnchorMs) ? newestAnchorMs - (nTage + 3) * 86_400_000 : -Infinity;
  const residentHiMs = bereich ? bereich.hiMs + RAND36 : Infinity;

  const index = new KeyIndex(zeilen);
  const CHUNK = 4 * 1024 * 1024;
  let arena = new Uint8Array(CHUNK), off = 0;
  const recs: RingRecord[] = [];
  let dropped = 0, total = 0, oldestMs: number | null = null, newestMs: number | null = null;
  pos = 0;
  while (pos < text.length) {
    let ende = text.indexOf('\n', pos); if (ende === -1) ende = text.length;
    if (ende > pos) {
      try {
        const o = JSON.parse(text.slice(pos, ende)) as StoredRec;
        if (typeof o.t === 'number' && typeof o.rt === 'number' && typeof o.b === 'string') {
          const len = o.b.length >> 1;
          const t = anchor.toUtcMs(o.rt);
          const istAnker = ANKER_TAGS.has(o.t);
          const behalten = istAnker || GLOBAL_TAGS.has(o.t) || (t != null && t >= residentLoMs && t < residentHiMs);
          if (behalten) {
            if (off + len > arena.length) { arena = new Uint8Array(Math.max(CHUNK, len)); off = 0; }
            const body = arena.subarray(off, off + len);
            fromHexInto(o.b, body);
            off += len;
            if (LAZY_DECODE.has(o.t)) {
              recs.push(new LazyRec(o.t, o.rt, body) as unknown as RingRecord);
              index.add(o.t, o.rt, len, bodyHash(body)); total++;
            } else {
              const decoded = DECODE_UEBERSPRINGEN.has(o.t) ? null : decodeAny(o.t, body);
              if (!isUsefulRecord(o.t, decoded)) { dropped++; off -= len; }
              else {

                const hib = o.t !== 0x45 || (decoded && (decoded as Record<string, unknown>)['text'] === 'hibernate');
                const imFenster = GLOBAL_TAGS.has(o.t) || o.t === 0x42 || o.t === 0x85 || (t != null && t >= residentLoMs && t < residentHiMs);
                if (imFenster || hib) recs.push({ tag: o.t, name: recName(o.t), ringTime: o.rt, body, decoded, tEventMs: null });
                else off -= len;
                index.add(o.t, o.rt, len, bodyHash(body)); total++;
              }
            }
          } else {

            if (o.t === 0x43) dropped++;
            else if (o.t === 0x61) {
              const tmp = fromHex(o.b);
              const d = decodeAny(0x61, tmp);
              if (isUsefulRecord(0x61, d)) { index.add(o.t, o.rt, len, bodyHash(tmp)); total++; } else dropped++;
            } else { index.add(o.t, o.rt, len, hexHash(o.b)); total++; }
          }
          if (t != null) { if (oldestMs == null || t < oldestMs) oldestMs = t; if (newestMs == null || t > newestMs) newestMs = t; }
        }
      } catch {  }
    }
    pos = ende + 1;
  }

  let residentStartDay = '';
  if (Number.isFinite(residentLoMs)) {
    const d = new Date(residentLoMs + 30 * 3_600_000);
    d.setHours(0, 0, 0, 0);
    if (d.getTime() - 30 * 3_600_000 < residentLoMs) d.setDate(d.getDate() + 1);
    const p2 = (n: number) => String(n).padStart(2, '0');
    residentStartDay = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  }
  const meta: HistoryMeta = { total, oldestMs, newestMs, residentLoMs, residentStartDay, nTage, modus: 'fenster' };
  return { recs, dropped, index, meta };
}

export function dekodiereGespeicherte(stored: StoredRec[]): { recs: RingRecord[]; dropped: number } {
  let gesamt = 0;
  for (const s of stored) gesamt += s.b.length >> 1;
  const arena = new Uint8Array(gesamt);
  let off = 0;
  const recs: RingRecord[] = [];
  let dropped = 0;
  for (const s of stored) {
    const len = s.b.length >> 1;
    const body = arena.subarray(off, off + len);
    fromHexInto(s.b, body);
    off += len;
    if (LAZY_DECODE.has(s.t)) {

      recs.push(new LazyRec(s.t, s.rt, body) as unknown as RingRecord);
      continue;
    }
    const decoded = DECODE_UEBERSPRINGEN.has(s.t) ? null : decodeAny(s.t, body);
    if (!isUsefulRecord(s.t, decoded)) { dropped++; continue; }
    recs.push({ tag: s.t, name: recName(s.t), ringTime: s.rt, body, decoded, tEventMs: null });
  }
  return { recs, dropped };
}

function bodyHash(b: Uint8Array): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const recKey = (tag: number, ringTime: number, body: Uint8Array) =>
  `${tag}|${ringTime}|${body.length}|${bodyHash(body)}`;

export class KeyIndex {
  private slots: Uint32Array;
  private cap: number;
  private n = 0;
  private exotisch = new Set<string>();
  constructor(erwartet = 1024) {
    this.cap = Math.max(64, Math.ceil(erwartet * 1.5));
    this.slots = new Uint32Array(this.cap * 3);
  }
  get size(): number { return this.n + this.exotisch.size; }
  private static mix(tag: number, rt: number, len: number, h: number): number {
    let x = (rt ^ Math.imul(h, 0x9e3779b1) ^ (tag << 24) ^ (len << 16)) >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d) >>> 0; x ^= x >>> 15; x = Math.imul(x, 0x846ca68b) >>> 0; x ^= x >>> 16;
    return x >>> 0;
  }
  private static normal(tag: number, rt: number, len: number): boolean {
    return Number.isInteger(rt) && rt >= 0 && rt <= 0xffffffff && len >= 0 && len <= 255 && tag >= 0 && tag <= 255;
  }

  add(tag: number, rt: number, len: number, h: number): boolean {
    if (!KeyIndex.normal(tag, rt, len)) {
      const k = `${tag}|${rt}|${len}|${h}`;
      if (this.exotisch.has(k)) return true;
      this.exotisch.add(k); return false;
    }
    if (this.n + 1 > this.cap * 0.85) this.wachse();
    const meta = (0x80000000 | (tag << 8) | len) >>> 0;
    let i = KeyIndex.mix(tag, rt, len, h) % this.cap;
    for (;;) {
      const b = i * 3;
      const m = this.slots[b + 2];
      if (m === 0) { this.slots[b] = rt >>> 0; this.slots[b + 1] = h >>> 0; this.slots[b + 2] = meta; this.n++; return false; }
      if (m === meta && this.slots[b] === (rt >>> 0) && this.slots[b + 1] === (h >>> 0)) return true;
      i = i + 1 === this.cap ? 0 : i + 1;
    }
  }
  has(tag: number, rt: number, len: number, h: number): boolean {
    if (!KeyIndex.normal(tag, rt, len)) return this.exotisch.has(`${tag}|${rt}|${len}|${h}`);
    const meta = (0x80000000 | (tag << 8) | len) >>> 0;
    let i = KeyIndex.mix(tag, rt, len, h) % this.cap;
    for (;;) {
      const b = i * 3;
      const m = this.slots[b + 2];
      if (m === 0) return false;
      if (m === meta && this.slots[b] === (rt >>> 0) && this.slots[b + 1] === (h >>> 0)) return true;
      i = i + 1 === this.cap ? 0 : i + 1;
    }
  }
  private wachse(): void {
    const alt = this.slots, altCap = this.cap;
    this.cap = Math.ceil(this.cap * 1.5);
    this.slots = new Uint32Array(this.cap * 3);
    this.n = 0;
    for (let i = 0; i < altCap; i++) {
      const b = i * 3, m = alt[b + 2];
      if (m === 0) continue;
      const tag = (m >>> 8) & 0xff, len = m & 0xff;
      this.add(tag, alt[b], len, alt[b + 1]);
    }
  }
}

let keyIndex: KeyIndex | null = null;
export interface HistoryMeta {
  total: number; oldestMs: number | null; newestMs: number | null;
  residentLoMs: number; residentStartDay: string; nTage: number | 'alle'; modus: 'alle' | 'fenster';
}
let historyMeta: HistoryMeta = { total: 0, oldestMs: null, newestMs: null, residentLoMs: -Infinity, residentStartDay: '', nTage: 'alle', modus: 'alle' };
export function getHistoryMeta(): HistoryMeta { return historyMeta; }

function neuesterMs(recs: { tEventMs?: number | null }[], bisher: number | null): number | null {
  let m = bisher ?? -Infinity;
  for (const r of recs) { const t = r.tEventMs; if (t != null && Number.isFinite(t) && t > m) m = t; }
  return Number.isFinite(m) ? m : bisher;
}

export function dedupGegenIndex(index: KeyIndex, newRecs: readonly RingRecord[]): RingRecord[] {
  const out: RingRecord[] = [];
  for (const r of newRecs) {
    if (!isUsefulRecord(r.tag, r.tag === 0x61 ? r.decoded : null)) continue;
    if (index.add(r.tag, r.ringTime, r.body.length, bodyHash(r.body))) continue;
    out.push(r);
  }
  return out;
}

const HEXWERT = new Int8Array(128).fill(-1);
for (let i = 0; i < 16; i++) { HEXWERT['0123456789abcdef'.charCodeAt(i)] = i; HEXWERT['0123456789ABCDEF'.charCodeAt(i)] = i; }
function hexHash(b: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i + 1 < b.length; i += 2) {
    const x = (HEXWERT[b.charCodeAt(i) & 127] << 4) | HEXWERT[b.charCodeAt(i + 1) & 127];
    h ^= x & 0xff; h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function dedupNeueRecords(existing: readonly RingRecord[], newRecs: readonly RingRecord[]): RingRecord[] {
  const kandidaten = new Map<string, RingRecord>();
  for (const r of newRecs) {

    if (!isUsefulRecord(r.tag, r.tag === 0x61 ? r.decoded : null)) continue;
    const k = recKey(r.tag, r.ringTime, r.body);
    if (!kandidaten.has(k)) kandidaten.set(k, r);
  }
  for (const r of existing) {
    if (kandidaten.size === 0) break;
    kandidaten.delete(recKey(r.tag, r.ringTime, r.body));
  }
  return [...kandidaten.values()];
}

let mergeKette: Promise<unknown> = Promise.resolve();
export function mergeHistory(newRecs: RingRecord[], opts: { storeShaped?: boolean } = {}): Promise<number> {

  const p = mergeKette.then(() => mergeHistoryIntern(newRecs, opts));
  mergeKette = p.catch(() => undefined);
  return p;
}
async function mergeHistoryIntern(newRecs: RingRecord[], opts: { storeShaped?: boolean }): Promise<number> {
  const existing = await loadHistory();

  const index = await ensureKeyIndex();
  const neu = dedupGegenIndex(index, newRecs);

  const fresh: RingRecord[] = opts.storeShaped ? neu : neu.map((r) => toRecord(r.tag, r.ringTime, r.body));
  if (fresh.length) {

    const BLOCK = 25_000;
    for (let i = 0; i < fresh.length; i += BLOCK) {
      const lines: string[] = [];
      const ende = Math.min(i + BLOCK, fresh.length);
      for (let j = i; j < ende; j++) {
        const r = fresh[j];
        lines.push(JSON.stringify({ t: r.tag, rt: r.ringTime, b: toHex(r.body) } satisfies StoredRec));
      }
      try {
        await Filesystem.appendFile({
          path: HISTORY_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
          data: lines.join('\n') + '\n',
        });
      } catch (e) {
        keyIndex = null;
        throw e;
      }
    }

    cacheRecs = anchorRecords(existing.concat(fresh));
    historyMeta = { ...historyMeta, total: index.size, newestMs: neuesterMs(newRecs, historyMeta.newestMs) };
  }
  return index.size;
}

export async function importHistoryFromText(text: string): Promise<{ parsed: number; total: number }> {

  return importHistoryStream(text);
}

export async function importDekodiert(dek: { recs: RingRecord[]; dropped: number }): Promise<{ parsed: number; total: number }> {
  const { recs, dropped } = dek;
  if (!recs.length) {
    throw new Error('Keine gültigen Records gefunden — ist das eine oura_history.ndjson?');
  }
  const parsed = recs.length + dropped;
  const total = await mergeHistory(recs, { storeShaped: true });
  await importNachlauf();
  return { parsed, total };
}
async function importNachlauf(): Promise<void> {

  try { await Filesystem.deleteFile({ path: COMPUTED_FILE, directory: Directory.Data }); } catch {  }
  await clearDisplaySnapshot();
  await clearTagesdokMemo();
  computedCache = null;
}

export function importHistoryStream(text: string): Promise<{ parsed: number; total: number }> {
  const p = mergeKette.then(() => importHistoryStreamIntern(text));
  mergeKette = p.catch(() => undefined);
  return p;
}
async function importHistoryStreamIntern(text: string): Promise<{ parsed: number; total: number }> {
  const index = await ensureKeyIndex();
  const BLOCK = 25_000;
  let lines: string[] = [];
  let parsed = 0, angehaengt = 0, pos = 0;
  const flush = async () => {
    if (!lines.length) return;
    try {
      await Filesystem.appendFile({ path: HISTORY_FILE, directory: Directory.Data, encoding: Encoding.UTF8, data: lines.join('\n') + '\n' });
    } catch (e) { keyIndex = null; throw e; }
    angehaengt += lines.length; lines = [];
  };
  while (pos < text.length) {
    let ende = text.indexOf('\n', pos); if (ende === -1) ende = text.length;
    if (ende > pos) {
      try {
        const o = JSON.parse(text.slice(pos, ende)) as StoredRec;
        if (typeof o.t === 'number' && typeof o.rt === 'number' && typeof o.b === 'string') {
          parsed++;
          const bytes = fromHex(o.b);
          if (isUsefulRecord(o.t, o.t === 0x61 ? decodeAny(0x61, bytes) : null)) {
            if (!index.add(o.t, o.rt, bytes.length, bodyHash(bytes))) {
              lines.push(JSON.stringify({ t: o.t, rt: o.rt, b: toHex(bytes) } satisfies StoredRec));
              if (lines.length >= BLOCK) await flush();
            }
          }
        }
      } catch {  }
    }
    pos = ende + 1;
  }
  await flush();
  if (!parsed) throw new Error('Keine gültigen Records gefunden — ist das eine oura_history.ndjson?');
  if (angehaengt > 0) { cacheRecs = null; historyMeta = { ...historyMeta, total: index.size }; }
  await importNachlauf();
  return { parsed, total: index.size };
}

export async function importHistoryFromBlob(file: Blob): Promise<{ parsed: number; total: number }> {
  const text = await file.text();
  return importHistoryStream(text);
}

export async function setSyncLog(lines: string[]): Promise<void> {
  await Preferences.set({ key: K_LOG, value: JSON.stringify(lines.slice(-60)) });
}
export async function getSyncLog(): Promise<string[]> {
  const v = (await Preferences.get({ key: K_LOG })).value;
  if (!v) return [];
  try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch { return []; }
}

const K_WK = 'oura_workout_status_v1';
export type WorkoutStatus = Record<string, 1 | -1>;
export async function getWorkoutStatus(): Promise<WorkoutStatus> {
  const v = (await Preferences.get({ key: K_WK })).value;
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export async function setWorkoutStatus(s: WorkoutStatus): Promise<void> {
  await Preferences.set({ key: K_WK, value: JSON.stringify(s) });
}
export const workoutKey = (w: { day: string; startMin: number; activityId: number }): string =>
  `${w.day}|${w.startMin}|${w.activityId}`;

const K_WKT = 'oura_workout_type_v1';
export async function getWorkoutTypes(): Promise<Record<string, string>> {
  const v = (await Preferences.get({ key: K_WKT })).value;
  if (!v) return {};
  try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export async function setWorkoutTypes(m: Record<string, string>): Promise<void> {
  await Preferences.set({ key: K_WKT, value: JSON.stringify(m) });
}

export interface ConfirmedActivity {
  day: string;
  startMin: number;
  durationMin: number;

  behaviorId: number;

  ringMet: number;

  at: number;
}
const K_CONF = 'oura_confirmed_acts_v1';
export async function getConfirmedActivities(): Promise<ConfirmedActivity[]> {
  const v = (await Preferences.get({ key: K_CONF })).value;
  if (!v) return [];
  try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch { return []; }
}
export async function setConfirmedActivities(list: ConfirmedActivity[]): Promise<void> {
  await Preferences.set({ key: K_CONF, value: JSON.stringify(list) });
}

const K_HRTRY = 'oura_hr_rebuild_try_v1';
export async function getHrRebuildAttempt(): Promise<string | null> {
  return (await Preferences.get({ key: K_HRTRY })).value ?? null;
}
export async function setHrRebuildAttempt(fp: string | null): Promise<void> {
  if (fp === null) await Preferences.remove({ key: K_HRTRY });
  else await Preferences.set({ key: K_HRTRY, value: fp });
}

const K_WHRSEED = 'oura_whr_seed_v2';
export async function getWhrSeedDone(): Promise<boolean> {
  return (await Preferences.get({ key: K_WHRSEED })).value === '1';
}
export async function setWhrSeedDone(): Promise<void> {
  await Preferences.set({ key: K_WHRSEED, value: '1' });
}

const K_WHRTAG = 'oura_whr_tag_versuche_v1';
export async function getWhrTagVersuche(): Promise<Record<string, number>> {
  try {
    const raw = (await Preferences.get({ key: K_WHRTAG })).value;
    const o = raw ? JSON.parse(raw) as Record<string, number> : {};
    return o && typeof o === 'object' ? o : {};
  } catch { return {}; }
}
export async function setWhrTagVersuche(map: Record<string, number>): Promise<void> {
  await Preferences.set({ key: K_WHRTAG, value: JSON.stringify(map) });
}

export function loadHistory(): Promise<RingRecord[]> {
  if (cacheRecs) return Promise.resolve(cacheRecs);
  if (cachePending) return cachePending;
  cachePending = (async () => {
    const text = await leseHistorieText();
    const tage = await getResidentTage();
    if (tage === 'alle') {

      const { recs } = text ? dekodiereText(text) : { recs: [] };
      cacheRecs = anchorRecords(recs);

      const idx = new KeyIndex(cacheRecs.length);
      for (const r of cacheRecs) idx.add(r.tag, r.ringTime, r.body.length, bodyHash(r.body));
      keyIndex = idx;
      let oldest: number | null = null, newest: number | null = null;
      for (const r of cacheRecs) { const t = r.tEventMs; if (t == null) continue; if (oldest == null || t < oldest) oldest = t; if (newest == null || t > newest) newest = t; }
      historyMeta = { total: cacheRecs.length, oldestMs: oldest, newestMs: newest, residentLoMs: -Infinity, residentStartDay: '', nTage: 'alle', modus: 'alle' };
    } else {

      const f = text ? dekodiereTextFenster(text, tage) : null;
      cacheRecs = anchorRecords(f ? f.recs : []);
      keyIndex = f ? f.index : new KeyIndex();
      historyMeta = f ? f.meta : { total: 0, oldestMs: null, newestMs: null, residentLoMs: -Infinity, residentStartDay: '', nTage: tage, modus: 'fenster' };
    }

    return cacheRecs;
  })().finally(() => { cachePending = null; });
  return cachePending;
}

export async function ladeFenster(loMs: number, hiMs: number): Promise<RingRecord[]> {
  const text = await leseHistorieText();
  if (!text) return [];
  const f = dekodiereTextFenster(text, 0, { loMs, hiMs });
  return anchorRecords(f.recs);
}

export interface KaltZustand {
  cv: number; dokLogik: number; modus: 'force' | 'version' | 'import' | 'migration';
  fenster: { von: string; bis: string }[]; naechstes: number; gestartet: string;

  phase?: 'A' | 'B';
}
const KALT_FILE = 'oura_kalt_lauf.json';
export async function leseKaltZustand(): Promise<KaltZustand | null> {
  try {
    const r = await Filesystem.readFile({ path: KALT_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
    const z = JSON.parse(r.data as string) as KaltZustand;
    return z && Array.isArray(z.fenster) && typeof z.naechstes === 'number' ? z : null;
  } catch { return null; }
}
export async function schreibeKaltZustand(z: KaltZustand): Promise<void> { await schreibeAtomar(KALT_FILE, JSON.stringify(z)); }
export async function loescheKaltZustand(): Promise<void> {
  try { await Filesystem.deleteFile({ path: KALT_FILE, directory: Directory.Data }); } catch {  }
}

const K_MIGRATION = 'oura_kalt_migration_v1';
export async function migrationErledigt(): Promise<boolean> {
  try { return (await Preferences.get({ key: K_MIGRATION })).value === `${COMPUTE_VERSION}:${DOK_LOGIK_VERSION}`; } catch { return false; }
}
export async function setzeMigrationErledigt(): Promise<void> {
  try { await Preferences.set({ key: K_MIGRATION, value: `${COMPUTE_VERSION}:${DOK_LOGIK_VERSION}` }); } catch {  }
}

export async function ensureKeyIndex(): Promise<KeyIndex> {
  if (keyIndex) return keyIndex;
  await loadHistory();
  return keyIndex ?? (keyIndex = new KeyIndex());
}

export async function historyCount(): Promise<number> {
  return (await ensureKeyIndex()).size;
}

const PAPIERKORB_HISTORY = 'oura_history.papierkorb.ndjson';
const PAPIERKORB_COMPUTED = 'oura_computed.papierkorb.json';
const K_PAPIERKORB_AT = 'oura_papierkorb_at';
export const PAPIERKORB_TAGE = 30;

const K_LAST_SYNC = 'oura_last_sync_ms';
export async function setLastSyncMs(ms: number): Promise<void> { await Preferences.set({ key: K_LAST_SYNC, value: String(ms) }); }
export async function getLastSyncMs(): Promise<number | null> { const v = (await Preferences.get({ key: K_LAST_SYNC })).value; return v ? Number(v) : null; }

async function existiert(path: string): Promise<boolean> {
  try { await Filesystem.stat({ path, directory: Directory.Data }); return true; } catch { return false; }
}
async function loeschenStill(path: string): Promise<void> {
  try { await Filesystem.deleteFile({ path, directory: Directory.Data }); } catch {  }
}

export async function clearHistory(): Promise<void> {
  await clearDisplaySnapshot();
  await clearTagesdokMemo();

  await loeschenStill(LEGACY_FILE);
  for (const [von, nach] of [[HISTORY_FILE, PAPIERKORB_HISTORY], [COMPUTED_FILE, PAPIERKORB_COMPUTED]] as const) {
    await loeschenStill(nach);
    if (await existiert(von)) {
      try { await Filesystem.rename({ from: von, to: nach, directory: Directory.Data }); }
      catch { await loeschenStill(von); }
    }
  }
  await Preferences.set({ key: K_PAPIERKORB_AT, value: String(Date.now()) });
  await Preferences.remove({ key: K_CURSOR });
  cacheRecs = null; keyIndex = null; computedCache = null;
}

export interface PapierkorbInfo { at: number; bytes: number }
export async function papierkorbInfo(): Promise<PapierkorbInfo | null> {
  try {
    const st = await Filesystem.stat({ path: PAPIERKORB_HISTORY, directory: Directory.Data });
    const at = Number((await Preferences.get({ key: K_PAPIERKORB_AT })).value ?? st.mtime ?? Date.now());
    return { at, bytes: Number(st.size ?? 0) };
  } catch { return null; }
}

export async function restoreFromPapierkorb(): Promise<boolean> {
  if (!(await existiert(PAPIERKORB_HISTORY))) return false;
  await clearDisplaySnapshot();
  await clearTagesdokMemo();
  for (const [von, nach] of [[PAPIERKORB_HISTORY, HISTORY_FILE], [PAPIERKORB_COMPUTED, COMPUTED_FILE]] as const) {
    if (!(await existiert(von))) continue;
    await loeschenStill(nach);
    await Filesystem.rename({ from: von, to: nach, directory: Directory.Data });
  }
  await Preferences.remove({ key: K_PAPIERKORB_AT });
  await Preferences.remove({ key: K_CURSOR });
  cacheRecs = null; keyIndex = null; computedCache = null;
  return true;
}

export async function purgePapierkorb(jetzt = Date.now()): Promise<boolean> {
  const info = await papierkorbInfo();
  if (!info || jetzt - info.at < PAPIERKORB_TAGE * 86400_000) return false;
  await loeschenStill(PAPIERKORB_HISTORY); await loeschenStill(PAPIERKORB_COMPUTED);
  await Preferences.remove({ key: K_PAPIERKORB_AT });
  return true;
}

export const NUTZERDATEN_FORMAT = 'oura_nutzerdaten_v1';
const NUTZERDATEN_KEYS = ['oura_tags_v1', 'oura_moments_v1', 'oura_walktests_v1', 'oura_manual_acts_v1', 'oura_workout_edits_v1', 'oura_activity_goal_v1', 'oura_bed_edits_v1', 'oura_cloud_stress_v1', 'oura_confirmed_acts_v1',
  'oura_workout_status_v1', 'oura_workout_type_v1', 'oura_whr_seed_v2', 'oura_loc_points', 'oura_loc_track'] as const;
const NUTZERDATEN_SCHLUESSEL = ['oura_auth_key', 'oura_device_id', 'oura_cloud_token'] as const;
export async function exportNutzerdatenJson(mitSchluessel: boolean): Promise<{ json: string; anzahl: number }> {
  const daten: Record<string, unknown> = {};
  let anzahl = 0;
  for (const k of [...NUTZERDATEN_KEYS, ...(mitSchluessel ? NUTZERDATEN_SCHLUESSEL : [])]) {
    const v = (await Preferences.get({ key: k })).value;
    if (v == null) continue;
    anzahl++;
    try { daten[k] = JSON.parse(v); } catch { daten[k] = v; }
  }
  const json = JSON.stringify({ format: NUTZERDATEN_FORMAT, exportiert: new Date().toISOString(), mitSchluessel, daten }, null, 1);
  return { json, anzahl };
}
export async function importNutzerdatenText(text: string): Promise<{ uebernommen: string[]; bettzeitEdits: boolean }> {
  const o = JSON.parse(text) as { format?: string; daten?: Record<string, unknown> };
  if (o?.format !== NUTZERDATEN_FORMAT || !o.daten || typeof o.daten !== 'object') throw new Error('Keine Ring-Reader-Nutzerdaten-Datei.');
  const erlaubt = new Set<string>([...NUTZERDATEN_KEYS, ...NUTZERDATEN_SCHLUESSEL]);
  const uebernommen: string[] = [];
  for (const [k, v] of Object.entries(o.daten)) {
    if (!erlaubt.has(k)) continue;
    let neu: unknown = v;
    const alt = (await Preferences.get({ key: k })).value;
    if (alt && v && typeof v === 'object' && !Array.isArray(v)) {
      try { const a = JSON.parse(alt); if (a && typeof a === 'object' && !Array.isArray(a)) neu = { ...a, ...(v as object) }; } catch {  }
    }
    await Preferences.set({ key: k, value: typeof neu === 'string' ? neu : JSON.stringify(neu) });
    uebernommen.push(k);
  }
  if (uebernommen.length) { await clearDisplaySnapshot(); await clearTagesdokMemo(); }
  return { uebernommen, bettzeitEdits: uebernommen.includes('oura_bed_edits_v1') };
}

export const COMPUTE_VERSION = 21;

export type StoredSleep = SleepSummary;
export type StoredBdi = Omit<ExactBdiResult,
  'status' | 'source' | 'stages' | 'apneaProb' | 'apneaEvents' | 'timestampsMs' | 'metrics'>;
export type StoredCva = Omit<ExactCvaResult, 'status' | 'source'>;
export type StoredHalite = Omit<ExactHaliteResult, 'status' | 'source'>;

export interface ComputedNight {
  date: string;

  fp: string;
  v: number;

  at: number;
  sleep: StoredSleep | null;

  sleepNote: string | null;

  sleepV2?: StoredSleep | null;
  sleepV2Note?: string | null;
  bdi: StoredBdi | null;
  bdiNote: string | null;

  bdiV?: number;

  nightlyC?: number;

  sleepSource?: 'cloud';

  cloud?: { hrSleep: number | null; hrvMs: number | null; tempDevC: number | null; breathMin: number | null; score: number | null };
}

export interface StoredBurstCva {
  session: number; tMs: number;
  cva: number | null; pwv: number | null; sbp: number | null; dbp: number | null; hr: number | null; quality: number | null;
  note?: string;
}
export interface ComputedPpg {
  fp: string;
  v: number;
  at: number;
  cva: StoredCva | null;
  cvaNote: string | null;
  halite: StoredHalite | null;
  haliteNote: string | null;

  bursts?: Record<string, StoredBurstCva>;
}

export interface ComputedSteps {
  fp: string;
  v: number;
  at: number;

  days: Record<string, number>;
  windows: number;
  note: string | null;

  dayFps?: Record<string, string>;

  winTage?: Record<string, number>;
}

export type StoredStressDay = Omit<StressDay, 'date'>;

export interface ComputedStress {
  fp: string;
  v: number;
  at: number;
  days: Record<string, StoredStressDay>;
  note: string | null;
}

export interface StoredWorkout {
  day: string;
  startMin: number; endMin: number; durationMin: number;
  probability: number;
  activityId: number; activityName: string; confidence: number;
  top: { id: number; name: string; confidence: number }[];
  startMs: number; endMs: number;

  kcal?: number | null;
  avgHr?: number | null;

  peakHr?: number | null;

  met?: number | null;
  kcalMode?: number;

  ringMet?: number;
}

export interface ComputedActivities {
  fp: string;
  v: number;
  at: number;
  workouts: StoredWorkout[];
  note: string | null;

  dayFps?: Record<string, string>;

  hrCache?: { watermarkMs: number; points: [number, number][] };

  hfFehltTage?: string[];
}

export interface ComputedTrainingStress {
  fp: string;
  v: number;
  at: number;
  days: Record<string, { peak: number; highMinutes: number; lastValue: number }>;
  note: string | null;

  dayFps?: Record<string, string>;
}

export interface ComputedStore {
  v: number;
  profileKey?: string;
  nights: Record<string, ComputedNight>;
  ppg: ComputedPpg | null;
  steps: ComputedSteps | null;
  stress: ComputedStress | null;
  activities: ComputedActivities | null;
  trainingStress: ComputedTrainingStress | null;
}

export const emptyComputed = (): ComputedStore =>
  ({ v: COMPUTE_VERSION, profileKey: profileKey(), nights: {}, ppg: null, steps: null, stress: null, activities: null, trainingStress: null });

let computedCache: ComputedStore | null = null;

export async function loadComputed(): Promise<ComputedStore> {
  if (computedCache?.profileKey === profileKey()) return computedCache;
  try {
    const r = await Filesystem.readFile({
      path: COMPUTED_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
    });
    const o = JSON.parse(r.data as string) as ComputedStore;
    if (o && o.v === COMPUTE_VERSION && o.profileKey === profileKey() && o.nights && typeof o.nights === 'object') {
      computedCache = { v: o.v, profileKey: o.profileKey, nights: o.nights, ppg: o.ppg ?? null, steps: o.steps ?? null, stress: o.stress ?? null, activities: o.activities ?? null, trainingStress: o.trainingStress ?? null };
      return computedCache;
    }
  } catch {  }

  try {
    const t = await Filesystem.readFile({ path: `${COMPUTED_FILE}.tmp`, directory: Directory.Data, encoding: Encoding.UTF8 });
    const o = JSON.parse(t.data as string) as ComputedStore;
    if (o && o.v === COMPUTE_VERSION && o.profileKey === profileKey() && o.nights && typeof o.nights === 'object') {
      await schreibeAtomar(COMPUTED_FILE, t.data as string);
      computedCache = { v: o.v, profileKey: o.profileKey, nights: o.nights, ppg: o.ppg ?? null, steps: o.steps ?? null, stress: o.stress ?? null, activities: o.activities ?? null, trainingStress: o.trainingStress ?? null };
      return computedCache;
    }
  } catch {  }
  computedCache = emptyComputed();
  return computedCache;
}

export async function saveComputed(s: ComputedStore): Promise<void> {
  if (s.profileKey && s.profileKey !== profileKey()) throw new Error('Profil während der Berechnung geändert.');
  s = { ...s, profileKey: profileKey() };
  computedCache = s;

  await schreibeAtomar(COMPUTED_FILE, JSON.stringify(s));
}

export async function clearComputed(): Promise<void> {
  computedCache = null;
  try { await Filesystem.deleteFile({ path: `${COMPUTED_FILE}.tmp`, directory: Directory.Data }); } catch {  }
  try { await Filesystem.deleteFile({ path: COMPUTED_FILE, directory: Directory.Data }); } catch {  }
}
