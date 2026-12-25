"""
AAD `predictor` submodule → pure torch.nn.Module (no TorchScript control flow) → CoreML.

Reconstructs Oura's ActivitySegmentsPredictor for the EMPTY-HISTORY path
(history=None), the only path exercised in production. Loads every weight by name
from the scripted model, verifies each block against the real scripted submodule,
verifies end-to-end vs the golden raw_ref, then converts to CoreML with a flexible
segment-count (N) dimension.

Run:  <torch python> build_predictor.py   (WORK_DIR env = scratch dir, default tools/aad_build/work)
Idempotent; prints all parity numbers.
"""
import os as _os
_MODELS = _os.environ.get("MODELS") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "models", "originals", "apk_7.12.1_und_7.15.0")
_IOS = _os.environ.get("IOS_APP_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "ring_reader", "ios", "App", "App")
_WORK = _os.environ.get("WORK_DIR") or _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "work")
import warnings, numpy as np, torch, torch.nn as nn, torch.nn.functional as F, coremltools as ct
warnings.filterwarnings("ignore")

BASE = _os.path.join(_WORK, "aad")

m = torch.jit.load(BASE + "/automatic_activity_detection_3_1_12.pt", map_location="cpu"); m.eval()
p = m.predictor

Pn = dict(p.named_parameters(remove_duplicate=False))
Bn = dict(p.named_buffers(remove_duplicate=False))
ref = torch.load(BASE + "/ref.pt")
features = ref["features"].float()
raw_ref  = ref["raw_segments"].float()
N = features.shape[0]

PRIMARY_IDX = list(p.segments_primary_features_idx)
CONTEXT_IDX = list(p.segments_context_features_idx)

class MLP(nn.Module):
    """torchvision-style MLP: [Linear, LeakyReLU(0.01), Dropout]* + [Linear] (no act after last).
    Source Sequential indexes Linears at mlp.{0,3,6,...}; dropout inert at inference."""
    def __init__(self, dims):
        super().__init__()
        self.lins = nn.ModuleList([nn.Linear(dims[i], dims[i + 1]) for i in range(len(dims) - 1)])
    def forward(self, x):
        last = len(self.lins) - 1
        for i, lin in enumerate(self.lins):
            x = lin(x)
            if i < last:
                x = F.leaky_relu(x, 0.01)
        return x
    def load(self, prefix):
        for k, lin in enumerate(self.lins):
            lin.weight.data = Pn[f"{prefix}.{3 * k}.weight"].clone()
            lin.bias.data   = Pn[f"{prefix}.{3 * k}.bias"].clone()

def load_bn(bn, prefix):
    bn.weight.data = Pn[f"{prefix}.weight"].clone()
    bn.bias.data   = Pn[f"{prefix}.bias"].clone()
    bn.running_mean.data = Bn[f"{prefix}.running_mean"].clone()
    bn.running_var.data  = Bn[f"{prefix}.running_var"].clone()
    bn.eps = 1e-5

def load_lin(lin, prefix):
    lin.weight.data = Pn[f"{prefix}.weight"].clone()
    lin.bias.data   = Pn[f"{prefix}.bias"].clone()

def permuted_bn(bn, x):
    """BatchNorm1dPermuted: transpose feature dim to channel pos, BN, transpose back. x=[B,L,C]."""
    return bn(x.transpose(1, 2)).transpose(1, 2)

