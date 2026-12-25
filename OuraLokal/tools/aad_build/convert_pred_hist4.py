"""Letzter Schliff: das `append` per Graph-Pass aus dem getracten Modell werfen."""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, coremltools as ct
warnings.filterwarnings("ignore")
m = torch.jit.load(_os.path.join(_MODELS, "automatic_activity_detection_3_1_12.pt"),
                   map_location="cpu"); m.eval()
N, H = 24, 4
feat = torch.randn(1, N, 113); hist = torch.randn(1, H, 345)
with torch.no_grad(): ref = m.predictor(feat, hist)[0]

class W(torch.nn.Module):
    def __init__(s, p): super().__init__(); s.p = p
    def forward(s, feat, hist): return s.p(feat, hist)[0]
traced = torch.jit.trace(W(m.predictor).eval(), (feat, hist), check_trace=False)

g = traced.graph
def zaehle(gr):
    return sum(1 for n in gr.nodes() if 'append' in n.kind()) + \
           sum(zaehle(b) for n in gr.nodes() for b in n.blocks())
print("append-Knoten vor den Pässen:", zaehle(g))

for name, fn in [("inline", torch._C._jit_pass_inline),
                 ("constant_propagation", torch._C._jit_pass_constant_propagation),
                 ("peephole", torch._C._jit_pass_peephole),
                 ("dce", torch._C._jit_pass_dce),
                 ("constant_propagation 2", torch._C._jit_pass_constant_propagation),
                 ("dce 2", torch._C._jit_pass_dce)]:
    try:
        fn(g); print(f"  nach {name:<24} append-Knoten: {zaehle(g)}")
    except Exception as e:
        print(f"  {name}: {str(e)[:80]}")

with torch.no_grad():
    print(f"Parität nach Pässen: max|Δ| = {(traced(feat,hist)-ref).abs().max().item():.3e}")

ZIEL = _os.path.join(_IOS, "aad_predictor_hist.mlpackage")
IN = [ct.TensorType(name="feat", shape=(1, ct.RangeDim(12, 512, default=N), 113), dtype=np.float32),
      ct.TensorType(name="hist", shape=(1, ct.RangeDim(1, 256, default=H), 345), dtype=np.float32)]
try:
    mlm = ct.convert(traced, inputs=IN, convert_to="mlprogram",
                     minimum_deployment_target=ct.target.iOS15)
    mlm.save(ZIEL)
    print("KONVERTIERT →", ZIEL)
    out = mlm.predict({"feat": feat.numpy(), "hist": hist.numpy()})
    got = torch.tensor(list(out.values())[0])
    print(f"CoreML-Parität: max|Δ| = {(got-ref).abs().max().item():.3e}")
except Exception as e:
    print("FEHLER:", str(e)[:200])
