import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restingHrTimeMin } from '../src/ouraBuild.ts';

interface Fix { tag: string; slots: (number | null)[]; erwartetMin: number; stabSlot: number; minimum: number }
const golden = JSON.parse(readFileSync(new URL('./golden/erholung_cloud.json', import.meta.url), 'utf8')) as { naechte: Fix[] };
const T0 = 1_577_919_600_000;

test('Erholungsindex: sechs synthetische Nächte treffen die Referenz-Minuten exakt', () => {
  for (const n of golden.naechte) {
    const hr = n.slots.flatMap((v, i) => (v == null ? [] : [{ t: T0 + i * 300_000 + 150_000, v }]));
    const bedEnd = T0 + n.slots.length * 300_000;
    const x = restingHrTimeMin(hr, T0, bedEnd);
    assert.equal(x, n.erwartetMin, `${n.tag}: ${x} ≠ ${n.erwartetMin} (Minimum ${n.minimum}, Slot ${n.stabSlot})`);
  }
});

test('Erholungsindex: unter einer Stunde Abdeckung kein Wert; Rundung wie Ouras ganzzahlige Reihe', () => {
  const kurz = Array.from({ length: 8 }, (_, i) => ({ t: T0 + i * 300_000, v: 60 }));
  assert.equal(restingHrTimeMin(kurz, T0, T0 + 12 * 300_000), null);

  const hr: { t: number; v: number }[] = [];
  for (let i = 0; i < 20; i++) {
    const v = i === 15 ? 50 : i === 6 ? 53.4 : 58;
    hr.push({ t: T0 + i * 300_000 + 10_000, v }, { t: T0 + i * 300_000 + 200_000, v });
  }
  assert.equal(restingHrTimeMin(hr, T0, T0 + 20 * 300_000), (20 - 6) * 5);
});
