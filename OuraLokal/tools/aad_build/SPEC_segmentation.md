# SPEC — `segmentation` submodule (`ActivityTransitionSegmentation`)

Model: `automatic_activity_detection_3_1_12.pt` (`_version = "3.1.12-stable.peaceful-deer-553"`)
Submodule: `m.segmentation` → `movement.aad.pytorch.models.activity_transition.ActivityTransitionSegmentation`
Purpose: given the preprocessed `merged` timeseries `[T, 48]`, produce a **per-minute "is-transition" probability** and, from it, a **list of breakpoint timestamps** that split the day into candidate activity segments.

All shapes/constants below were read from the loaded TorchScript model with torch 2.5.1 and verified by running `m.segmentation(merged, False)`.

---

## TL;DR (answers to #3 and #4 first)

- The neural net is **fixed-shape relative to T**: it maps `merged [T,48]` → `is_transition_probability [T]`, a per-timestep sigmoid probability in `[0,1]`. This is the **3rd return value** of `segmentation.forward`.
- The **1st return value** `breakpoints_timestamps` (the only one `app.py` uses) is **DATA-DEPENDENT / VARIABLE-LENGTH `[K]`**. It is produced by a pure **peak-picking algorithm** (`get_transitions` → `find_peaks_multiple_thresholds`) applied to the `[T]` probability, then gathering timestamps. **No neural-net weights are involved past the sigmoid.**
- **Split for CoreML:** CoreML outputs the fixed-shape `[T]` probability (through the sigmoid). Re-implement the peak-picking + timestamp gather in TypeScript. Full TS algorithm and all constants are in §6.

---

## 1. Architecture (forward order)

`segmentation.forward` (quoted, `activity_transition.py` lines 15-29):

```
def forward(self, x: Tensor, return_durations: bool=False) -> Tuple[Tensor, Tensor, Tensor]:
    timestamp = torch.select(torch.slice(x), 1, 0)          # timestamp = x[:, 0]           -> [T]
    x0 = (self.features_selector).forward(x, )              # select 29 of 48 channels      -> [T, 29]
    x1 = torch.unsqueeze(x0, 0)                             # add batch dim                 -> [1, T, 29]
    is_transition_probability = (self.activity_transition_predictor).forward(x1, )   # -> [1, T]
    is_transition_probability0 = torch.squeeze(is_transition_probability, 0)         # -> [T]
    breakpoints_idx = (self).get_transitions(is_transition_probability0, )           # -> [K]  (variable!)
    breakpoints_time = torch.index(timestamp, [breakpoints_idx])                     # -> [K]
    return (breakpoints_time, breakpoints_idx, is_transition_probability0)
```

Note: `return_durations` is a **dead parameter** — it never appears in the body. Output is always the same 3-tuple (empirically verified: `False` vs `True` give identical results).

### The neural network (the part to put in CoreML), in forward order

Input `merged [T,48]` →

1. **FeaturesSelector** (`modules.py` L81-86): `torch.index_select(x, dim=1, index=features_idx)`.
   - `features_dim = 1`, `features_idx` (int64, 29 entries):
     `[1, 30, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 47, 31, 32, 33, 40, 41, 42, 43, 44, 45, 46]`
   - Channel **0 (the timestamp) is NOT selected** (it is used separately for `timestamp`). Output `[T, 29]`.
