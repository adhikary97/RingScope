import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { buildBdiInput, computeBdiMetrics, type BdiInput } from '../src/bdi.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

function readNpy(path: string): { shape: number[]; data: Float64Array } {
  const buf = readFileSync(path);
  if (buf[0] !== 0x93) throw new Error('kein npy');
  const major = buf[6];
  const hlen = major === 1 ? buf.readUInt16LE(8) : buf.readUInt32LE(8);
  const hstart = major === 1 ? 10 : 12;
  const header = buf.toString('latin1', hstart, hstart + hlen);
  const shp = (header.match(/\(([^)]*)\)/)![1].match(/\d+/g) ?? []).map(Number);
  const isF32 = /<f4/.test(header);
  const off = hstart + hlen;
  const n = shp.reduce((a, b) => a * b, 1);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = isF32 ? buf.readFloatLE(off + i * 4) : buf.readDoubleLE(off + i * 8);
  return { shape: shp, data: out };
}

interface Oracle {
  ref_ms: number; bedtime_ms: [number, number];
  ibi_abs: { t: number[]; v: number[][] };
  pad_left: number; event_len: number;
  final_stages: number[]; final_apnea_events: number[]; final_apnea_prob: number[];
  final_timestamps_ms: number[];
  metrics: number[]; metrics_names: string[];
}

function approx(a: number, b: number, tol: number): boolean {
  if (Number.isNaN(a) && Number.isNaN(b)) return true;
  return Math.abs(a - b) <= tol;
}

function run(): boolean {
  const raw = readFileSync(`${SCR}/bdi_oracle.json`, 'utf8').replace(/\bNaN\b/g, 'null');
  const o: Oracle = JSON.parse(raw);
  const hrTruth = readNpy(`${SCR}/bdi_high_res.npy`);
  const stg = readNpy(`${SCR}/bdi_staging_logits.npy`);
  const apn = readNpy(`${SCR}/bdi_apnea_logits.npy`);

  const inp: BdiInput = {
    bedStartMs: o.bedtime_ms[0], bedEndMs: o.bedtime_ms[1],
    ibi: o.ibi_abs.t.map((t, i) => ({ tMs: t, ibiMs: o.ibi_abs.v[i][0], amp: o.ibi_abs.v[i][1], valid: o.ibi_abs.v[i][2] })),
  };
  const mi = buildBdiInput(inp);

  let hrMax = 0;
  for (let i = 0; i < mi.highRes.length; i++) hrMax = Math.max(hrMax, Math.abs(mi.highRes[i] - hrTruth.data[i]));
  const okLen = mi.highRes.length === hrTruth.data.length;

  const okPad = mi.padLeft === o.pad_left && mi.eventLen === o.event_len;

  const r = computeBdiMetrics(Float32Array.from(stg.data), Float32Array.from(apn.data), mi);
  let stAgree = 0; for (let i = 0; i < r.stages.length; i++) if (r.stages[i] === o.final_stages[i]) stAgree++;
  const stPct = (stAgree / o.final_stages.length) * 100;
  let apAgree = 0; for (let i = 0; i < r.apneaEvents.length; i++) if (r.apneaEvents[i] === o.final_apnea_events[i]) apAgree++;
  const apPct = (apAgree / o.final_apnea_events.length) * 100;
  let apProbMax = 0; for (let i = 0; i < r.apneaProb.length; i++) apProbMax = Math.max(apProbMax, Math.abs(r.apneaProb[i] - o.final_apnea_prob[i]));
  let tsMax = 0; for (let i = 0; i < r.timestampsMs.length; i++) tsMax = Math.max(tsMax, Math.abs(r.timestampsMs[i] - o.final_timestamps_ms[i]));

  const mTol = [1e-6, 1e-6, 1e-3, 1e-3, 1e-3, 1e-3];
  const mDiff = r.metrics.map((v, i) => ({ name: o.metrics_names[i], ts: v, py: o.metrics[i], ok: approx(v, o.metrics[i] ?? Number.NaN, mTol[i]) }));
  const metricsOk = mDiff.every((d) => d.ok);

  const pass = hrMax < 1e-3 && okLen && okPad && stPct === 100 && apPct === 100 && apProbMax < 1e-3 && tsMax === 0 && metricsOk;
  console.log('\n=== BDI (sleepnet_bdi_0.4.0) ===');
  console.log(`  high_res 1×115200×2  max|Δ| = ${hrMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log(`  pad_left/event_len   = ${mi.padLeft}/${mi.eventLen}  (erwartet ${o.pad_left}/${o.event_len})  ${okPad ? 'OK' : 'FALSCH'}`);
  console.log(`  Stadien-Übereinstimmung   = ${stPct.toFixed(3)}% (${stAgree}/${o.final_stages.length})`);
  console.log(`  Apnoe-Ereignis-Übereinst. = ${apPct.toFixed(3)}% (${apAgree}/${o.final_apnea_events.length})`);
  console.log(`  Apnoe-Wahrsch. max|Δ|     = ${apProbMax.toExponential(3)}`);
  console.log(`  Epochen-Zeitstempel max|Δ| = ${tsMax} ms`);
  console.log('  Metriken (TS vs Python):');
  for (const d of mDiff) console.log(`     ${d.name.padEnd(14)} TS=${Number(d.ts).toFixed(3)}  PY=${Number(d.py).toFixed(3)}  ${d.ok ? 'OK' : 'ABWEICHUNG'}`);
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

function runLang(): boolean {
  const i0 = JSON.parse(readFileSync(`${SCR}/longnight_input.json`, 'utf8').replace(/\bNaN\b/g, 'null'));
  const meta = JSON.parse(readFileSync(`${SCR}/longnight_bdi_meta.json`, 'utf8'));
  const truth = readNpy(`${SCR}/longnight_bdi_high_res.npy`);
  const mi = buildBdiInput({
    bedStartMs: i0.bedtime_ms[0], bedEndMs: i0.bedtime_ms[1],
    ibi: i0.ibi_abs.t.map((t: number, i: number) => ({
      tMs: t, ibiMs: i0.ibi_abs.v[i][0], amp: i0.ibi_abs.v[i][1], valid: i0.ibi_abs.v[i][2],
    })),
  });
  let hrMax = 0;
  for (let i = 0; i < mi.highRes.length; i++) hrMax = Math.max(hrMax, Math.abs(mi.highRes[i] - truth.data[i]));
  const okPad = mi.padLeft === meta.pad_left && mi.eventLen === meta.event_len;
  const pass = hrMax < 1e-3 && mi.highRes.length === truth.data.length && okPad;
  console.log(`\n=== BDI, lange Nacht ${meta.tag} ===`);
  console.log(`  high_res 1×115200×2  max|Δ| = ${hrMax.toExponential(3)}   (Ziel < 1e-3; vor dem relS-Fix 1.79e-1)`);
  console.log(`  pad_left/event_len   = ${mi.padLeft}/${mi.eventLen}  (erwartet ${meta.pad_left}/${meta.event_len})  ${okPad ? 'OK' : 'FALSCH'}`);
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if ([run(), runLang()].every(Boolean)) { console.log('\nBDI-TEST BESTANDEN'); process.exit(0); }
  console.log('\nBDI-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
