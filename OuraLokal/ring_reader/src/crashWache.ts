import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const MARKER = 'oura_lauf_phase.json';
const LOG = 'oura_crash_log.json';
const FOLGE = 'oura_crash_folge.json';
const VERSTECKT = 'oura_app_versteckt.json';
const MAX_EINTRAEGE = 20;
export const SAFE_MODE_AB = 2;

export interface CrashEintrag {

  phase: string;

  seit: string;

  entdeckt: string;

  fehler?: string;

  suspend?: boolean;
}

async function ladeLog(): Promise<CrashEintrag[]> {
  try {
    const r = await Filesystem.readFile({ path: LOG, directory: Directory.Data, encoding: Encoding.UTF8 });
    const o = JSON.parse(r.data as string);
    return Array.isArray(o) ? (o as CrashEintrag[]) : [];
  } catch { return []; }
}

async function haengeAn(e: CrashEintrag): Promise<void> {
  try {
    const alle = await ladeLog();
    alle.push(e);
    while (alle.length > MAX_EINTRAEGE) alle.shift();
    await Filesystem.writeFile({
      path: LOG, directory: Directory.Data, encoding: Encoding.UTF8,
      data: JSON.stringify(alle), recursive: true,
    });
  } catch {  }
}

export function setzePhase(phase: string): void {
  Filesystem.writeFile({
    path: MARKER, directory: Directory.Data, encoding: Encoding.UTF8,
    data: JSON.stringify({ phase, seit: new Date().toISOString() }), recursive: true,
  }).catch(() => {  });
}

export async function setzePhaseAwait(phase: string): Promise<void> {
  try {
    await Filesystem.writeFile({
      path: MARKER, directory: Directory.Data, encoding: Encoding.UTF8,
      data: JSON.stringify({ phase, seit: new Date().toISOString() }), recursive: true,
    });
  } catch {  }
}

export function phaseFertig(): void {
  markerWeg();
  Filesystem.writeFile({
    path: FOLGE, directory: Directory.Data, encoding: Encoding.UTF8,
    data: '{"n":0}', recursive: true,
  }).catch(() => {  });
}

export function markerWeg(): void {
  Filesystem.deleteFile({ path: MARKER, directory: Directory.Data })
    .catch(() => {  });
}

export async function pruefeLetztenLauf(): Promise<(CrashEintrag & { folge: number }) | null> {

  let warVersteckt = false;
  try {
    await Filesystem.stat({ path: VERSTECKT, directory: Directory.Data });
    warVersteckt = true;
    await Filesystem.deleteFile({ path: VERSTECKT, directory: Directory.Data }).catch(() => {});
  } catch {  }
  try {
    const r = await Filesystem.readFile({ path: MARKER, directory: Directory.Data, encoding: Encoding.UTF8 });
    const m = JSON.parse(r.data as string) as { phase?: string; seit?: string };
    await Filesystem.deleteFile({ path: MARKER, directory: Directory.Data }).catch(() => {});
    if (!m?.phase) return null;
    let folge = 1;
    if (!warVersteckt) {
      try {
        const f = await Filesystem.readFile({ path: FOLGE, directory: Directory.Data, encoding: Encoding.UTF8 });
        folge = ((JSON.parse(f.data as string) as { n?: number }).n ?? 0) + 1;
      } catch {  }
      await Filesystem.writeFile({
        path: FOLGE, directory: Directory.Data, encoding: Encoding.UTF8,
        data: JSON.stringify({ n: folge }), recursive: true,
      }).catch(() => {});
    } else {

      try {
        const f = await Filesystem.readFile({ path: FOLGE, directory: Directory.Data, encoding: Encoding.UTF8 });
        folge = (JSON.parse(f.data as string) as { n?: number }).n ?? 0;
      } catch { folge = 0; }
    }
    const e: CrashEintrag = {
      phase: m.phase, seit: m.seit ?? '?', entdeckt: new Date().toISOString(),
      ...(warVersteckt ? { suspend: true } : {}),
    };
    await haengeAn(e);
    return { ...e, folge };
  } catch { return null; }
}

export function registriereSuspendWache(): void {
  try {
    const setz = () => {
      Filesystem.writeFile({
        path: VERSTECKT, directory: Directory.Data, encoding: Encoding.UTF8,
        data: JSON.stringify({ seit: new Date().toISOString() }), recursive: true,
      }).catch(() => {  });
    };
    const weg = () => {
      Filesystem.deleteFile({ path: VERSTECKT, directory: Directory.Data }).catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') setz(); else weg();
    });

    window.addEventListener('pagehide', setz);
    if (document.visibilityState === 'hidden') setz(); else weg();
  } catch {  }
}

export function ladeCrashLog(): Promise<CrashEintrag[]> { return ladeLog(); }

export function registriereJsFallen(): void {
  try {
    window.addEventListener('error', (ev) => {
      const err = ev.error as Error | undefined;
      void haengeAn({
        phase: 'js-fehler', seit: new Date().toISOString(), entdeckt: new Date().toISOString(),
        fehler: `${ev.message} @${ev.filename}:${ev.lineno} ${err?.stack?.slice(0, 400) ?? ''}`,
      });
    });
    window.addEventListener('unhandledrejection', (ev) => {
      const r = ev.reason as { message?: string; stack?: string } | undefined;
      void haengeAn({
        phase: 'js-fehler', seit: new Date().toISOString(), entdeckt: new Date().toISOString(),
        fehler: `unhandledrejection: ${r?.message ?? String(ev.reason)} ${r?.stack?.slice(0, 400) ?? ''}`,
      });
    });
  } catch {  }
}