class Primary(nn.Module):
    def __init__(self):
        super().__init__()
        self.batch_norm  = nn.BatchNorm1d(110)
        self.initial_fc  = MLP([110] + [128] * 7)
        self.conv0 = nn.Conv1d(128, 128, 3, padding=1, padding_mode="reflect")
        self.bn0   = nn.BatchNorm1d(128)
        self.conv1 = nn.Conv1d(128, 128, 3, padding=1, padding_mode="reflect")
        self.bn1   = nn.BatchNorm1d(128)
        self.recurrent = nn.LSTM(128, 128, batch_first=True, bidirectional=True)
        self.head_fc = MLP([256] + [128] * 6 + [260])
    def forward(self, x):
        x = permuted_bn(self.batch_norm, x)
        x = self.initial_fc(x)
        x = x.permute(0, 2, 1)
        x = self.bn0(F.gelu(self.conv0(x)))
        x = self.bn1(F.gelu(self.conv1(x)))
        x = x.permute(0, 2, 1)
        x, _ = self.recurrent(x)
        x = self.head_fc(x)
        return x
    def load(self):
        load_bn(self.batch_norm, "primary_segments_predictor.batch_norm")
        self.initial_fc.load("primary_segments_predictor.initial_fc.mlp")
        CB = "primary_segments_predictor.conv1d_block.conv1d_block."
        load_lin(self.conv0, CB + "conv1d_0"); load_bn(self.bn0, CB + "conv1d_bn_0")
        load_lin(self.conv1, CB + "conv1d_1"); load_bn(self.bn1, CB + "conv1d_bn_1")
        for suf in ["weight_ih_l0", "weight_hh_l0", "bias_ih_l0", "bias_hh_l0",
                    "weight_ih_l0_reverse", "weight_hh_l0_reverse", "bias_ih_l0_reverse", "bias_hh_l0_reverse"]:
            getattr(self.recurrent, suf).data = Pn[f"primary_segments_predictor.recurrent.{suf}"].clone()
        self.head_fc.load("primary_segments_predictor.head_fc.mlp")

class ContextEmbedding(nn.Module):
    def __init__(self):
        super().__init__()
        self.fc = MLP([85] + [312] * 9)
    def forward(self, x):
        return self.fc(x)
    def load(self):
        self.fc.load("context_embedding.fc.mlp")

NEG = -1e9
class Transformer(nn.Module):
    E, H, HD, KV = 336, 6, 56, 64
    def __init__(self):
        super().__init__()
        self.embeddings_remapping = nn.Linear(573, 336)
        self.norm1 = nn.LayerNorm(336)
        self.norm2 = nn.LayerNorm(336)
        self.k_proj = nn.Linear(336, 64)
        self.v_proj = nn.Linear(336, 64)

        self.q_proj_weight = nn.Parameter(torch.empty(336, 336))
        self.k_proj_weight = nn.Parameter(torch.empty(336, 64))
        self.v_proj_weight = nn.Parameter(torch.empty(336, 64))
        self.in_proj_bias  = nn.Parameter(torch.empty(1008))
        self.bias_k = nn.Parameter(torch.empty(1, 1, 336))
        self.bias_v = nn.Parameter(torch.empty(1, 1, 336))
        self.out_proj = nn.Linear(336, 336)
        self.linear1 = nn.Linear(336, 672)
        self.linear2 = nn.Linear(672, 336)

    def _attn(self, h):
        E, H, HD = self.E, self.H, self.HD
        L = h.shape[1]
        bq, bk, bv = self.in_proj_bias[:E], self.in_proj_bias[E:2 * E], self.in_proj_bias[2 * E:]
        q = F.linear(h, self.q_proj_weight, bq)
        k = F.linear(self.k_proj(h), self.k_proj_weight, bk)
        v = F.linear(self.v_proj(h), self.v_proj_weight, bv)
        k = torch.cat([k, self.bias_k], dim=1)
        v = torch.cat([v, self.bias_v], dim=1)
        z = torch.zeros_like(k[:, :1, :])
        k = torch.cat([k, z], dim=1)
        v = torch.cat([v, z], dim=1)
        q = q.reshape(1, -1, H, HD).permute(0, 2, 1, 3).reshape(H, -1, HD)
        k = k.reshape(1, -1, H, HD).permute(0, 2, 1, 3).reshape(H, -1, HD)
        v = v.reshape(1, -1, H, HD).permute(0, 2, 1, 3).reshape(H, -1, HD)
        q = q * (HD ** -0.5)
        attn = torch.bmm(q, k.transpose(-2, -1))
        idx = torch.arange(L, device=h.device)
        causal = (idx.unsqueeze(0) > idx.unsqueeze(1)).to(h.dtype) * NEG
        attn = attn + F.pad(causal, (0, 2)).unsqueeze(0)
        attn = torch.softmax(attn, dim=-1)
        out = torch.bmm(attn, v)
        out = out.reshape(1, H, -1, HD).permute(0, 2, 1, 3).reshape(1, -1, E)
        return self.out_proj(out)

    def forward(self, x):
        x = self.embeddings_remapping(x)
        x = x + self._attn(self.norm1(x))
        x = x + self.linear2(F.gelu(self.linear1(self.norm2(x))))
        return x

    def load(self):
        load_lin(self.embeddings_remapping, "history_segments_transformer.embeddings_remapping")
        T = "history_segments_transformer.transformer.layers.0."
        load_lin(self.norm1, T + "norm1"); load_lin(self.norm2, T + "norm2")
        load_lin(self.k_proj, T + "k_proj"); load_lin(self.v_proj, T + "v_proj")
        load_lin(self.linear1, T + "linear1"); load_lin(self.linear2, T + "linear2")
        self.q_proj_weight.data = Pn[T + "self_attn.q_proj_weight"].clone()
        self.k_proj_weight.data = Pn[T + "self_attn.k_proj_weight"].clone()
        self.v_proj_weight.data = Pn[T + "self_attn.v_proj_weight"].clone()
        self.in_proj_bias.data  = Pn[T + "self_attn.in_proj_bias"].clone()
        self.bias_k.data        = Pn[T + "self_attn.bias_k"].clone()
        self.bias_v.data        = Pn[T + "self_attn.bias_v"].clone()
        load_lin(self.out_proj, T + "self_attn.out_proj")

