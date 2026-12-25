# AAD `predictor` → pure `nn.Module` → CoreML (flexible N) — RESULT

Reconstructed Oura's `ActivitySegmentsPredictor` (predictor core, 3,451,144 params) as a pure
`torch.nn.Module` with **no TorchScript control flow**, for the **empty-history path** (`history=None`). Loads every weight by name from the scripted model, verified block-by-block
against the real scripted submodules, then converted to CoreML with a **flexible segment-count (N)** dim.

- Reconstruction script: `build_predictor.py` (idempotent, self-contained, prints all parity numbers)
- Output model: **`aad_predictor.mlpackage`** (mlprogram, FLOAT32, iOS15+, 13.9 MB)

---

## 1. Exact forward wiring (history=None)  — from `m.predictor.forward.code`

```
seg   = feat                                   # [1, N, 113]
start = seg[:,:,0]
end   = seg[:,:,0] + seg[:,:,1] - 1

# --- primary path (IndividualSegmentsPredictor) ---
x_seg_full  = seg[:,:, primary_idx]            # cols [1..110]           -> [1,N,110]
x_pred_prim = primary(x_seg_full)              # RAW logits+emb          -> [1,N,260]
prim_prob   = [sigmoid(x_pred_prim[...,:4]), x_pred_prim[...,4:]]        # convert_to_prob=True

# --- secondary path (transformer) ---
x_seg_ctx   = seg[:,:, context_idx]            # 85 reordered cols       -> [1,N,85]
x_seg_ctx_e = context_embedding(x_seg_ctx)     # MLP 85->312             -> [1,N,312]
act         = [L2normalize(prim_prob[...,:256]), prim_prob[...,256:]]    # combinator, dim_to_norm=256
x_seg       = concat([x_seg_ctx_e, act], -1)   # 312+260                 -> [1,N,572]
x_concat    = concat([x_seg, zeros[...,1]], -1)# source_flag=0 (empty history) -> [1,N,573]
x_trans     = transformer(x_concat)            # remap 573->336; 1 Pre-LN layer; causal mask -> [1,N,336]
x_pred_sec  = secondary(x_trans[:,-N:,:])      # BN(336)+MLP->260 RAW    -> [1,N,260]

# --- ensemble + time ---
ens      = ensemble_fc(concat([x_pred_prim, x_pred_sec], -1))   # concat(260,260)=520 -> MLP -> 260
ens_prob = [sigmoid(ens[...,:4]), ens[...,4:]]                  # convert_to_prob=None -> not training -> True
out      = concat([start[...,None], end[...,None], ens_prob], -1)   # -> [1, N, 262]
```

`convert_output_to_probabilities` = **sigmoid on the FIRST 4 columns only** (`n_output_probabilities=4`);
the trailing 256 embedding dims pass through raw (`embeddings_as_onehot=False`). Ensemble input is the
**RAW** primary and **RAW** secondary (pre-sigmoid); the secondary path's combinator instead consumes the
**as-prob** primary (`x_pred_prim_as_prob`). Output columns: `0`=start, `1`=end, `2`=is_workout,
`3`=merge_next, `4`=merge_prev, `5`=is_sleep, `6..261`=256-d activity embedding.

## 2. Weight-name → module mapping

| reconstructed module | source parameter prefix |
|---|---|
| `primary.batch_norm` (BatchNorm1d 110, permuted) | `primary_segments_predictor.batch_norm.{weight,bias,running_mean,running_var}` |
| `primary.initial_fc` MLP 110→128→…(6×128) | `primary_segments_predictor.initial_fc.mlp.{0,3,6,9,12,15,18}` |
| `primary.conv0/bn0, conv1/bn1` | `…conv1d_block.conv1d_block.conv1d_{0,1}` / `conv1d_bn_{0,1}` |
| `primary.recurrent` (LSTM 128→128 bi) | `primary_segments_predictor.recurrent.{weight,bias}_{ih,hh}_l0[_reverse]` |
| `primary.head_fc` MLP 256→…→260 | `primary_segments_predictor.head_fc.mlp.{0,3,6,9,12,15,18}` |
| `context_embedding.fc` MLP 85→312 ×9 | `context_embedding.fc.mlp.{0,3,…,24}` |
| `transformer.embeddings_remapping` Lin 573→336 | `history_segments_transformer.embeddings_remapping` |
| `transformer.k_proj / v_proj` Lin 336→64 | `…transformer.layers.0.{k_proj,v_proj}` (**weight-tied**) |
| `transformer.{q,k,v}_proj_weight, in_proj_bias, bias_k, bias_v, out_proj` (MHA) | `…layers.0.self_attn.*` |
| `transformer.norm1/norm2, linear1/linear2` | `…layers.0.{norm1,norm2,linear1,linear2}` |
| `secondary.batch_norm` (BatchNorm1d 336) + `head_fc` MLP 336→…→260 | `secondary_segments_predictor.{batch_norm,head_fc.mlp.{0,3,6,9,12}}` |
| `ensemble_fc` MLP 520→312→…→260 | `ensemble.fc.mlp.{0,3,6,9,12}` |

