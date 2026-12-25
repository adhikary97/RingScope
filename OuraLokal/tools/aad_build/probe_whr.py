"""AP-1 probe: whr_2_7_1.pt on synthetic 0x73 trace windows.
Trace triples are raw ring bytes: f0/f1 in BPM (50..210), strength 0..255.
  python3 probe_whr.py [--models DIR]"""
import argparse, os, warnings
import numpy as np, torch
from user_profile import whr_demo_list
warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument("--models", default=os.path.join(HERE, "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0"))
a = ap.parse_args()
m = torch.jit.load(os.path.join(a.models, "whr_2_7_1.pt"), map_location="cpu"); m.eval()
print("whr", m.version())
NW, W = 60, 12.0
def hr_true(s):
    mnt = s / 60
    if mnt < 3: return 68.0
    if mnt < 9: return 68.0 + 82.0 * min(1.0, (mnt - 3) / 2.5)
    return 150.0 - 70.0 * min(1.0, (mnt - 9) / 2.0)
def build(seed, strength, acm_hi):
    rng = np.random.default_rng(seed); ppg, acc, acm_t, acm_v = [], [], [], []
    for k in range(NW):
        s0 = k * W; hr = hr_true(s0); cad = 165.0 if 3 <= s0 / 60 < 9 else 0.0
        segs = [[s0, s0 + W, hr - 1.0, hr + 1.0, strength, 0.0]]
        if cad: segs.append([s0, s0 + W, cad, cad, 0.6 * strength, 0.0])
        while len(segs) < 5:
            f = rng.uniform(50, 210); segs.append([s0, s0 + W, f, f + rng.normal(0, 2), rng.uniform(0.03, 0.15) * strength, 0.0])
        ppg.append(segs[:5])
        asegs = [[s0, s0 + W, cad, cad, strength, 0.0], [s0, s0 + W, cad / 2, cad / 2, 0.5 * strength, 0.0]] if cad else []
        while len(asegs) < 5:
            f = rng.uniform(50, 210); asegs.append([s0, s0 + W, f, f, rng.uniform(0.02, 0.08) * strength, 0.0])
        acc.append(asegs[:5])
        for i in range(int(W)):
            acm_t.append(s0 + i); acm_v.append(float(acm_hi if cad else acm_hi * 0.05) + rng.normal(0, acm_hi * 0.01))
    return ppg, acc, acm_t, acm_v
T = lambda x: torch.tensor(x, dtype=torch.float32); demo = whr_demo_list()
best = None
for strength in (1.0, 64.0, 200.0):
    for acm_hi in (2500.0, 25.0):
        for act in (65535, 12):
            ppg, acc, acm_t, acm_v = build(42, strength, acm_hi)
            with torch.no_grad():
                o = m(T(ppg), T(acc), T(acm_v), T(acm_t), torch.tensor([act]), T(demo))
            ts, hr, x2, q = [t.reshape(-1).numpy() for t in o]
            truth = np.array([hr_true(t) for t in ts]); r = float(np.corrcoef(hr, truth)[0, 1]); mae = float(np.abs(hr - truth).mean())
            print(f"strength={strength:5.0f} acm_hi={acm_hi:6.0f} act={act:5d}: hr=({hr.min():5.1f},{hr.max():5.1f}) corr={r:6.3f} mae={mae:5.1f} q=({q.min():.2f},{q.max():.2f}) out2={x2.ravel()[0]:.3f}")
            if best is None or r > best[0]: best = (r, mae, strength, acm_hi, act, ts, hr, truth, q)
r, mae, strength, acm_hi, act, ts, hr, truth, q = best
idx = np.linspace(0, len(hr) - 1, 13).astype(int)
print(f"\nbest: strength={strength:.0f} acm_hi={acm_hi:.0f} act={act} corr={r:.3f} mae={mae:.1f}")
print("  truth:", np.round(truth[idx]).astype(int)); print("  pred :", np.round(hr[idx]).astype(int)); print("  q    :", np.round(q[idx], 2))
print("\nVERDICT whr:", "FEASIBLE" if r > 0.8 and mae < 12 else "NEEDS WORK (encoder runs, prediction not yet tracking the synthetic HR)")
