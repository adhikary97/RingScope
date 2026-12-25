"""energy_expenditure_1_0_0 → CoreML (beide FC-Netze).

Struktur je Netz (FullyConnectedLayer.model, Sequential):
  BN(D) → Lin(D,512) → LeakyReLU → Drop → Lin(512,256) → BN(256) → LReLU → Drop
        → Lin(256,128) → BN(128) → LReLU → Drop → Lin(128,64) → BN(64) → LReLU → Drop
        → Lin(64,1) → ReLU
D = 50 (hr) bzw. 42 (no_hr). Dropout ist im eval-Modus ein No-Op.

Eager-Rebuild + Original-Gewichte (scripted BN lässt sich nicht tracen), Gleichheit
gegen das Original geprüft, dann Konvertierung. Feature-Engineering (192→D) läuft
in TS (src/ee.ts).
"""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, torch.nn as nn
import coremltools as ct
warnings.filterwarnings("ignore")

SRC = _os.path.join(_MODELS, "energy_expenditure_1_0_0.pt")
OUTDIR = _WORK
orig = torch.jit.load(SRC, map_location="cpu"); orig.eval()

def build(sub, D, negslope):
    sd = sub.model.state_dict()

    h1 = sd["1.weight"].shape[0]
    h2 = sd["4.weight"].shape[0]
    h3 = sd["8.weight"].shape[0]
    h4 = sd["12.weight"].shape[0]
    net = nn.Sequential(
        nn.BatchNorm1d(D), nn.Linear(D, h1), nn.LeakyReLU(negslope), nn.Identity(),
        nn.Linear(h1, h2), nn.BatchNorm1d(h2), nn.LeakyReLU(negslope), nn.Identity(),
        nn.Linear(h2, h3), nn.BatchNorm1d(h3), nn.LeakyReLU(negslope), nn.Identity(),
        nn.Linear(h3, h4), nn.BatchNorm1d(h4), nn.LeakyReLU(negslope), nn.Identity(),
        nn.Linear(h4, 1), nn.ReLU(),
    ).eval()
    net.load_state_dict(sd, strict=True)
    return net

for name, sub, D in [("ee_hr", orig.energy_expenditure_model_hr, 50),
                     ("ee_no_hr", orig.energy_expenditure_model_no_hr, 42)]:
    net = build(sub, D, 0.01)
    torch.manual_seed(1)
    x = torch.randn(1, D, dtype=torch.float32)
    with torch.no_grad():
        ref = sub(x).reshape(-1)
        got = net(x).reshape(-1)
    d = float((ref - got).abs().max())
    print(f"{name}: max|Δ| Nachbau vs Original = {d:.3e}")
    assert d < 1e-4, f"{name} weicht ab"
    traced = torch.jit.trace(net, torch.zeros(1, D, dtype=torch.float32))
    ml = ct.convert(
        traced,
        inputs=[ct.TensorType(name="x", shape=(1, D), dtype=np.float32)],
        outputs=[ct.TensorType(name="kcal", dtype=np.float32)],
        convert_to="mlprogram", minimum_deployment_target=ct.target.iOS15,
    )
    ml.save(f"{OUTDIR}/{name}.mlpackage")
    print(f"  gespeichert: {name}.mlpackage")
