"""aad_predictor MIT Historie exportieren — `append`-Zweige chirurgisch entfernen.

Die 20 `aten::append`-Knoten stecken in `prim::If`-Blöcken, deren Bedingung
`need_weights` ist (Aufmerksamkeits-Gewichte sammeln). Bei uns ist das immer false,
kein Pass entfernt sie aber. Also wird die Bedingung dieser Verzweigungen auf eine
Konstante `False` gesetzt; danach räumt DCE den toten Zweig weg und der
CoreML-Konverter sieht kein append mehr.
"""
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
torch._C._jit_pass_inline(g)

def hat_append(block):
    for n in block.nodes():
        if 'append' in n.kind(): return True
        for b in n.blocks():
            if hat_append(b): return True
    return False

def sammle_ifs(block, out):
    for n in block.nodes():
        if n.kind() == 'prim::If' and any(hat_append(b) for b in n.blocks()):
            out.append(n)
        for b in n.blocks():
            sammle_ifs(b, out)
    return out

def zaehle(block):
    return sum(1 for n in block.nodes() if 'append' in n.kind()) + \
           sum(zaehle(b) for n in block.nodes() for b in n.blocks())

print("append-Knoten:", zaehle(g))
ifs = sammle_ifs(g, [])
print("betroffene prim::If-Knoten:", len(ifs))

ohne_ausgang = [n for n in ifs if len(list(n.outputs())) == 0]
print("davon ohne Ausgänge (löschbar):", len(ohne_ausgang))

entfernt = 0
for n in reversed(ohne_ausgang):
    try:
        n.destroy(); entfernt += 1
    except Exception as e:
        print("  If nicht löschbar:", str(e)[:80])
print(f"Verzweigungen entfernt: {entfernt}")

for fn in (torch._C._jit_pass_constant_propagation, torch._C._jit_pass_dce,
           torch._C._jit_pass_constant_propagation, torch._C._jit_pass_dce):
    fn(g)
print("append-Knoten nach DCE:", zaehle(g))

with torch.no_grad():
    print(f"Parität nach Eingriff: max|Δ| = {(traced(feat,hist)-ref).abs().max().item():.3e}")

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