class Secondary(nn.Module):
    def __init__(self):
        super().__init__()
        self.batch_norm = nn.BatchNorm1d(336)
        self.head_fc = MLP([336] * 5 + [260])
    def forward(self, x):
        x = permuted_bn(self.batch_norm, x)
        return self.head_fc(x)
    def load(self):
        load_bn(self.batch_norm, "secondary_segments_predictor.batch_norm")
        self.head_fc.load("secondary_segments_predictor.head_fc.mlp")

class PredictorNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.primary = Primary()
        self.context_embedding = ContextEmbedding()
        self.transformer = Transformer()
        self.secondary = Secondary()
        self.ensemble_fc = MLP([520, 312, 312, 312, 312, 260])
        self.register_buffer("primary_idx", torch.tensor(PRIMARY_IDX, dtype=torch.long))
        self.register_buffer("context_idx", torch.tensor(CONTEXT_IDX, dtype=torch.long))
    def load(self):
        self.primary.load(); self.context_embedding.load()
        self.transformer.load(); self.secondary.load()
        self.ensemble_fc.load("ensemble.fc.mlp")

    def forward(self, feat):
        seg = feat
        start = seg[:, :, 0]
        end   = seg[:, :, 0] + seg[:, :, 1] - 1.0

        x_seg_full = seg.index_select(2, self.primary_idx)
        x_pred_prim = self.primary(x_seg_full)
        prim_prob = torch.cat([torch.sigmoid(x_pred_prim[:, :, :4]), x_pred_prim[:, :, 4:]], -1)

        x_seg_ctx = seg.index_select(2, self.context_idx)
        x_seg_ctx_emb = self.context_embedding(x_seg_ctx)
        norm_part = F.normalize(prim_prob[:, :, :256], p=2.0, dim=-1, eps=1e-12)
        act = torch.cat([norm_part, prim_prob[:, :, 256:]], -1)
        x_seg = torch.cat([x_seg_ctx_emb, act], -1)

        x_concat = torch.cat([x_seg, torch.zeros_like(x_seg[:, :, :1])], -1)

        x_trans = self.transformer(x_concat)

        x_pred_sec = self.secondary(x_trans)

        ens = self.ensemble_fc(torch.cat([x_pred_prim, x_pred_sec], -1))
        ens_prob = torch.cat([torch.sigmoid(ens[:, :, :4]), ens[:, :, 4:]], -1)
        return torch.cat([start.unsqueeze(-1), end.unsqueeze(-1), ens_prob], -1)

