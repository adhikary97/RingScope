#!/usr/bin/env python3
"""Thumb-2 disassembler harness for libappecore.so score functions."""
import struct, sys
from capstone import *

LIB = _os.environ.get("LIBAPPECORE") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "native", "libappecore.so")

def load_elf(path):
    with open(path, "rb") as f:
        data = f.read()

    assert data[:4] == b"\x7fELF"
    e_shoff, = struct.unpack_from("<I", data, 0x20)
    e_shentsize, = struct.unpack_from("<H", data, 0x2e)
    e_shnum, = struct.unpack_from("<H", data, 0x30)
    e_shstrndx, = struct.unpack_from("<H", data, 0x32)
    secs = []
    for i in range(e_shnum):
        off = e_shoff + i*e_shentsize
        name, stype, flags, addr, offset, size, link, info, align, entsize = \
            struct.unpack_from("<IIIIIIIIII", data, off)
        secs.append(dict(name=name, addr=addr, offset=offset, size=size))

    shstr = secs[e_shstrndx]
    def sname(n):
        s = shstr["offset"]+n
        e = data.index(b"\0", s)
        return data[s:e].decode()
    for s in secs:
        s["nm"] = sname(s["name"])
    return data, secs

DATA, SECS = load_elf(LIB)

def vaddr_to_off(va):
    for s in SECS:
        if s["addr"] <= va < s["addr"]+s["size"] and s["offset"]:
            return s["offset"] + (va - s["addr"])
    raise ValueError(f"vaddr {va:#x} not in any section")

def read(va, n):
    o = vaddr_to_off(va)
    return DATA[o:o+n]

def read_f32(va):
    return struct.unpack("<f", read(va, 4))[0]

def read_f64(va):
    return struct.unpack("<d", read(va, 8))[0]

def read_u32(va):
    return struct.unpack("<I", read(va, 4))[0]

md = Cs(CS_ARCH_ARM, CS_MODE_THUMB)
md.detail = True

def lit_addr(ins):
    """If ins is a pc-relative literal load (vldr/ldr [pc,#N]), return target vaddr."""
    s = ins.op_str
    if "[pc," not in s:
        return None
    try:
        off = int(s.split("[pc,")[1].split("#")[1].split("]")[0], 0)
    except Exception:
        return None
    pc = (ins.address + 4) & ~3
    return pc + off

def disasm(va, size, show=True, lits=True):
    code = read(va, size)
    out = []
    for ins in md.disasm(code, va):
        out.append(ins)
        if show:
            note = ""
            if lits:
                la = lit_addr(ins)
                if la is not None:
                    try:
                        if ins.mnemonic.startswith("vldr"):
                            note = f"   ; ={read_f32(la):g}  @{la:#x}"
                        else:
                            note = f"   ; =0x{read_u32(la):x}({read_u32(la)})  @{la:#x}"
                    except Exception:
                        pass
            print(f"{ins.address:#08x}: {ins.mnemonic:8s} {ins.op_str}{note}")
    return out

if __name__ == "__main__":
    name = sys.argv[1] if len(sys.argv) > 1 else "afr100"
    funcs = {
        "afr100": (0x8b128, 0x120),
        "timing": (0xb9ac4, 0x190),
        "sleep":  (0xa3ba0, 0x668),
        "actraw": (0x896bc, 0x8b128-0x896bc),
        "readi":  (0xb2f70, 0x668),
    }
    va, size = funcs[name]
    if len(sys.argv) > 2:
        size = int(sys.argv[2], 0)
    print(f"=== {name} @ {va:#x} size {size:#x} ===")
    disasm(va, size)
