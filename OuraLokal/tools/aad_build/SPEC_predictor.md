# AAD `automatic_activity_detection_3_1_12` — Implementation Spec

Model version string: `3.1.12-stable.peaceful-deer-553`. Predictor core = **3,451,144 params** (matches "3.45M").
All facts below quoted from the TorchScript decompilation + read directly off the loaded `.pt`.

Top-level wiring (`app.py::AutomaticActivityDetectionModel.forward`):
```
features   = features_extractor(breakpoints_timestamps, context0, user1, merged)   # [N,113]
ring_met_segments   = features[:, 20]     # ring_met_avg_idx
segment_speeds      = features[:, 95]     # speed_idx
segment_has_location= features[:, 84]     # has_location_idx
past_activities0 = history_preprocessor(past_activities=None, ...)   # -> [0, 345]  (empty)
out = predictor(features.unsqueeze(0), past_activities0.unsqueeze(0), None, None, None)
raw_segments = out[0].squeeze(0)          # [N, 262]
attn_weights_history = out[1]
workouts, segments = post_processor(raw_segments, ring_met_segments, segment_speeds,
                                    segment_has_location, user_settings, activity_settings)
```
`context` = squeezed to **[4] = (year, month, day, weekday)**. `user` = **[14]** (see U-list). `merged` = **[T,48]** timeseries.

---

## A. FEATURES EXTRACTOR — `ActivitySegmentsMergedFeaturesExtractor`

**Pure arithmetic. Fully reimplementable in TS.** Output `features[N, F]`, **F = n_features = 113**.

### A.1 Segment boundaries from `breakpoints`
`time = merged[:,0]` (column 0 = `activity_day_minutes`, one row per minute).
1. If `len(breakpoints)>0 and breakpoints[0]==time[0]` → drop first breakpoint (`breakpoints[1:]`).
2. If `len(breakpoints)>0 and breakpoints[-1]==time[-1]` → drop last (`breakpoints[:-1]`).
3. `breakpoints = breakpoints.to(int32)`
4. `split_points = searchsorted(time, breakpoints)` (indices into `time`).
5. `splits = tensor_split(merged, split_points)` → **N = len(splits)** segments, each `[len_i, 48]`.
   (N = number of interior breakpoints + 1.)

### A.2 Per-segment aggregation (`extract_features_from_splits`)
Init `features = full([N,113], NaN)`. For each segment, for each aggregation-function `func_id` 0..15: gather the merged columns `func_col_idx[func_id]`, aggregate along dim 0 (over minutes), scatter into feature columns `func_feat_idx[func_id]`. Empty segment → agg returns `0`.

**Aggregation-function id table** (`extract_feature`, impl in `aad/pytorch/utils.py`; all NaN-aware):
| id | op | id | op | id | op | id | op |
|--|--|--|--|--|--|--|--|
|0|`nanmean`|4|`std`¹|8|`last` (idx −1)|12|`nanquantile .25`|
|1|`nanmean(abs)`|5|`max` (NaN→−inf)|9|`count` non-NaN|13|`nanquantile .75`|
|2|`nanmean(diff)`|6|`min` (NaN→+inf)|10|`nanmedian`|14|`nanquantile .90`|
|3|`nanmean(abs(diff))`|7|`first` (idx 0)|11|`nanquantile .10`|15|`nansum`|
¹ `std`: NaN-aware; returns NaN if <2 valid values, else `torch.std` (population? no — torch default unbiased, ddof=1).

`diff` = first difference along dim 0. `q*` use `nanquantile` (linear interp).

### A.3 Timing features (`add_timing_features` → `TimingFeaturesExtractor`, offset = 4.0 h, `reference_day=None`)
From `context=(year,month,day,weekday)`, fill (broadcast to all N rows):
- col2 `day_of_year_sine`, col3 `day_of_year_cosine`
- col4 `day_of_week_sine`, col5 `day_of_week_cosine`  (weekday, phase 0.1)
- col6 `day_of_month_sine`, col7 `day_of_month_cosine`
- col8 `time_of_day_sine`, col9 `time_of_day_cosine`  where `time_of_day_minutes = features[:,0] + 4*60`
- **col111 `days_ago` is NOT filled** (reference_day=None) → stays NaN → 0.

