import { fileURLToPath } from 'node:url';

import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { makeClassifier } from '../../ring_reader/src/v2/classifierV2.ts';
import { unpackIR } from '../../ring_reader/src/v2/irPack.ts';
import { hypnogramV2 } from '../../ring_reader/src/v2/hypnoV2.ts';
import { loadSynthNight, inputsFromSynth } from '../../ring_reader/test/v2SynthInputs.ts';

const GOLD = process.env.GOLDEN_OUT ? process.env.GOLDEN_OUT + '/v2/' : fileURLToPath(new URL('../../ring_reader/test/golden/v2/', import.meta.url));
const GZ = fileURLToPath(new URL('../../ring_reader/public/v2ir.bin.gz', import.meta.url));
const raw = gunzipSync(readFileSync(GZ));
const cls = makeClassifier(unpackIR(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)));
const night = loadSynthNight(GOLD + 'synth_night.json');
const { hyp } = await hypnogramV2(inputsFromSynth(night), cls);
const c: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0 };
for (const ch of hyp) c[ch] = (c[ch] ?? 0) + 1;
const out = {
  seed: night.seed, input_sha256: createHash('sha256').update(readFileSync(GOLD + 'synth_night.json')).digest('hex'),
  deep: c['1'] * 0.5, rem: c['3'] * 0.5, tst: (c['1'] + c['2'] + c['3']) * 0.5, nep: hyp.length, hyp,
};
writeFileSync(GOLD + 'synth_oracle.json', JSON.stringify(out));
console.log(`v2 self-consistency golden: deep=${out.deep} rem=${out.rem} tst=${out.tst} nep=${out.nep} -> ${GOLD}synth_oracle.json`);
