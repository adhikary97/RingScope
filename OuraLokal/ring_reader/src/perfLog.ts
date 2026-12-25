import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const PERF_FILE = 'oura_perf_log.json';
const MAX_EINTRAEGE = 30;

export interface PerfEintrag {

  am: string;

  [k: string]: number | string;
}

export async function ladePerfLog(): Promise<PerfEintrag[]> {
  try {
    const r = await Filesystem.readFile({
      path: PERF_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
    });
    const o = JSON.parse(r.data as string);
    return Array.isArray(o) ? (o as PerfEintrag[]) : [];
  } catch { return []; }
}

export async function notierePerf(eintrag: PerfEintrag): Promise<void> {
  try {
    const alle = await ladePerfLog();
    alle.push(eintrag);
    while (alle.length > MAX_EINTRAEGE) alle.shift();
    await Filesystem.writeFile({
      path: PERF_FILE, directory: Directory.Data, encoding: Encoding.UTF8,
      data: JSON.stringify(alle), recursive: true,
    });
  } catch {  }
}
