import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import {
  bandpass, embeddingToScore, buildFeatures, gbdtRaw, calibrateScore,
  scoreFromEmbedding, type Demographics,
} from '../src/halite.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));

function readNpy(path: string): Float64Array {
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
  return out;
}

interface GT {
  demographics: { sex: number; age: number; heightM: number; weightKg: number };
  ppg_score: number; raw_score: number; calibrated: number;
  risk_level: number; calibrated_x100: number;
}

function run(): boolean {
  const ppg = readNpy(`${SCR}/synth_ppg.npy`);
  const filtRef = readNpy(`${SCR}/halite_filt_ref.npy`);
  const embRef = readNpy(`${SCR}/halite_emb_ref.npy`);
  const featsRef = readNpy(`${SCR}/halite_feats_ref.npy`);
  const gt: GT = JSON.parse(readFileSync(`${SCR}/halite_ground_truth.json`, 'utf8'));
  const demo: Demographics = {
    sex: gt.demographics.sex === 1 ? 'male' : 'female',
    ageYears: gt.demographics.age, heightM: gt.demographics.heightM, weightKg: gt.demographics.weightKg,
  };

  const filt = bandpass(ppg);
  let filtMax = 0;
  for (let i = 0; i < filtRef.length; i++) filtMax = Math.max(filtMax, Math.abs(filt[i] - filtRef[i]));

  const feats = buildFeatures(demo, gt.ppg_score);
  let featMax = 0;
  for (let i = 0; i < featsRef.length; i++) featMax = Math.max(featMax, Math.abs(feats[i] - featsRef[i]));

  const ppgScore = embeddingToScore(embRef);
  const rawScore = gbdtRaw(featsRef);
  const calib = calibrateScore(gt.raw_score, demo.ageYears, gt.demographics.sex);
  const full = scoreFromEmbedding(embRef, demo);

  const checks = [
    { n: 'ppg_score', ts: ppgScore, py: gt.ppg_score, tol: 1e-4 },
    { n: 'raw_score (GBDT)', ts: rawScore, py: gt.raw_score, tol: 1e-4 },
    { n: 'calibrated', ts: calib, py: gt.calibrated, tol: 1e-4 },
    { n: 'risk_level', ts: full.riskLevel, py: gt.risk_level, tol: 1e-9 },
    { n: 'e2e calibrated', ts: full.calibrated, py: gt.calibrated, tol: 1e-4 },
  ];

  console.log('\n=== Halite (halite_1_2_0) — synthetischer Burst (1500 @ 50 Hz) ===');
  console.log(`  Bandpass 1×1500  max|Δ| = ${filtMax.toExponential(3)}   (Ziel < 1e-3)`);
  console.log(`  Feature-Vektor 13  max|Δ| = ${featMax.toExponential(3)}   (Ziel < 1e-4)`);
  console.log('  Kopf (TS auf Referenz-Embedding vs torch):');
  let ok = true;
  for (const c of checks) {
    const pass = Math.abs(c.ts - c.py) <= c.tol; ok &&= pass;
    console.log(`     ${c.n.padEnd(16)} TS=${c.ts.toFixed(6)}  PY=${c.py.toFixed(6)}  ${pass ? 'OK' : 'ABWEICHUNG'}`);
  }
  console.log(`  Score-Bedeutung: kalibriertes Herz-/Hypertonie-Risiko = ${(gt.calibrated * 100).toFixed(1)} % (0=niedrig..1=hoch)`);
  const pass = filtMax < 1e-3 && featMax < 1e-4 && ok;
  console.log(`  => ${pass ? 'BESTANDEN' : 'FEHLGESCHLAGEN'}`);
  return pass;
}

try {
  if (run()) { console.log('\nHALITE-TEST BESTANDEN'); process.exit(0); }
  console.log('\nHALITE-TEST FEHLGESCHLAGEN'); process.exit(1);
} catch (e) {
  console.error('FEHLER:', e instanceof Error ? e.stack : e);
  process.exit(2);
}