(sin/cos helpers in `common/pytorch/utils.py`: `day_of_year_sine_cosine`, etc. Standard `2π·value/period`.)

### A.4 User features (`add_user_features`) — copy `user[user_feat_id]` → feature col:
`user_features_columns_idx = [(10,0),(11,1),(12,2),(13,3),(14,10),(15,11),(16,4),(17,5),(18,6),(19,7)]`
→ f10 age=u0, f11 biological_sex=u1, f12 height_m=u2, f13 weight_kg=u3, f14 shortterm_awake_sedentary_min_hr=u10, f15 shortterm_awake_sedentary_temperature=u11, f16 longterm_resting_hr_avg=u4, f17 longterm_resting_hr_dev=u5, f18 longterm_temperature_avg=u6, f19 longterm_temperature_dev=u7.
U-list (`USER_FEATURES_NAMES`, len 14): `age, biological_sex, height_m, weight_kg, longterm_resting_hr_avg, longterm_resting_hr_dev, longterm_temperature_avg, longterm_temperature_dev, longterm_hrv_avg, longterm_hrv_dev, shortterm_awake_sedentary_min_hr, shortterm_awake_sedentary_temperature, shortterm_awake_sedentary_hrv, shortterm_long_sleep_hrv`.

### A.5 Fill missing → `features = nan_to_num(features, 0.0)` (all remaining NaN → 0).

### A.6 `merged[T,48]` column order (`MERGED_CHANNELS_ORDER`)
```
0 activity_day_minutes   12 frequency_bin_high_frac      24 gait_amplitude_mg                 36 vertical_speed_mph
1 ring_met               13 frequency_bin_mid_frac       25 stride_amplitude_mg               37 positive_vertical_speed_mph
2 orientation            14 gait_amplitude_frac          26 stride_frequency_thresholded      38 negative_vertical_speed_mph
3 motion_seconds         15 stride_amplitude_frac        27 first_non_locomotor_freq_thresh   39 smooth_distance_km
4 acm_average_x          16 stride_frequency             28 stride_above_threshold_frac       40 smooth_speed_kmph
5 acm_average_y          17 sum_accel_mg_std             29 first_non_locomotor_above_thr_frac 41 smooth_vertical_speed_mph
6 acm_average_z          18 total_amplitude_mg           30 temperature_1                     42 smooth_positive_vertical_speed_mph
7 regular_motion         19 y_accel_std_ratio            31 latitude                          43 smooth_negative_vertical_speed_mph
8 low_intensity_motion   20 z_accel_std_ratio            32 longitude                         44 horizontal_accuracy
9 high_intensity_motion  21 first_non_locomotor_amp_mg   33 altitude                          45 vertical_accuracy
10 first_non_locomotor_freq 22 frequency_bin_high_mg     34 distance_km                       46 has_location
11 first_non_locomotor_amp_frac 23 frequency_bin_mid_mg  35 speed_kmph                        47 bpm
```

