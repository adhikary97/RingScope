"""Krankheitserkennungs-Netz eager nachbauen (Dropout/BatchNorm ohne Skript-Verzweigung) → CoreML."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, torch.nn as nn, coremltools as ct
from user_profile import illness_kwargs
warnings.filterwarnings('ignore')
m = torch.jit.load(_os.path.join(_MODELS, "illness_detection_0_5_1.pt"), map_location='cpu'); m.eval()
sd = m._model_runner.trained_model.state_dict()

class Net(nn.Module):
    def __init__(s):
        super().__init__()
        s.layer1 = nn.Conv1d(8, 20, 8);  s.batchnorm1 = nn.BatchNorm1d(20)
        s.layer2 = nn.Conv1d(20, 10, 4); s.batchnorm2 = nn.BatchNorm1d(10)
        s.layer3 = nn.Linear(200, 20);   s.batchnorm3 = nn.BatchNorm1d(20)
        s.layer4 = nn.Linear(48, 400);   s.batchnorm4 = nn.BatchNorm1d(400)
        s.layer5 = nn.Linear(400, 320);  s.batchnorm5 = nn.BatchNorm1d(320)
        s.layer6 = nn.Linear(320, 1)
    def forward(s, x_scalar, x_ts):

        c = torch.relu(s.batchnorm1(s.layer1(x_ts)))
        c = torch.relu(s.batchnorm2(s.layer2(c)))
        f = torch.relu(s.batchnorm3(s.layer3(c.flatten(1))))
        comb = torch.cat([f, x_scalar, x_ts[:, :, 0], x_ts.std(-1), x_ts.mean(-1)], 1)
        x = torch.relu(s.batchnorm4(s.layer4(comb)))
        x = torch.relu(s.batchnorm5(s.layer5(x)))
        return torch.sigmoid(s.layer6(x))

net = Net().eval()
net.load_state_dict({k: v for k, v in sd.items()}, strict=False)
missing = [k for k in net.state_dict() if k not in sd and 'num_batches' not in k]
print('fehlende Gewichte:', missing or 'keine')

NAN = float('nan')
def col(vals, n=30):
    v = list(vals) + [NAN]*(n-len(vals)); return torch.tensor([[x] for x in v], dtype=torch.float32)
t = 9
d = dict(average_breath=col([12.0+0.2*i for i in range(t)]), average_heart_rate=col([53.0+0.5*i for i in range(t)]),
  lowest_heart_rate=col([47.0+0.3*i for i in range(t)]), average_hrv=col([59.0-0.5*i for i in range(t)]),
  temperature_deviation=col([0.05*(i%3-1) for i in range(t)]), sedentary_time=col([28000.0+100*i for i in range(t)]),
  resting_time=col([9000.0+50*i for i in range(t)]),
  cycle_phase=torch.tensor([[NAN]]), reason_for_no_cycle_phase=torch.tensor([[3.0]]),
  predicted_period_start=torch.tensor([[NAN]]), predicted_ovulation=torch.tensor([[NAN]]),
  **illness_kwargs(include_day=True),
  resting_hr_avg=torch.tensor([[52.0]]), resting_hr_dev=torch.tensor([[3.0]]), hrv_avg=torch.tensor([[58.0]]),
  hrv_dev=torch.tensor([[8.0]]), temperature_avg=torch.tensor([[0.0]]), temperature_dev=torch.tensor([[0.15]]),
  sedentary_activity_avg=torch.tensor([[28000.0]]), sedentary_activity_dev=torch.tensor([[2000.0]]))
with torch.no_grad(): sample = m._preprocessor(**d)
sc = torch.movedim(sample['scalar_feature_data'], 1, 0).float()
ts = torch.movedim(sample['time_series_feature_data'], 2, 0).float()
with torch.no_grad():
    ref = m._model_runner.trained_model(sc, ts)
    mine = net(sc, ts)
print(f'Nachbau vs Original: max|Δ| = {(mine-ref).abs().max().item():.3e}   (Original {ref.item():.6f})')

tw = torch.jit.trace(net, (sc, ts), check_trace=False)
ml = ct.convert(tw,
    inputs=[ct.TensorType(name='scalars', shape=tuple(sc.shape), dtype=np.float32),
            ct.TensorType(name='series', shape=tuple(ts.shape), dtype=np.float32)],
    outputs=[ct.TensorType(name='prob', dtype=np.float32)],
    minimum_deployment_target=ct.target.iOS15, compute_precision=ct.precision.FLOAT32, convert_to='mlprogram')
pr = ml.predict({'scalars': sc.numpy(), 'series': ts.numpy()})
print(f'CoreML vs Original: max|Δ| = {abs(float(np.asarray(pr["prob"]).flatten()[0]) - ref.item()):.3e}')
out = _os.path.join(_IOS, "illness_net.mlpackage")
ml.save(out); print('gespeichert:', out)
print('Netz-Eingabeformen:', tuple(sc.shape), tuple(ts.shape))
