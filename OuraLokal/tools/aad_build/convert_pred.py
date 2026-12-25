"""Predictor → CoreML. Experiment: Scriptmodule direkt tracen (leere History) + konvertieren."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, coremltools as ct
warnings.filterwarnings("ignore")
BASE = _os.path.join(_WORK, "aad")
m = torch.jit.load(BASE + "/automatic_activity_detection_3_1_12.pt", map_location="cpu"); m.eval()
ref = torch.load(BASE + "/ref.pt")
features = ref["features"].float()
raw_ref = ref["raw_segments"].float()
N = features.shape[0]
fb = features.unsqueeze(0)
print("features", tuple(fb.shape), "raw_ref", tuple(raw_ref.shape))

with torch.no_grad():
    out = m.predictor(fb)
raw0 = out[0].squeeze(0)
print("direct predictor(fb)[0] vs ref  max|Δ| =", (raw0 - raw_ref).abs().max().item())

try:
    traced = torch.jit.trace(m.predictor, (fb,), strict=False, check_trace=False)
    with torch.no_grad():
        rt = traced(fb)[0].squeeze(0)
    print("TRACE OK. traced vs ref max|Δ| =", (rt - raw_ref).abs().max().item())
except Exception as e:
    print("TRACE FAIL:", repr(e)[:300]); traced = None

if traced is not None:
    class W(torch.nn.Module):
        def __init__(s, t): super().__init__(); s.t = t
        def forward(s, x): return s.t(x)[0]
    w = W(traced).eval()
    tw = torch.jit.trace(w, (fb,), check_trace=False)
    for flex in [False, True]:
        try:
            if flex:
                shp = (1, ct.RangeDim(1, 512, default=N), 113)
            else:
                shp = (1, N, 113)
            ml = ct.convert(tw, inputs=[ct.TensorType(name="feat", shape=shp, dtype=np.float32)],
                            outputs=[ct.TensorType(name="raw", dtype=np.float32)],
                            minimum_deployment_target=ct.target.iOS15,
                            compute_precision=ct.precision.FLOAT32, convert_to="mlprogram")
            pr = np.asarray(ml.predict({"feat": fb.numpy().astype(np.float32)})["raw"]).reshape(N, 262)
            print(f"CONVERT flex={flex} OK. CoreML vs ref max|Δ| = {np.abs(pr - raw_ref.numpy()).max():.3e}")
            if flex:
                ml.save(BASE + "/aad_predictor.mlpackage"); print("  saved predictor.mlpackage")
        except Exception as e:
            print(f"CONVERT flex={flex} FAIL:", repr(e)[:400])
