
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpolate } from '../src/whr.ts';

const zielAchse = (n: number) => Array.from({ length: n }, (_, i) => (i + 0.5) * 3.75);

test('tDiff = 0 mit Links-Füllung terminiert', () => {

  const t = [5000, 5000, 5001, 5002, 5003, 5004];
  const v = [3, 4, 5, 6, 7, 8];
  const ziel = zielAchse(64);
  const out = interpolate(t, v, ziel);
  assert.equal(out.length, ziel.length, 'eine Ausgabe je Zielpunkt');
  assert.ok(out.every((x) => Number.isFinite(x)), 'alle Werte endlich');

  assert.equal(out[0], 3, 'Links-Füllung trägt den Randwert');
});

test('tDiff = 0 mit Rechts-Füllung terminiert', () => {
  const t = [10, 10];
  const v = [42, 42];
  const ziel = zielAchse(2000);
  const out = interpolate(t, v, ziel);
  assert.equal(out.length, ziel.length);
  assert.ok(out.every((x) => x === 42), 'nur der Randwert kann herauskommen');
});

test('negatives tDiff terminiert (unsortierte Duplikate)', () => {
  const t = [5000, 4999.5, 5001, 5002];
  const v = [1, 2, 3, 4];
  const out = interpolate(t, v, zielAchse(64));
  assert.equal(out.length, 64);
});

test('gültige Daten (tDiff = 1): Verhalten bit-identisch zum alten Pfad', () => {

  const out = interpolate([2, 3, 4], [10, 20, 30], [0.5, 1.5, 2.5, 3.5]);
  assert.equal(out.length, 4);
  assert.equal(out[0], 10);
  assert.equal(out[1], 10);
  assert.ok(Math.abs(out[2] - (10 + 10 * (2 * Math.fround(2 / 3) - 1))) < 1e-9,
    `Mittelpunkt wie PyTorch-Resize (bekam ${out[2]})`);
  assert.equal(out[3], 20);
});

test('Obergrenze: absurde Spannen füllen höchstens 200k Punkte statt zu explodieren', () => {

  const t = [150_000, 150_000.004, 150_000.008];
  const v = [1, 2, 3];
  const out = interpolate(t, v, zielAchse(64));
  assert.equal(out.length, 64, 'terminiert mit gedeckelter Füllung');
});