### A.7 Full 113-feature list  `name (source: func#agg of merged[col])`
0 start_activity_day_minutes (7 first, m0) · 1 duration_minutes (9 count, m0) · 2-9 timing (§A.3) · 10-19 user (§A.4) ·
20 ring_met__mean(0,m1) · 21 ring_met__std(4,m1) · 22 ring_met__median(10,m1) · 23 ring_met__mean_absolute_diff(3,m1) · 24 ring_met__min(6,m1) · 25 ring_met__max(5,m1) ·
26 acm_average_x__mean_absolute(1,m4) · 27 acm_average_x__mean_absolute_diff(3,m4) · 28 acm_average_y__mean_absolute(1,m5) · 29 acm_average_y__mean_absolute_diff(3,m5) · 30 acm_average_y__std(4,m5) · 31 acm_average_z__mean(0,m6) · 32 acm_average_z__mean_absolute_diff(3,m6) ·
33 high_intensity_motion_count__max(5,m9) · 34 __mean(0,m9) · 35 __mean_absolute_diff(3,m9) · 36 __std(4,m9) · 37 low_intensity_motion_count__mean(0,m8) · 38 __std(4,m8) · 39 motion_seconds__mean(0,m3) · 40 __mean_absolute_diff(3,m3) · 41 regular_motion__mean(0,m7) · 42 __mean_absolute_diff(3,m7) ·
43 bpm__q25(12,m47) · 44 bpm__q75(13,m47) · 45 bpm__q90(14,m47) · 46 bpm__max(5,m47) · 47 bpm__mean(0,m47) · 48 bpm__mean_diff(2,m47) ·
49 frequency_bin_high_frac__mean(0,m12) · 50 __mean_absolute_diff(3,m12) · 51 frequency_bin_high_mg__mean(0,m22) · 52 frequency_bin_mid_frac__mean(0,m13) · 53 __mean_absolute_diff(3,m13) · 54 frequency_bin_mid_mg__mean(0,m23) ·
55 stride_frequency__mean(0,m16) · 56 __mean_diff(2,m16) · 57 __mean_absolute_diff(3,m16) · 58 stride_frequency_thresholded__q75(13,m26) · 59 __q90(14,m26) · 60 stride_above_threshold_frac__mean(0,m28) ·
61 stride_amplitude_mg__mean(0,m25) · 62 __mean_absolute_diff(3,m25) · 63 stride_amplitude_frac__mean(0,m15) · 64 __mean_absolute_diff(3,m15) · 65 __std(4,m15) · 66 gait_amplitude_frac__mean(0,m14) · 67 __std(4,m14) · 68 __mean_absolute_diff(3,m14) ·
69 total_amplitude_mg__mean(0,m18) · 70 __std(4,m18) · 71 __mean_diff(2,m18) · 72 __mean_absolute_diff(3,m18) · 73 sum_accel_mg_std__mean(0,m17) · 74 __mean_absolute_diff(3,m17) · 75 y_accel_std_ratio__mean(0,m19) · 76 __mean_absolute_diff(3,m19) · 77 z_accel_std_ratio__mean(0,m20) · 78 __mean_absolute_diff(3,m20) ·
79 temperature_1__min(6,m30) · 80 __mean(0,m30) · 81 __max(5,m30) · 82 __mean_diff(2,m30) · 83 __mean_absolute_diff(3,m30) ·
**84 has_location__mean(0,m46)** · 85 horizontal_accuracy__mean(0,m44) · 86 __min(6,m44) · 87 __max(5,m44) · 88 vertical_accuracy__mean(0,m45) · 89 __min(6,m45) ·
90 smooth_speed_kmph__mean(0,m40) · 91 __median(10,m40) · 92 __std(4,m40) · 93 __mean_diff(2,m40) · 94 __mean_absolute_diff(3,m40) · **95 smooth_speed_kmph__q75(13,m40)** · 96 __q25(12,m40) ·
97 latitude__first(7,m31) · 98 __mean(0,m31) · 99 __last(8,m31) · 100 longitude__first(7,m32) · 101 __mean(0,m32) · 102 __last(8,m32) · 103 altitude__first(7,m33) · 104 __min(6,m33) · 105 __mean(0,m33) · 106 __max(5,m33) · 107 __last(8,m33) ·
108 smooth_vertical_speed_mph__mean(0,m41) · 109 smooth_positive_vertical_speed_mph__mean(0,m42) · 110 smooth_negative_vertical_speed_mph__mean(0,m43) · 111 days_ago (unset→0) · 112 is_labeling (unset→0).