2. `unsqueeze(0)` → `[1, T, 29]`.
3. **ActivityTransitionPredictor** (`activity_transition.py` L67-82) = features_extractor → fc → (sigmoid):
   - **ActivityTransitionFeatureExtractor.forward** (L104-116):
     - `permute([0,2,1])`: `[1,T,29] → [1,29,T]`.
     - **`batch_norm_features`** = `BatchNorm1d(29)` over the 29 input channels. `eps=1e-5`, `momentum=0.1`, affine. (running_mean/var are baked buffers — this is a fixed affine transform at inference.)
     - **`conv1d_feature_extractor`** = `Conv1dBlock`: a `Sequential` of **4 conv stages**, each `Conv1d → GELU → BatchNorm1d → Dropout(p=0.1)` (dropout is a no-op in eval). All convs `stride=1, dilation=1, groups=1`, **"same" padding** = `(k-1)/2`:

       | stage | Conv1d in→out | kernel | pad | then |
       |------|---------------|--------|-----|------|
       | 0 | 29 → 16 | 7 | 3 | GELU, BatchNorm1d(16), Dropout |
       | 1 | 16 → 32 | 5 | 2 | GELU, BatchNorm1d(32), Dropout |
       | 2 | 32 → 64 | 3 | 1 | GELU, BatchNorm1d(64), Dropout |
       | 3 | 64 → 128 | 3 | 1 | GELU, BatchNorm1d(128), Dropout |

       Output channels `= 128`, `receptive_field = 15`, `total_padding = 7`, `total_stride = 1`. Because each conv uses same-padding, **output length = T** (length is preserved). Output `[1, 128, T]`.
       - Conv1dBlock wrapper (`modules.py` L11-40) adds `"replicate"` edge padding **only when `T < total_padding (7)`**, then slices it back off — a no-op for normal T. For CoreML you can ignore this unless you must support T<7.
     - `reduce = False` → `permute([0,2,1])`: `[1,128,T] → [1, T, 128]` (per-timestep features kept; NOT mean-pooled).
   - **fc = FullyConnected** (`modules.py` L54-73) wrapping `torchvision MLP` over last dim (128):
     `Linear(128→128) → LeakyReLU(0.01) → Dropout(0.1)` ×3, then `Linear(128→1) → Dropout(0.1)`.
     (mlp children: `0 Linear, 1 LeakyReLU, 2 Dropout, 3 Linear, 4 LeakyReLU, 5 Dropout, 6 Linear, 7 LeakyReLU, 8 Dropout, 9 Linear(128→1), 10 Dropout`.) Output `[1, T, 1]`.
   - **Sigmoid** (applied because `training == False`; `activity_transition.py` L76-79 `if not training: sigmoid`), then `squeeze(-1)` → `[1, T]`.
4. `squeeze(0)` → **`is_transition_probability0 [T]`, values in `[0,1]`**.

There is **no transformer, no attention, no RNN** in the segmentation NN. (The `transformers.py`/`masks.py` encoder belongs to the downstream `predictor`, not to `segmentation`.) It is a pure 1-D temporal CNN + per-timestep MLP head.

**Empirical confirmation** (random inputs): predictor path `[1,T,29] → [1,T]`; for T=120, `[1,120] → [120]`; 3rd return equals the direct NN sigmoid output (`allclose`, atol 1e-6); range ⊂ [0,1].

---

## 2. Input

- **Tensor:** single input `x = merged`, shape **`[T, 48]`, dtype float32** (T = number of 1-minute steps).
- **Column 0 = timestamp** (used only to convert breakpoint indices → timestamps; NOT a NN feature).
- **Reshaping done at start of forward:** (a) pull out `timestamp = x[:,0]`; (b) **channel subset**: keep 29 of 48 channels via the fixed `features_idx` above; (c) `unsqueeze(0)` batch dim; (d) inside the extractor, `permute` to `[1,29,T]` for Conv1d. No per-call normalization beyond the baked BatchNorm — inputs are assumed already preprocessed (per `preprocessor.MERGED_CHANNELS_ORDER`).
- Channel-selection detail: the 48→29 gather is a **constant** index list, so it is fixed-shape and CoreML-friendly. You may either (i) let CoreML accept `[T,48]` and gather internally, or (ii) do the gather in TS and feed CoreML `[T,29]`. Either works; §4 recommends (i) for a clean single-tensor boundary.

---

## 3. Output — the critical question (traced exactly)

`segmentation.forward` returns `(breakpoints_time, breakpoints_idx, is_transition_probability0)`.

- **`is_transition_probability0` [T]** — FIXED shape relative to T. Per-timestep transition probability (post-sigmoid). This is the raw NN output you can threshold outside the model.
- **`breakpoints_idx` [K]** and **`breakpoints_time` [K]** — **VARIABLE-LENGTH, DATA-DEPENDENT.** `app.py` (L77-80) takes only `breakpoints_timestamps = breakpoints_time` and feeds it to `features_extractor`. Empirically K varied 4 / 16 / 74 for T = 30 / 120 / 480, and K=0 for a constant (peak-free) input.

`breakpoints_idx` is computed by **`get_transitions`** (`activity_transition.py` L30-54), which is a pure classical peak-picker — **no learned parameters**:

```
def get_transitions(self, is_transition_probability):
    breakpoints = find_peaks_multiple_thresholds(
        is_transition_probability,
        probability_thresholds,      # [0.9, 0.8, 0.4, 0.2]
        minimum_distances,           # [2, 3, 5, 10]
        prominence,                  # 0.25
        wlen,                        # 5
        use_distance_for_min_peak,   # True
        two_sided_prominence,        # False
        prominence_operator)         # 'base'
    if torch.numel(breakpoints) > 0:
        min_distance = min(minimum_distances)      # = 2
        if breakpoints[0] > min_distance:          # first peak index > 2 ?
            breakpoints = torch.cat([torch.tensor([0]), breakpoints])   # force a breakpoint at t=0
    return breakpoints
```

