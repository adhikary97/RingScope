import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import {
  buildModelInput, postprocessStaging, type SleepNetInput,
} from '../src/sleepnet.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

function readNpy(path: string): { shape: number[]; data: Float64Array } {
  const buf = readFileSync(path);
  if (buf[0] !== 0x93) throw new Error('kein npy');
  const major = buf[6];
  const hlen = major === 1 ? buf.readUInt16LE(8) : buf.readUInt32LE(8);
  const hstart = major === 1 ? 10 : 12;
  const header = buf.toString('latin1', hstart, hstart + hlen);
  const shape = [...header.matchAll(/(\d+),?/g)].map((m) => Number(m[1]))
    .filter((_, i, a) => header.includes('(') && i < a.length);
  const shp = (header.match(/\(([^)]*)\)/)![1].match(/\d+/g) ?? []).map(Number);
  const isF32 = /<f4/.test(header);
  const off = hstart + hlen;
  const n = shp.reduce((a, b) => a * b, 1);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = isF32 ? buf.readFloatLE(off + i * 4) : buf.readDoubleLE(off + i * 8);
  void shape;
  return { shape: shp, data: out };
}

interface Oracle {
  cfg: string; ref_ms: number; bedtime_ms: [number, number];
  ibi_abs: { t: number[]; v: number[][] };
  acm_abs: { t: number[]; v: number[] };
  temp_abs: { t: number[]; v: number[] };
  pad_left: number; event_len: number;
  final_stages: number[]; final_timestamps_ms: number[];
}