Special idxs (read off model): **ring_met_avg_idx=20, speed_idx=95, has_location_idx=84.**

---

## B. PREDICTOR NN — `ActivitySegmentsPredictor` (3,451,144 params)

Inputs: `segments = features[1, N, 113]`, `history[1, H, 345]` (H=0 empty), masks None.
`Fh = n_context_features(85) + embeddings_with_probs_dim(260) = 345`.

Split of the 113 feature cols:
- `start_activity_day_minutes = segments[:,:,0]`; `end_activity_day_minutes = segments[:,:,0]+segments[:,:,1]-1`.
- **Primary input** = `segments[:,:, segments_primary_features_idx]` = cols **[1..110]** → **110 feats**.
- **Secondary/context input** = `segments[:,:, segments_context_features_idx]` = **85 feats** (a reordered subset incl. col111 days_ago, col112 is_labeling; excludes col0).

### B.1 Primary path — `IndividualSegmentsPredictor` (operates per-segment, LSTM over the N axis)
```
x = BatchNorm1dPermuted(110)          # BN over feature dim, eps 1e-5, momentum 0.1
x = initial_fc(x)                     # MLP 110->128, then 6×(128->128); block=[Linear, LeakyReLU(0.01), Dropout]; last Linear no act
x = permute(0,2,1)                    # [B,128,N]
x = Conv1dBlock(x)                    # 2×[Conv1d(128,128,k=3,pad=1) -> GELU -> BatchNorm1d -> Dropout(0.05)]; edge pad 'replicate'
x = permute(0,2,1)                    # [B,N,128]
x,_ = LSTM(x)                         # bidirectional, in=128 hidden=128 batch_first -> [B,N,256]
x = head_fc(x)                        # MLP 256->128, 5×(128->128), ->260; block=[Linear,LeakyReLU(0.01),Dropout]; last Linear no act
# split: x[...,:4]=probs(logits), x[...,-256:]=embedding
```
`output_dim=260 = 4 probs + 256 embedding`. `convert_to_probabilities=True` → `sigmoid` on the 4 probs; embedding passed raw (`embeddings_as_onehot=False`). NB: MLP activation = **LeakyReLU(0.01)**; conv activation = **GELU**; conv order is conv→act→**BN**→dropout. Dropout is inert at inference.

### B.2 Secondary path — transformer (`use_secondary_path=True`, always on)
```
x_seg_ctx = ContextEmbedding(segments[:,:,ctx_idx])   # MLP 85->312 (9 Linear, LeakyReLU/Dropout) -> [B,N,312]
x_his_ctx = ContextEmbedding(history[:,:,:85])        # same net -> [B,H,312]
x_seg = Combinator(x_seg_ctx, x_pred_prim_RAW)        # normalize first 256 dims (L2) of the 260 activity vec, then CONCAT -> 312+260=572
x_his = Combinator(x_his_ctx, history[:,:,-260:])     # 572
concat = HistorySegmentsConcatenator(x_seg, x_his)    # cat along seq [his;seg], +source_flag col -> 573
   # attn masks: history='none', segments='causal', history->segments='full', segments->history='none'
x, attn = HistorySegmentsTransformer(concat)          # Linear 573->336; 1 Pre-LN encoder layer
   #   TransformerEncoderLayerWithAttentionWeights: norm_first=True, MHA 6 heads embed=336 with
   #   low-rank k_proj/v_proj (336->64) then MHA(kdim=vdim=64); FF 336->672 GELU ->336
x = x[:, -N:, :]                                       # keep segment rows
x_pred_sec = SecondaryPredictor(x)                     # BatchNorm(336) + head MLP 336->...->260
```

### B.3 Ensemble + time (final output)
```
x_pred_ensemble = Ensemble(x_pred_prim_RAW, x_pred_sec_RAW)   # mode='concat': cat(260,260)=520 -> fc 520->312->..->260 -> sigmoid first 4
out_ensemble    = cat([start[...,None], end[...,None], x_pred_ensemble], -1)   # -> C=262
return (out_ensemble, attn_weights, out_prim, out_sec)
```
`raw_segments = out[0].squeeze(0)` → **`[N, 262]`**. (out_prim/out_sec are standalone diagnostics, unused downstream.)

