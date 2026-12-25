import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { preprocess, predict, type Demographics } from '../src/cva.ts';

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

interface GT {
  daily_cva: number[]; daily_pwv: number[];
  seg_metrics: Record<string, number>; features: number[];
  demographics: number[];
}

function run(): boolean {
  const ppg = readNpy(`${SCR}/synth_ppg.npy`).data;
  const pulseTruth = readNpy(`${SCR}/cva_pulses.npy`).data;
  const embRef = readNpy(`${SCR}/cva_emb_ref.npy`).data;
  const gt: GT = JSON.parse(readFileSync(`${SCR}/cva_ground_truth.json`, 'utf8'));

  const demo: Demographics = {
    sex: gt.demographics[0] === 1 ? 'male' : 'female',
    heightM: gt.demographics[1], ageYears: gt.demographics[2], weightKg: gt.demographics[4],
  };

  const pre = preprocess(ppg);
  let pulseMax = 0;
  for (let i = 0; i < pulseTruth.length; i++) pulseMax = Math.max(pulseMax, Math.abs(pre.pulse[i] - pulseTruth[i]));
  const feat = [
    { n: 'mean_dc', ts: pre.meanDc, py: gt.features[0], tol: 1 },
    { n: 'max_min', ts: pre.maxMin, py: gt.features[1], tol: 1e-3 },
    { n: 'accepted', ts: pre.accepted, py: gt.features[2], tol: 1e-9 },
    { n: 'snr', ts: pre.snr, py: gt.features[3], tol: 1e-3 },
    { n: 'hr', ts: pre.hr, py: gt.features[4], tol: 1e-3 },
  ];

  const pred = predict(embRef, demo);
  const out = [
    { n: 'CVA (daily)', ts: pred.cva, py: gt.daily_cva[0], tol: 1e-2 },
    { n: 'PWV', ts: pred.pwv, py: gt.daily_pwv[0], tol: 1e-2 },
    { n: 'cva_uncal', ts: pred.cvaUncalibrated, py: gt.seg_metrics.cva_uncal, tol: 1e-2 },
    { n: 'SBP', ts: pred.sbp, py: gt.seg_metrics.sbp, tol: 1e-2 },
    { n: 'DBP', ts: pred.dbp, py: gt.seg_metrics.dbp, tol: 1e-2 },
  ];

  console.log('\n=== CVA (cva_2_1_0) — synthetischer Burst (1500 @ 50 Hz) ===');
  console.log(`  Puls 1×1499  max|Δ| = ${pulseMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log('  Features (TS-Preprocessor vs torch):');
  let featOk = true;
  for (const f of feat) { const ok = Math.abs(f.ts - f.py) <= f.tol; featOk &&= ok; console.log(`     ${f.n.padEnd(9)} TS=${f.ts.toFixed(5)}  PY=${f.py.toFixed(5)}  ${ok ? 'OK' : 'ABWEICHUNG'}`); }
  console.log('  Prädiktor (TS-Köpfe auf Referenz-Embedding vs torch):');
  let outOk = true;
  for (const o of out) { const ok = Math.abs(o.ts - o.py) <= o.tol; outOk &&= ok; console.log(`     ${o.n.padEnd(11)} TS=${o.ts.toFixed(4)}  PY=${o.py.toFixed(4)}  ${ok ? 'OK' : 'ABWEICHUNG'}`); }

  const pass = pulseMax < 1e-3 && featOk && outOk;
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if (run()) { console.log('\nCVA-TEST BESTANDEN'); process.exit(0); }
  console.log('\nCVA-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