Then `breakpoints_time = timestamp[breakpoints_idx] = merged[:,0][breakpoints_idx]`.

So the variable-length step is `find_peaks_multiple_thresholds` (threshold + prominence + multi-scale distance NMS on the `[T]` probability), plus the "prepend index 0" rule, then a gather from column 0. **This is the exact operation to move into TypeScript.** Threshold/prominence/distance constants are in §5/§6.

---

## 4. Split recommendation (CoreML boundary)

**Cut immediately after the sigmoid.**

- **CoreML model:**
  - Input: `merged` `[T, 48]` float32 (T dynamic / enumerated). (Or `[T,29]` if you prefer to gather in TS.)
  - Graph: FeaturesSelector gather → (permute) → BatchNorm1d(29) → 4× (Conv1d same-pad → GELU → BatchNorm1d) → (permute) → MLP `[Linear→LeakyReLU(0.01)]×3 → Linear(128→1)` → **Sigmoid** → squeeze.
  - **Output: `is_transition_probability` `[T]`** float32 in `[0,1]`. (Drop the Dropouts — inference no-ops. You can also keep the `[T]` output as `[1,T]`; squeeze in TS.)
  - Also pass `merged[:,0]` (the timestamp column) straight through in TS — it never enters the NN.

- **TypeScript post-step** (turns `[T]` prob → breakpoint timestamps):
  1. `idx = getTransitions(prob)` — the peak-picker in §6 (constants: thresholds `[0.9,0.8,0.4,0.2]`, distances `[2,3,5,10]`, prominence `0.25`, wlen `5`, prominence_operator `'base'`, two_sided `false`, use_distance_for_min_peak `true`).
  2. If `idx.length > 0 && idx[0] > 2` → `idx = [0, ...idx]`.
  3. `breakpoints_timestamps = idx.map(i => merged[i][0])` (gather column 0).

This reproduces `segmentation.forward(...)[0]` exactly, with the entire learned computation inside CoreML and only deterministic integer/threshold logic in TS.

Arithmetic of the gather post-step: for kept peak index `i`, output timestamp `= merged[i, 0]` (column 0 is already the minute timestamp; no scaling). Segment boundaries are the sorted `idx`; the day is split at those minute indices.

---

## 5. Constants / buffers / thresholds (read from the loaded model)

`segmentation` attributes (used by `get_transitions`):

| attribute | value |
|-----------|-------|
| `probability_thresholds` | `[0.9, 0.8, 0.4, 0.2]` (float) |
| `minimum_distances` | `[2, 3, 5, 10]` (int, minutes) |
| `prominence` | `0.25` |
| `prominence_operator` | `'base'` |
| `two_sided_prominence` | `False` |
| `wlen` | `5` |
| `use_distance_for_min_peak` | `True` |
| (derived) `min_distance` | `min(minimum_distances) = 2` |

NN hyperparameters / baked buffers:

- `features_extractor.input_channels = 29`, `reduce = False`, conv `output_channels = 128`, `receptive_field = 15`, `total_padding = 7`, `total_stride = 1`.
- `fc.n_features = 128`, `fc.output_dim = 1`.
- Activations: conv stages **GELU**; MLP **LeakyReLU(negative_slope=0.01)**; head **Sigmoid**.
- Dropout p = 0.1 (all, inference no-op). BatchNorm `eps=1e-5`, `momentum=0.1`.
- `features_selector.features_idx` (int64, 29): `[1,30,3,4,5,6,7,8,9,12,13,14,15,16,17,18,19,20,47,31,32,33,40,41,42,43,44,45,46]`.
- BatchNorm/Conv weights+biases and running stats are baked into the `.pt` (23552 batches tracked) — export them with the graph; no runtime stats.

---

## 6. TypeScript reference for the peak-picker (mirror of `common/pytorch/utils.py`)

Operate on `x = prob` (a `Float32Array` of length T). All indices are integers into `x`.

