import * as store from './ouraStore';
import { computeMissing, computeStressOnly } from './computeAll';
import { buildDays, type TagesdokMemo } from './ouraBuild';
import { DEFAULT_PROFILE } from './ouraBuild';
import { setzePhase, markerWeg } from './crashWache';

export const KALT_FENSTER_TAGE = 10;
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

const p2 = (n: number) => String(n).padStart(2, '0');
const dayKeyLocal = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const tagPlus = (k: string, n: number) => { const [y, m, d] = k.split('-').map(Number); return dayKeyLocal(new Date(y, m - 1, d + n).getTime()); };
const tagStartMs = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

export function kaltFenster(oldestMs: number, residentStartDay: string): { von: string; bis: string }[] {
  const out: { von: string; bis: string }[] = [];
  let bis = tagPlus(residentStartDay, -1);
  const aeltester = dayKeyLocal(oldestMs);
  while (bis >= aeltester) {
    let von = tagPlus(bis, -(KALT_FENSTER_TAGE - 1));
    if (von < aeltester) von = aeltester;
    out.push({ von, bis });
    bis = tagPlus(von, -1);
  }
  return out;
}

export async function kaltGrund(comp: store.ComputedStore, force: boolean): Promise<store.KaltZustand['modus'] | 'resume' | null> {
  const hm = store.getHistoryMeta();
  if (hm.modus !== 'fenster' || hm.oldestMs == null || !hm.residentStartDay) return null;
  if (tagStartMs(hm.residentStartDay) <= hm.oldestMs) return null;
  const z = await store.leseKaltZustand();
  if (z && z.cv === store.COMPUTE_VERSION && z.dokLogik === store.DOK_LOGIK_VERSION && z.naechstes < z.fenster.length) return 'resume';
  if (force) return 'force';
  if (!Object.keys(comp.nights).length) return 'import';
  if (comp.v !== store.COMPUTE_VERSION) return 'version';
  if (!store.getTagesdokMemo()) return 'migration';

  if (await store.migrationErledigt()) return null;

  const memo = store.getTagesdokMemo() as { docs?: Record<string, unknown> } | null;
  for (const k of Object.keys(comp.nights)) if (k < hm.residentStartDay && !memo?.docs?.[k]) return 'migration';
  for (const [k, n] of Object.entries(comp.nights)) if (k < hm.residentStartDay && n.sleep && n.nightlyC === undefined && n.sleepSource !== 'cloud') return 'migration';
  return null;
}

export interface KaltCallbacks {
  onProgress?: (msg: string) => void;

  onFenster?: (st: store.ComputedStore) => void | Promise<void>;
  zielKcal?: number | null;
}

export async function kaltLauf(grund: Exclude<Awaited<ReturnType<typeof kaltGrund>>, null>, comp: store.ComputedStore, cb: KaltCallbacks = {}): Promise<store.ComputedStore> {
  const hm = store.getHistoryMeta();
  let z = grund === 'resume' ? await store.leseKaltZustand() : null;
  if (!z) {
    z = {
      cv: store.COMPUTE_VERSION, dokLogik: store.DOK_LOGIK_VERSION,
      modus: grund === 'resume' ? 'version' : grund,
      fenster: kaltFenster(hm.oldestMs!, hm.residentStartDay), naechstes: 0, gestartet: new Date().toISOString(), phase: 'A',
    };
  }
  let st = comp;
  const n = z.fenster.length;

  for (const phase of ['A', 'B'] as const) {
    if (z.phase === 'B' && phase === 'A') continue;
    if (z.phase !== phase) { z.phase = phase; z.naechstes = 0; }
    for (; z.naechstes < n; z.naechstes++) {
      const w = z.fenster[z.naechstes];
      await store.schreibeKaltZustand(z);
      const label = `Kalt ${phase}: Fenster ${z.naechstes + 1}/${n} · ${w.von.slice(5)}–${w.bis.slice(5)}`;
      setzePhase(label);
      cb.onProgress?.(`Kaltlauf ${phase === 'A' ? 'Nächte' : 'Stress'} Fenster ${z.naechstes + 1}/${n} (${w.von.slice(8)}.${w.von.slice(5, 7)}.–${w.bis.slice(8)}.${w.bis.slice(5, 7)}.) …`);
      await yieldToUi();
      const lo = tagStartMs(w.von), hi = tagStartMs(tagPlus(w.bis, 1));
      let recs = await store.ladeFenster(lo, hi);
      const fenster = { residentLoMs: lo - 36 * 3_600_000, von: w.von, bis: w.bis, kalt: true, total: hm.total };
      if (phase === 'A') {
        const rep = await computeMissing(recs, st, {
          fenster: { ...fenster, ohneStress: true },
          onProgress: (p) => cb.onProgress?.(`${label.replace('Kalt A: ', 'Kaltlauf ')} · ${p.message ?? ''}`),
        });
        st = rep.store;
      } else {
        st = await computeStressOnly(recs, st, fenster);

        const memo = store.getTagesdokMemo() as TagesdokMemo | null;
        const { memoNeu } = buildDays(recs, DEFAULT_PROFILE, {
          nights: st.nights, steps: st.steps?.days, activities: st.activities, ppgBursts: st.ppg?.bursts, zielKcal: cb.zielKcal ?? undefined,
        }, memo, { von: w.von, bis: w.bis });
        store.speichereTagesdokMemo(memoNeu);
      }
      recs = [];
      setzePhase(label);
      await cb.onFenster?.(st);
      await yieldToUi();
    }
  }
  await store.loescheKaltZustand();
  if (z.modus === 'migration') await store.setzeMigrationErledigt();
  markerWeg();
  return st;
}
