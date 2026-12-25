"""aad_predictor MIT Historie — mehrere Konvertierungswege durchprobieren.

Blocker: `torch.append` in `history_segments_transformer.transformer` (sammelt
Aufmerksamkeits-Gewichte, läuft bei need_weights=False nie, steht aber im Graphen).
Der Baustein lässt sich nicht tauschen (Typprüfung des ScriptModule), also werden
hier die Konvertierungs-Backends und Zielformate durchprobiert.
"""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, torch, coremltools as ct
warnings.filterwarnings("ignore")
m = torch.jit.load(_os.path.join(_MODELS, "automatic_activity_detection_3_1_12.pt"),
                   map_location="cpu"); m.eval()
N, H = 24, 4
feat = torch.randn(1, N, 113); hist = torch.randn(1, H, 345)
with torch.no_grad(): ref = m.predictor(feat, hist)[0]

class W(torch.nn.Module):
    def __init__(s, p): super().__init__(); s.p = p
    def forward(s, feat, hist): return s.p(feat, hist)[0]
w = W(m.predictor).eval()
traced = torch.jit.trace(w, (feat, hist), check_trace=False)
with torch.no_grad(): print(f"Trace-Parität: max|Δ| = {(traced(feat,hist)-ref).abs().max().item():.3e}")

ZIEL = _os.path.join(_IOS, "aad_predictor_hist.mlpackage")
import numpy as np
IN = [ct.TensorType(name="feat", shape=(1, N, 113), dtype=np.float32),
      ct.TensorType(name="hist", shape=(1, H, 345), dtype=np.float32)]
versuche = [
    ("mlprogram iOS16", dict(convert_to="mlprogram", minimum_deployment_target=ct.target.iOS16)),
    ("mlprogram iOS17", dict(convert_to="mlprogram", minimum_deployment_target=ct.target.iOS17)),
    ("neuralnetwork",   dict(convert_to="neuralnetwork")),
    ("neuralnetwork fp32", dict(convert_to="neuralnetwork",
                                compute_precision=ct.precision.FLOAT32)),
    ("ohne Zielangabe", dict()),
]
for name, kw in versuche:
    try:
        mlm = ct.convert(traced, inputs=IN, **kw)
        pfad = ZIEL if kw.get("convert_to") != "neuralnetwork" else ZIEL.replace(".mlpackage", ".mlmodel")
        mlm.save(pfad)
        print(f"KONVERTIERT ({name}) → {pfad}")
        out = mlm.predict({"feat": feat.numpy(), "hist": hist.numpy()})
        got = torch.tensor(list(out.values())[0])
        print(f"  CoreML-Parität: max|Δ| = {(got-ref).abs().max().item():.3e}")
        break
    except Exception as e:
        print(f"{name}: {str(e)[:150]}")
