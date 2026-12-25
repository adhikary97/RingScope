"""Unicorn-Emulator für libappecore.so (ARM32/Thumb, VFP): lädt Segmente, löst PLT-Veneers über die Reloc-Tabelle auf,
implementiert externe Importe (memset, fmaf, __aeabi_*) in Python. Aufruf: call(addr, regs, stackargs) → Register/Speicher."""
import struct, math, re
from unicorn import *
from unicorn.arm_const import *

import os

LIB = os.environ.get('LIBAPPECORE') or os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                     '..', '..', '..', 'models', 'native', 'libappecore.so')
data = open(LIB, 'rb').read()

(e_phoff,) = struct.unpack_from('<I', data, 0x1c); (e_phentsize, e_phnum) = struct.unpack_from('<HH', data, 0x2a)
segs = []
for i in range(e_phnum):
    p_type, p_offset, p_vaddr, p_paddr, p_filesz, p_memsz, p_flags, p_align = struct.unpack_from('<IIIIIIII', data, e_phoff + i * e_phentsize)
    if p_type == 1: segs.append((p_offset, p_vaddr, p_filesz, p_memsz))

(e_shoff,) = struct.unpack_from('<I', data, 0x20); (e_shentsize, e_shnum, e_shstrndx) = struct.unpack_from('<HHH', data, 0x2e)
shdrs = [struct.unpack_from('<IIIIIIIIII', data, e_shoff + i * e_shentsize) for i in range(e_shnum)]
shstr = shdrs[e_shstrndx]
def secname(off):
    s = data[shstr[4] + off:]; return s[:s.index(b'\0')].decode()