function run(cfg: string): boolean {

  const raw = readFileSync(`${SCR}/oracle_${cfg}.json`, 'utf8').replace(/\bNaN\b/g, 'null');
  const o: Oracle = JSON.parse(raw);
  const hrTruth = readNpy(`${SCR}/oracle_${cfg}_high_res.npy`);
  const lrTruth = readNpy(`${SCR}/oracle_${cfg}_low_res.npy`);
  const stg = readNpy(`${SCR}/oracle_${cfg}_staging_logits.npy`);

  const inp: SleepNetInput = {
    bedStartMs: o.bedtime_ms[0], bedEndMs: o.bedtime_ms[1],
    ibi: o.ibi_abs.t.map((t, i) => ({ tMs: t, ibiMs: o.ibi_abs.v[i][0], amp: o.ibi_abs.v[i][1], valid: o.ibi_abs.v[i][2] })),
    acm: o.acm_abs.t.map((t, i) => ({ tMs: t, motion: o.acm_abs.v[i] })),
    temp: o.temp_abs.t.map((t, i) => ({ tMs: t, tempC: o.temp_abs.v[i] })),
  };
  const mi = buildModelInput(inp);

  let hrMax = 0; for (let i = 0; i < mi.highRes.length; i++) hrMax = Math.max(hrMax, Math.abs(mi.highRes[i] - hrTruth.data[i]));
  let lrMax = 0; for (let i = 0; i < mi.lowRes.length; i++) lrMax = Math.max(lrMax, Math.abs(mi.lowRes[i] - lrTruth.data[i]));

  const okPad = mi.padLeft === o.pad_left && mi.eventLen === o.event_len;

  const hyp = postprocessStaging(Float32Array.from(stg.data), mi);
  let agree = 0; for (let i = 0; i < hyp.stages.length; i++) if (hyp.stages[i] === o.final_stages[i]) agree++;
  const agreePct = (agree / o.final_stages.length) * 100;
  let tsMax = 0; for (let i = 0; i < hyp.timestampsMs.length; i++) tsMax = Math.max(tsMax, Math.abs(hyp.timestampsMs[i] - o.final_timestamps_ms[i]));

  const pass = hrMax < 1e-3 && lrMax < 1e-3 && okPad && agreePct === 100 && tsMax === 0;
  console.log(`\n=== ${cfg} ===`);
  console.log(`  high_res max|Δ| = ${hrMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log(`  low_res  max|Δ| = ${lrMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log(`  pad_left/event_len = ${mi.padLeft}/${mi.eventLen}  (erwartet ${o.pad_left}/${o.event_len})  ${okPad ? 'OK' : 'FALSCH'}`);
  console.log(`  Hypnogramm-Übereinstimmung = ${agreePct.toFixed(3)}% (${agree}/${o.final_stages.length})`);
  console.log(`  Zeitstempel max|Δ| = ${tsMax} ms`);
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

function runLang(): boolean {
  const inp0 = JSON.parse(readFileSync(`${SCR}/longnight_input.json`, 'utf8').replace(/\bNaN\b/g, 'null'));
  const meta = JSON.parse(readFileSync(`${SCR}/longnight_sleepnet_meta.json`, 'utf8'));
  const hrTruth = readNpy(`${SCR}/longnight_sleepnet_high_res.npy`);
  const lrTruth = readNpy(`${SCR}/longnight_sleepnet_low_res.npy`);
  const stg = readNpy(`${SCR}/longnight_sleepnet_staging_logits.npy`);

  const inp: SleepNetInput = {
    bedStartMs: inp0.bedtime_ms[0], bedEndMs: inp0.bedtime_ms[1],
    ibi: inp0.ibi_abs.t.map((t: number, i: number) => ({
      tMs: t, ibiMs: inp0.ibi_abs.v[i][0], amp: inp0.ibi_abs.v[i][1], valid: inp0.ibi_abs.v[i][2],
    })),
    acm: inp0.acm_abs.t.map((t: number, i: number) => ({ tMs: t, motion: inp0.acm_abs.v[i] })),
    temp: inp0.temp_abs.t.map((t: number, i: number) => ({ tMs: t, tempC: inp0.temp_abs.v[i] })),
  };
  const mi = buildModelInput(inp);
  let hrMax = 0; for (let i = 0; i < mi.highRes.length; i++) hrMax = Math.max(hrMax, Math.abs(mi.highRes[i] - hrTruth.data[i]));
  let lrMax = 0; for (let i = 0; i < mi.lowRes.length; i++) lrMax = Math.max(lrMax, Math.abs(mi.lowRes[i] - lrTruth.data[i]));
  const okPad = mi.padLeft === meta.pad_left && mi.eventLen === meta.event_len;
  const hyp = postprocessStaging(Float32Array.from(stg.data), mi);
  let agree = 0; for (let i = 0; i < hyp.stages.length; i++) if (hyp.stages[i] === meta.final_stages[i]) agree++;
  const agreePct = (agree / meta.final_stages.length) * 100;
  let tsMax = 0; for (let i = 0; i < hyp.timestampsMs.length; i++) tsMax = Math.max(tsMax, Math.abs(hyp.timestampsMs[i] - meta.final_timestamps_ms[i]));

  const pass = hrMax < 5e-3 && lrMax < 1e-3 && okPad && agreePct === 100 && tsMax === 0;
  console.log(`\n=== lange Nacht ${meta.tag} (${((inp.bedEndMs - inp.bedStartMs) / 3600_000).toFixed(2)} h) ===`);
  console.log(`  high_res max|Δ| = ${hrMax.toExponential(3)}   (Ziel < 5e-3; vor dem relS-Fix 1.46e-1)`);
  console.log(`  low_res  max|Δ| = ${lrMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log(`  pad_left/event_len = ${mi.padLeft}/${mi.eventLen}  (erwartet ${meta.pad_left}/${meta.event_len})  ${okPad ? 'OK' : 'FALSCH'}`);
  console.log(`  Hypnogramm-Übereinstimmung = ${agreePct.toFixed(3)}% (${agree}/${meta.final_stages.length})`);
  console.log(`  Zeitstempel max|Δ| = ${tsMax} ms`);
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  const all = [...['zero', 'motion'].map(run), ...(existsSync(`${SCR}/longnight_input.json`) ? [runLang()] : (console.log('  (longnight golden fehlt — Langnacht-Teil übersprungen)'), []))];
  if (all.every(Boolean)) { console.log('\nALLE TESTS BESTANDEN'); process.exit(0); }
  else { console.log('\nMINDESTENS EIN TEST FEHLGESCHLAGEN'); process.exit(1); }
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
