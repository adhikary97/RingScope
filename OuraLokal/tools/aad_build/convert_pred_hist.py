"""Export the AAD predictor with its history input retained.
Tracing history=None removes the history branch. Explicit feature and history
inputs preserve classification behavior dependent on earlier activities.
Inputs: feat [1, N, 113], hist [1, H, 345]. Output: raw [1, N, 262].
"""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, coremltools as ct
warnings.filterwarnings("ignore")

MODELL = _os.path.join(_MODELS, "automatic_activity_detection_3_1_12.pt")
m = torch.jit.load(MODELL, map_location="cpu"); m.eval()

N, H = 24, 4
feat = torch.randn(1, N, 113)
hist = torch.randn(1, H, 345)

class MitHistorie(torch.nn.Module):
    """Nur die erste Ausgabe (raw) — wie beim bestehenden Export."""
    def __init__(self, p): super().__init__(); self.p = p
    def forward(self, feat, hist): return self.p(feat, hist)[0]

w = MitHistorie(m.predictor).eval()
with torch.no_grad():
    ref = w(feat, hist)
print("Referenz-Ausgabe:", tuple(ref.shape))

traced = torch.jit.trace(w, (feat, hist), check_trace=False)
with torch.no_grad():
    nach = traced(feat, hist)
print(f"Trace-Parität: max|Δ| = {(nach - ref).abs().max().item():.3e}")

try:
    traced = torch.jit.freeze(traced.eval())
    with torch.no_grad():
        nf = traced(feat, hist)
    print(f"nach freeze: max|Δ| = {(nf - ref).abs().max().item():.3e}")
except Exception as e:
    print("freeze übersprungen:", str(e)[:120])

for name, shapes in [
    ("flexibel", (ct.TensorType(name="feat", shape=(1, ct.RangeDim(12, 512, default=N), 113)),
                  ct.TensorType(name="hist", shape=(1, ct.RangeDim(1, 256, default=H), 345)))),
    ("feste Formen", (ct.TensorType(name="feat", shape=(1, N, 113)),
                      ct.TensorType(name="hist", shape=(1, H, 345)))),
]:
    try:
        mlm = ct.convert(traced, inputs=list(shapes), convert_to="mlprogram",
                         minimum_deployment_target=ct.target.iOS15)
        ziel = _os.path.join(_IOS, "aad_predictor_hist.mlpackage")
        mlm.save(ziel)
        print(f"gespeichert ({name}): {ziel}")
        out = mlm.predict({"feat": feat.numpy(), "hist": hist.numpy()})
        got = torch.tensor(list(out.values())[0])
        print(f"CoreML-Parität: max|Δ| = {(got - ref).abs().max().item():.3e}")
        break
    except Exception as e:
        print(f"{name}: FEHLER {str(e)[:300]}")
