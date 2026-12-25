"""aad_predictor MIT Historie exportieren — Verzweigung im Historien-Transformer ersetzt.

Der Konverter scheitert an `torch.append(weights_list, w0)` in
`predictor.history_segments_transformer.transformer`. Dieses append sammelt
Aufmerksamkeits-Gewichte und läuft nur bei `need_weights=True` — bei uns also nie.
Es steht aber im gescripteten Graphen, und Tracing spezialisiert ScriptModules nicht.
Deshalb wird dieser eine Baustein durch eine gleichwertige Variante ohne append
ersetzt und die Parität danach gegen das Original geprüft.
"""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings
from typing import Optional, Tuple
import torch, coremltools as ct
warnings.filterwarnings("ignore")
MODELL = _os.path.join(_MODELS, "automatic_activity_detection_3_1_12.pt")
m = torch.jit.load(MODELL, map_location="cpu"); m.eval()

N, H = 24, 4
feat = torch.randn(1, N, 113)
hist = torch.randn(1, H, 345)
with torch.no_grad():
    ref = m.predictor(feat, hist)[0]
print("Referenz:", tuple(ref.shape))

tx = m.predictor.history_segments_transformer.transformer
layer0 = getattr(tx.layers, "0")

class TxOhneAppend(torch.nn.Module):
    """Gleiche Signatur, aber ohne die Gewichts-Sammelliste."""
    def __init__(self, l0):
        super().__init__()
        self.l0 = l0
    def forward(self, src: torch.Tensor,
                mask: Optional[torch.Tensor] = None,
                src_key_padding_mask: Optional[torch.Tensor] = None,
                is_causal: Optional[bool] = None,
                need_weights: bool = False,
                average_attn_weights: bool = True) -> Tuple[torch.Tensor, Optional[torch.Tensor]]:
        out, _w = self.l0(src, mask, src_key_padding_mask, False, False, True)
        leer: Optional[torch.Tensor] = None
        return (out, leer)

ersatz = torch.jit.script(TxOhneAppend(layer0).eval())
try:
    m.predictor.history_segments_transformer.transformer = ersatz
    print("Baustein ersetzt.")
except Exception as e:
    print("Ersetzen fehlgeschlagen:", str(e)[:200]); raise SystemExit(1)

with torch.no_grad():
    nach = m.predictor(feat, hist)[0]
print(f"Parität nach Ersetzung: max|Δ| = {(nach - ref).abs().max().item():.3e}")

class MitHistorie(torch.nn.Module):
    def __init__(self, p): super().__init__(); self.p = p
    def forward(self, feat, hist): return self.p(feat, hist)[0]

w = MitHistorie(m.predictor).eval()
traced = torch.jit.trace(w, (feat, hist), check_trace=False)
with torch.no_grad():
    print(f"Trace-Parität: max|Δ| = {(traced(feat, hist) - ref).abs().max().item():.3e}")

ZIEL = _os.path.join(_IOS, "aad_predictor_hist.mlpackage")
for name, shp in [
    ("flexibel", (ct.TensorType(name="feat", shape=(1, ct.RangeDim(12, 512, default=N), 113)),
                  ct.TensorType(name="hist", shape=(1, ct.RangeDim(1, 256, default=H), 345)))),
    ("fest", (ct.TensorType(name="feat", shape=(1, N, 113)),
              ct.TensorType(name="hist", shape=(1, H, 345)))),
]:
    try:
        mlm = ct.convert(traced, inputs=list(shp), convert_to="mlprogram",
                         minimum_deployment_target=ct.target.iOS15)
        mlm.save(ZIEL)
        print(f"KONVERTIERT ({name}) → {ZIEL}")
        out = mlm.predict({"feat": feat.numpy(), "hist": hist.numpy()})
        got = torch.tensor(list(out.values())[0])
        print(f"CoreML-Parität: max|Δ| = {(got - ref).abs().max().item():.3e}")
        break
    except Exception as e:
        print(f"{name}: FEHLER {str(e)[:220]}")