### B.4 `raw_segments[N, 262]` OUTPUT COLUMN SEMANTICS  ← key
| col | meaning |
|--|--|
| 0 | `start_activity_day_minutes` (copied through, NOT a NN output) |
| 1 | `end_activity_day_minutes` = start + duration − 1 |
| **2** | **`is_workout` probability** (sigmoid)  ← THE WORKOUT PROBABILITY |
| 3 | `merge_with_next` probability (sigmoid) |
| 4 | `merge_with_previous` probability (sigmoid) |
| 5 | `is_sleep` probability (sigmoid) |
| 6..261 | **256-d activity-type EMBEDDING** (raw) — TYPE is encoded here, decoded by cosine similarity (§C), NOT as class logits |

There is **no per-type logit head and no calorie/intensity head**. Activity TYPE = nearest anchor embedding.

---

## C. ACTIVITY TYPE CLASSES

`post_processor.target_embeddings = [88, 256]`, `post_processor.activity_id_mapping = [88]` (int64).
Verified: **`target_embeddings == behavior_embedding.weight[1:89]`** (rows 1..88, skipping dense row0 `<EMPTY>`).

Decode (`embedding_to_activity_id`, `aad/pytorch/utils.py`):
1. `cos = cosine_similarity(pred_emb[:, None, :256], target_embeddings[None])` → `[Nseg, 88]`.
2. `top = topk(cos, top_k=3, dim=1)`; `min_cos = cos.min()`; `norm = (topk_sim - min_cos)/(1 - min_cos)`.
3. returns `[Nseg, 4, top_k]`: row0 = `activity_id_mapping[topk_idx]`, row1 = raw cosine sim, row2 = normalized sim, row3 = anchor index.
`normalize_target_embeddings = False` (post-proc default; embedding_to_activity_id also called with normalize flag from the mapping in a couple of spots).

**Number of matchable classes = 88.** `activity_id_mapping` values:
`[-1, 1..81, 71201, 71227, 71239, 65536, 65537, 65535]` — i.e. anchor index i (0..81) → activity id at that slot; last 6 are eating/relax/transport/nap/sleep/other.

**CYCLING = activity id 5, at anchor index 5** (confirmed `(activity_id_mapping==5).nonzero()==[5]`).

`behavior_name_to_id` (key ids): nothing −1 · badminton 1 · boxing 2 · crossCountrySkiing 3 · crossTraining 4 · **cycling 5** · dance 6 · elliptical 7 · strengthTraining 8 · hockey 9 · pilates 10 · rowing 11 · running 12 · swimming 13 · walking 14 · yoga 15 · golf 16 · tennis 17 · climbing 18 · downhillSkiing 19 · snowboarding 20 · hiking 21 · … · HIIT 30 · … · mountainBiking 41 · nordicWalking 42 · … · barre 81 · other 65535 · nap 65536 · sleep 65537 · pause 65538 · meditation 70937 · eating 71201 · relax 71227 · transport 71239. (Full 91-entry map dumped in introspection; ids 1..81 are contiguous.)
`activity_id_blacklist = [-1]` (nothing) — always dropped.

---

## D. POST-PROCESSOR — `ActivitySegmentsPostProcessor`

Returns `(workouts, segments)`. Reads from `raw_segments`: emb=`[:,6:]`, is_workout=col2, merge_next=col3, merge_prev=col4, is_sleep=col5, start=col0, end=col1.

