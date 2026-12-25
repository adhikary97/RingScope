
export interface IR {
  op: Uint8Array; cc: Uint8Array; fl: Uint8Array; opcnt: Uint8Array;
  opbytes: Uint8Array; opByteLen: Uint8Array; gaps: Int32Array; iaddrDelta: Uint16Array;
  target: Int32Array; litStart: Uint32Array; litLen: Uint32Array; litOff: Uint32Array;
  litBytes: ArrayBuffer; meta: { N: number; bin_lo: number; units: { root: number }[] };
}

export interface ClassifierV2 { classify(feats: ArrayLike<number | null>): number[]; }

export function makeClassifier(ir: IR): ClassifierV2 {
  const NI = ir.meta.N;
  const OPc = ir.op, CCc = ir.cc, FLc = ir.fl, OPCNT = ir.opcnt, OPBYTES = ir.opbytes;
  const OPBYTEOFF = new Uint32Array(NI);
  { let s = 0; for (let i = 0; i < NI; i++) { OPBYTEOFF[i] = s; s += ir.opByteLen[i]; } }
  const NEXT = new Int32Array(NI); for (let i = 0; i < NI; i++) NEXT[i] = i + 1; NEXT[NI - 1] = -1;
  for (const gi of ir.gaps) NEXT[gi] = -1;
  const IADDR = new Uint32Array(NI);
  { let a = ir.meta.bin_lo; for (let i = 0; i < NI; i++) { a = (a + ir.iaddrDelta[i]) >>> 0; IADDR[i] = a; } }
  const TARGET = ir.target;
  const LITSTART = ir.litStart, LITLEN = ir.litLen, LITOFF = ir.litOff;
  const litDV = new DataView(ir.litBytes);

  let _litR = 0;
  function litOffset(a: number): number {
    const c = _litR;
    if (a >= LITSTART[c] && a < LITSTART[c] + LITLEN[c]) return LITOFF[c] + (a - LITSTART[c]);
    let lo = 0, hi = LITSTART.length - 1, r = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (LITSTART[m] <= a) { r = m; lo = m + 1; } else hi = m - 1; }
    if (r < 0 || a >= LITSTART[r] + LITLEN[r]) return -1;
    _litR = r;
    return LITOFF[r] + (a - LITSTART[r]);
  }

  const SCRATCH = 0x10000000, FEAT = 0x10000000, ACC = 0x10010000, STK = 0x11000000;
  const mem = new DataView(new ArrayBuffer(0x2000000));
  let _cur = -1;
  const rdu32 = (a: number): number => { a = a >>> 0; if (a < SCRATCH) { const o = litOffset(a); if (o < 0) throw new Error(`lit miss 0x${a.toString(16)} idx=${_cur}`); return litDV.getUint32(o, true); } return mem.getUint32(a - SCRATCH, true); };
  const rdf64 = (a: number): number => { a = a >>> 0; if (a < SCRATCH) { const o = litOffset(a); if (o < 0) throw new Error(`lit miss 0x${a.toString(16)} idx=${_cur}`); return litDV.getFloat64(o, true); } return mem.getFloat64(a - SCRATCH, true); };
  const wru32 = (a: number, v: number) => mem.setUint32(a - SCRATCH, v >>> 0, true);
  const wrf64 = (a: number, v: number) => mem.setFloat64(a - SCRATCH, v, true);

  const R = new Float64Array(16), Dr = new Float64Array(32);
  let N = false, Z = false, C = false, Vf = false;
  const cond = (cc: number): boolean => {
    switch (cc) {
      case 0: return Z; case 1: return !Z; case 2: return C; case 3: return !C; case 4: return N;
      case 5: return !N; case 6: return Vf; case 7: return !Vf; case 8: return C && !Z; case 9: return (!C) || Z;
      case 10: return N === Vf; case 11: return N !== Vf; case 12: return (!Z) && (N === Vf); case 13: return Z || (N !== Vf);
      default: return true;
    }
  };
  const u32 = (x: number): number => x >>> 0;

  let _p = 0;
  const rvar = (): number => { let r = 0, s = 1, b: number; do { b = OPBYTES[_p++]; r += (b & 0x7f) * s; s *= 128; } while (b & 0x80); return r; };
  const unzz = (z: number): number => (z % 2 === 0) ? z / 2 : -(z + 1) / 2;
  const PK = new Int32Array(NI * 8), PA = new Int32Array(NI * 8), PB = new Int32Array(NI * 8), PC = new Int32Array(NI * 8);
  for (let idx = 0; idx < NI; idx++) {
    _p = OPBYTEOFF[idx]; const cnt = OPCNT[idx]; const base = idx * 8;
    for (let j = 0; j < cnt; j++) {
      const tag = OPBYTES[_p++]; const kind = tag >> 5;
      if (kind === 0 || kind === 1) { PK[base + j] = kind; PA[base + j] = tag & 0x1f; }
      else if (kind === 2) { PK[base + j] = 2; PA[base + j] = unzz(rvar()); }
      else { PK[base + j] = 3; PA[base + j] = rvar() - 1; PB[base + j] = unzz(rvar()); PC[base + j] = rvar() - 1; }
    }
  }
  const opK = new Int32Array(8), opA = new Int32Array(8), opB = new Int32Array(8), opC = new Int32Array(8);
  function decodeOps(idx: number): void {
    const cnt = OPCNT[idx]; const base = idx * 8;
    for (let j = 0; j < cnt; j++) { opK[j] = PK[base + j]; opA[j] = PA[base + j]; opB[j] = PB[base + j]; opC[j] = PC[base + j]; }
  }
  const tf = new Float64Array(1); const tu = new Uint32Array(tf.buffer);
  const K_DREG = 1, K_REG = 0;

  const unitOut = new Float64Array(4);
  function runUnit(root: number): Float64Array {
    R.fill(0); Dr.fill(0); R[0] = FEAT; R[1] = ACC; R[13] = STK;
    wrf64(ACC, 0); wrf64(ACC + 8, 0); wrf64(ACC + 16, 0); wrf64(ACC + 24, 0);
    N = Z = C = Vf = false; let fpa = 0, fpb = 0;
    let idx = root;
    while (idx >= 0) {
      _cur = idx;
      R[15] = (IADDR[idx] + 4) & ~3;
      const cc = CCc[idx];
      if (cc !== 14 && !cond(cc)) { idx = NEXT[idx]; continue; }
      decodeOps(idx);
      const o = OPc[idx], cnt = OPCNT[idx], sf = (FLc[idx] & 1) !== 0, wb = (FLc[idx] & 2) !== 0;
      let nx = NEXT[idx];
      switch (o) {
        case 1: {
          unitOut[0] = rdf64(ACC); unitOut[1] = rdf64(ACC + 8);
          unitOut[2] = rdf64(ACC + 16); unitOut[3] = rdf64(ACC + 24);
          return unitOut;
        }
        case 2: nx = TARGET[idx]; break;
        case 3: { nx = (R[opA[0]] === 0) ? TARGET[idx] : NEXT[idx]; break; }
        case 4: { nx = (R[opA[0]] !== 0) ? TARGET[idx] : NEXT[idx]; break; }
        case 0: case 31: break;
        case 5:
          if (fpa !== fpa || fpb !== fpb) { N = false; Z = false; C = true; Vf = true; }
          else if (fpa === fpb) { N = false; Z = true; C = true; Vf = false; }
          else if (fpa < fpb) { N = true; Z = false; C = false; Vf = false; }
          else { N = false; Z = false; C = true; Vf = false; } break;
        case 6: fpa = Dr[opA[0]]; fpb = Dr[opA[1]]; break;
        case 7: { Dr[opA[0]] = rdf64(R[opA[1]] + opB[1]); break; }
        case 8: { wrf64(R[opA[1]] + opB[1], Dr[opA[0]]); break; }
        case 9: { let a = R[opA[0]]; for (let j = 1; j < cnt; j++) { Dr[opA[j]] = rdf64(a); a += 8; } if (wb) R[opA[0]] = a; break; }
        case 10: { let a = R[opA[0]]; for (let j = 1; j < cnt; j++) { wrf64(a, Dr[opA[j]]); a += 8; } if (wb) R[opA[0]] = a; break; }
        case 11: Dr[opA[0]] = Dr[opA[1]] + Dr[opA[2]]; break;
        case 12: Dr[opA[0]] = Dr[opA[1]] - Dr[opA[2]]; break;
        case 13: Dr[opA[0]] = Dr[opA[1]] * Dr[opA[2]]; break;
        case 14: { tf[0] = Dr[opA[1]]; const a0 = tu[0], a1 = tu[1]; tf[0] = Dr[opA[2]]; tu[0] = a0 | tu[0]; tu[1] = a1 | tu[1]; Dr[opA[0]] = tf[0]; break; }
        case 15: {
          if (cnt === 2 && opK[0] === K_DREG && opK[1] === K_DREG) Dr[opA[0]] = Dr[opA[1]];
          else if (cnt === 3 && opK[0] === K_REG && opK[1] === K_REG && opK[2] === K_DREG) { tf[0] = Dr[opA[2]]; R[opA[0]] = tu[0]; R[opA[1]] = tu[1]; }
          else if (cnt === 3 && opK[0] === K_DREG) { tu[0] = u32(R[opA[1]]); tu[1] = u32(R[opA[2]]); Dr[opA[0]] = tf[0]; }
          break;
        }
        case 16: { let a = R[opA[0]]; for (let j = 1; j < cnt; j++) { R[opA[j]] = rdu32(a); a += 4; } if (wb) R[opA[0]] = a; break; }
        case 17: { let a = R[opA[0]]; for (let j = 1; j < cnt; j++) { wru32(a, R[opA[j]]); a += 4; } if (wb) R[opA[0]] = a; break; }
        case 18: { const v = u32(R[opA[1]]); R[opA[0]] = (v === 0 ? 32 : Math.clz32(v)); break; }
        case 19: {
          const rd = opA[0]; let v: number, sh: number;
          if (cnt === 2) { v = R[rd]; sh = (opK[1] === 2) ? opA[1] : R[opA[1]]; } else { v = R[opA[1]]; sh = (opK[2] === 2) ? opA[2] : R[opA[2]]; }
          const res = u32(v) >>> sh; if (sf) { Z = (res === 0); N = (res & 0x80000000) !== 0; } R[rd] = res; break;
        }
        case 20: case 21: {
          const rd = opA[0]; const a = (cnt === 3) ? R[opA[1]] : R[rd]; const bj = cnt - 1; const b = (opK[bj] === 2) ? opA[bj] : R[opA[bj]];
          const res = u32((o === 20) ? (u32(a) | u32(b)) : (u32(a) & u32(b))); if (sf) { Z = (res === 0); N = (res & 0x80000000) !== 0; } R[rd] = res; break;
        }
        case 22: { let a = R[opA[1]] + opB[1]; if (opC[1] >= 0) a += R[opC[1]]; R[opA[0]] = rdu32(a); break; }
        case 23: { const a = R[opA[2]] + opB[2]; R[opA[0]] = rdu32(a); R[opA[1]] = rdu32(a + 4); break; }
        case 24: { wru32(R[opA[1]] + opB[1], R[opA[0]]); break; }
        case 25: { const a = R[opA[2]] + opB[2]; wru32(a, R[opA[0]]); wru32(a + 4, R[opA[1]]); break; }
        case 26: case 27: {
          const rd = opA[0]; let a: number, b: number;
          if (o === 27) { a = (cnt === 3) ? R[opA[1]] : R[rd]; const bj = cnt - 1; b = (opK[bj] === 2) ? opA[bj] : R[opA[bj]]; }
          else { if (cnt === 2) { a = R[rd]; b = (opK[1] === 2) ? opA[1] : R[opA[1]]; } else { a = R[opA[1]]; b = (opK[2] === 2) ? opA[2] : R[opA[2]]; } }
          let res: number;
          if (o === 27) { res = (u32(a) - u32(b)); if (sf) { const r = u32(res); Z = (r === 0); N = (r & 0x80000000) !== 0; C = (u32(a) >= u32(b)); } }
          else { res = a + b; if (sf) { const r = u32(res); Z = (r === 0); N = (r & 0x80000000) !== 0; C = (res > 0xffffffff); } }
          R[rd] = u32(res); break;
        }
        case 28: { const rd = opA[0]; const v = (opK[1] === 2) ? opA[1] : R[opA[1]]; if (sf) { const r = u32(v); Z = (r === 0); N = (r & 0x80000000) !== 0; } R[rd] = u32(v); break; }
        case 29: { R[opA[0]] = u32(R[15] + opA[1]); break; }
        case 30: { const a = R[opA[0]]; const b = (opK[1] === 2) ? opA[1] : R[opA[1]]; const res = u32(u32(a) - u32(b)); Z = (res === 0); N = (res & 0x80000000) !== 0; C = (u32(a) >= u32(b)); break; }
        default: break;
      }
      idx = nx;
    }
    unitOut[0] = rdf64(ACC); unitOut[1] = rdf64(ACC + 8);
    unitOut[2] = rdf64(ACC + 16); unitOut[3] = rdf64(ACC + 24);
    return unitOut;
  }

  const f32 = new Float32Array(1);

  function classify(feats: ArrayLike<number | null>): number[] {
    for (let i = 0; i < 182; i++) {
      const v = feats[i];
      if (v === null || v === undefined || v !== v) { mem.setUint32(FEAT + i * 8 - SCRATCH, 0xFFFFFFFF, true); mem.setUint32(FEAT + i * 8 + 4 - SCRATCH, 0xFFFFFFFF, true); }
      else { f32[0] = v; wrf64(FEAT + i * 8, f32[0]); }
    }
    const s = [0, 0, 0, 0];
    for (let k = 0; k < 63; k++) { const m = runUnit(ir.meta.units[k].root); s[0] += m[0]; s[1] += m[1]; s[2] += m[2]; s[3] += m[3]; }
    const mx = Math.max(s[0], s[1], s[2], s[3]);
    const e = s.map(x => Math.exp(x - mx)); const sum = e[0] + e[1] + e[2] + e[3];
    return e.map(x => x / sum);
  }
  return { classify };
}
