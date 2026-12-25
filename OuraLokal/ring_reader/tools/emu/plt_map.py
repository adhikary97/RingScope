"""PLT-Veneers (ARM) → Zielsymbol auflösen und dis_act/*.txt annotieren."""
import struct, re, glob, sys
sys.path.insert(0, '.')
from emu import data, segs, symbols, got_names
inv = {}
for k, v in symbols.items():
    a = v[0] & ~1
    if a not in inv or len(k) < len(inv[a]): inv[a] = k
def file_off(vaddr):
    for off, va, fsz, msz in segs:
        if va <= vaddr < va + fsz: return off + (vaddr - va)
    return None
def rot_imm(x):
    imm = x & 0xff; rot = ((x >> 8) & 0xf) * 2
    return ((imm >> rot) | (imm << (32 - rot))) & 0xffffffff
def plt_target(addr):
    o = file_off(addr)
    if o is None: return None
    i0, i1, i2 = struct.unpack_from('<III', data, o)
    if (i0 & 0x0fff0000) != 0x028f0000: return None
    slot = addr + 8 + rot_imm(i0 & 0xfff)
    if (i1 & 0x0fff0000) == 0x028c0000: slot += rot_imm(i1 & 0xfff)
    if (i2 & 0x0ff00000) == 0x05b00000: slot += i2 & 0xfff
    name = got_names.get(slot)
    return name
def short(n):
    if n.startswith('_Z'):
        m = re.match(r'_Z(\d+)', n)
        if m: L = int(m.group(1)); return n[len(m.group(1)) + 2:len(m.group(1)) + 2 + L]
    return n
cache = {}
for f in glob.glob('dis_act/*.txt'):
    if f.endswith('_annot.txt') or f.endswith('_annot2.txt') or f.endswith('_list.txt'): continue
    out = []
    for l in open(f).read().splitlines():
        m = re.search(r'\bbl(x)? (0x[0-9a-f]+)', l)
        if m:
            t = int(m.group(2), 16)
            if t not in cache: cache[t] = plt_target(t) if 0x15e000 <= t < 0x168000 else inv.get(t)
            if cache[t]: l += '   ; ' + short(cache[t])
        m2 = re.search(r'\[(0x[0-9a-f]+)\]$', l.strip())
        out.append(l)
    open(f.replace('.txt', '_r.txt'), 'w').write('\n'.join(out))
print('annotiert:', len(glob.glob('dis_act/*_r.txt')))