sections = {secname(h[0]): h for h in shdrs}
dynsym = sections['.dynsym']; dynstr = sections['.dynstr']
symbols = {}
for i in range(dynsym[5] // 16):
    st_name, st_value, st_size, st_info, st_other, st_shndx = struct.unpack_from('<IIIBBH', data, dynsym[4] + i * 16)
    s = data[dynstr[4] + st_name:]; name = s[:s.index(b'\0')].decode()
    symbols[name] = (st_value, st_shndx)

got_names = {}
for sec in ('.rel.dyn', '.rel.plt'):
    if sec not in sections: continue
    h = sections[sec]
    for i in range(h[5] // 8):
        r_offset, r_info = struct.unpack_from('<II', data, h[4] + i * 8)
        typ = r_info & 0xff; symi = r_info >> 8
        if typ in (21, 22) and symi:
            st_name = struct.unpack_from('<I', data, dynsym[4] + symi * 16)[0]
            s = data[dynstr[4] + st_name:]; got_names[r_offset] = s[:s.index(b'\0')].decode()

PAGE = 0x1000
def align_down(x): return x & ~(PAGE - 1)
def align_up(x): return (x + PAGE - 1) & ~(PAGE - 1)

class Emu:
    def __init__(self):
        self.uc = Uc(UC_ARCH_ARM, UC_MODE_THUMB)
        uc = self.uc
        lo = min(align_down(v) for _, v, _, _ in segs); hi = max(align_up(v + m) for _, v, _, m in segs)
        uc.mem_map(lo, hi - lo)
        for off, vaddr, filesz, memsz in segs:
            uc.mem_write(vaddr, data[off:off + filesz])

        self.ext = {}
        for got, name in got_names.items():
            val, shndx = symbols.get(name, (0, 0))
            if val and shndx:
                uc.mem_write(got, struct.pack('<I', val))
            else:
                self.ext[got] = name

        self.STACK = 0x7ff00000; uc.mem_map(self.STACK - 0x100000, 0x100000)
        self.SCRATCH = 0x60000000; uc.mem_map(self.SCRATCH, 0x1000000)
        self.scratch_ptr = self.SCRATCH

        uc.reg_write(UC_ARM_REG_C1_C0_2, uc.reg_read(UC_ARM_REG_C1_C0_2) | (0xf << 20))
        uc.reg_write(UC_ARM_REG_FPEXC, 0x40000000)
        self.STOP = 0x7fff0000; uc.mem_map(self.STOP, PAGE)
        uc.mem_write(self.STOP, b'\x00\xbf' * 8)

        uc.hook_add(UC_HOOK_CODE, self._hook_code, begin=0x160000, end=0x168000)
        uc.hook_add(UC_HOOK_MEM_UNMAPPED, self._hook_unmapped)
        self.calls = []
    def alloc(self, b: bytes, align=16):
        p = (self.scratch_ptr + align - 1) & ~(align - 1); self.uc.mem_write(p, b); self.scratch_ptr = p + len(b); return p
    def _hook_unmapped(self, uc, access, address, size, value, user_data):

        return False
    def _hook_code(self, uc, address, size, user_data):

        if 0x160000 <= address < 0x168000 and size == 4:
            ins = struct.unpack_from('<I', uc.mem_read(address, 4))[0]
            if (ins & 0xfff00000) == 0xe5b00000 and ((ins >> 16) & 0xf) == 12 and ((ins >> 12) & 0xf) == 15:
                off = ins & 0xfff; ip = uc.reg_read(UC_ARM_REG_IP); got = ip + off
                name = self.ext.get(got)
                if name:
                    self._import(name); uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))
    def _import(self, name):
        uc = self.uc; r = lambda i: uc.reg_read(UC_ARM_REG_R0 + i)
        self.calls.append(name)
        if name == 'memset':
            uc.mem_write(r(0), bytes([r(1) & 0xff]) * r(2))
        elif name == 'fmaf':
            a = struct.unpack('<f', struct.pack('<I', r(0)))[0]; b = struct.unpack('<f', struct.pack('<I', r(1)))[0]; c = struct.unpack('<f', struct.pack('<I', r(2)))[0]

            res = struct.unpack('<f', struct.pack('<f', a * b + c))[0]
            uc.reg_write(UC_ARM_REG_R0, struct.unpack('<I', struct.pack('<f', res))[0])
        elif name in ('__aeabi_uidiv', '__aeabi_uidivmod'):
            a, b = r(0), r(1); q = a // b if b else 0; uc.reg_write(UC_ARM_REG_R0, q); uc.reg_write(UC_ARM_REG_R1, a - q * b if b else 0)
        elif name in ('__aeabi_idiv', '__aeabi_idivmod'):
            a, b = struct.unpack('<i', struct.pack('<I', r(0)))[0], struct.unpack('<i', struct.pack('<I', r(1)))[0]
            q = int(a / b) if b else 0; uc.reg_write(UC_ARM_REG_R0, q & 0xffffffff); uc.reg_write(UC_ARM_REG_R1, (a - q * b) & 0xffffffff)
        elif name == '__stack_chk_fail':
            raise RuntimeError('stack_chk_fail')
        else:
            raise RuntimeError(f'Import nicht implementiert: {name}')
    def call(self, addr, regs=(), stack=(), timeout_us=60_000_000):
        uc = self.uc
        sp = self.STACK - 0x1000
        sp -= 4 * len(stack); sp &= ~7
        for i, v in enumerate(stack): uc.mem_write(sp + 4 * i, struct.pack('<I', v & 0xffffffff))
        uc.reg_write(UC_ARM_REG_SP, sp)
        for i, v in enumerate(regs): uc.reg_write(UC_ARM_REG_R0 + i, v & 0xffffffff)
        uc.reg_write(UC_ARM_REG_LR, self.STOP | 1)
        self.calls = []
        uc.emu_start(addr | 1, self.STOP, timeout=timeout_us)
        return uc.reg_read(UC_ARM_REG_R0)

if __name__ == '__main__':
    e = Emu()
    f = symbols['_Z25met_times_10_to_eq_meterst'][0]
    print('eq_meters(40) =', e.call(f, (40,)), '(erwartet 67)', '| eq_meters(20) =', e.call(f, (20,)), '(erwartet 7)')
    print('externe Importe im GOT:', sorted(set(e.ext.values()))[:12], '…', len(e.ext))
