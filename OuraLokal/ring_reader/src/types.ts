
export interface EcoreActivityInputs {

  target_progress: number;

  daily_target: number;

  target_meters?: number;

  inactive_minutes: number;

  met_min_medium: number;

  met_min_high: number;

  inactivity_alerts: number;

  target_reference: number;

  minutes_medium: number;

  minutes_high: number;

  goal_met_flag: number;

  coverage: number;

  approx: string[];
}

export interface RingData {
  generated_at: string;
  is_mock?: boolean;
  device: { battery_pct: number | null; battery_mv?: number | null; firmware?: string };
  readiness: {
    score: number | null;

    score_exact?: boolean;

    score_approx?: number | null;
    resting_hr_bpm: number | null;
    hrv_rmssd_ms: number | null;
    temp_deviation_c: number | null;

    temp_trend_c?: number | null;
  };
  sleep: {
    score: number | null;

    score_exact?: boolean;

    score_approx?: number | null;
    total_h: number | null;
    stages_h: { deep: number; rem: number; light: number; awake: number };
    hr_bpm: number | null;
    breath_per_min: number | null;

    breath_min_per_min?: number | null;
    breath_max_per_min?: number | null;

    breath_source?: 'sensor' | 'estimated' | null;
    skin_temp_c: number | null;
    spo2_pct?: number | null;
    bedtime?: string | null;
    wake_time?: string | null;
    total_sleep_h?: number | null;
    efficiency?: number | null;
    latency_min?: number | null;
    wake_count?: number | null;
    waso_min?: number | null;
    hypnogram?: string | null;

    movement_30s?: string | null;

    midpoint?: string | null;
    highest_temp_c?: number | null;

    naps?: { start: string; end: string; min: number }[] | null;

    sessions?: { feature: number; name: string; starts: number; ends: number; abbrueche: { grund: string; n: number }[] }[] | null;

    battery_bed_pct?: number | null;
    battery_wake_pct?: number | null;
    stages_exact?: boolean;

    stage_source?: 'exact' | 'estimated' | 'none' | 'cloud';

    stage_v2?: boolean;
    stage_confidence?: number | null;
    epoch_sec?: number | null;
  };
  insights?: {
    recovery_index?: number | null;
    hrv_rmssd_ibi_ms?: number | null;
    hrv_recovery_slope_ms?: number | null;
    nocturnal_hr_dip_bpm?: number | null;
    spo2_nadir_pct?: number | null;
    spo2_time_below_90_pct?: number | null;
    spo2_time_below_95_pct?: number | null;
    perfusion_index?: number | null;
    temp_z_score?: number | null;

    cva_years?: number | null; pwv_ms?: number | null; cva_n?: number | null; cva_quality?: number | null;
    vo2max?: number | null;
    bmr_kcal?: number | null;
    active_kcal?: number | null;

    total_kcal?: number | null;

    calorie_coverage?: number | null;
    restlessness?: number | null;

    wear_hours?: number | null;
    charging_hours?: number | null;

    steps?: number | null;

    eq_distance_8m?: number | null;

    rhr_time_min?: number | null;
  };
  activity: {
    score: number | null;

    score_exact?: boolean;

    score_approx?: number | null;
    active_min: number | null;
    sedentary_min: number | null;
    motion_events: number | null;
    met_peak?: number | null;

    moving_hours?: number | null;

    intensity?: number[] | null;

    class_5_min?: string | null;

    hr_zone_min?: number[] | null;

    workout_min_no_hr?: number | null;

    restorative_min?: number | null;

    max_hr?: number | null;

    workout_hr?: { startMin: number; endMin: number; hr: (number | null)[] }[] | null;

    ecore_inputs?: EcoreActivityInputs;

    actinfo?: { met: number[]; lastMin: number; alerts: number; sleeps: { s: number; e: number }[] } | null;
  };
  hr: { resting: number | null; median: number | null; p90: number | null; max: number | null };
  temperature_trend_c: number[];
  hrv_trend_ms: number[];
  series?: {
    hr: { m: number; v: number }[];

    hrNight?: { m: number; v: number }[];

    intensity?: { m: number; v: number }[];
    spo2: { m: number; v: number }[];
    skin_temp: { m: number; v: number }[];
    hrv: { m: number; v: number }[];
  };
  date?: string;
  record_count?: number;
}

export interface DayHead {

  nachtHrMean?: number;
  date: string;
  readiness: number | null;
  sleep: number | null;

  total_sleep_h?: number | null;

  sleep_time_avg_min?: number | null;

  resting_hr_avg?: number | null;
  activity: number | null;
  hrv_ms: number | null;
  resting_hr: number | null;
  hr_max: number | null;
  skin_temp_c: number | null;
  temp_dev_c: number | null;
  spo2_pct?: number | null;
  battery_pct: number | null;
  records: number | null;
}

export interface DayIndex {
  days: DayHead[];
  count: number;
}
