import type { DayHead } from './types';

export type Severity = 'info' | 'watch' | 'good';

export interface Insight {
  key: string;
  title: string;
  body: string;
  severity: Severity;
}

const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

const sd = (xs: number[]): number | null => {
  if (xs.length < 2) return null;
  const m = mean(xs)!;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};

export function zLatest(series: number[]): number | null {
  if (series.length < 4) return null;
  const s = sd(series);
  if (s === null || s <= 0) return null;
  return (series[series.length - 1] - mean(series)!) / s;
}

export function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 4) return null;
  const ma = mean(a.slice(0, n))!, mb = mean(b.slice(0, n))!;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    num += x * y; da += x * x; db += y * y;
  }
  if (da <= 0 || db <= 0) return null;
  return num / Math.sqrt(da * db);
}

export interface Recovery {
  score: number;
  label: 'Beansprucht' | 'Ausgeglichen' | 'Gut erholt';
  hrvZ: number | null;
  rhrZ: number | null;
  days: number;
}

export function recovery(hrvSeries: number[], rhrSeries: number[]): Recovery | null {
  const hrvZ = zLatest(hrvSeries);
  const rhrZ = zLatest(rhrSeries);
  const zs: number[] = [];
  if (hrvZ !== null) zs.push(hrvZ);
  if (rhrZ !== null) zs.push(-rhrZ);
  if (!zs.length) return null;

  const m = mean(zs)!;
  const score = Math.max(0, Math.min(100, m >= 2 ? 100 : Math.round(50 + 25 * Math.max(m, -2))));
  const label = score <= 39 ? 'Beansprucht' : score <= 65 ? 'Ausgeglichen' : 'Gut erholt';
  return { score, label, hrvZ, rhrZ, days: Math.max(hrvSeries.length, rhrSeries.length) };
}

const ALPHA = 0.35, BETA = 0.15, PHI = 0.85, Z80 = 1.2816;

export interface Forecast { point: number; lower: number; upper: number; basisDays: number }

