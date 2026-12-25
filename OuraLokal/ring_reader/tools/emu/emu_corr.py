import json, struct, sys, time
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import emu as E
from emu import Emu, symbols
from unicorn import *
from unicorn.arm_const import *
S = os.environ.get('BREATH_DIR', '.')

_orig_import = Emu._import
def _import(self, name):
    uc = self.uc; r = lambda i: uc.reg_read(UC_ARM_REG_R0 + i)
    if name in ('_Znwj', 'malloc', '_Znaj'):
        p = self.alloc(b'\0' * max(4, r(0))); uc.reg_write(UC_ARM_REG_R0, p); self.calls.append(name); return
    if name in ('_ZdlPv', 'free', '_ZdaPv', '_ZdlPvj'): self.calls.append(name); return
    if name in ('memcpy', 'memmove', '__aeabi_memcpy', '__aeabi_memmove', '__aeabi_memcpy4', '__aeabi_memmove4'):
        uc.mem_write(r(0), bytes(uc.mem_read(r(1), r(2)))); self.calls.append(name); return
    import math, struct as st
    f2i = lambda f: st.unpack('<I', st.pack('<f', f))[0]; i2f = lambda i: st.unpack('<f', st.pack('<I', i & 0xffffffff))[0]
    d2i = lambda d: st.unpack('<II', st.pack('<d', d)); i2d = lambda lo, hi: st.unpack('<d', st.pack('<II', lo & 0xffffffff, hi & 0xffffffff))[0]
    F1 = {'roundf': lambda x: float(math.floor(abs(x) + 0.5)) * (1 if x >= 0 else -1), 'floorf': math.floor, 'ceilf': math.ceil, 'sqrtf': math.sqrt,
          'fabsf': abs, 'expf': math.exp, 'logf': math.log, 'truncf': math.trunc, 'log10f': math.log10, 'log2f': math.log2}
    if name in F1:
        x = i2f(r(0)); uc.reg_write(UC_ARM_REG_R0, f2i(F1[name](x))); self.calls.append(name); return
    if name in ('powf', 'fmodf', 'fminf', 'fmaxf', 'atan2f'):
        a, b = i2f(r(0)), i2f(r(1)); fn = {'powf': math.pow, 'fmodf': math.fmod, 'fminf': min, 'fmaxf': max, 'atan2f': math.atan2}[name]
        uc.reg_write(UC_ARM_REG_R0, f2i(fn(a, b))); self.calls.append(name); return
    D1 = {'round': lambda x: float(math.floor(abs(x) + 0.5)) * (1 if x >= 0 else -1), 'floor': math.floor, 'ceil': math.ceil, 'sqrt': math.sqrt, 'fabs': abs, 'exp': math.exp, 'log': math.log, 'trunc': math.trunc}
    if name in D1:
        x = i2d(r(0), r(1)); lo, hi = d2i(D1[name](x)); uc.reg_write(UC_ARM_REG_R0, lo); uc.reg_write(UC_ARM_REG_R1, hi); self.calls.append(name); return
    if name == 'qsort':
        base, n, size = r(0), r(1), r(2)
        if size != 4: raise RuntimeError('qsort: nur 4-Byte-Elemente (Vergleicher als int32 aufsteigend angenommen)')
        vals = list(st.unpack(f'<{n}i', bytes(uc.mem_read(base, n * 4)))); vals.sort()
        uc.mem_write(base, st.pack(f'<{n}i', *vals)); self.calls.append(name); return
    if name in ('lroundf', 'lrintf'):
        x = i2f(r(0)); v = int(math.floor(abs(x) + 0.5)) * (1 if x >= 0 else -1) if name == 'lroundf' else int(round(x))
        uc.reg_write(UC_ARM_REG_R0, v & 0xffffffff); self.calls.append(name); return
    if name in ('lround', 'lrint'):
        x = i2d(r(0), r(1)); v = int(math.floor(abs(x) + 0.5)) * (1 if x >= 0 else -1) if name == 'lround' else int(round(x))
        uc.reg_write(UC_ARM_REG_R0, v & 0xffffffff); self.calls.append(name); return
    if name in ('pow', 'fmod'):
        a = i2d(r(0), r(1)); b = i2d(r(2), r(3)); lo, hi = d2i((math.pow if name == 'pow' else math.fmod)(a, b)); uc.reg_write(UC_ARM_REG_R0, lo); uc.reg_write(UC_ARM_REG_R1, hi); self.calls.append(name); return
    return _orig_import(self, name)
Emu._import = _import

def corrected_beats(night):
    e = Emu()

    STUB = e.STOP + 0x100
    e.uc.mem_write(STUB, b'\x70\x47')
    beats = []
    def on_stub(uc, address, size, user_data):
        if address != STUB: return
        r = [uc.reg_read(UC_ARM_REG_R0 + i) for i in range(4)]

        try: blob = bytes(uc.mem_read(r[1], 16))
        except Exception: blob = b''
        beats.append((r, blob, bytes(uc.mem_read(uc.reg_read(UC_ARM_REG_SP), 16))))
    e.uc.hook_add(UC_HOOK_CODE, on_stub, begin=STUB, end=STUB + 2)
    ibi = night['ibi']; amp = night['amp']; ts = night['ts']
    p_ts = e.alloc(b''.join(struct.pack('<Q', int(t)) for t in ts))
    p_ibi = e.alloc(b''.join(struct.pack('<H', min(65535, int(x))) for x in ibi))
    p_amp = e.alloc(b''.join(struct.pack('<H', min(65535, int(x or 0))) for x in amp))
    st = sorted(night['states']); we = sorted(night['wear'])
    p_sts = e.alloc(b''.join(struct.pack('<Q', int(t)) for t, _ in st) or b'\0' * 8)
    p_st = e.alloc(bytes(int(s) & 0xff for _, s in st) or b'\0')
    p_wts = e.alloc(b''.join(struct.pack('<Q', int(t)) for t, _ in we) or b'\0' * 8)
    p_wst = e.alloc(bytes(int(s) & 0xff for _, s in we) or b'\0')
    FN = symbols['ibi_correction_stateless'][0]
    t0 = time.time()
    e.call(FN, (0x1234, STUB | 1, p_ts, p_ibi), (p_amp, len(ibi), p_sts, p_st, len(st), p_wts, p_wst, len(we)), timeout_us=600_000_000)
    return beats, time.time() - t0, e

if __name__ == '__main__':
    inputs = json.load(open(f'{S}/breath_inputs.json'))
    k = sys.argv[1] if len(sys.argv) > 1 else next(iter(inputs))
    n = inputs[k]
    beats, dt, e = corrected_beats(n)
    print(f"{k}: roh {len(n['ibi'])} Beats → Handler-Aufrufe {len(beats)} in {dt:.1f}s; Importe: {sorted(set(e.calls))[:8]}")
    for r, blob, sp in beats[:4]:
        print('  regs', [hex(x) for x in r], 'struct@r1', blob.hex(), 'sp', sp.hex())
