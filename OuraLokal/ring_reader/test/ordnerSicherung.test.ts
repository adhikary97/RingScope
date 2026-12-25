import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faelligeSicherung, sicherungsDateien, sicherungsStempel, SICHERUNG_STANDARD, SICHERUNG_KLEIN_MIN_MS, SICHERUNG_ROHDATEN_MIN_MS } from '../src/ordnerSicherung.ts';

test('Fälligkeit: stündlich klein, täglich Rohdaten, manuell erzwingt', () => {
  const jetzt = Date.parse('2020-06-06T12:00:00+02:00');
  const e = { ...SICHERUNG_STANDARD, aktiv: true, rohdaten: true, letzteMs: jetzt - 10 * 60_000, letzteRohdatenMs: jetzt - 2 * 3600_000 };
  assert.deepEqual(faelligeSicherung(e, jetzt), { klein: false, rohdaten: false });
  assert.deepEqual(faelligeSicherung({ ...e, letzteMs: jetzt - SICHERUNG_KLEIN_MIN_MS }, jetzt), { klein: true, rohdaten: false });
  assert.deepEqual(faelligeSicherung({ ...e, letzteRohdatenMs: jetzt - SICHERUNG_ROHDATEN_MIN_MS }, jetzt), { klein: false, rohdaten: true });
  assert.deepEqual(faelligeSicherung({ ...e, rohdaten: false, letzteRohdatenMs: 0 }, jetzt), { klein: false, rohdaten: false });
  assert.deepEqual(faelligeSicherung(e, jetzt, true), { klein: true, rohdaten: true });
});

test('Dateiliste: Namen mit Stempel, Präfixe für die Rotation, Rohdaten mit 2 Ständen', () => {
  const jetzt = Date.parse('2020-06-06T02:15:00+02:00');
  const st = sicherungsStempel(jetzt);
  assert.equal(st.tag, '2020-06-06');
  assert.match(st.minute, /^2020-06-06_\d{4}$/);
  const alle = sicherungsDateien({ klein: true, rohdaten: true }, jetzt, '{"x":1}', 'file:///a/oura_computed.json', 'file:///a/oura_history.ndjson');
  assert.deepEqual(alle.map((d) => d.praefix), ['oura_nutzerdaten_', 'oura_computed_', 'oura_history_']);
  assert.equal(alle[0].text, '{"x":1}');
  assert.equal(alle[1].quelle, 'file:///a/oura_computed.json');
  assert.equal(alle[2].behalten, 2);
  assert.equal(alle[2].name, 'oura_history_2020-06-06.ndjson');
  const nurKlein = sicherungsDateien({ klein: true, rohdaten: false }, jetzt, '{}', null, 'file:///a/h');
  assert.deepEqual(nurKlein.map((d) => d.praefix), ['oura_nutzerdaten_']);
  assert.deepEqual(sicherungsDateien({ klein: false, rohdaten: false }, jetzt, '{}', 'x', 'y'), []);
});