export function forecast(series: number[], horizon = 1): Forecast | null {
  if (series.length < 7) return null;
  let level = series[0], trend = series[1] - series[0];
  const resid: number[] = [];
  for (let i = 1; i < series.length; i++) {
    const predicted = level + trend;
    resid.push(series[i] - predicted);
    const prev = level;
    level = ALPHA * series[i] + (1 - ALPHA) * predicted;
    trend = (1 - BETA) * trend + BETA * (level - prev);
  }
  let damp = 0, f = 1;
  for (let i = 0; i < horizon; i++) { f *= PHI; damp += f; }
  const point = level + trend * damp;
  const s = sd(resid) ?? 0;
  return {
    point: Math.round(point * 10) / 10,
    lower: Math.round((point - Z80 * s) * 10) / 10,
    upper: Math.round((point + Z80 * s) * 10) / 10,
    basisDays: series.length,
  };
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const col = (days: DayHead[], f: (d: DayHead) => number | null | undefined): number[] =>
  days.map(f).filter((x): x is number => typeof x === 'number' && !Number.isNaN(x));

export function buildInsights(index: DayHead[]): Insight[] {
  const out: Insight[] = [];
  if (index.length < 2) return out;

  const recent = index.slice(-30);
  const hrv = col(recent, (d) => d.hrv_ms);
  const rhr = col(recent, (d) => d.resting_hr);
  const sleep = col(recent, (d) => d.sleep);
  const temp = col(recent, (d) => d.temp_dev_c);
  const last = recent[recent.length - 1];

  const rec = recovery(hrv, rhr);
  if (rec) {
    const reason = rec.hrvZ !== null && Math.abs(rec.hrvZ) >= 0.5
      ? (rec.hrvZ < 0 ? ' Deine HRV liegt unter deinem üblichen Bereich.' : ' Deine HRV liegt über deinem üblichen Bereich.')
      : rec.rhrZ !== null && Math.abs(rec.rhrZ) >= 0.5
        ? (rec.rhrZ > 0 ? ' Dein Ruhepuls liegt höher als sonst.' : ' Dein Ruhepuls liegt niedriger als sonst.')
        : '';
    out.push({
      key: 'recovery',
      title: `Erholung: ${rec.label.toLowerCase()}`,
      body: `${rec.score} von 100, gemessen an deinen eigenen Werten der letzten ${rec.days} Tage.${reason}`,
      severity: rec.score <= 39 ? 'watch' : rec.score > 65 ? 'good' : 'info',
    });
  }

  if (last.temp_dev_c != null && last.temp_dev_c > 0.5) {
    out.push({
      key: 'temp',
      title: 'Körpertemperatur erhöht',
      body: `Du liegst ${r1(last.temp_dev_c)} °C über deiner Baseline. Solche Abweichungen zeigen sich oft, `
        + 'bevor man selbst etwas merkt — typische Auslöser sind Belastung, wenig Schlaf oder Alkohol.',
      severity: 'watch',
    });
  } else if (temp.length >= 4 && last.temp_dev_c != null && last.temp_dev_c < -0.4) {
    out.push({
      key: 'temp_low', title: 'Körpertemperatur niedrig',
      body: `${r1(last.temp_dev_c)} °C unter deiner Baseline — meist harmlos, oft nach kühlen Nächten.`,
      severity: 'info',
    });
  }

  if (rhr.length >= 5 && last.resting_hr != null) {
    const m = mean(rhr.slice(0, -1))!, s = sd(rhr.slice(0, -1));
    if (s && last.resting_hr > m + s) {
      out.push({
        key: 'rhr_up', title: 'Ruhepuls erhöht',
        body: `${r1(last.resting_hr)} bpm gegenüber deinen üblichen ${r1(m)} bpm. `
          + 'Wenn das mehrere Tage anhält, ist ein ruhigerer Tag meist die bessere Wahl.',
        severity: 'watch',
      });
    }
  }

  if (hrv.length >= 8 && rhr.length >= 8) {
    const dHrv = mean(hrv.slice(-4))! - mean(hrv.slice(-8, -4))!;
    const dRhr = mean(rhr.slice(-4))! - mean(rhr.slice(-8, -4))!;
    if (dHrv > 2 && dRhr < -1) {
      out.push({
        key: 'trend_good', title: 'Der Trend geht in die richtige Richtung',
        body: `HRV ${r1(dHrv)} ms höher und Ruhepuls ${r1(Math.abs(dRhr))} bpm niedriger als in der Vorwoche.`,
        severity: 'good',
      });
    } else if (dHrv < -3) {
      out.push({
        key: 'hrv_down', title: 'HRV sinkt seit mehreren Tagen',
        body: `${r1(Math.abs(dHrv))} ms unter der Vorwoche. Eine einzelne Nacht ist Rauschen — `
          + 'ein mehrtägiger Rückgang ist eher ein Hinweis, die Intensität zurückzunehmen.',
        severity: 'watch',
      });
    }
  }

  if (sleep.length >= 7) {
    const best = Math.max(...sleep), worst = Math.min(...sleep);
    if (best - worst >= 25) {
      out.push({
        key: 'sleep_spread', title: 'Deine Nächte schwanken stark',
        body: `Zwischen deiner besten (${best}) und schlechtesten Nacht (${worst}) liegen ${best - worst} Punkte. `
          + 'Regelmäßigkeit wirkt sich meist stärker aus als die reine Dauer.',
        severity: 'info',
      });
    }
  }

  if (sleep.length >= 6 && hrv.length >= 6) {
    const n = Math.min(sleep.length, hrv.length) - 1;
    const r = pearson(sleep.slice(0, n), hrv.slice(1, n + 1));
    if (r !== null && Math.abs(r) > 0.4) {
      out.push({
        key: 'corr_sleep_hrv',
        title: r > 0 ? 'Guter Schlaf zahlt sich bei dir aus' : 'Schlaf und HRV laufen auseinander',
        body: r > 0
          ? `Nach besseren Nächten liegt deine HRV am Folgetag höher (Zusammenhang ${r1(r)} über ${n} Tage). `
            + 'Ein Muster zum Beobachten, keine Regel.'
          : `Über ${n} Tage bewegen sich Schlafscore und HRV gegenläufig (${r1(r)}). Ungewöhnlich — genauer hinschauen.`,
        severity: 'info',
      });
    }
  }

  const f = forecast(sleep);
  if (f) {
    out.push({
      key: 'forecast_sleep', title: 'Ausblick auf die nächste Nacht',
      body: `Auf Basis der letzten ${f.basisDays} Nächte liegt dein Schlafscore voraussichtlich bei etwa `
        + `${Math.round(f.point)} (Bereich ${Math.round(f.lower)}–${Math.round(f.upper)}).`,
      severity: 'info',
    });
  }

  return out;
}

export const DISCLAIMER =
  'Das sind Muster in deinen eigenen Messwerten, keine medizinische Einschätzung. '
  + 'Nichts davon diagnostiziert oder behandelt etwas.';
