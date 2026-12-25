import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { postProcess } from '../src/aadPost.ts';
import { AAD_ANCHORS, AAD_ACTIVITY_IDS } from '../src/aadAnchors.ts';

const goldenPath = fileURLToPath(new URL('./golden/aad_synth_predictor_raw.json', import.meta.url));

test('Golden (synthetischer Tag): Predictor-Ausgabe → der geskriptete Radfahr-Block überlebt', () => {
  const g = JSON.parse(readFileSync(goldenPath, 'utf8')) as {
    raw: number[][]; ring_met: number[]; speeds: number[]; has_loc: number[];
  };
  const { workouts } = postProcess(g.raw, g.ring_met, g.speeds, g.has_loc, AAD_ANCHORS, AAD_ACTIVITY_IDS);
  assert.ok(workouts.length >= 1, 'mindestens ein Workout');

  const ride = workouts.find((w) => Math.abs(w[0] - 1020) <= 5 && w[3] === 5);
  assert.ok(ride, `Radfahr-Block um 1020 min mit id 5 erwartet, got ${JSON.stringify(workouts.map((w) => [w[0], w[1], w[3]]))}`);
  assert.ok(ride![1] >= 1055 && ride![1] <= 1070, `Ende ${ride![1]} nahe 1065`);
  assert.ok(ride![4] >= 0.6, `Konfidenz ${ride![4].toFixed(3)} ≥ 0.6 → bleibt erhalten`);
});

test('Konfidenz-Filter AUS (Modell-Default 0): niedrig-konfidente Segmente überleben als „Vielleicht"-Kandidaten', () => {
  const DIM = 256;
  const cyclingEmb = AAD_ANCHORS[AAD_ACTIVITY_IDS.indexOf(5)];
  const ghostEmb = new Array<number>(DIM).fill(0); ghostEmb[0] = 1e-4;

  const seg = (start: number, end: number, emb: number[]): number[] =>
    [start, end, 0.7, 0.9, 0.9, 0.05, ...emb];

  const raw = [seg(0, 11, cyclingEmb), seg(20, 31, ghostEmb)];
  const ringMet = [4.0, 4.0], speeds = [NaN, NaN], hasLoc = [NaN, NaN];
  const { workouts } = postProcess(raw, ringMet, speeds, hasLoc, AAD_ANCHORS, AAD_ACTIVITY_IDS);
  assert.equal(workouts.length, 2, 'BEIDE Workouts überleben — wie in Ouras Review-Screen (Filter aus)');
  const sicher = workouts.find((w) => w[3] === 5);
  const vielleicht = workouts.find((w) => w[3] !== 5);
  assert.ok(sicher, 'die anker-treue Radfahrt ist dabei');
  assert.ok(sicher![4] >= 0.6, `Radfahrt-Konfidenz ${sicher![4].toFixed(3)} ≥ 0.6 → Anzeige ohne Label`);
  assert.ok(vielleicht, 'das unsichere Segment ist ebenfalls dabei');
  assert.ok(vielleicht![4] < 0.7, `Geister-Konfidenz ${vielleicht![4].toFixed(3)} < 0.7 → Anzeige labelt „Vielleicht:"`);
});
