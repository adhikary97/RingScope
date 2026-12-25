"""Segmentation-CNN → CoreML (reiner Nachbau, kein Control-Flow):  merged[T,48] → prob[T]."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, torch.nn as nn, torch.nn.functional as Fn, coremltools as ct
warnings.filterwarnings("ignore")
BASE = _os.path.join(_WORK, "aad")

m = torch.jit.load(BASE + "/automatic_activity_detection_3_1_12.pt", map_location="cpu"); m.eval()
ref = torch.load(BASE + "/ref.pt")
merged = ref["merged"].float(); seg_prob_ref = ref["seg_prob"].float()
T = merged.shape[0]

FEAT_IDX = torch.tensor([1,30,3,4,5,6,7,8,9,12,13,14,15,16,17,18,19,20,47,31,32,33,40,41,42,43,44,45,46], dtype=torch.long)
P = dict(m.segmentation.activity_transition_predictor.named_parameters())
B = dict(m.segmentation.activity_transition_predictor.named_buffers())
CB = "features_extractor.conv1d_feature_extractor.conv1d_block."

class SegNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.bn_in = nn.BatchNorm1d(29)
        self.conv0 = nn.Conv1d(29,16,7,padding=0);  self.bn0 = nn.BatchNorm1d(16)
        self.conv1 = nn.Conv1d(16,32,5,padding=0);  self.bn1 = nn.BatchNorm1d(32)
        self.conv2 = nn.Conv1d(32,64,3,padding=0);  self.bn2 = nn.BatchNorm1d(64)
        self.conv3 = nn.Conv1d(64,128,3,padding=0); self.bn3 = nn.BatchNorm1d(128)
        self.fc0 = nn.Linear(128,128); self.fc1 = nn.Linear(128,128)
        self.fc2 = nn.Linear(128,128); self.fc3 = nn.Linear(128,1)
        self.register_buffer("idx", FEAT_IDX)
    def _cv(self, x, conv, k):
        p = k // 2
        return conv(Fn.pad(x, (p, p), mode="reflect"))
    def forward(self, merged):
        x = merged.index_select(1, self.idx)
        x = x.unsqueeze(0).permute(0,2,1)
        x = self.bn_in(x)
        x = self.bn0(Fn.gelu(self._cv(x, self.conv0, 7)))
        x = self.bn1(Fn.gelu(self._cv(x, self.conv1, 5)))
        x = self.bn2(Fn.gelu(self._cv(x, self.conv2, 3)))
        x = self.bn3(Fn.gelu(self._cv(x, self.conv3, 3)))
        x = x.permute(0,2,1)
        x = Fn.leaky_relu(self.fc0(x), 0.01)
        x = Fn.leaky_relu(self.fc1(x), 0.01)
        x = Fn.leaky_relu(self.fc2(x), 0.01)
        x = torch.sigmoid(self.fc3(x))
        return x.squeeze(-1).squeeze(0)

def bn_load(dst, pre):
    dst.weight.data = P[pre+".weight"]; dst.bias.data = P[pre+".bias"]
    dst.running_mean.data = B[pre+".running_mean"]; dst.running_var.data = B[pre+".running_var"]
def cv_load(dst, pre):
    dst.weight.data = P[pre+".weight"]; dst.bias.data = P[pre+".bias"]

net = SegNN().eval()
bn_load(net.bn_in, "features_extractor.batch_norm_features")
for i,(cv,bn) in enumerate([(net.conv0,net.bn0),(net.conv1,net.bn1),(net.conv2,net.bn2),(net.conv3,net.bn3)]):
    cv_load(cv, CB+f"conv1d_feature_extractor_{i}"); bn_load(bn, CB+f"conv1d_feature_extractor_bn_{i}")
for dst,src in [(net.fc0,"fc.mlp.0"),(net.fc1,"fc.mlp.3"),(net.fc2,"fc.mlp.6"),(net.fc3,"fc.mlp.9")]:
    dst.weight.data = P[src+".weight"]; dst.bias.data = P[src+".bias"]

with torch.no_grad():
    p = net(merged)
d = (p - seg_prob_ref).abs().max().item()
print(f"Nachbau vs ref seg_prob  max|Δ| = {d:.3e}")
assert d < 1e-4, "Nachbau reproduziert seg_prob nicht!"

traced = torch.jit.trace(net, merged)
Trange = ct.RangeDim(lower_bound=10, upper_bound=2880, default=T)
mlmodel = ct.convert(traced,
    inputs=[ct.TensorType(name="merged", shape=(Trange, 48), dtype=np.float32)],
    outputs=[ct.TensorType(name="prob", dtype=np.float32)],
    minimum_deployment_target=ct.target.iOS15, compute_precision=ct.precision.FLOAT32,
    convert_to="mlprogram")
out = BASE + "/aad_segmentation.mlpackage"; mlmodel.save(out)
pred = mlmodel.predict({"merged": merged.numpy().astype(np.float32)})
p_cm = np.asarray(pred["prob"]).reshape(-1)
print(f"CoreML vs ref  max|Δ| = {np.abs(p_cm - seg_prob_ref.numpy()).max():.3e}  T={T}")
m2 = merged[:300]
p2 = net(m2).detach().numpy()
p2c = np.asarray(mlmodel.predict({"merged": m2.numpy().astype(np.float32)})["prob"]).reshape(-1)
print(f"flex-T T=300  max|Δ| = {np.abs(p2c-p2).max():.3e}")
print("saved", out)
