import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { makeClassifier } from '../src/v2/classifierV2.ts';
import { unpackIR } from '../src/v2/irPack.ts';
import { hypnogramV2 } from '../src/v2/hypnoV2.ts';
import { loadSynthNight, inputsFromSynth } from './v2SynthInputs.ts';

const GOLD = fileURLToPath(new URL('./golden/v2/', import.meta.url));
const GZ = fileURLToPath(new URL('../public/v2ir.bin.gz', import.meta.url));
const raw = gunzipSync(readFileSync(GZ));
const cls = makeClassifier(unpackIR(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)));
const golden = JSON.parse(readFileSync(GOLD + 'synth_oracle.json', 'utf8'));
const sha = createHash('sha256').update(readFileSync(GOLD + 'synth_night.json')).digest('hex');
if (sha !== golden.input_sha256) { console.error('synth_night.json changed — regenerate synth_oracle.json'); process.exit(1); }
const { hyp } = await hypnogramV2(inputsFromSynth(loadSynthNight(GOLD + 'synth_night.json')), cls);
const c: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0 };
for (const ch of hyp) c[ch] = (c[ch] ?? 0) + 1;
const deep = c['1'] * 0.5, rem = c['3'] * 0.5, tst = (c['1'] + c['2'] + c['3']) * 0.5;
const exact = hyp === golden.hyp && deep === golden.deep && rem === golden.rem && tst === golden.tst && hyp.length === golden.nep;
console.log(`v2 synthetic night: deep=${deep} rem=${rem} tst=${tst} nep=${hyp.length} | golden deep=${golden.deep} rem=${golden.rem} tst=${golden.tst} | ${exact ? 'EXACT' : 'MISMATCH'}`);
if (!exact) { console.error('FAIL: v2 chain output differs from the pinned golden'); process.exit(1); }
console.log('PASS: v2 chain is deterministic and matches the pinned synthetic golden.');
