"""whr-Predictor (UNet) → CoreML. Der Encoder bleibt TypeScript, nur das Netz läuft nativ."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import json, warnings, numpy as np, torch, coremltools as ct
from user_profile import whr_demo_tensor
warnings.filterwarnings('ignore')
M = _os.path.join(_MODELS, "whr_2_7_1.pt")
m = torch.jit.load(M, map_location='cpu'); m.eval()

from synth.traces import synth_traces
d = synth_traces(seed=42)
win = {}
for r in d['traces']: win.setdefault((r['t'], r['flag']), []).extend(r['tri'])
keys = sorted([k for k in win if len(win[k]) == 5])
tp = sorted([k for k in keys if k[1] == 0]); ta = sorted([k for k in keys if k[1] == 1])
t0 = min(tp[0][0], ta[0][0]); W = 12.0
def build(ks):
    return torch.tensor([[[(k[0]-t0)/1000.0, (k[0]-t0)/1000.0+W, float(f0), float(f1), float(a), 0.0]
                          for (f0,f1,a) in win[k]] for k in ks], dtype=torch.float32)

ppg, acc = build(tp[:120]), build(ta[:120])
res, tl = [], []
for r in sorted(d['acm'], key=lambda x: x['t']):
    for i, v in enumerate(r['b']): res.append(float(v)); tl.append((r['t']-t0)/1000.0 + i)
res_t, tl_t = torch.tensor(res), torch.tensor(tl)
demo = whr_demo_tensor()

with torch.no_grad():
    imgs, vecs, scal, _dbg = m.encoder(ppg, acc, res_t, tl_t, torch.tensor([65535]), demo)
print('unet_images', tuple(imgs.shape), ' vectors', tuple(vecs.shape), ' scalars', tuple(scal.shape))

with torch.no_grad(): ref = m.predictor(imgs, vecs, scal)
print('Predictor-Ausgaben:', [tuple(x.shape) if torch.is_tensor(x) else type(x).__name__ for x in ref])

class W_(torch.nn.Module):
    def __init__(s, p): super().__init__(); s.p = p
    def forward(s, i, v, c):
        o = s.p(i, v, c)
        return o[0], o[1], o[3], o[4]
w = W_(m.predictor).eval()
try:
    tw = torch.jit.trace(w, (imgs, vecs, scal), check_trace=False)
    print('TRACE OK')
except Exception as e:
    print('TRACE FAIL:', repr(e)[:300]); raise SystemExit(1)

T = imgs.shape[1]
for flex in [True, False]:
    try:
        ishape = (imgs.shape[0], ct.RangeDim(8, 4096, default=T), imgs.shape[2]) if flex else tuple(imgs.shape)
        vshape = (ct.RangeDim(8, 4096, default=vecs.shape[0]), vecs.shape[1]) if flex else tuple(vecs.shape)
        ml = ct.convert(tw,
                        inputs=[ct.TensorType(name='images', shape=ishape, dtype=np.float32),
                                ct.TensorType(name='vectors', shape=vshape, dtype=np.float32),
                                ct.TensorType(name='scalars', shape=tuple(scal.shape), dtype=np.float32)],
                        outputs=[ct.TensorType(name=n, dtype=np.float32) for n in ['o0','o1','o3','o4']],
                        minimum_deployment_target=ct.target.iOS15,
                        compute_precision=ct.precision.FLOAT32, convert_to='mlprogram')
        pr = ml.predict({'images': imgs.numpy(), 'vectors': vecs.numpy(), 'scalars': scal.numpy()})
        d0 = np.abs(np.asarray(pr['o0']).reshape(ref[0].shape) - ref[0].numpy()).max()
        d1 = np.abs(np.asarray(pr['o1']).reshape(ref[1].shape) - ref[1].numpy()).max()
        print(f'CONVERT flex={flex} OK.  max|Δ| o0={d0:.3e}  o1={d1:.3e}')
        ml.save(_os.path.join(_IOS, "whr_unet.mlpackage"))
        print('  gespeichert: whr_unet.mlpackage')
        break
    except Exception as e:
        print(f'CONVERT flex={flex} FAIL:', repr(e)[:400])