`primary_idx` = `segments_primary_features_idx` = `[1..110]`.
`context_idx` = `segments_context_features_idx` (85 reordered cols, read off the model).
MLPs follow torchvision layout `[Linear, LeakyReLU(0.01), Dropout]×k + [Linear]`; Linears live at
indices `mlp.{0,3,6,…}`; dropout is inert at inference.

## 3. Gotchas (things that would silently break parity)

1. **Conv padding mode = `reflect`, built-in `padding=1`** (NOT zeros, NOT the seg-net's explicit reflect-pad
   wrapper). Conv order is **Conv → GELU → BatchNorm → Dropout** (act before BN).
2. **GELU = exact/erf** (`torch.gelu` default). The `tanh` approximation differs by ~5e-4 and would blow the
   1e-4 per-block budget. Used in both the conv block and the transformer feed-forward.
3. **BatchNorm is "permuted"**: `transpose(feature_dim, -1) → F.batch_norm → transpose back`; eval mode uses
   baked running stats (`eps=1e-5`). Reproduced as `bn(x.transpose(1,2)).transpose(1,2)`.
4. **sigmoid columns**: exactly the first 4 (`n_output_probabilities=4`); embedding raw.
5. **Combinator normalizes the first 256 dims of the 260-vec** (`activity_embeddings_dim_to_normalize=256`,
   L2, `eps=1e-12`), i.e. `[normalize(v[:256]), v[256:]]` — then `concat([context312, that260]) = 572`.
6. **Causal mask** = boolean `triu(ones(N,N), diagonal=1)` (True = masked), H=0 so it is the only block of
   the concatenator's `[[hist,hist→seg],[seg→hist,seg]]` mask. Built from **dynamic** `arange(L)` so it stays
   flexible; implemented as an additive `-1e9` mask (see #8).
7. **`k_proj` and `v_proj` are weight-TIED** (same tensor object) → `named_parameters()` dedup hides
   `v_proj.*`. Must read params with `remove_duplicate=False`.
8. **`nn.MultiheadAttention` does NOT convert** (coremltools 9.0 raises `aten::Int` /
   "only 0-dimensional arrays can be converted to Python scalars" inside `multi_head_attention_forward`,
   even at static N). Hand-rolled the identical math (in-proj with split `in_proj_bias`, **append learned
   `bias_k`/`bias_v`**, **append zero key/val** for `add_zero_attn=True`, 6 heads × head_dim 56, scale
   `q·(56**-0.5)`, additive causal mask, softmax, `out_proj`). Validated vs `nn.MultiheadAttention` at
   **2.1e-7**. Mask fill must be a **finite** `-1e9`, not `-inf` (bool*`-inf` → NaN).

## 4. Verification and supported input sizes

Use synthetic inputs to compare each reconstructed block with the corresponding
scripted submodule, then compare the complete output with the local CoreML model.
The release test manifest records the current reproducible reference checks.
Historical case-specific benchmark tables are not included here.

The converted model uses a flexible segment dimension. `N = 1` needs special care:
reflect padding requires the padding width to be smaller than the input length.
The scripted `Conv1dBlock` has a short-input replicate-padding branch; an export
that omits it must not claim equivalent behavior for that case.

## 5. CoreML I/O spec
- input `feat`: float32 `[1, RangeDim(1..512, default 58), 113]`
- output `raw`: float32 `[1, N, 262]`
- `minimum_deployment_target=iOS15`, `compute_precision=FLOAT32`, `convert_to="mlprogram"`
