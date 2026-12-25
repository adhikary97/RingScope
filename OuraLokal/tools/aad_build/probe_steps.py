"""AP-1 probe: steps_motion_decoder_2_0_0 + step_counter_1_3_0 on synthetic 27-code windows + motion rows.
  python3 probe_steps.py [--models DIR]"""
import argparse, os, warnings
import numpy as np, torch
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
dec = torch.jit.load(os.path.join(a.models, "steps_motion_decoder_2_0_0.pt"), map_location="cpu"); dec.eval()
cnt = torch.jit.load(os.path.join(a.models, "step_counter_1_3_0.pt"), map_location="cpu"); cnt.eval()
print("decoder", dec.version(), "counter", cnt.version())
BITS = [10, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8, 9, 9, 9, 7, 8, 8, 8, 8]
PERM = [6, 7, 9, 10, 8, 5, 4, 0, 3, 1, 2]
N = 20; T0 = 1577919600000
ts = torch.tensor([T0 + 30000 * i for i in range(N)], dtype=torch.int64)
def run_dec(codes):
    with torch.no_grad(): return dec(ts, torch.tensor(codes, dtype=torch.float32))
rt0, rd0 = run_dec([[0] * 27 for _ in range(N)])
sens = np.zeros((27, 11))
for k in range(27):
    c = [[0] * 27 for _ in range(N)]
    for r in c: r[k] = (2 ** BITS[k] - 1) // 2
    _, rd = run_dec(c); sens[k] = (rd - rd0).abs().mean(0).numpy()
groups = {"trailer c0-2": range(0, 3), "fft-set-1 c3-10": range(3, 11), "fft-set-2 c11-18": range(11, 19), "fft-set-3 c19-26": range(19, 27)}
for g, rr in groups.items():
    print(f"  {g:18s} -> features " + ", ".join(f"c{k}->f{int(np.argmax(sens[k]))}" for k in rr if sens[k].max() > 0))
one_to_one = all(int((sens[k] > 0).sum()) == 1 for k in range(27))
print("  decoder is a per-code de-quantiser (each code drives exactly one feature):", one_to_one)
def motion_rows(sec, low, high, n=N * 3):
    return [[0, sec, 0, 0, 64, 1 if sec > 10 else 0, low, high] for _ in range(n)]
mo_ts = torch.tensor([T0 + 10000 * i for i in range(N * 3)], dtype=torch.int64)
res = {}
for label, lvl, mot in (("zero codes / no motion", 0.0, motion_rows(0, 0, 0)),
                        ("mid codes / no motion", 0.5, motion_rows(0, 0, 0)),
                        ("mid codes / walking motion", 0.5, motion_rows(25, 30, 5)),
                        ("high codes / walking motion", 0.75, motion_rows(28, 40, 20))):
    codes = [[int((2 ** b - 1) * lvl) for b in BITS] for _ in range(N)]
    rt, rd = run_dec(codes)
    with torch.no_grad(): _, out = cnt(rt, rd[:, PERM].contiguous(), mo_ts, torch.tensor(mot, dtype=torch.float32))
    st = out[:, 0]; tot = float(st[torch.isfinite(st)].sum()); res[label] = tot
    print(f"  {label:30s} steps/10min={tot:7.1f}  rows>0={int((st > 0).sum())}  nan={int(torch.isnan(st).sum())}")
ok = res["zero codes / no motion"] == 0 and res["mid codes / no motion"] == 0 and res["mid codes / walking motion"] > 100 and res["high codes / walking motion"] > res["mid codes / walking motion"]
print("\nVERDICT steps:", "FEASIBLE (motion-gated, code-driven, deterministic)" if ok else "NEEDS WORK")
