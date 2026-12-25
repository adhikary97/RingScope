import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { daytimeSensing, astdEventDetection } from '../src/stress.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

interface Golden {
  sds: { dhrv: number; base: number; nhb: number; out: number[] }[];
  astd: Record<string, {
    dsa: (number | null)[]; ts: number[];
    out: {
      n_stressed: number; n_restored: number;
      total_stressed_min: number; total_restored_min: number;
      event_type_ids: number[]; event_start_ms: number[]; event_end_ms: number[]; durations_min: number[];
    };
  }>;
  sds_out_names: string[];
}

function run(): boolean {
  const g: Golden = JSON.parse(readFileSync(`${SCR}/stress_golden.json`, 'utf8'));

  const names = ['intensity', 'stress_threshold', 'recovery_threshold', 'stress_saturation',
    'recovery_saturation', 'dsa', 'scaled_stress_threshold', 'scaled_recovery_threshold'];
  const maxByOut = new Array(8).fill(0);
  for (const c of g.sds) {
    const r = daytimeSensing(c.dhrv, c.base, c.nhb);
    const ts = [r.intensity, r.intensityStressThreshold, r.intensityRecoveryThreshold,
      r.intensityStressSaturation, r.intensityRecoverySaturation, r.dsa,
      r.scaledStressThreshold, r.scaledRecoveryThreshold];
    for (let i = 0; i < 8; i++) maxByOut[i] = Math.max(maxByOut[i], Math.abs(ts[i] - c.out[i]));
  }
  const dsaMax = maxByOut[5];

  let astdScalarMax = 0;
  let eventMismatch = 0;
  let eventCountMismatch = 0;
  const astdRows: string[] = [];
  for (const [name, c] of Object.entries(g.astd)) {
    const dsa = c.dsa.map((x) => (x === null ? Number.NaN : x));
    const res = astdEventDetection(dsa, c.ts);
    const o = c.out;
    const dScal = Math.max(
      Math.abs(res.nStressed - o.n_stressed),
      Math.abs(res.nRestored - o.n_restored),
      Math.abs(res.totalStressedMin - o.total_stressed_min),
      Math.abs(res.totalRestoredMin - o.total_restored_min),
    );
    astdScalarMax = Math.max(astdScalarMax, dScal);

    let evBad = 0;
    if (res.events.length !== o.event_type_ids.length) eventCountMismatch++;
    const nEv = Math.min(res.events.length, o.event_type_ids.length);
    for (let i = 0; i < nEv; i++) {
      const e = res.events[i];
      const ok = e.type === o.event_type_ids[i]
        && e.startMs === o.event_start_ms[i]
        && e.endMs === o.event_end_ms[i]
        && Math.abs(e.durationMin - o.durations_min[i]) < 1e-9;
      if (!ok) evBad++;
    }
    evBad += Math.abs(res.events.length - o.event_type_ids.length);
    eventMismatch += evBad;
    astdRows.push(`     ${name.padEnd(22)} TS: ${res.nStressed}st/${res.nRestored}re `
      + `${res.totalStressedMin.toFixed(0)}/${res.totalRestoredMin.toFixed(0)}min  `
      + `PY: ${o.n_stressed}st/${o.n_restored}re ${o.total_stressed_min.toFixed(0)}/${o.total_restored_min.toFixed(0)}min  `
      + `${evBad === 0 ? 'OK' : 'ABWEICHUNG'}`);
  }

  console.log('\n=== Tages-Stress (stress_daytime_sensing 1.1.0 + astd_event_detection 0.1.0) ===');
  console.log(`  daytime_sensing — ${g.sds.length} Bins, alle 8 Ausgaben:`);
  for (let i = 0; i < 8; i++) {
    console.log(`     ${names[i].padEnd(26)} max|Δ| = ${maxByOut[i].toExponential(3)}`);
  }
  console.log(`  → dsa (scaled_intensity)  max|Δ| = ${dsaMax.toExponential(3)}   (Ziel < 1e-6)`);
  console.log(`  astd — ${Object.keys(g.astd).length} Sequenzen:`);
  for (const r of astdRows) console.log(r);
  console.log(`  astd Skalare (n_/total_)  max|Δ| = ${astdScalarMax.toExponential(3)}   (Ziel < 1e-9)`);
  console.log(`  astd Event-Abweichungen   = ${eventMismatch}  (Ziel 0),  Anzahl-Fehler = ${eventCountMismatch}`);

  const pass = dsaMax < 1e-6 && maxByOut.every((m) => m < 1e-5)
    && astdScalarMax < 1e-9 && eventMismatch === 0 && eventCountMismatch === 0;
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if (run()) { console.log('\nSTRESS-TEST BESTANDEN'); process.exit(0); }
  console.log('\nSTRESS-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
