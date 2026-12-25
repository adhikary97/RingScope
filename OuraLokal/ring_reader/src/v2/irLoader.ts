
import type { IR } from './classifierV2.ts';
import { unpackIR } from './irPack.ts';

export async function loadIRWeb(asset = 'v2ir.bin.gz'): Promise<IR> {
  const url = (import.meta.env?.BASE_URL ?? '/') + asset;
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`v2 IR fetch failed: ${url} (${r.status})`);
  const stream = r.body.pipeThrough(new DecompressionStream('gzip'));
  const buf = await new Response(stream).arrayBuffer();
  return unpackIR(buf);
}
