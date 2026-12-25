
export interface Decoded { [k: string]: unknown }

const i16le = (b: Uint8Array, o: number) => {
  const v = b[o] | (b[o + 1] << 8);
  return v & 0x8000 ? v - 0x10000 : v;
};
const u32le = (b: Uint8Array, o: number) =>
  (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const i8 = (v: number) => (v & 0x80 ? v - 0x100 : v);

export function decodeTimeSync(b: Uint8Array): Decoded | null {
  if (b.length < 4) return null;
  return { unix_time: u32le(b, 0) };
}

export function decodeTemperatures(b: Uint8Array): Decoded | null {
  const temps: number[] = [];
  for (let o = 0; o + 2 <= b.length; o += 2) {
    const c = i16le(b, o) / 100;
    if (c > -40 && c < 85) temps.push(Math.round(c * 100) / 100);
  }
  return temps.length ? { temps_c: temps } : null;
}

export function decodeHrv(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  const hr: number[] = [], rm: number[] = [];
  for (let o = 0; o + 2 <= b.length; o += 2) { hr.push(b[o]); rm.push(b[o + 1]); }
  return { hr_bpm: hr, rmssd_ms: rm, interval_min: 5 };
}

export function decodeActivityInfo(b: Uint8Array): Decoded | null {
  if (b.length < 1) return null;
  const met: number[] = [];
  for (let i = 1; i < b.length; i++) {
    const x = b[i];
    const m = x < 0x80 ? x * 0.1 : 12.8 + (x - 128) * 0.2;
    met.push(Math.round(m * 100) / 100);
  }
  return { state: b[0], met };
}

export function decodeSpo2RPi(b: Uint8Array): Decoded | null {
  if (b.length < 4 || (b.length - 1) % 3 !== 0) return null;
  const r: number[] = [], pi: number[] = [];
  for (let o = 1; o + 3 <= b.length; o += 3) {
    r.push(Math.round((((b[o] << 8) | b[o + 1]) / 16384) * 1000) / 1000);
    pi.push(Math.round(((b[o + 2] / 255) * 0.05) * 10000) / 10000);
  }
  return { r, perfusion_index: pi };
}

export function decodeIbiAmplitude(b: Uint8Array): Decoded | null {
  if (b.length !== 14) return null;
  const ibi = [
    (b[6] & 1) | (b[0] << 3) | ((b[12] >> 5) & 6),
    (b[7] & 1) | (b[1] << 3) | ((b[12] >> 3) & 6),
    (b[8] & 1) | (b[2] << 3) | ((b[12] >> 1) & 6),
    (b[9] & 1) | (b[3] << 3) | ((b[12] & 3) << 1),
    (b[10] & 1) | (b[4] << 3) | ((b[13] >> 5) & 6),
    (b[11] & 1) | (b[5] << 3) | ((b[13] >> 3) & 6),
  ];
  const shift = (b[13] & 0x0f) === 7 ? 0 : (b[13] & 0x0f) + 1;

  const amplitude = [0, 1, 2, 3, 4, 5].map((k) => (b[6 + k] >> 1) << shift);
  const hr = ibi.filter((i) => i >= 300 && i <= 2000).map((i) => Math.round(60000 / i));
  return { ibi_ms: ibi, amplitude, hr_bpm: hr };
}

export function decodeBedtimePeriod(b: Uint8Array): Decoded | null {
  if (b.length < 8) return null;
  const start = u32le(b, 0), end = u32le(b, 4);
  return { bedtime_start_ds: start, bedtime_end_ds: end, duration_hours: (end - start) / 10 / 3600 };
}

export function decodeMotion(b: Uint8Array): Decoded | null {
  if (b.length < 4) return null;
  return {
    orientation: b[0] >> 5,
    motion_seconds: b[0] & 0x1f,
    avg_x: i8(b[1]) * 8, avg_y: i8(b[2]) * 8, avg_z: i8(b[3]) * 8,
  };
}

export function decodeDebugData(b: Uint8Array): Decoded | null {
  if (b.length < 1) return null;
  if (b[0] === 0x24 && b.length >= 5) {
    return { battery_pct: b[1], battery_mv: b[2] | (b[3] << 8) };
  }
  return null;
}

export function decodeGreenIbiQuality(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  const ibi: number[] = [], qualityA: number[] = [], qualityB: number[] = [], hr: number[] = [];
  for (let o = 0; o + 2 <= b.length; o += 2) {
    const v = (b[o + 1] & 0x07) | (b[o] << 3);
    const qa = (b[o + 1] >> 3) & 0x03;
    const qb = (b[o + 1] >> 5) & 0x07;
    if (qa <= 1 && qb === 0 && v >= 300 && v <= 2000) hr.push(Math.floor(60000 / v));
    ibi.push(v); qualityA.push(qa); qualityB.push(qb);
  }

  return { ibi_ms: ibi, quality: qualityA, quality_b: qualityB, hr_bpm: hr };
}

export function decodeSpo2Event(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  let end = b.length;
  if (b[end - 1] === 0xff) end--;
  const spo2 = Array.from(b.slice(1, end));
  return spo2.length ? { spo2_percent: spo2 } : null;
}

export const ACM_WINDOW_SEC = 30;
export function decodeSleepAcmPeriod(b: Uint8Array): Decoded | null {
  if (b.length < 12) return null;
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  const fp = (frac: number, int: number) => int + frac / 255;
  const q12 = (lo: number, hi: number) => ((lo | ((hi & 0x0f) << 8)) / 4095) + (hi >> 4);
  const mad = [r4(fp(b[0], b[1])), r4(fp(b[2], b[3])), r4(fp(b[4], b[5]))];
  return {
    acm_mad: [...mad, r4(q12(b[6], b[7])), r4(q12(b[8], b[9])), r4(q12(b[10], b[11]))],
    acm_motion: r4((mad[0] + mad[1] + mad[2]) / 3),
    window_seconds: ACM_WINDOW_SEC,
  };
}

export const MOTION_LEVEL_SEC = 30;
export function decodeMotionPeriod(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  const levels: number[] = [];
  for (let i = 1; i < b.length; i++) {
    for (const sh of [6, 4, 2, 0]) levels.push((b[i] >> sh) & 0x03);
  }
  return { seq: b[0] & 0x0f, motion_levels: levels, level_seconds: MOTION_LEVEL_SEC };
}

export function decodeStateText(b: Uint8Array): Decoded | null {
  if (b.length < 1) return null;
  const text = new TextDecoder().decode(b.slice(1)).replace(/\0+$/, '').trim();
  return { state: b[0], text };
}

export function decodeFeatureSession(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  const out: Decoded = { feature_id: b[0], session_status: b[1] };
  if (b.length >= 3) out.feature_class = b[2];
  if (b.length > 3) {
    out.rest_hex = Array.from(b.slice(3)).map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  return out;
}

const PHASES = ['deep', 'light', 'rem', 'awake'];
export function decodeSleepPhases(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  const phases: string[] = [];
  for (let i = 1; i < b.length; i++) {
    for (const sh of [6, 4, 2, 0]) phases.push(PHASES[(b[i] >> sh) & 0x03]);
  }
  return { header: b[0], phases };
}

export function decodeU16Samples(b: Uint8Array, key: string): Decoded | null {
  if (b.length === 0 || b.length % 2 !== 0) return null;
  const out: number[] = [];
  for (let o = 0; o + 2 <= b.length; o += 2) out.push(b[o] | (b[o + 1] << 8));
  return { [key]: out };
}

export function decodeBody(tag: number, body: Uint8Array): Decoded | null {
  switch (tag) {
    case 0x42: return decodeTimeSync(body);
    case 0x45: case 0x53: return decodeStateText(body);
    case 0x46: case 0x69: case 0x75: return decodeTemperatures(body);
    case 0x47: return decodeMotion(body);
    case 0x4b: case 0x4e: case 0x5a: return decodeSleepPhases(body);
    case 0x50: return decodeActivityInfo(body);
    case 0x59: return decodeU16Samples(body, 'ambient');
    case 0x5d: return decodeHrv(body);
    case 0x60: return decodeIbiAmplitude(body);
    case 0x61: return decodeDebugData(body);
    case 0x6b: return decodeMotionPeriod(body);
    case 0x6c: return decodeFeatureSession(body);
    case 0x6f: return decodeSpo2Event(body);
    case 0x72: return decodeSleepAcmPeriod(body);
    case 0x74: return decodeU16Samples(body, 'intensity');
    case 0x76: return decodeBedtimePeriod(body);
    case 0x80: return decodeGreenIbiQuality(body);
    case 0x8b: return decodeSpo2RPi(body);
    default: return null;
  }
}

export const EVENT_NAMES: Record<number, string> = {
  0x41: 'ring_start', 0x42: 'time_sync', 0x43: 'debug_event', 0x45: 'state_change',
  0x46: 'temp_event', 0x47: 'motion_event', 0x50: 'activity_info', 0x53: 'wear_event',
  0x5d: 'hrv_event', 0x60: 'ibi_and_amplitude', 0x61: 'debug_data', 0x69: 'temp_period',
  0x6b: 'motion_period', 0x72: 'sleep_acm_period', 0x75: 'sleep_temp_event',
  0x76: 'bedtime_period', 0x80: 'green_ibi_quality', 0x8b: 'spo2_r_pi',
};