net = PredictorNN().eval()
net.load()

print("=" * 64); print("PER-BLOCK PARITY (reconstructed vs real scripted submodule)"); print("=" * 64)
seg = features.unsqueeze(0)
def d(a, b): return (a - b).abs().max().item()
with torch.no_grad():

    R_seg_full = p.get_primary_segments_predictor_inputs(seg)
    R_prim     = p.primary_segments_predictor(R_seg_full, False)
    R_prim_pb  = p.primary_segments_predictor.convert_output_to_probabilities(R_prim, True)
    R_ctx      = p.get_segments_context_inputs(seg)
    R_ctx_emb  = p.context_embedding(R_ctx)
    R_seg      = p.context_activity_embeddings_combinator(R_ctx_emb, R_prim_pb, True)
    hist0      = p.prepare_history(None, 1)
    Rhc, Rhe   = p.get_history_context_inputs(hist0)
    R_his      = p.context_activity_embeddings_combinator(p.context_embedding(Rhc), Rhe, False)
    R_concat, R_mask, _ = p.history_segments_concatenator(R_seg, R_his, None, None, None, None)
    R_trans, _ = p.history_segments_transformer(R_concat, R_mask, None)
    R_sec      = p.secondary_segments_predictor(R_trans[:, -N:, :], False)
    R_ens      = p.ensemble(R_prim, R_sec, None)

    x_seg_full = seg.index_select(2, net.primary_idx)
    print(f"  x_seg_full          max|Δ| = {d(x_seg_full, R_seg_full):.3e}")
    xp = net.primary(x_seg_full)
    print(f"  primary (RAW 260)   max|Δ| = {d(xp, R_prim):.3e}")
    prim_prob = torch.cat([torch.sigmoid(xp[:, :, :4]), xp[:, :, 4:]], -1)
    print(f"  primary as_prob     max|Δ| = {d(prim_prob, R_prim_pb):.3e}")
    xsc = seg.index_select(2, net.context_idx)
    print(f"  x_seg_context       max|Δ| = {d(xsc, R_ctx):.3e}")
    xce = net.context_embedding(xsc)
    print(f"  context_embedding   max|Δ| = {d(xce, R_ctx_emb):.3e}")
    norm_part = F.normalize(prim_prob[:, :, :256], p=2.0, dim=-1, eps=1e-12)
    act = torch.cat([norm_part, prim_prob[:, :, 256:]], -1)
    x_seg = torch.cat([xce, act], -1)
    print(f"  combinator x_seg    max|Δ| = {d(x_seg, R_seg):.3e}")
    x_concat = torch.cat([x_seg, torch.zeros_like(x_seg[:, :, :1])], -1)
    print(f"  concatenator x_cat  max|Δ| = {d(x_concat, R_concat):.3e}")
    _idx = torch.arange(x_concat.shape[1])
    my_mask = _idx.unsqueeze(0) > _idx.unsqueeze(1)
    print(f"  causal mask equal   = {torch.equal(my_mask, R_mask)}")
    xt = net.transformer(x_concat)
    print(f"  transformer x_trans max|Δ| = {d(xt, R_trans):.3e}")
    xs = net.secondary(xt)
    print(f"  secondary (RAW 260) max|Δ| = {d(xs, R_sec):.3e}")
    ens = net.ensemble_fc(torch.cat([xp, xs], -1))
    ens_prob = torch.cat([torch.sigmoid(ens[:, :, :4]), ens[:, :, 4:]], -1)
    print(f"  ensemble (260)      max|Δ| = {d(ens_prob, R_ens):.3e}")

print("=" * 64); print("END-TO-END PARITY"); print("=" * 64)
with torch.no_grad():
    out = net(seg).squeeze(0)
e2e = d(out, raw_ref)
print(f"  reconstructed(features) vs raw_ref   max|Δ| = {e2e:.3e}")

n2 = 30
seg2 = features[:n2].unsqueeze(0)
with torch.no_grad():
    out2 = net(seg2).squeeze(0)
    ref2 = m.predictor(seg2)[0].squeeze(0)
