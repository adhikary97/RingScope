
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kaltFenster, KALT_FENSTER_TAGE } from '../src/kaltLauf.ts';

test('kaltFenster: lückenlos, neueste zuerst, endet am ältesten Tag', () => {
  const oldest = new Date(2020, 0, 16, 14, 30).getTime();
  const f = kaltFenster(oldest, '2020-03-01');
  assert.equal(f[0].bis, '2020-02-29');
  assert.equal(f[f.length - 1].von, '2020-01-16');
  for (let i = 0; i + 1 < f.length; i++) {
    const naechsterVon = f[i].von, vorigesBis = f[i + 1].bis;
    const d = (new Date(naechsterVon).getTime() - new Date(vorigesBis).getTime()) / 86_400_000;
    assert.equal(Math.round(d), 1, `Lücke zwischen ${vorigesBis} und ${naechsterVon}`);
  }
  for (const w of f) {
    const tage = Math.round((new Date(w.bis).getTime() - new Date(w.von).getTime()) / 86_400_000) + 1;
    assert.ok(tage >= 1 && tage <= KALT_FENSTER_TAGE, `${w.von}–${w.bis}: ${tage} Tage`);
  }
  console.log(`Fenster: ${f.map((w) => `${w.von.slice(5)}–${w.bis.slice(5)}`).join(' | ')}`);
});
test('kaltFenster: kein Archiv → leer', () => {
  assert.deepEqual(kaltFenster(new Date(2020, 2, 12).getTime(), '2020-03-01'), []);
});