### 6a. `findPeaks(x, height=0.2, distance=2, prominence=0.25, wlen=5, prominence_operator='base', two_sided=false)`
(`find_peaks`, utils.py L448-533)
1. If `x.length < 3` → return `[]`.
2. **Local maxima (strict):** candidate `i` (for `i` in `1..T-2`) kept iff `x[i] > x[i-1] && x[i] > x[i+1]`. (Strict `>`, so flat plateaus are not peaks; endpoints 0 and T-1 never qualify here.)
3. **Height filter (strict):** keep `i` iff `x[i] > 0.2`.
4. **Prominence filter** (wlen=5>0, prominence=0.25): for each peak `i`:
   - `start = max(0, i - 5)`, `end = min(T, i + 5 + 1)`.
   - `leftVals = x[start..i]` reversed (i.e. `x[i-1], x[i-2], …`), `rightVals = x[i+1..end-1]`.
   - `leftProm = prominenceBase(leftVals, x[i])`, `rightProm = prominenceBase(rightVals, x[i])`.
   - `computed = two_sided ? min(leftProm,rightProm) : max(leftProm,rightProm)` → here **max**.
   - keep iff `computed >= 0.25`.
5. **Distance NMS** (distance=2, only if >1 peak): scipy `_select_by_peak_distance` with priority `= x[peak]`:
   - `d = ceil(2) = 2`. Process peaks in **descending priority**; when a peak is kept, remove any not-yet-removed peak whose index is within `< d` (strictly less than 2) on either side. Return survivors (original order).

### 6b. `prominenceBase(vals, xPeak)` (operator `'base'`; `_prominence` L616-673 + `find_base` L756-783)
- `return (xPeak - findBase(vals)) / xPeak`.
- `findBase(vals)`: if `vals.length < 2` return `vals[0]`. Else walk outward from `vals[0]`: `base = vals[0]`; for `k = 1..`: if `vals[k] > base` **stop and return base** (signal turned back up); else `base = vals[k]` (descend into the valley). If never turns up, return the final (lowest) `base`. => the valley floor between the peak and the nearest higher sample within the window, on that side.

### 6c. `findPeaksMultipleThresholds(x)` (`find_peaks_multiple_thresholds` L264-294)
1. `heights = [0.9,0.8,0.4,0.2]`, `distances = [2,3,5,10]` (paired; thresholds descending ↔ distances ascending).
2. `peaks = findPeaks(x, height=min(heights)=0.2, distance=min(distances)=2, prominence=0.25, wlen=5, prominence_operator='base', two_sided=false)`.
3. If `heights.length > 1 && peaks.length > 1` → `peaks = postProcessPeaks(x, peaks, heights, distances, use_distance_for_min_peak=true)`.
4. return `peaks`.

### 6d. `postProcessPeaks(x, peaks, thresholds, distances, useDistanceForMinPeak=true)` (L534-584)
Enforces "stronger transitions may sit closer together; weaker ones need a larger gap":
```
kept = [peaks[0]]
for i in 1..peaks.length-1:
    cand = peaks[i]; candVal = x[cand]
    last = kept[last]; lastVal = x[last]
    selVal = useDistanceForMinPeak ? min(lastVal, candVal) : max(lastVal, candVal)   // -> min
    // choose the largest threshold that selVal meets, take its paired distance
    // mask = thresholds <= selVal ; among masked, pick argmax(threshold) -> its distance
    relevantDistance = distanceForHighestThresholdSatisfied(selVal, thresholds, distances)
    if (cand - last) >= relevantDistance:
        kept.push(cand)
    else if candVal > lastVal:
        kept[last] = cand      // replace with the higher of the two
    // else: drop cand
return kept
```
`distanceForHighestThresholdSatisfied(v)`: over pairs where `threshold <= v`, take the pair with the **largest threshold** and return its distance. E.g. v≥0.9→2, 0.8≤v<0.9→3, 0.4≤v<0.8→5, 0.2≤v<0.4→10. (If `v < 0.2` no threshold is satisfied — cannot occur here because every peak already passed the height>0.2 gate, so `selVal>0.2`.)

### 6e. `getTransitions(x)` (wrapper, L30-54)
```
bp = findPeaksMultipleThresholds(x)
if (bp.length > 0 && bp[0] > 2) bp = [0, ...bp]   // min(minimum_distances)=2
return bp
```

### 6f. Final gather
```
breakpoints_timestamps = getTransitions(prob).map(i => merged[i][0])
```

---

## 7. Edge cases verified empirically
- **Constant / peak-free input** (`prob` flat): `findPeaks` returns `[]` → `breakpoints_idx` and `breakpoints_time` are length-0; **`prob` is still full length T** (fixed). CoreML output unaffected.
- **`return_durations` flag:** ignored; identical output for `False`/`True`.
- **Index 0 / T-1:** never produced by `findPeaks` (strict interior maxima). Index 0 can only appear via the §6e prepend rule; index T-1 never appears.
- **Determinism:** the whole post-step is integer/threshold logic — bit-reproducible in TS given the same `prob`.