### D.0 Settings override
If `user_settings[1,4]` present and `col3 (settings_version)==1`: col0→is_workout_proba_threshold, col1→predicted_activity_proba_threshold, col2→min_workout_duration (each only if not NaN). `activity_settings[K,4]` (if rows>0) = `runtime_behavior_thresholds`, columns `[behavior_id, proba, predicted_activity_proba_override, duration]`. (`probability_threshold`/`minimum_duration_minutes`/`allow_non_wear` scalar args to the top-level model also overwrite the corresponding post-proc attrs before this runs.)

### D.1 `output_segments[N, 7 + 2·top_k = 13]` (one row per raw segment)
col0 start, col1 end, col2 is_workout_proba(=seg2), col3 is_sleep_proba(=seg5), col4 merge_with_previous(=seg4), col5 merge_with_next(=seg3), col6 cosine_sim(emb_i, emb_{i+1}) (last row unset), then for j in 0..2: col(7+2j)=top_j activity_id, col(8+2j)=top_j cosine sim.

### D.2 `behaviors_from_segments` → grouping
Per-segment classify: `is_workout = is_workout_proba ≥ thr AND is_workout_proba > is_sleep_proba` (and top1 not blacklisted). Because `apply_behavior_thresholds_at_segment_level=True`, if `runtime_behavior_thresholds` given, threshold is per-behavior (`_classify_segments_with_per_behavior_thresholds`, floored by min behavior proba). `is_sleep = is_sleep_proba ≥ is_sleep_thr AND is_sleep_proba > is_workout_proba`.
Group consecutive segments; start a new group when: both neighbors non-behavior (skip), OR is_workout flips, OR is_sleep flips, OR (same class but `should_merge==False`).
`should_merge(emb1,emb2, mnext, mprev, cos_thr?)` = `cos(emb1,emb2) ≥ cosine_similarity_threshold` AND `mnext ≥ 0.5` AND `mprev ≥ 0.5` AND neither top1 blacklisted; if `merge_same_activity_id=True`, identical top1 id short-circuits to merge.
Per group compute (into `group_data_tensor[num,10]`): start, end, total_duration_minutes, duration-weighted is_workout_proba, weighted is_sleep_proba, min_merge_prev, min_merge_next, active(behavior) duration, max valid speed, duration-weighted has_location fraction; plus duration-weighted mean 256-emb.

### D.3 Second pass (`second_pass=True`)
Merge `workout — nothing(pause) — workout` when all hold: `should_merge(prev_emb, next_emb, cos_thr=cross_pause_cosine_similarity_threshold)`; cur is neither workout nor sleep; prev & next are workouts; `pause.total_dur ≤ max_pause_duration_minutes`; `pause.dur ≤ max_pause_duration_percent·(prev.dur+next.dur)`; `pause.min_merge_next ≥ 0.5` and `pause.min_merge_prev ≥ 0.5`; and (`prevent_merging_fast_pauses=True`) `_can_merge_across_fast_pause`: pause considered mergeable if no GPS on pause/prev/next and `fast_pause_no_gps_policy=='allow'`, else `pause_speed ≤ max(fast_pause_max_speed_kmph, (1+fast_pause_speed_buffer_pct)·max(prev_speed,next_speed))`.

### D.4 Validity filter (per group)
`dur_idx = 7` (active duration, `use_active_duration=True`) else 2.
- workout valid: `w_workout_proba ≥ proba_thr AND ≥ w_sleep_proba AND dur ≥ min_workout_duration`.
- sleep valid: `w_sleep_proba ≥ is_sleep_thr AND ≥ w_workout_proba AND dur ≥ min_sleep_duration`.
- drop if top1 in `activity_id_blacklist`.
- Non-wear (`allow_non_wear_segments=False`): drop group if fraction of its minutes with `ring_met < non_wear_met_threshold` `≥ non_wear_met_fraction_threshold`.
Per-behavior overrides applied at workout level when `apply_behavior_thresholds_at_workout_level=True`.

