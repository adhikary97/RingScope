import { Preferences } from '@capacitor/preferences';

const K_TRACK = 'oura_loc_track';
const K_POINTS = 'oura_loc_points';

const MIN_GAP_MS = 10_000;
const KEEP_DAYS = 14;
const MAX_PER_DAY = 8_640;

export interface LocPoint {
  t: number;
  lat: number;
  lon: number;
  hAcc: number;
  alt: number;
  vAcc: number;
}

type Store = Record<string, LocPoint[]>;

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function load(): Promise<Store> {
  try {
    const v = (await Preferences.get({ key: K_POINTS })).value;
    return v ? (JSON.parse(v) as Store) : {};
  } catch { return {}; }
}

async function save(s: Store): Promise<void> {

  const keys = Object.keys(s).sort();
  while (keys.length > KEEP_DAYS) { const k = keys.shift()!; delete s[k]; }
  try { await Preferences.set({ key: K_POINTS, value: JSON.stringify(s) }); } catch {  }
}

export async function isTrackingEnabled(): Promise<boolean> {
  return (await Preferences.get({ key: K_TRACK })).value === '1';
}

export async function setTrackingEnabled(on: boolean): Promise<void> {
  await Preferences.set({ key: K_TRACK, value: on ? '1' : '0' });
  if (on) startWatch(); else stopWatch();
}

let watchId: number | null = null;
let lastStored = 0;

export const isWatching = () => watchId !== null;

export function startWatch(): void {
  if (watchId !== null) return;
  const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
  if (!geo) return;
  try {
    watchId = geo.watchPosition(
      (pos) => { void record(pos); },
      () => {  },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
    );
  } catch { watchId = null; }
}

export function stopWatch(): void {
  if (watchId === null) return;
  try { navigator.geolocation?.clearWatch(watchId); } catch {  }
  watchId = null;
}

async function record(pos: GeolocationPosition): Promise<void> {
  const t = pos.timestamp || Date.now();
  if (t - lastStored < MIN_GAP_MS) return;
  lastStored = t;
  const c = pos.coords;
  if (!Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return;
  const p: LocPoint = {
    t,
    lat: c.latitude,
    lon: c.longitude,

    hAcc: Number.isFinite(c.accuracy) ? c.accuracy : 30,
    alt: Number.isFinite(c.altitude as number) ? (c.altitude as number) : 0,
    vAcc: Number.isFinite(c.altitudeAccuracy as number) ? (c.altitudeAccuracy as number) : 30,
  };
  const s = await load();
  const k = dayKey(t);
  const arr = s[k] ?? (s[k] = []);
  if (arr.length >= MAX_PER_DAY) return;
  arr.push(p);
  await save(s);
}

export async function getLocationRows(day: string): Promise<number[][]> {
  const s = await load();
  const pts = s[day];
  if (!pts?.length) return [];
  const midnight = (() => { const d = new Date(pts[0].t); d.setHours(0, 0, 0, 0); return d.getTime(); })();
  return pts
    .map((p) => [(p.t - midnight) / 60000, p.lat, p.lon, p.hAcc, p.alt, p.vAcc])
    .sort((a, b) => a[0] - b[0]);
}

export async function lastLocation(): Promise<{ t: number; lat: number; lon: number; hAcc: number | null } | null> {
  const s = await load();
  let best: LocPoint | null = null;
  for (const pts of Object.values(s)) for (const p of pts) if (!best || p.t > best.t) best = p;
  return best ? { t: best.t, lat: best.lat, lon: best.lon, hAcc: best.hAcc ?? null } : null;
}

export async function trackedDays(): Promise<{ day: string; n: number }[]> {
  const s = await load();
  return Object.entries(s).map(([day, p]) => ({ day, n: p.length })).sort((a, b) => a.day.localeCompare(b.day));
}

export async function clearLocations(): Promise<void> {
  await Preferences.remove({ key: K_POINTS });
}
