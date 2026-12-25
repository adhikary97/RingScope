"""AP-5: rewrite TorchScript .pt archives so every inner zip member carries a neutral timestamp
(2020-01-01 00:00) and no zip comment, preserving member names, order, method (stored) and bytes.
Verifies each rewritten archive by loading it with torch and comparing all parameters/buffers with
the original (bit-exact). Usage:
  python3 normalize_pt_timestamps.py [--dry-run] PT_OR_DIR...
"""
import argparse, os, sys, shutil, tempfile, zipfile
import torch, warnings
warnings.filterwarnings("ignore")
NEUTRAL = (2020, 1, 1, 0, 0, 0)

def rewrite(src, dst):
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w", allowZip64=True) as zout:
        for info in zin.infolist():
            data = zin.read(info.filename)
            ni = zipfile.ZipInfo(info.filename, date_time=NEUTRAL)
            ni.compress_type = info.compress_type; ni.external_attr = info.external_attr; ni.create_system = info.create_system
            ni.flag_bits = info.flag_bits & ~0x8
            zout.writestr(ni, data)
        zout.comment = b""

def same_tensors(a, b):
    """Bit-exact comparison of every parameter/buffer (NaN-safe: compares raw bytes)."""
    pa = dict(list(a.named_parameters()) + list(a.named_buffers())); pb = dict(list(b.named_parameters()) + list(b.named_buffers()))
    if pa.keys() != pb.keys(): return False
    for k in pa:
        x, y = pa[k].detach().contiguous(), pb[k].detach().contiguous()
        if x.shape != y.shape or x.dtype != y.dtype or x.numpy().tobytes() != y.numpy().tobytes(): return False
    return True

def stamps(path):
    with zipfile.ZipFile(path) as z: return sorted({i.date_time for i in z.infolist()})

ap = argparse.ArgumentParser(); ap.add_argument("paths", nargs="+"); ap.add_argument("--dry-run", action="store_true")
a = ap.parse_args()
files = []
for p in a.paths:
    if os.path.isdir(p): files += [os.path.join(r, f) for r, _, fs in os.walk(p) for f in fs if f.endswith(".pt")]
    elif p.endswith(".pt"): files.append(p)
bad = 0
for f in sorted(files):
    before = stamps(f)
    if before == [NEUTRAL]: print(f"skip  {f} (already neutral)"); continue
    tmp = tempfile.mktemp(suffix=".pt")
    rewrite(f, tmp)
    try:
        m0 = torch.jit.load(f, map_location="cpu"); m1 = torch.jit.load(tmp, map_location="cpu")
        ok = same_tensors(m0, m1) and stamps(tmp) == [NEUTRAL]
    except Exception as e:
        ok = False; print("   load error:", str(e)[:120])
    if ok and not a.dry_run: shutil.move(tmp, f)
    elif os.path.exists(tmp): os.remove(tmp)
    print(f"{'OK  ' if ok else 'FAIL'}  {os.path.relpath(f)}  stamps {before[0]}..{before[-1]} -> {NEUTRAL[:3]}  {'(dry run)' if a.dry_run else ''}")
    bad += 0 if ok else 1
sys.exit(1 if bad else 0)
