
import { aktivitaetsZiel, computeAllScores } from '../src/ouraScores.ts';
import { buildDays } from '../src/ouraBuild.ts';
import { TimeAnchor, TICK_MS } from '../src/ouraFraming.ts';
import type { RingRecord } from '../src/ouraFraming.ts';

let fails = 0;
function ok(cond: boolean, msg: string) { if (!cond) { fails++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); }

const native = aktivitaetsZiel({ nativeKcal: 400, nativeMeter: 9000, operatorKcal: 800, bmrKcal: 2000 });
ok(native.kcal === 400 && native.meter === 9000, 'Native targets retain priority and their original units');
const manual = aktivitaetsZiel({ operatorKcal: 500, bmrKcal: 2000 });
ok(manual.kcal === 500 && manual.meter === null, 'An explicit calorie goal does not invent a distance goal');
const approximate = aktivitaetsZiel({ bmrKcal: 2000 });
ok(approximate.kcal === 700 && approximate.meter === null, 'Without native targets, the approximate goal uses the current profile BMR');
const missing = aktivitaetsZiel({ nativeKcal: NaN, nativeMeter: Infinity, operatorKcal: -10 });
ok(missing.kcal === null && missing.meter === null, 'Missing or invalid targets remain unavailable');

const legacyRecords: RingRecord[] = [];
for (let d = 0; d < 10; d++) {
  const t0 = new Date(2020, 0, 2 + d).getTime();
  const add = (tag: number, time: number, decoded: Record<string, unknown>) =>
    legacyRecords.push({ tag, name: `t${tag}`, ringTime: Math.floor(time / 1000), body: new Uint8Array(0), decoded, tEventMs: time });
  add(0x76, t0 + 8 * 3600_000, { bedtime_start_ms: t0, bedtime_end_ms: t0 + 8 * 3600_000, duration_hours: 8 });
  for (let m = 0; m < 1440; m += 13) {
    const met = Array.from({ length: Math.min(13, 1440 - m) }, (_, i) => m + i < 480 ? 0.9 : 2);
    add(0x50, t0 + (m + met.length) * 60_000, { met });
  }
  add(0x5d, t0 + 4 * 3600_000, { hr_bpm: [60], rmssd_ms: [50] });
}
const legacy = buildDays(legacyRecords, { age: 35, sex: 0, female: false, weightKg: 80 });
const lastKey = Object.keys(legacy.days).sort().at(-1)!;
const local = computeAllScores(legacy.days, legacy.index, { age: 35, weightKg: 80, bmrKcal: 2000, zielKcal: 500 });
ok(Object.keys(legacy.days).length === 10, 'Legacy regression supplies ten procedural days');
ok(local[lastKey].activity.exact === false && local[lastKey].activity.engine === undefined,
  'No native reference: activity remains approximate even with sufficient history');
ok(legacy.days[lastKey].activity.ecore_inputs?.target_reference === 0,
  'An unavailable native rest-day reference stays unavailable');
ok(local[lastKey].activity.contributors.find((c) => c.key === 'daily_target')?.value.endsWith('von 500 kcal') === true,
  'The approximate activity display honors the explicit operator calorie goal');

function rec(tag: number, ringTime: number, decoded: Record<string, unknown>): RingRecord {
  return { tag, ringTime, body: new Uint8Array(0), decoded, tEventMs: null } as unknown as RingRecord;
}

const SHIFT_S = 13.3 * 3600;
const a = new TimeAnchor();
for (let rt = 1000; rt <= 5000; rt += 500) a.feed(rec(0x85, rt, { unix_time: rt / 10 }));
a.feed(rec(0x45, 6000, { state: 6, text: 'hibernate' }));
for (let rt = 9000; rt <= 13000; rt += 500) a.feed(rec(0x85, rt, { unix_time: rt / 10 + SHIFT_S }));
const ms = (rt: number) => a.toUtcMs(rt)!;
ok(Math.abs(ms(5500) - 5500 * TICK_MS) < 1, 'rt 5500 (vor Hibernate) bleibt in Regime A');
ok(Math.abs(ms(5999) - 5999 * TICK_MS) < 1, 'rt 5999 (direkt vor Hibernate) bleibt in Regime A');
ok(Math.abs(ms(6000) - (6000 * TICK_MS + SHIFT_S * 1000)) < 1, 'rt 6000 (Hibernate) gehört zu Regime B');
ok(Math.abs(ms(8000) - (8000 * TICK_MS + SHIFT_S * 1000)) < 1, 'rt 8000 (nach Hibernate) in Regime B');
ok(Math.abs(ms(3000) - 3000 * TICK_MS) < 1, 'rt 3000 mitten in A unverändert');

const b = new TimeAnchor();
for (let rt = 1000; rt <= 13000; rt += 500) b.feed(rec(0x85, rt, { unix_time: rt / 10 }));
b.feed(rec(0x45, 6000, { state: 6, text: 'hibernate' }));
ok(Math.abs(b.toUtcMs(7000)! - 7000 * TICK_MS) < 1, 'Hibernate ohne Offset-Sprung erzeugt KEIN Regime');

const c = new TimeAnchor();
for (let rt = 1000; rt <= 13000; rt += 500) c.feed(rec(0x85, rt, { unix_time: rt / 10 }));
c.feed(rec(0x85, 6250, { unix_time: 6250 / 10 + 5 * 3600 }));
ok(Math.abs(c.toUtcMs(6200)! - 6200 * TICK_MS) < 1, 'Einzel-Ausreißer-Anker wird ignoriert');

if (fails) { console.log(`FEHLER: ${fails}`); process.exit(1); } else console.log('zielUndAnker: alle Tests grün');
