"""Krankheitserkennungs-Netz → CoreML. Vor-/Nachbearbeitung bleibt TypeScript."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, coremltools as ct
from user_profile import illness_kwargs
warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MODELS, "illness_detection_0_5_1.pt"), map_location='cpu'); m.eval()
NAN = float('nan')
def col(vals, n=30):
    v = list(vals) + [NAN]*(n-len(vals))
    return torch.tensor([[x] for x in v], dtype=torch.float32)
tage = 9
d = dict(
  average_breath=col([12.0+0.2*i for i in range(tage)]),
  average_heart_rate=col([53.0+0.5*i for i in range(tage)]),
  lowest_heart_rate=col([47.0+0.3*i for i in range(tage)]),
  average_hrv=col([59.0-0.5*i for i in range(tage)]),
  temperature_deviation=col([0.05*(i%3-1) for i in range(tage)]),
  sedentary_time=col([28000.0+100*i for i in range(tage)]),
  resting_time=col([9000.0+50*i for i in range(tage)]),
  cycle_phase=torch.tensor([[NAN]]), reason_for_no_cycle_phase=torch.tensor([[3.0]]),
  predicted_period_start=torch.tensor([[NAN]]), predicted_ovulation=torch.tensor([[NAN]]),
  **illness_kwargs(),
  day_of_week=torch.tensor([[4.0]]),
  resting_hr_avg=torch.tensor([[52.0]]), resting_hr_dev=torch.tensor([[3.0]]),
  hrv_avg=torch.tensor([[58.0]]), hrv_dev=torch.tensor([[8.0]]),
  temperature_avg=torch.tensor([[0.0]]), temperature_dev=torch.tensor([[0.15]]),
  sedentary_activity_avg=torch.tensor([[28000.0]]), sedentary_activity_dev=torch.tensor([[2000.0]]))

with torch.no_grad(): sample = m._preprocessor(**d)
print('Vorverarbeitung liefert:')
for k, v in sample.items(): print(f'   {k}: {tuple(v.shape)}  {v.dtype}')

sc = torch.movedim(sample['scalar_feature_data'], 1, 0).to(torch.float32)
ts = torch.movedim(sample['time_series_feature_data'], 2, 0).to(torch.float32)
print('Netz-Eingaben:', tuple(sc.shape), tuple(ts.shape))
net = m._model_runner.trained_model
with torch.no_grad(): ref = net(sc, ts)
print('Netz-Ausgabe:', tuple(ref.shape), ref.flatten()[:4].tolist())

class W_(torch.nn.Module):
    def __init__(s, n): super().__init__(); s.n = n
    def forward(s, a, b): return s.n(a, b)
w = W_(net).eval()
tw = torch.jit.trace(w, (sc, ts), check_trace=False)
print('TRACE OK')
ml = ct.convert(tw,
    inputs=[ct.TensorType(name='scalars', shape=tuple(sc.shape), dtype=np.float32),
            ct.TensorType(name='series', shape=tuple(ts.shape), dtype=np.float32)],
    outputs=[ct.TensorType(name='logit', dtype=np.float32)],
    minimum_deployment_target=ct.target.iOS15,
    compute_precision=ct.precision.FLOAT32, convert_to='mlprogram')
pr = ml.predict({'scalars': sc.numpy(), 'series': ts.numpy()})
dd = np.abs(np.asarray(pr['logit']).reshape(ref.shape) - ref.numpy()).max()
print(f'CoreML vs Torch: max|Δ| = {dd:.3e}')
out = _os.path.join(_IOS, "illness_net.mlpackage")
ml.save(out); print('gespeichert:', out)
