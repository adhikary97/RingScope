"""whr-UNet (UNetRegressor) → CoreML. Feste Fensterform 128×128×2 — der Rest bleibt TypeScript."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import json, warnings, numpy as np, torch, coremltools as ct
from user_profile import whr_demo_tensor
warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MODELS, "whr_2_7_1.pt"), map_location='cpu'); m.eval()
u = m.predictor.unet_model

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
demo = whr_demo_tensor()
with torch.no_grad():
    imgs, vecs, scal, _ = m.encoder(ppg, acc, torch.tensor(res), torch.tensor(tl), torch.tensor([65535]), demo)
scal_enc = m.predictor.encode_activity(scal)
print('Bild', tuple(imgs.shape), 'Vektoren', tuple(vecs.shape), 'Skalare', tuple(scal_enc.shape))

WIN = 16 * 8

img_w = imgs[:, :WIN, :].permute(2, 0, 1).unsqueeze(0).contiguous()
vec_w = vecs[:WIN, :].T.unsqueeze(0).contiguous()
sca_w = scal_enc.unsqueeze(0).contiguous()
print('Netz-Eingaben:', tuple(img_w.shape), tuple(vec_w.shape), tuple(sca_w.shape))
with torch.no_grad(): ref = u(img_w, vec_w, sca_w)
print('UNet-Ausgaben:', [tuple(x.shape) for x in ref])

class W_(torch.nn.Module):
    def __init__(s, n): super().__init__(); s.n = n
    def forward(s, i, v, c):
        a, b = s.n(i, v, c); return a, b
w = W_(u).eval()
tw = torch.jit.trace(w, (img_w, vec_w, sca_w), check_trace=False)
print('TRACE OK')
ml = ct.convert(tw,
                inputs=[ct.TensorType(name='image', shape=tuple(img_w.shape), dtype=np.float32),
                        ct.TensorType(name='vectors', shape=tuple(vec_w.shape), dtype=np.float32),
                        ct.TensorType(name='scalars', shape=tuple(sca_w.shape), dtype=np.float32)],
                outputs=[ct.TensorType(name='out', dtype=np.float32), ct.TensorType(name='prob', dtype=np.float32)],
                minimum_deployment_target=ct.target.iOS15,
                compute_precision=ct.precision.FLOAT32, convert_to='mlprogram')
pr = ml.predict({'image': img_w.numpy(), 'vectors': vec_w.numpy(), 'scalars': sca_w.numpy()})
d0 = np.abs(np.asarray(pr['out']).reshape(ref[0].shape) - ref[0].numpy()).max()
d1 = np.abs(np.asarray(pr['prob']).reshape(ref[1].shape) - ref[1].numpy()).max()
print(f'CoreML vs Torch:  max|Δ| out={d0:.3e}  prob={d1:.3e}')
out = _os.path.join(_IOS, "whr_unet.mlpackage")
ml.save(out); print('gespeichert:', out)
