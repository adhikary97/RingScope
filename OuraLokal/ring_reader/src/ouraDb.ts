import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { RingRecord } from './ouraFraming';
import { buildAnchor } from './ouraFraming';
import { toRecord, fromHex, loadHistory } from './ouraStore';
import { fensterAusRows, letzterVorAusRows, GROB_RAND_MS, SLICE_MARGIN_MS, type RohRow } from './ouraDbCore';

const HISTORY_FILE = 'oura_history.ndjson';
const DB_NAME = 'oura';

const conn = new SQLiteConnection(CapacitorSQLite);
let db: SQLiteDBConnection | null = null;

export async function initDb(): Promise<SQLiteDBConnection> {
  if (db) return db;
  const ist = (await conn.isConnection(DB_NAME, false)).result;
  db = ist ? await conn.retrieveConnection(DB_NAME, false)
           : await conn.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await db.open();
  await db.execute(`
    CREATE TABLE IF NOT EXISTS records (
      tag        INTEGER NOT NULL,
      ring_time  INTEGER NOT NULL,
      t_event_ms INTEGER,
      body       TEXT NOT NULL,
      PRIMARY KEY (tag, ring_time, body)
    );
    CREATE INDEX IF NOT EXISTS idx_records_tems ON records(t_event_ms);
    CREATE INDEX IF NOT EXISTS idx_records_tag_tems ON records(tag, t_event_ms);
  `);
  return db;
}

export async function recordCount(): Promise<number> {
  const d = await initDb();
  const r = await d.query('SELECT COUNT(*) AS n FROM records');
  return (r.values?.[0]?.n as number) ?? 0;
}

async function ankerRows(): Promise<RohRow[]> {
  const d = await initDb();
  const r = await d.query('SELECT tag AS t, ring_time AS rt, body AS b FROM records WHERE tag IN (66, 133)');
  return (r.values ?? []) as RohRow[];
}

async function grobeRows(vonMs: number, bisMs: number): Promise<RohRow[]> {
  const d = await initDb();
  const r = await d.query(
    'SELECT tag AS t, ring_time AS rt, body AS b FROM records WHERE t_event_ms >= ? AND t_event_ms <= ? ORDER BY t_event_ms ASC',
    [vonMs, bisMs],
  );
  return (r.values ?? []) as RohRow[];
}

export async function loadRange(bedStartMs: number, bedEndMs: number): Promise<RingRecord[]> {
  const von = bedStartMs - SLICE_MARGIN_MS - GROB_RAND_MS;
  const bis = bedEndMs + SLICE_MARGIN_MS + GROB_RAND_MS;
  const [grob, anker] = await Promise.all([grobeRows(von, bis), ankerRows()]);
  return fensterAusRows(grob, anker, bedStartMs, bedEndMs);
}

export async function loadLatestBefore(tag: number, beforeMs: number): Promise<RingRecord | null> {
  const d = await initDb();
  const r = await d.query(
    'SELECT tag AS t, ring_time AS rt, body AS b FROM records WHERE tag = ? AND t_event_ms < ? ORDER BY t_event_ms DESC LIMIT 400',
    [tag, beforeMs],
  );
  return letzterVorAusRows((r.values ?? []) as RohRow[], await ankerRows(), beforeMs);
}

export async function countInRange(tag: number, vonMs: number, bisMs: number): Promise<number> {
  const d = await initDb();
  const r = await d.query(
    'SELECT COUNT(*) AS n FROM records WHERE tag = ? AND t_event_ms >= ? AND t_event_ms <= ?',
    [tag, vonMs, bisMs],
  );
  return (r.values?.[0]?.n as number) ?? 0;
}

function tupel(tag: number, rt: number, tems: number | null, bodyHex: string): string {
  const b = /^[0-9a-fA-F]*$/.test(bodyHex) ? bodyHex : '';
  return `(${tag | 0},${rt | 0},${tems == null ? 'NULL' : Math.round(tems)},'${b}')`;
}

async function insertInChunks(d: SQLiteDBConnection, tupels: string[]): Promise<void> {
  const CHUNK = 6000;
  for (let i = 0; i < tupels.length; i += CHUNK) {
    const sql = 'INSERT OR IGNORE INTO records (tag, ring_time, t_event_ms, body) VALUES '
      + tupels.slice(i, i + CHUNK).join(',') + ';';
    await d.execute(sql, false);
  }
}

