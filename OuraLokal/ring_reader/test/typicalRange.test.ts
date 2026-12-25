import { typicalRangeOf, typicalRangeForDay, windowValues, TR_MIN_N } from '../src/typicalRange.ts';
import type { DayHead } from '../src/types.ts';

let fails = 0;
function ok(cond: boolean, msg: string) {
  if (!cond) { fails++; console.log('✗ ' + msg); } else console.log('✓ ' + msg);
}

ok(typicalRangeOf(Array.from({ length: 29 }, (_, i) => i), 5) === null, 'n=29 → kein Bereich');

{
  const v = Array.from({ length: 30 }, (_, i) => 100 - i);
  const r = typicalRangeOf(v, 50)!;
  const s = v.slice().sort((a, b) => a - b);
  ok(r.lo === s[3] && r.hi === s[27], `n=30: lo=${r.lo} (s[3]=${s[3]}), hi=${r.hi} (s[27]=${s[27]})`);
  ok(r.min === 71 && r.max === 100, 'min/max = Randwerte');
}

{
  const v = Array.from({ length: 48 }, (_, i) => i * 2);
  const s = v.slice().sort((a, b) => a - b);
  const r = typicalRangeOf(v, s[4])!;
  ok(r.lo === s[4] && r.hi === s[43], 'n=48: Indizes 4/43');
  ok(r.position === 'inside', 'wert == lo → inside');
  ok(typicalRangeOf(v, s[4] - 1)!.position === 'below', 'wert < lo → below');
  ok(typicalRangeOf(v, s[43] + 1)!.position === 'above', 'wert > hi → above');
  ok(typicalRangeOf(v, null)!.position === null, 'wert null → position null');
}

const lcg = (() => { let s = 20200101; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
const dayKey = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const synth: [string, number | null][] = Array.from({ length: 48 }, (_, i) => [dayKey(i), i === 19 ? null : Math.round(55 + 40 * lcg())]);
{
  const index: DayHead[] = synth.map(([date, sleep]) => ({
    date, readiness: null, sleep, activity: null, total_sleep_h: null, hrv_ms: null, resting_hr: null,
    hr_max: null, skin_temp_c: null, temp_dev_c: null, spo2_pct: null, battery_pct: null, records: 0,
  } as unknown as DayHead));
  const today = dayKey(47);
  const values = windowValues(index, today, (h) => h.sleep ?? null);
  ok(values.length === 47, 'Fenster zählt nur bewertete Tage (48 Tage, 1 ohne Score → 47)');
  const r = typicalRangeForDay(index, today, 'sleep')!;
  const direct = typicalRangeOf(values, synth[47][1])!;
  ok(r !== null && r.n === 47 && r.lo === direct.lo && r.hi === direct.hi && r.position === direct.position,
    `Tagesindex ≡ direkte Berechnung: n=${r?.n} lo=${r?.lo} hi=${r?.hi} pos=${r?.position}`);

  const later = '2020-04-20';
  const ab0121 = synth.filter(([d, v]) => d >= '2020-01-21' && v !== null).length;
  ok(windowValues(index, later, (h) => h.sleep ?? null).length === ab0121, `Fenster rollt: am ${later} nur noch ${ab0121} Werte (ab 2020-01-21)`);
}

ok(TR_MIN_N === 30, 'Gate-Konstante 30');
if (fails) { console.log(`FEHLER: ${fails}`); process.exit(1); } else console.log('typicalRange: alle Tests grün');
