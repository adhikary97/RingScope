"""Annotiert r2-Disassembly (Datei) mit aufgelösten PC-relativen Literalen (ldr rX,[lit]; add rX,pc) → Strings aus dem ELF."""
import re, sys
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emu import Emu
e = Emu()
def word(a):
    try: return int.from_bytes(bytes(e.uc.mem_read(a, 4)), 'little')
    except Exception: return None
def cstr(a):
    try:
        b = bytes(e.uc.mem_read(a, 64)); i = b.find(b'\0'); s = b[:i if i >= 0 else 64]
        return s.decode('latin1') if all(32 <= c < 127 for c in s) and len(s) > 0 else None
    except Exception: return None
lines = open(sys.argv[1]).read().splitlines()
out = []
pend = {}
for ln in lines:
    m = re.match(r'(0x[0-9a-f]+)\s+(.*)', ln);
    if not m: out.append(ln); continue
    addr = int(m.group(1), 16); ins = m.group(2)
    a = re.match(r'ldr(?:\.w)? (r\d+|sb|sl|fp|ip|lr), \[(0x[0-9a-f]+)\]', ins)
    if a: pend[a.group(1)] = word(int(a.group(2), 16))
    b = re.match(r'add (r\d+|sb|sl|fp|ip|lr), pc', ins)
    note = ''
    if b and b.group(1) in pend and pend[b.group(1)] is not None:
        tgt = (pend[b.group(1)] + addr + 4) & 0xffffffff
        s = cstr(tgt); note = f'   ; → {hex(tgt)}' + (f' "{s}"' if s else '')
    out.append(ln + note)
open(sys.argv[1].replace('.txt', '_annot.txt'), 'w').write('\n'.join(out))
print('annotiert:', sum(1 for l in out if '; →' in l), 'Literale')