e2e2 = d(out2, ref2)
print(f"  reconstructed(features[:{n2}]) vs scripted  max|Δ| = {e2e2:.3e}")
assert e2e < 1e-3, f"END-TO-END parity {e2e:.3e} exceeds 1e-3"
assert e2e2 < 1e-3, f"truncated parity {e2e2:.3e} exceeds 1e-3"
print("  PyTorch reconstruction OK (< 1e-3)")

print("=" * 64); print("COREML CONVERSION"); print("=" * 64)
traced = torch.jit.trace(net, (seg,), check_trace=False)
with torch.no_grad():
    rt = traced(seg).squeeze(0)
print(f"  traced vs raw_ref   max|Δ| = {d(rt, raw_ref):.3e}")

def cml_check(ml, feats):
    fb = feats.unsqueeze(0).numpy().astype(np.float32)
    pr = np.asarray(ml.predict({"feat": fb})["raw"]).reshape(feats.shape[0], 262)
    with torch.no_grad():
        ref = m.predictor(feats.unsqueeze(0))[0].squeeze(0).detach().numpy()
    return np.abs(pr - ref).max()

saved_path = BASE + "/aad_predictor.mlpackage"
mode = None

try:
    shp = (1, ct.RangeDim(lower_bound=1, upper_bound=512, default=N), 113)
    ml = ct.convert(traced, inputs=[ct.TensorType(name="feat", shape=shp, dtype=np.float32)],
                    outputs=[ct.TensorType(name="raw", dtype=np.float32)],
                    minimum_deployment_target=ct.target.iOS15,
                    compute_precision=ct.precision.FLOAT32, convert_to="mlprogram")
    ml.save(saved_path)
    dN  = cml_check(ml, features)
    d30 = cml_check(ml, features[:30])
    mode = "flexible RangeDim(1..512)"
    print(f"  [flexible] CoreML vs ref  N=58 max|Δ| = {dN:.3e}   N=30 max|Δ| = {d30:.3e}")
    print(f"  saved -> {saved_path}  (mode: {mode})")
except Exception as ex:
    print("  [flexible RangeDim] FAILED:\n   ", repr(ex)[:600])

    try:
        shapes = [ct.Shape((1, n, 113)) for n in (30, 58, 64, 128, 256)]
        es = ct.EnumeratedShapes(shapes=shapes, default=(1, N, 113))
        ml = ct.convert(traced, inputs=[ct.TensorType(name="feat", shape=es, dtype=np.float32)],
                        outputs=[ct.TensorType(name="raw", dtype=np.float32)],
                        minimum_deployment_target=ct.target.iOS15,
                        compute_precision=ct.precision.FLOAT32, convert_to="mlprogram")
        ml.save(saved_path)
        dN  = cml_check(ml, features)
        d30 = cml_check(ml, features[:30])
        mode = "EnumeratedShapes[30,58,64,128,256]"
        print(f"  [enumerated] CoreML vs ref  N=58 max|Δ| = {dN:.3e}   N=30 max|Δ| = {d30:.3e}")
        print(f"  saved -> {saved_path}  (mode: {mode})")
    except Exception as ex2:
        print("  [enumerated] FAILED:\n   ", repr(ex2)[:600])

        ml = ct.convert(traced, inputs=[ct.TensorType(name="feat", shape=(1, N, 113), dtype=np.float32)],
                        outputs=[ct.TensorType(name="raw", dtype=np.float32)],
                        minimum_deployment_target=ct.target.iOS15,
                        compute_precision=ct.precision.FLOAT32, convert_to="mlprogram")
        ml.save(saved_path)
        dN = cml_check(ml, features)
        mode = "STATIC N=58"
        print(f"  [static] CoreML vs ref  N=58 max|Δ| = {dN:.3e}")
        print(f"  saved -> {saved_path}  (mode: {mode})")

print("=" * 64); print(f"DONE. e2e={e2e:.3e}  truncated={e2e2:.3e}  coreml mode='{mode}'"); print("=" * 64)
