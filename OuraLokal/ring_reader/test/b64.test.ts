
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zuB64, vonB64 } from '../src/coremlBridge.ts';

function ref(f: Float32Array): string { return Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64'); }
function zufall(n: number, seed: number): Float32Array {
  const f = new Float32Array(n); let s = seed >>> 0;
  for (let i = 0; i < n; i++) { s = (s * 1664525 + 1013904223) >>> 0; f[i] = ((s / 4294967296) - 0.5) * 2000; }
  return f;
}
test('zuB64 = Node-Referenz für Längen 0..70 (alle Rest-Fälle) und Sonderwerte', () => {
  for (let n = 0; n <= 70; n++) { const f = zufall(n, n + 1); assert.equal(zuB64(f), ref(f), `n=${n}`); }
  const s = new Float32Array([0, -0, 1, -1, 3.4e38, -3.4e38, 1e-45, NaN, Infinity, -Infinity, 0.1, 123456.789]);
  assert.equal(zuB64(s), ref(s));
  assert.equal(zuB64(Array.from(s)), ref(s));
});
test('zuB64 = Referenz für SleepNet-/BDI-Größen + Roundtrip vonB64', () => {
  for (const [n, seed] of [[1036800, 7], [691200, 9], [33000, 11]] as const) {
    const f = zufall(n, seed); const b = zuB64(f);
    assert.equal(b, ref(f), `n=${n}`);
    const zurueck = vonB64(b);
    assert.equal(zurueck.length, n);
    for (let i = 0; i < n; i += 997) assert.equal(zurueck[i], f[i]);
  }
});
