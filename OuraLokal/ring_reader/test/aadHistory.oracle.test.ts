import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHistory, filterHistory, PA_DAY_IDXS, type PastActivity } from '../src/aadHistory.ts';

const SCR = fileURLToPath(new URL('./golden', import.meta.url));
const ref = JSON.parse(readFileSync(`${SCR}/histprep_ref.json`, 'utf8')) as {
  past: (number | null)[][]; user: number[]; context: number[]; hist: number[][];
};

function ausZeile(r: (number | null)[]): PastActivity {
  const [yi, mi, di] = PA_DAY_IDXS;
  const y = r[yi] as number, mo = r[mi] as number, d = r[di] as number;
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    day: `${y}-${p(mo)}-${p(d)}`,
    startMinute: r[0] as number,
    durationMin: r[1] as number,
    behaviorId: r[6] as number,
    sourceId: r[7] as number,
    ringMetMedian: r[9] as number,
  };
}

test('history_preprocessor: 345 Merkmale je Aktivität deckungsgleich mit dem echten Modell', () => {
  const acts = ref.past.map(ausZeile);

  const [cy, cm, cd] = ref.context;
  const p = (n: number) => String(n).padStart(2, '0');
  const today = `${cy}-${p(cm)}-${p(cd)}`;

  const { rows, data } = buildHistory(acts, today, ref.user);
  assert.equal(rows, ref.hist.length, 'Zeilenzahl');
  assert.equal(data.length / rows, ref.hist[0].length, 'Spaltenzahl (345)');

  let maxAbw = 0, wo = '';
  for (let i = 0; i < rows; i++) {
    for (let c = 0; c < ref.hist[i].length; c++) {
      const a = data[i * ref.hist[i].length + c];
      const e = ref.hist[i][c];
      const dd = Math.abs(a - e);
      if (dd > maxAbw) { maxAbw = dd; wo = `Zeile ${i}, Spalte ${c}: ${a} statt ${e}`; }
    }
  }
  assert.ok(maxAbw < 1e-5, `max|Δ| = ${maxAbw.toExponential(3)} (${wo})`);
});

test('Filter: unbekannte und gesperrte IDs sowie Nichttrage fallen heraus', () => {
  const gut: PastActivity = {
    day: '2020-01-03', startMinute: 900, durationMin: 60,
    behaviorId: 5, sourceId: 4, ringMetMedian: 4.5,
  };
  assert.equal(filterHistory([gut]).length, 1);
  assert.equal(filterHistory([{ ...gut, behaviorId: 9999 }]).length, 0, 'unbekannte behavior_id');
  assert.equal(filterHistory([{ ...gut, behaviorId: 65535 }]).length, 0, 'gesperrte behavior_id');
  assert.equal(filterHistory([{ ...gut, sourceId: -1 }]).length, 0, 'gesperrte source_id');
  assert.equal(filterHistory([{ ...gut, ringMetMedian: 0.05 }]).length, 0, 'Nichttrage (MET <= 0.1)');
});

test('leere Historie ergibt eine leere Matrix', () => {
  const { rows, data } = buildHistory([], '2020-01-06', ref.user);
  assert.equal(rows, 0);
  assert.equal(data.length, 0);
});
