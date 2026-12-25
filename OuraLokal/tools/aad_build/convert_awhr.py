"""awhr_imputation_1_2_0 → CoreML.

Nur das NETZ (`impute_net`: BiLSTM 2 Lagen × 72 + fc 144→144→72→36→1) wandert nach
CoreML. Vor-/Nachbereitung (10-s-Resampling, Merge mit Stepmotion, MinMax,
nan_to_num, Lücken-Segmente) wird in TypeScript nachgebaut — wie bei AAD/SleepNet.

Das gescriptete Modul lässt sich nicht tracen (`__contains__`), deshalb wird das
Netz in reinem PyTorch nachgebaut und mit den ORIGINAL-Gewichten geladen; die
Gleichheit wird gegen das Original geprüft, bevor konvertiert wird.

Eingang:  [1, N, 13] float32   (N = 10-s-Bins, 13 Features)
Ausgang:  [1, N, 1]  float32   (imputierte HF je Bin)
"""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
import coremltools as ct
warnings.filterwarnings("ignore")

SRC = _os.path.join(_MODELS, "awhr_imputation_1_2_0.pt")
OUT = _os.path.join(_WORK, "awhr_impute.mlpackage")

orig = torch.jit.load(SRC, map_location="cpu"); orig.eval()
src = orig.impute_net

class ImputeNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.lstm = nn.LSTM(13, 72, num_layers=2, bidirectional=True, batch_first=True)
        self.fc1 = nn.Linear(144, 144)
        self.fc2 = nn.Linear(144, 72)
        self.fc3 = nn.Linear(72, 36)
        self.fc4 = nn.Linear(36, 1)

    def forward(self, x):
        out, _ = self.lstm(x)
        out = F.relu(self.fc1(out))
        out = F.relu(self.fc2(out))
        out = F.relu(self.fc3(out))
        return self.fc4(out)

net = ImputeNet().eval()
net.lstm.load_state_dict(src.lstm.state_dict())
for nm in ("fc1", "fc2", "fc3", "fc4"):
    getattr(net, nm).load_state_dict(getattr(src, nm).state_dict())

torch.manual_seed(0)
x = torch.randn(97, 13, dtype=torch.float32)
with torch.no_grad():
    ref = src(x).reshape(-1)
    got = net(x.unsqueeze(0)).reshape(-1)
d = float((ref - got).abs().max())
print(f"max|Δ| Nachbau vs Original: {d:.3e}")
assert d < 1e-4, "Nachbau weicht ab — Abbruch"

traced = torch.jit.trace(net, torch.zeros((1, 64, 13), dtype=torch.float32), check_trace=False)
ml = ct.convert(
    traced,
    inputs=[ct.TensorType(name="x", shape=(1, ct.RangeDim(8, 8640), 13), dtype=np.float32)],
    outputs=[ct.TensorType(name="whr", dtype=np.float32)],
    convert_to="mlprogram",
    minimum_deployment_target=ct.target.iOS15,
)
ml.save(OUT)
print("gespeichert:", OUT)
