import { sleepDebtOura, SLEEP_DEBT_INVALID as INV } from '../src/ouraAnalysis.ts';

let fails = 0;
function ok(cond: boolean, msg: string) { if (!cond) { fails++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); }

{
  const daily = new Array(14).fill(7 * 3600), avg = new Array(14).fill(8 * 3600);
  const r = sleepDebtOura(daily, avg);
  const erwartet = 3600 * 8.75;
  ok(r.dailyS === 3600, `daily = 3600 (ist ${r.dailyS})`);
  ok(r.cumulativeS === 31800, `cum = 31800 nach 10-min-Rundung von ${erwartet} (ist ${r.cumulativeS})`);
  ok(r.valid === 14 && r.persistent === true, `14 gültig, heavy 14/14 ≥ 70 %, cum ≥ 14400 → anhaltend (ist ${r.persistent})`);
}

{
  const r = sleepDebtOura(new Array(14).fill(3600), new Array(14).fill(9 * 3600));
  ok(r.cumulativeS === 36000, `Deckel 36 000 s (ist ${r.cumulativeS})`);
}

{
  const daily = new Array(14).fill(7 * 3600); daily[0] = 0;
  const r = sleepDebtOura(daily, new Array(14).fill(8 * 3600));
  ok(r.dailyS === INV && r.cumulativeS === INV, 'heute ohne Schlaf → daily und cum INT_MAX');
}

{
  const daily = new Array(14).fill(0); daily[0] = 6 * 3600; daily[1] = 6 * 3600; daily[2] = 6 * 3600;
  const r = sleepDebtOura(daily, new Array(14).fill(8 * 3600));
  ok(r.cumulativeS === INV && r.persistent === false && r.dailyS === 7200, 'nur 3 gültige → cum INT_MAX, daily bleibt');
}

{
  const r = sleepDebtOura(new Array(14).fill(9 * 3600), new Array(14).fill(8 * 3600));
  ok(r.cumulativeS === 0 && r.dailyS === -3600 && r.persistent === false, `Überschuss: cum 0, daily −3600 (ist ${r.cumulativeS}/${r.dailyS})`);
}

{
  const avg = new Array(14).fill(8 * 3600);
  const d1 = new Array(14).fill(8 * 3600 - 3000); for (let i = 0; i < 9; i++) d1[i] = 8 * 3600 - 3000; for (let i = 9; i < 14; i++) d1[i] = 8 * 3600 - 1000; d1[13] = 0;
  const r1 = sleepDebtOura(d1, avg);
  const d2 = new Array(14).fill(8 * 3600 - 1000); for (let i = 0; i < 10; i++) d2[i] = 8 * 3600 - 3000;
  const r2 = sleepDebtOura(d2, avg);
  ok(r1.valid === 13 && !r1.persistent, `9/13 schwere Tage (69 %) → nicht anhaltend (cum ${r1.cumulativeS})`);
  ok(r2.valid === 14 && r2.persistent === (r2.cumulativeS >= 14400), `10/14 schwere (71 %) → anhaltend nur wenn cum ≥ 4 h (cum ${r2.cumulativeS})`);
}
if (fails) { console.log(`FEHLER: ${fails}`); process.exit(1); } else console.log('sleepDebtOura: alle Tests grün');
