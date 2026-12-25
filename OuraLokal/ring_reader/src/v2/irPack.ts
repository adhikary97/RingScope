
import type { IR } from './classifierV2.ts';

export function unpackIR(buf: ArrayBuffer): IR {
  const dv = new DataView(buf); const dec = new TextDecoder(); let off = 0;
  if (dec.decode(new Uint8Array(buf, 0, 4)) !== 'V2IR') throw new Error('bad v2 IR blob');
  off = 4;
  const nFiles = dv.getUint32(off, true); off += 4;
  const manifest: { name: string; len: number }[] = [];
  for (let i = 0; i < nFiles; i++) {
    const nl = dv.getUint8(off); off += 1;
    const name = dec.decode(new Uint8Array(buf, off, nl)); off += nl;
    const len = dv.getUint32(off, true); off += 4;
    manifest.push({ name, len });
  }
  const s: Record<string, ArrayBuffer> = {};
  for (const { name, len } of manifest) { s[name] = buf.slice(off, off + len); off += len; }
  const meta = JSON.parse(dec.decode(new Uint8Array(s['meta.json'])));
  return {
    op: new Uint8Array(s['op.u8']), cc: new Uint8Array(s['cc.u8']), fl: new Uint8Array(s['fl.u8']), opcnt: new Uint8Array(s['opcnt.u8']),
    opbytes: new Uint8Array(s['opbytes.u8']), opByteLen: new Uint8Array(s['opByteLen.u8']),
    gaps: new Int32Array(s['gaps.i32']), iaddrDelta: new Uint16Array(s['iaddrDelta.u16']), target: new Int32Array(s['target.i32']),
    litStart: new Uint32Array(s['litStart.u32']), litLen: new Uint32Array(s['litLen.u32']), litOff: new Uint32Array(s['litOff.u32']),
    litBytes: s['litBytes.bin'], meta,
  };
}