### D.5 `drop_sleeps=True` → remove any group where sleep dominates (`is_sleep_proba > workout & ≥ is_sleep_thr`) or top1 ∈ `sleep_behavior_ids=[65537,65536]`. Then `_apply_predicted_activity_confidence_filter`: only active if `predicted_activity_proba_threshold > 0` (default 0 ⇒ OFF) → keep groups whose top1 confidence ≥ threshold (per-behavior override col2).

### D.6 `workouts = output_behaviors[num, 9]`
col0 start, col1 end, **col2 weighted is_workout probability**, then for j in 0..2: col(3+2j)=top_j activity_id, col(4+2j)=top_j confidence(cosine sim). **No duration/calorie columns** — duration is derived from start/end by the caller.

### D.7 Default constants (read off the model)
```
top_k=3                              is_workout_proba_threshold=0.5      is_sleep_proba_threshold=0.5
min_workout_duration_minutes=10      min_sleep_duration_minutes=15       merge_with_next_proba_threshold=0.5
cosine_similarity_threshold=0.60     cross_pause_cosine_similarity_threshold=0.60
max_pause_duration_minutes=10        max_pause_duration_percent=0.50
non_wear_met_threshold=0.80          non_wear_met_fraction_threshold=0.60
fast_pause_max_speed_kmph=6.0        fast_pause_speed_buffer_pct=0.15    fast_pause_has_location_threshold=0.10
fast_pause_no_gps_policy='allow'     merge_same_activity_id=True         second_pass=True   drop_sleeps=True
use_active_duration=True             prevent_merging_fast_pauses=True    normalize_target_embeddings=False
allow_non_wear_segments=False        apply_behavior_thresholds_at_segment_level=True / _workout_level=True
activity_id_blacklist=[-1]           sleep_behavior_ids=[65537,65536]
```
(NON_WEAR_MET_VALUE validator const = 0.1; validator expects context=4, user=14, met=2 cols, past_activities=72 cols, user_settings=4, activity_settings=4.)

---

## E. BEHAVIOR EMBEDDING — `BehaviorEmbedding`

`nn.Embedding` lookup table: `weight [89, 256]` (`num_embeddings=89, embedding_dim=256, norm_type=2`). Buffers `custom_keys[88]/custom_vals[88]` remap external behavior ids → dense 0..88 via `searchsorted` (`_has_custom_map=True`). `behavior_name_to_id`/`behavior_id_to_name` (91 entries) + `_name_to_dense`/`_dense_to_name` (89).

**Invocation path:** `behavior_embedding.forward` is called **only inside `ActivityHistoryPreprocessor.add_behavior_embeddings`** to embed past-activity ids into history rows.
**With `past_activities=None` (or empty): NOT invoked.** `ActivityHistoryPreprocessor.forward` short-circuits (preprocessor.py L611-622): if history is None/`numel==0` it returns `torch.empty([0, total_dim])` (`total_dim = n_history_features(89) + 256 = 345`) **before** `add_behavior_embeddings` (L634). So for the empty-history production path, the module's `forward` is dead.

**But the weights are still needed at inference (indirectly):** `post_processor.target_embeddings == behavior_embedding.weight[1:89]`. Those 88 anchor vectors are the type classifier (§C). For the CoreML/TS port you do **not** run `BehaviorEmbedding` as a layer — bake `weight[1:89]` as the constant `target_embeddings` and do cosine-similarity top-k in TS.

---

### Port checklist
- **CoreML NN**: the primary path (BN→MLP→Conv1d×2→BiLSTM→MLP), ContextEmbedding MLP, Combinator (L2-normalize+concat), Concatenator+masks, 1-layer Pre-LN transformer (low-rank kv, 6 heads), SecondaryPredictor, Ensemble MLP. With empty history H=0 the transformer still runs over the N segment rows (history contributes 0 tokens) — the **ensemble output is authoritative**, not primary-only.
- **TS glue**: A (segmentation + 16 NaN-aware aggregations + timing sin/cos + user copy + nan→0), C (cosine top-3 vs 88 anchors), D (grouping/second-pass/validity/drop-sleep, all thresholds above).