export async function saveRows(rows: RohRow[]): Promise<void> {
  if (!rows.length) return;
  const d = await initDb();
  const vorhanden = await ankerRows();
  const anchor = buildAnchor([
    ...vorhanden.map((r) => toRecord(r.t, r.rt, fromHex(r.b))),
    ...rows.map((r) => toRecord(r.t, r.rt, fromHex(r.b))),
  ]);
  await insertInChunks(d, rows.map((r) => tupel(r.t, r.rt, anchor.toUtcMs(r.rt), r.b)));
}

export async function migrateFromNdjson(): Promise<{ migriert: number; schonDa: number }> {
  const schonDa = await recordCount();
  if (schonDa > 0) return { migriert: 0, schonDa };

  let text: string;
  try {
    const r = await Filesystem.readFile({ path: HISTORY_FILE, directory: Directory.Data, encoding: Encoding.UTF8 });
    text = r.data as string;
  } catch { return { migriert: 0, schonDa: 0 }; }

  const zeilen = text.split('\n');

  const ankerRecs: RingRecord[] = [];
  for (const z of zeilen) {
    if (!z) continue;
    const o = JSON.parse(z) as RohRow;
    if (o.t === 0x42 || o.t === 0x85) ankerRecs.push(toRecord(o.t, o.rt, fromHex(o.b)));
  }
  const anchor = buildAnchor(ankerRecs);

  const d = await initDb();
  const tupels: string[] = [];
  for (const z of zeilen) {
    if (!z) continue;
    const o = JSON.parse(z) as RohRow;
    tupels.push(tupel(o.t, o.rt, anchor.toUtcMs(o.rt), o.b));
  }
  await insertInChunks(d, tupels);
  return { migriert: tupels.length, schonDa: 0 };
}

export async function selbsttestDb(): Promise<{ ok: boolean; geprueft: number; fehler: number; details: string[] }> {
  const t0 = performance.now();
  const mig = await migrateFromNdjson();
  const anzahl = await recordCount();

  const alle = await loadHistory();
  const naechte: { s: number; e: number }[] = [];
  for (const r of alle) if (r.tag === 0x76 && r.decoded && r.decoded['bedtime_start_ms'] != null) {
    naechte.push({ s: r.decoded['bedtime_start_ms'] as number, e: r.decoded['bedtime_end_ms'] as number });
  }
  const lowerBound = (recs: RingRecord[], t: number) => {
    let lo = 0, hi = recs.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if ((recs[m].tEventMs ?? Infinity) < t) lo = m + 1; else hi = m; }
    return lo;
  };
  const windowSlice = (recs: RingRecord[], a: number, b: number) =>
    recs.slice(lowerBound(recs, a - SLICE_MARGIN_MS), lowerBound(recs, b + SLICE_MARGIN_MS));
  const sig = (r: RingRecord) => `${r.tag}|${r.ringTime}|${r.tEventMs}|${Array.from(r.body).join(',')}|${JSON.stringify(r.decoded)}`;

  const details: string[] = [`migriert=${mig.migriert} schonDa=${mig.schonDa} records=${anzahl} anker=${(await ankerRows()).length}`];
  let geprueft = 0, fehler = 0;
  for (const n of naechte) {
    const ref = windowSlice(alle, n.s, n.e);
    const cand = await loadRange(n.s, n.e);
    geprueft++;
    if (ref.length !== cand.length) { fehler++; details.push(`LEN ${new Date(n.s).toISOString().slice(0,10)}: ${ref.length}!=${cand.length}`); continue; }
    for (let i = 0; i < ref.length; i++) if (sig(ref[i]) !== sig(cand[i])) { fehler++; details.push(`DIFF ${new Date(n.s).toISOString().slice(0,10)}#${i}`); break; }
  }
  details.push(`dauer=${Math.round(performance.now() - t0)}ms`);
  const bericht = { ok: fehler === 0, geprueft, fehler, details };
  try {
    await Filesystem.writeFile({ path: 'oura_db_selftest.json', directory: Directory.Data,
      encoding: Encoding.UTF8, data: JSON.stringify(bericht, null, 1), recursive: true });
  } catch {  }
  return bericht;
}
