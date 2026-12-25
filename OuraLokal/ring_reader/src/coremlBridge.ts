
import { registerPlugin } from '@capacitor/core';

export interface TensorEin { data: Float32Array | number[]; shape: number[] }
interface RohTensor { data?: number[]; b64?: string; shape?: number[] }
interface CoreMLRunnerPlugin {
  run(options: {
    model: string; b64out?: boolean; cpu?: boolean;
    inputs: Record<string, { b64: string; shape: number[] }>;
  }): Promise<{ outputs: Record<string, RohTensor> }>;
  unloadModels(options: { keep: string[] }): Promise<{ freigegeben: number; verbleibend: number }>;
  crashTest(options: { art: string }): Promise<{ ok: boolean }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');

export async function nativCrashTest(art: string): Promise<{ ok: boolean }> {
  return CoreMLRunner.crashTest({ art });
}

const B64_ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const B64_BYTES = new Uint8Array(64);
for (let i = 0; i < 64; i++) B64_BYTES[i] = B64_ZEICHEN.charCodeAt(i);
const GLEICH = 61;
let textDecoder: TextDecoder | null | undefined;

export function zuB64(v: Float32Array | number[]): string {
  const f = v instanceof Float32Array ? v : Float32Array.from(v);
  const u8 = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
  const n = u8.length;
  const out = new Uint8Array(4 * Math.ceil(n / 3));
  let o = 0, i = 0;
  for (; i + 2 < n; i += 3) {
    const x = (u8[i] << 16) | (u8[i + 1] << 8) | u8[i + 2];
    out[o++] = B64_BYTES[(x >> 18) & 63]; out[o++] = B64_BYTES[(x >> 12) & 63];
    out[o++] = B64_BYTES[(x >> 6) & 63]; out[o++] = B64_BYTES[x & 63];
  }
  const rest = n - i;
  if (rest === 1) {
    const x = u8[i] << 16;
    out[o++] = B64_BYTES[(x >> 18) & 63]; out[o++] = B64_BYTES[(x >> 12) & 63]; out[o++] = GLEICH; out[o++] = GLEICH;
  } else if (rest === 2) {
    const x = (u8[i] << 16) | (u8[i + 1] << 8);
    out[o++] = B64_BYTES[(x >> 18) & 63]; out[o++] = B64_BYTES[(x >> 12) & 63]; out[o++] = B64_BYTES[(x >> 6) & 63]; out[o++] = GLEICH;
  }
  if (textDecoder === undefined) textDecoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
  if (textDecoder) return textDecoder.decode(out);

  const teile: string[] = [];
  for (let p = 0; p < out.length; p += 4096) {
    teile.push(String.fromCharCode.apply(null, Array.from(out.subarray(p, Math.min(p + 4096, out.length)))));
  }
  return teile.join('');
}

export function vonB64(s: string): Float32Array {
  const bin = atob(s);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Float32Array(u8.buffer, 0, u8.length >> 2);
}

export async function runModellB64(
  model: string, inputs: Record<string, TensorEin>,

  opts: { cpu?: boolean } = {},
): Promise<Record<string, { data: Float32Array; shape: number[] }>> {
  const dekodiere = (outputs: Record<string, RohTensor>) => {
    const out: Record<string, { data: Float32Array; shape: number[] }> = {};
    for (const [k, t] of Object.entries(outputs)) {
      out[k] = {
        data: t.b64 != null ? vonB64(t.b64) : Float32Array.from(t.data ?? []),
        shape: (t.shape ?? []).map(Number),
      };
    }
    return out;
  };
  try {
    const enc: Record<string, { b64: string; shape: number[] }> = {};
    for (const [k, t] of Object.entries(inputs)) enc[k] = { b64: zuB64(t.data), shape: t.shape };
    const { outputs } = await CoreMLRunner.run({ model, b64out: true, cpu: opts.cpu === true, inputs: enc });
    return dekodiere(outputs);
  } catch (e) {
    console.warn(`coremlBridge: B64-Weg für '${model}' fehlgeschlagen — Rückfall auf Zahlenlisten:`, e);
    const legacy: Record<string, { data: number[]; shape: number[] }> = {};
    for (const [k, t] of Object.entries(inputs)) {
      legacy[k] = { data: Array.from(t.data as ArrayLike<number>), shape: t.shape };
    }
    const { outputs } = await (CoreMLRunner as unknown as {
      run(o: { model: string; cpu?: boolean; inputs: Record<string, { data: number[]; shape: number[] }> }):
        Promise<{ outputs: Record<string, RohTensor> }>;
    }).run({ model, cpu: opts.cpu === true, inputs: legacy });
    return dekodiere(outputs);
  }
}

export async function unloadCoreMLModels(keep: string[] = []): Promise<void> {
  try { await CoreMLRunner.unloadModels({ keep }); } catch {  }
}
