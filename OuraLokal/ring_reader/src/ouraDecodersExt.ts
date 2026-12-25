
import { decodeBody, type Decoded } from './ouraDecoders';

const u16le = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const i16le = (b: Uint8Array, o: number) => {
  const v = b[o] | (b[o + 1] << 8);
  return v & 0x8000 ? v - 0x10000 : v;
};
const u32le = (b: Uint8Array, o: number) =>
  (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const i32le = (b: Uint8Array, o: number) =>
  (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) | 0;
const i8 = (v: number) => (v & 0x80 ? v - 0x100 : v);

function hex(b: Uint8Array, from = 0, to = b.length): string {
  let s = '';
  for (let i = Math.max(0, from); i < Math.min(to, b.length); i++) {
    s += b[i].toString(16).padStart(2, '0');
  }
  return s;
}

function ascii(b: Uint8Array, from = 0): string {
  let s = '';
  for (let i = from; i < b.length; i++) s += b[i] < 0x80 ? String.fromCharCode(b[i]) : '�';
  return s;
}

export const STATE_CHANGE_NAMES: Record<number, string> = {
  0: 'STATE_UNSPECIFIED', 1: 'STATE_NOT_IN_FINGER', 2: 'STATE_FINGER_DETECTION',
  3: 'STATE_FINGER_USER_ACTIVE', 4: 'STATE_FINGER_USER_IN_REST',
  5: 'STATE_FINGER_HR_USER_ACTIVE', 6: 'STATE_FINGER_HR_USER_IN_REST',
  7: 'STATE_OUT_OF_POWER', 8: 'STATE_CHARGING_PHASE', 9: 'STATE_RING_HIBERNATE_LOW_POWER',
  20: 'STATE_PRODUCTION_DIAGNOSTIC', 21: 'STATE_PRODUCTION_TESTING',
  22: 'STATE_PRODUCTION_TESTING_CHARGING', 30: 'STATE_HW_TEST',
};

export const MOTION_STATE_NAMES: Record<number, string> = {
  0: 'NO_MOTION', 1: 'RESTLESS', 2: 'TOSSING_AND_TURNING', 3: 'ACTIVE',
};

export function decodeRingStartInd(b: Uint8Array): Decoded | null {
  if (b.length < 14) return null;
  return {
    timestamp_u32: u32le(b, 0),
    byte_4: b[4], byte_9: b[9], byte_a: b[0x0a],
    byte_b: b[0x0b], byte_c: b[0x0c], byte_d: b[0x0d],
  };
}

export function decodeDebugEventInd(b: Uint8Array): Decoded | null {
  return { text: ascii(b, 0) };
}

export function decodeSleepSummary1(b: Uint8Array): Decoded | null {
  if (b.length < 4) return null;
  return { u16_at_off_0: u16le(b, 0), u16_at_off_2: u16le(b, 2), trailing_hex: hex(b, 4) };
}

export function decodePpgAmplitudeInd(b: Uint8Array): Decoded | null {
  if (b.length < 2) return null;
  const raw = u16le(b, 0);
  return { amplitude_normalized: raw / 65535, amplitude_raw_u16: raw };
}

export function decodeSleepSummary2(b: Uint8Array): Decoded | null {
  if (b.length !== 14) return null;
  return { header_hex: hex(b, 0, 8), u16_at_off_8: u16le(b, 8), u32_at_off_10: u32le(b, 10) };
}

export function decodeSleepSummary3(b: Uint8Array): Decoded | null {
  if (b.length !== 11) return null;
  return {
    byte_0: b[0], byte_1: b[1],
    u16_at_off_2: u16le(b, 2), u32_at_off_4: u32le(b, 4),
    u16_at_off_8: u16le(b, 8), byte_10: b[10],
  };
}

export function decodeUnknown56(b: Uint8Array): Decoded | null {
  if (b.length !== 1) return null;
  return { flag: b[0] };
}

export function decodeBleConnectionInd(b: Uint8Array): Decoded | null {
  const out: Decoded = {};
  for (const off of [0, 1, 6, 7, 8, 9]) {
    if (off < b.length) out[`u8_at_off_${off}`] = b[off];
  }
  out.trailing_hex = b.length > 10 ? hex(b, 10) : '';
  out.len = b.length;
  return out;
}

export function decodeUserInfo(b: Uint8Array): Decoded | null {
  if (b.length === 0) return null;
  return { user_info_kind: b[0], fields_hex: hex(b, 1), len: b.length };
}

export function decodeSelftestEvent(b: Uint8Array): Decoded | null {
  if (b.length < 4) return null;
  return { u16_at_off_0: u16le(b, 0), u16_at_off_2: u16le(b, 2), trailing_hex: hex(b, 4) };
}

export function decodeSleepPeriodInfo2(b: Uint8Array): Decoded | null {
  if (b.length < 10) return null;
  const motionCount = b[6];
  if (motionCount >= 0x79) return null;
  const sleepState = i8(b[7]);
  if (sleepState < 0 || sleepState >= 3) return null;
  return {
    average_hr: b[0] * 0.5,
    hr_trend: i8(b[1]) * 0.0625,
    mzci: b[2] * 0.0625,
    dzci: b[3] * 0.0625,
    breath: b[4] / 8,
    breath_v: b[5] / 8,
    motion_count: motionCount,
    sleep_state: sleepState,
    cv: u16le(b, 8) / 65536,
  };
}

export function decodeSpo2IbiAndAmplitude(b: Uint8Array): Decoded | null {
  if (b.length !== 13) return null;
  return { u8_values: Array.from(b) };
}

export function decodeEhrTraceEvent(b: Uint8Array): Decoded | null {
  const n = b.length;
  if (n < 5 || n > 14) return null;
  return { header_hex: hex(b, 0, 4), samples_u8: Array.from(b.subarray(4)) };
}

export function decodeSpo2DcEvent(b: Uint8Array): Decoded | null {
  if (b.length < 1) return null;
  return { channel_index: b[0], trailing_hex: hex(b, 1), len: b.length };
}

export function decodeTagEvent(b: Uint8Array): Decoded | null {
  if (b.length === 0) return null;
  return { event_kind: b[0], fields_hex: hex(b, 1), len: b.length };
}

export const REAL_STEP_WINDOW_SEC = 30;
export function decodeRealStepsFeatures(b: Uint8Array): Decoded | null {
  if (b.length !== 14) return null;
  return { u8_values: Array.from(b), window_seconds: REAL_STEP_WINDOW_SEC };
}

export function decodeScanStart(b: Uint8Array): Decoded | null {
  if (b.length < 3) return null;
  return {
    triggering_feature: b[0],
    trigger_reason: b[1],
    classification_metric: b[2],
    candidate_slots: Array.from(b.length >= 9 ? b.subarray(3, 9) : b.subarray(3)),
    trailing_hex: b.length > 9 ? hex(b, 9) : '',
  };
}

export function decodeScanEnd(b: Uint8Array): Decoded | null {
  if (b.length < 1) return null;
  const out: Decoded = { success_code: b[0] };
  if (b.length >= 4) out.u16_at_off_2 = u16le(b, 2);
  out.trailing_hex = hex(b, b.length >= 4 ? 4 : 1);
  out.len = b.length;
  return out;
}

export function decodeRtcBeaconInd(b: Uint8Array): Decoded | null {
  if (b.length !== 10) return null;

  return {
    unix_time_s: u32le(b, 0), unix_time: u32le(b, 0),
    reserved: hex(b, 4, 8), trailer_hex: hex(b, 8, 10),
  };
}

export function decodeAlertEvent(b: Uint8Array): Decoded | null {
  if (b.length < 1) return null;
  return { alert_byte_0: b[0], trailing_hex: hex(b, 1) };
}

export function decodeUnknown33Body(fullBody: Uint8Array): Decoded | null {
  if (fullBody.length !== 14) return null;
  const s: number[] = [];
  for (let i = 0; i < 6; i++) s.push(i16le(fullBody, 2 + i * 2));
  return {
    sub_op: fullBody[0],
    seq: fullBody[1],
    samples: [
      { x: s[0], y: s[1], z: s[2] },
      { x: s[3], y: s[4], z: s[5] },
    ],
    _decoder: 'unknown_33_body',
    _note: 'ringTimestamp framing not used by this record type; (ctr,sess) bytes carry data not timestamp',
  };
}

export class CvaPpgDecoder {

  private modeFlag = 0;

  private subCounter = 0;

  private accumulator = 0;

  private lastValue = 0;

  samplesTotal = 0;
  absolutesTotal = 0;
  deltasTotal = 0;
  recordsFed = 0;
  bytesFed = 0;

  reset(): void {
    this.modeFlag = 0;
    this.subCounter = 0;
    this.accumulator = 0;
    this.lastValue = 0;
  }

  resetSession(): void {
    this.reset();
    this.samplesTotal = 0;
    this.absolutesTotal = 0;
    this.deltasTotal = 0;
    this.recordsFed = 0;
    this.bytesFed = 0;
  }

  feed(payload: Uint8Array): { samples: number[]; absolutes: number; deltas: number } {
    const out: number[] = [];
    let absolutes = 0;
    let deltas = 0;
    for (const b of payload) {
      if (this.modeFlag) {
        if (this.subCounter <= 2) {
          this.accumulator |= b << (this.subCounter * 8);
          this.subCounter += 1;
        }
        if (this.subCounter === 3) {

          const sample = b & 0x80 ? (this.accumulator >>> 0) - 0x1000000 : this.accumulator >>> 0;
          this.lastValue = sample;
          out.push(sample);
          absolutes += 1;
          this.modeFlag = 0;
        }
      } else if (b === 0x80) {
        this.accumulator = 0;
        this.subCounter = 0;
        this.modeFlag = 1;
      } else {
        this.lastValue += i8(b);
        out.push(this.lastValue);
        deltas += 1;
      }
    }
    this.samplesTotal += out.length;
    this.absolutesTotal += absolutes;
    this.deltasTotal += deltas;
    this.recordsFed += 1;
    this.bytesFed += payload.length;
    return { samples: out, absolutes, deltas };
  }
}

const cvaPpg = new CvaPpgDecoder();

export function resetCvaPpgSession(): void {
  cvaPpg.resetSession();
}

export function decodeCvaRawPpg(b: Uint8Array): Decoded | null {
  const r = cvaPpg.feed(b);
  return {
    samples: r.samples,
    absolutes: r.absolutes,
    deltas: r.deltas,
    samples_in_record: r.samples.length,
    session_samples_total: cvaPpg.samplesTotal,
    session_absolutes: cvaPpg.absolutesTotal,
    session_deltas: cvaPpg.deltasTotal,
  };
}

function ddText(p: Uint8Array): Decoded | null {
  return { _dd: 'DebugDataText', text: ascii(p, 1) };
}

function ddSleepStatistics(p: Uint8Array): Decoded | null {
  if (p.length < 14) return null;
  return {
    _dd: 'DebugDataSleepStatistics',
    ticks_in_deep_sleep: u32le(p, 1),
    ticks_in_sleep: u32le(p, 5),
    ticks_awake: u32le(p, 9),
    pfsm_state: p[13],
  };
}

function ddFlashUsage(p: Uint8Array): Decoded | null {
  if (p.length < 13) return null;
  return {
    _dd: 'DebugDataFlashUsageStatistics',
    ticks_reading_flash: u32le(p, 1),
    ticks_writing_flash: u32le(p, 5),
    ticks_erasing_flash: u32le(p, 9),
  };
}

function ddPeriodInfo(p: Uint8Array): Decoded | null {
  if (p.length < 10) return null;
  return {
    _dd: 'DebugDataPeriodInfoStatistics',
    ticks_measuring_last_period: u32le(p, 1),
    systime_spent_in_last_state_s: u32le(p, 5) / 10,
    pfsm_state: p[9],
  };
}

function ddBleUsage(p: Uint8Array): Decoded | null {
  if (p.length < 13) return null;
  return {
    _dd: 'DebugDataBleUsageStatistics',
    ticks_fast_mode: u32le(p, 1),
    ticks_slow_mode: u32le(p, 5),
    ticks_advertising_mode: u32le(p, 9),
  };
}

function ddSecurityFailure(p: Uint8Array): Decoded | null {
  if (p.length < 5) return null;
  return { _dd: 'DebugDataSecurityFailure', kind: p[1], fields_hex: hex(p, 2) };
}

function ddFuelGauge(p: Uint8Array): Decoded | null {
  if (p.length < 14) return null;
  const cc = (i8(p[11]) << 16) | (p[12] << 8) | p[13];
  return {
    _dd: 'DebugDataFuelGaugeStatistics',
    battery_percentage: u16le(p, 1) / 256,
    average_battery_voltage_mv: u16le(p, 3),
    average_current_consumption: i32le(p, 5),
    remaining_capacity: u16le(p, 9),
    coulomb_counter: cc,
  };
}

function ddFingerDetection(p: Uint8Array): Decoded | null {
  if (p.length < 9) return null;
  let v = 0n;
  for (let i = 8; i >= 1; i--) v = (v << 8n) | BigInt(p[i]);
  return {
    _dd: 'DebugDataFingerDetection',
    detection_u64: v.toString(),
    detection_u64_hex: hex(p, 1, 9),
  };
}

function ddEventSync(p: Uint8Array): Decoded | null {
  if (p.length < 12) return null;
  return {
    _dd: 'DebugDataEventSyncStatistics',
    connection_interval: u16le(p, 1),
    synced_bytes_count: u32le(p, 3),
    sync_duration_in_ms: u32le(p, 7),
    mtu: p[11],
  };
}

function ddBootloaderLog(p: Uint8Array): Decoded | null {
  return { _dd: 'DebugDataBootLoaderDebugLog', fields_hex: hex(p, 1), len: p.length };
}

function ddFuelGaugeRegDump(p: Uint8Array): Decoded | null {
  if (p.length < 14) return null;
  return {
    _dd: 'DebugDataFuelGaugeRegisterDump',
    reg_id_a: u16le(p, 2),
    reg_id_b: u16le(p, 12),
    body_hex: hex(p, 4, 12),
  };
}

function ddRingHwInfo(p: Uint8Array): Decoded | null {
  if (p.length < 9) return null;
  return { _dd: 'DebugDataRingHwInformation', u32_at_3: u32le(p, 3), fields_hex: hex(p, 1) };
}

function ddChargingEnded(p: Uint8Array): Decoded | null {
  if (p.length < 12) return null;
  return {
    _dd: 'DebugDataChargingEndStatistics',
    u32_at_1: u32le(p, 1),
    u32_at_7: u32le(p, 7),
    fields_hex: hex(p, 1),
  };
}

function ddFuelGaugeLogRegs(p: Uint8Array): Decoded | null {
  if (p.length < 9) return null;
  return { _dd: 'DebugDataFuelGaugeLoggingRegisters', registers_hex: hex(p, 1, 9) };
}

function ddEventSyncCache(p: Uint8Array): Decoded | null {
  if (p.length < 13) return null;
  const u24 = (lo: number, hi: number) => u16le(p, lo) | (p[hi] << 16);
  return {
    _dd: 'DebugDataEventSyncCacheStatistics',
    header_read_count_from_cache: u24(1, 3),
    header_read_count_from_flash: u24(4, 6),
    event_read_count_from_cache: u24(7, 9),
    event_read_count_from_flash: u24(10, 12),
  };
}

function ddBatteryLevelChanged(p: Uint8Array): Decoded | null {
  if (p.length < 5) return null;
  return {
    _dd: 'DebugDataBatteryLevelChanged',
    battery_percentage: p[1],
    battery_voltage_mv: u16le(p, 2),
    reason: p[4],
  };
}

function ddHwTestStart(p: Uint8Array): Decoded | null {
  if (p.length < 13) return null;
  return { _dd: 'DebugDataHardwareTestStartValues', u16_at_2: u16le(p, 2), body_hex: hex(p, 5, 13) };
}

function ddHwTestResult(p: Uint8Array): Decoded | null {
  if (p.length < 2) return null;
  const phase = p[1];
  const body = p.subarray(2);
  const out: Decoded = { _dd: 'DebugDataHardwareTestResultValues', phase_byte: phase };
  if (phase === 0) {
    out.phase = 'init';
    if (body.length >= 12) {
      out.init_byte_2 = body[0];
      out.init_byte_3 = body[1];
      out.init_i32_at_4 = i32le(body, 2);
      out.init_i32_at_8 = body.length >= 10 ? i32le(body, 6) : null;
      if (body.length > 10) out.init_tail_hex = hex(body, 10);
    } else {
      out.body_hex = hex(body);
    }
  } else if (phase === 1) {
    out.phase = 'mid';
    if (body.length >= 4) {
      out.mid_u16_a = u16le(body, 0);
      out.mid_u16_b = u16le(body, 2);
    } else {
      out.body_hex = hex(body);
    }
  } else if (phase === 2) {
    out.phase = 'final';
    if (body.length >= 8) {
      out.final_i32_at_2 = i32le(body, 0);
      out.final_u32_at_6 = u32le(body, 4);
    } else {
      out.body_hex = hex(body);
    }
  } else {
    out.phase = `unknown_${phase}`;
    out.body_hex = hex(body);
  }
  return out;
}

function ddChargingEndedCont(p: Uint8Array): Decoded | null {
  if (p.length < 13) return null;
  return {
    _dd: 'DebugDataChargingEndStatisticsContinued',
    body_hex: hex(p, 1, 9),
    u32_at_9: u32le(p, 9),
  };
}

function ddAfeStatistics(p: Uint8Array): Decoded | null {
  if (p.length < 14) return null;
  const kind = p[1];
  let allZero = true;
  for (let i = 2; i < p.length; i++) if (p[i] !== 0) { allZero = false; break; }
  return {
    _dd: 'DebugDataAfeStatisticsValues',
    record_kind: kind === 1 ? 'header' : kind === 0 ? 'continuation' : `unknown_${kind}`,
    kind_byte: kind,
    stats_hex: hex(p, 2),
    all_stats_zero: allZero,
  };
}

function ddAcmConfigChanged(p: Uint8Array): Decoded | null {
  if (p.length < 8) return null;
  return {
    _dd: 'DebugDataAcmConfigurationChanged',
    accelerometer_mode: p[1],
    accelerometer_odr: p[2],
    accelerometer_range: p[3],
    gyroscope_odr: p[4],
    gyroscope_range: p[5],
    event_mask_and_fifo_u16: u16le(p, 6),
  };
}

function ddFieldTestInfo(p: Uint8Array): Decoded | null {
  if (p.length < 2) return null;
  return { _dd: 'DebugDataFieldTestInformation', kind: p[1], fields_hex: hex(p, 2) };
}

function ddStackUsage(p: Uint8Array): Decoded | null {
  if (p.length < 13) return null;
  return {
    _dd: 'DebugDataStackUsageStatistics',
    stack_high_watermarks_hex: hex(p, 1, 9),
    u32_at_9: u32le(p, 9),
  };
}

function ddPeriodicCounter(p: Uint8Array): Decoded | null {
  if (p.length < 2) return null;
  return { _dd: 'DebugDataPeriodicCounter', counter_byte: p[1], trailing_hex: hex(p, 2) };
}

const AFE_CHIPS: Record<number, string> = { 1: 'MAX86171', 2: 'MAX86173', 3: 'MAX86178' };

function ddOpenAfePpgSettings(p: Uint8Array): Decoded | null {
  if (p.length < 2) return null;
  const chip = p[1];
  const out: Decoded = {
    _dd: 'DebugDataOpenAfePpgSettingsData',
    chip_variant: chip,
    chip_variant_name: AFE_CHIPS[chip] ?? `unknown_0x${chip.toString(16).padStart(2, '0')}`,
  };
  if (p.length >= 14) {
    out.settings_hex = hex(p, 2);
  } else {
    out.truncated = true;
    out.payload_hex = hex(p, 2);
  }
  return out;
}

class BitReader {
  private buf: Uint8Array;
  private byteOff: number;
  private bitOff = 0;

  constructor(buf: Uint8Array, startOff = 0) {
    this.buf = buf;
    this.byteOff = startOff;
  }

  read(nbits: number): number | null {
    let out = 0;
    let consumed = 0;
    while (consumed < nbits) {
      if (this.byteOff >= this.buf.length) return null;
      const byte = this.buf[this.byteOff];
      const avail = 8 - this.bitOff;
      const take = Math.min(nbits - consumed, avail);
      const val = (byte >> this.bitOff) & ((1 << take) - 1);
      out = (out << take) | val;
      this.bitOff += take;
      if (this.bitOff === 8) { this.bitOff = 0; this.byteOff += 1; }
      consumed += take;
    }
    return out;
  }
}

function ddPpgSignalQuality(p: Uint8Array): Decoded | null {
  if (p.length < 5) return null;
  const b1 = p[1], b2 = p[2], b3 = p[3], b4 = p[4];
  if (b2 & 0x80 || b4 & 0x80) return null;
  const contentMask = b4 & 0x3f;
  const out: Decoded = {
    _dd: 'DebugDataPpgSignalQualityStats',
    ppg_measurement_slot_1: b1 >> 4,
    ppg_measurement_slot_2: b1 & 0x0f,
    tune_reason: b2 & 0x7f,
    led_channel_description_1: b3,
    content_mask: contentMask,
  };
  if (b4 & 0x40) {
    out.stateful_flag_set = true;
    out.bit_payload_hex = hex(p, 5);
    return out;
  }
  if (p.length > 5) {
    const bs = new BitReader(p, 5);

    const truncated = (() => {
      if (contentMask & 0x01) {
        const v = bs.read(9); if (v === null) return true; out.snr_value = v;
      }
      if (contentMask & 0x02) {
        const shift = bs.read(4); if (shift === null) return true;
        const val = bs.read(8); if (val === null) return true;
        out.ac_amplitude = val << shift;
      }
      if (contentMask & 0x04) {
        const v = bs.read(15); if (v === null) return true; out.dc_value = v;
      }
      if (contentMask & 0x08) {
        const v = bs.read(9); if (v === null) return true; out.coupling_index = v;
      }
      if (contentMask & 0x10) {
        const v = bs.read(4); if (v === null) return true; out.tune_reason_extended = v;
      }
      if (contentMask & 0x20) {
        const v = bs.read(7); if (v === null) return true; out.ibi_quality_percentage = v;
      }
      return false;
    })();
    if (truncated) {
      out.bit_payload_truncated = true;
      out.bit_payload_hex = hex(p, 5);
    }
  }
  return out;
}

function ddChargerInfo(p: Uint8Array): Decoded | null {
  if (p.length < 2) return null;
  const kind = p[1];
  const sst = kind & 0x7f;
  const body = p.subarray(2);
  const out: Decoded = {
    _dd: 'DebugDataChargerInformation',
    is_session_start: Boolean(kind >> 7),
    sub_sub_type: sst,
  };
  if (sst === 0x01 && body.length) {
    out.text = ascii(body, 0);
  } else if (sst === 0x04 && body.length >= 8) {
    out.link_param_a = u32le(body, 0);
    out.link_param_b = u32le(body, 4);
    if (body.length > 8) out.body_tail_hex = hex(body, 8);
  } else {
    out.body_hex = hex(body);
  }
  return out;
}

function ddAfePeriodTick(p: Uint8Array): Decoded | null {
  if (p.length < 7) return null;
  return { _dd: 'DebugDataAfePeriodTick', period_us: u16le(p, 3) };
}

function ddPpgCont(p: Uint8Array): Decoded | null {
  if (p.length < 5) return null;
  return {
    _dd: 'DebugDataPpgCont',
    header_3b_hex: hex(p, 1, 4),
    sub_sub_byte: p[4],
    tail_hex: hex(p, 5),
  };
}

function ddChargerDebug(p: Uint8Array): Decoded | null {
  if (p.length < 2) return null;
  const kind = p[1];
  const out: Decoded = { _dd: 'DebugDataChargerDebugInformation', kind_byte: kind };
  if (kind === 0) {
    out.record_kind = 'header';
    out.meta_hex = hex(p, 2);
  } else if (kind === 1) {
    out.record_kind = 'continuation';
    out.data_hex = hex(p, 2);
  } else {
    out.record_kind = `unknown_${kind}`;
    out.body_hex = hex(p, 2);
  }
  return out;
}

function ddDailyDropSample(p: Uint8Array): Decoded | null {
  if (p.length < 4) return null;
  return {
    _dd: 'DebugDataDailyDropSample',
    byte_1: p[1], byte_2: p[2], byte_3: p[3],
    fields_hex: hex(p, 4),
  };
}

const DD_LIB_NO_PARSER = new Set([0x03, 0x05, 0x06, 0x07, 0x08, 0x0b, 0x13, 0x16, 0x2f, 0x39]);

const DD_SUB_DECODERS: Record<number, (p: Uint8Array) => Decoded | null> = {
  0x04: ddText,
  0x09: ddSleepStatistics,
  0x0a: ddFlashUsage,
  0x0c: ddPeriodInfo,
  0x0d: ddBleUsage,
  0x0f: ddSecurityFailure,
  0x14: ddFuelGauge,
  0x15: ddFingerDetection,
  0x1a: ddEventSync,
  0x1b: ddBootloaderLog,
  0x1e: ddFuelGaugeRegDump,
  0x1f: ddRingHwInfo,
  0x20: ddChargingEnded,
  0x21: ddFuelGaugeLogRegs,
  0x23: ddEventSyncCache,
  0x24: ddBatteryLevelChanged,
  0x25: ddHwTestStart,
  0x26: ddHwTestResult,
  0x27: ddChargingEndedCont,
  0x28: ddAfeStatistics,
  0x29: ddAcmConfigChanged,
  0x2a: ddFieldTestInfo,
  0x2b: ddStackUsage,
  0x30: ddPeriodicCounter,
  0x33: ddOpenAfePpgSettings,
  0x35: ddPpgSignalQuality,
  0x36: ddChargerInfo,
  0x3b: ddAfePeriodTick,
  0x3c: ddPpgCont,
  0x3d: ddChargerDebug,
  0x3f: ddDailyDropSample,
};

const hex2 = (v: number) => `0x${v.toString(16).padStart(2, '0')}`;

export function decodeDebugDataExt(b: Uint8Array): Decoded | null {
  if (b.length === 0) return null;
  const sub = b[0];
  const fn = DD_SUB_DECODERS[sub];
  if (fn) {
    const out = fn(b);
    if (out) { out.sub_byte = sub; return out; }

    return { _dd: `short_sub_${hex2(sub)}`, sub_byte: sub, hex: hex(b), len: b.length };
  }
  if (DD_LIB_NO_PARSER.has(sub)) {
    return { _dd: 'lib_no_parser', sub_byte: sub, hex: hex(b, 1), len: b.length };
  }
  return { _dd: `unknown_sub_${hex2(sub)}`, sub_byte: sub, hex: hex(b), len: b.length };
}

export function decodeBodyExt(tag: number, body: Uint8Array): Decoded | null {
  switch (tag) {
    case 0x41: return decodeRingStartInd(body);
    case 0x43: return decodeDebugEventInd(body);
    case 0x49: return decodeSleepSummary1(body);
    case 0x4a: return decodePpgAmplitudeInd(body);
    case 0x4c: return decodeSleepSummary2(body);
    case 0x4f: return decodeSleepSummary3(body);
    case 0x56: return decodeUnknown56(body);
    case 0x5b: return decodeBleConnectionInd(body);
    case 0x5c: return decodeUserInfo(body);
    case 0x5e: return decodeSelftestEvent(body);
    case 0x61: return decodeDebugDataExt(body);
    case 0x6a: return decodeSleepPeriodInfo2(body);
    case 0x6e: return decodeSpo2IbiAndAmplitude(body);
    case 0x73: return decodeEhrTraceEvent(body);
    case 0x77: return decodeSpo2DcEvent(body);
    case 0x79: return decodeTagEvent(body);
    case 0x7e: case 0x7f: return decodeRealStepsFeatures(body);
    case 0x81: return decodeCvaRawPpg(body);
    case 0x82: return decodeScanStart(body);
    case 0x83: return decodeScanEnd(body);
    case 0x85: return decodeRtcBeaconInd(body);
    default: return null;
  }
}

export const EVENT_NAMES_EXT: Record<number, string> = {
  0x33: 'unknown_33', 0x41: 'ring_start', 0x42: 'time_sync', 0x43: 'debug_event',
  0x44: 'ibi_event', 0x45: 'state_change', 0x46: 'temp_event', 0x47: 'motion_event',
  0x48: 'sleep_period_info', 0x49: 'sleep_summary_1', 0x4a: 'ppg_amplitude',
  0x4b: 'sleep_phase_info', 0x4c: 'sleep_summary_2', 0x4d: 'ring_sleep_feature_info',
  0x4e: 'sleep_phase_details', 0x4f: 'sleep_summary_3', 0x50: 'activity_info',
  0x51: 'activity_summary_1', 0x52: 'activity_summary_2', 0x53: 'wear_event',
  0x54: 'recovery_summary', 0x56: 'unknown_56', 0x5b: 'ble_connection',
  0x5c: 'user_info', 0x5d: 'hrv_event', 0x5e: 'selftest_event',
  0x60: 'ibi_and_amplitude', 0x61: 'debug_data', 0x67: 'ring_hw_time_info',
  0x68: 'raw_ppg_data', 0x69: 'temp_period', 0x6a: 'sleep_period_info_2',
  0x6b: 'motion_period', 0x6c: 'feature_session', 0x6e: 'spo2_ibi_and_amplitude',
  0x6f: 'spo2_event', 0x72: 'sleep_acm_period', 0x73: 'ehr_trace',
  0x74: 'ehr_acm_intensity', 0x75: 'sleep_temp_event', 0x76: 'bedtime_period',
  0x77: 'spo2_dc_event', 0x79: 'tag_event', 0x7e: 'real_step_feature_1',
  0x7f: 'real_step_feature_2', 0x80: 'green_ibi_quality', 0x81: 'cva_raw_ppg',
  0x82: 'scan_start', 0x83: 'scan_end', 0x85: 'rtc_beacon',
};

export const RING_EVENT_TYPE_NAMES: Record<number, string> = {
  0x33: '(not_in_enum_33)', 0x41: 'API_RING_START_IND', 0x42: 'API_TIME_SYNC_IND',
  0x43: 'API_DEBUG_EVENT_IND', 0x44: 'API_IBI_EVENT', 0x45: 'API_STATE_CHANGE_IND',
  0x46: 'API_TEMP_EVENT', 0x47: 'API_MOTION_EVENT', 0x48: 'API_SLEEP_PERIOD_INFO',
  0x49: 'API_SLEEP_SUMMARY_1', 0x4a: 'API_PPG_AMPLITUDE_IND', 0x4b: 'API_SLEEP_PHASE_INFO',
  0x4c: 'API_SLEEP_SUMMARY_2', 0x4d: 'API_RING_SLEEP_FEATURE_INFO',
  0x4e: 'API_SLEEP_PHASE_DETAILS', 0x4f: 'API_SLEEP_SUMMARY_3', 0x50: 'API_ACTIVITY_INFO',
  0x51: 'API_ACTIVITY_SUMMARY_1', 0x52: 'API_ACTIVITY_SUMMARY_2', 0x53: 'API_WEAR_EVENT',
  0x54: 'API_RECOVERY_SUMMARY', 0x56: '(not_in_enum_56)', 0x5b: 'API_BLE_CONNECTION_IND',
  0x5c: 'API_USER_INFO', 0x5d: 'API_HRV_EVENT', 0x5e: 'API_SELFTEST_EVENT',
  0x60: 'API_IBI_AND_AMPLITUDE_EVENT', 0x61: 'API_DEBUG_DATA', 0x67: 'API_RING_HW_TIME_INFO',
  0x68: 'API_RAW_PPG_DATA', 0x69: 'API_TEMP_PERIOD', 0x6a: 'API_SLEEP_PERIOD_INFO_2',
  0x6b: 'API_MOTION_PERIOD', 0x6c: 'API_FEATURE_SESSION',
  0x6e: 'API_SPO2_IBI_AND_AMPLITUDE_EVENT', 0x6f: 'API_SPO2_EVENT',
  0x72: 'API_SLEEP_ACM_PERIOD', 0x73: 'API_EHR_TRACE_EVENT',
  0x74: 'API_EHR_ACM_INTENSITY_EVENT', 0x75: 'API_SLEEP_TEMP_EVENT',
  0x76: 'API_BEDTIME_PERIOD', 0x77: 'API_SPO2_DC_EVENT', 0x79: 'API_TAG_EVENT',
  0x7e: 'API_REAL_STEP_EVENT_FEATURE_ONE', 0x7f: 'API_REAL_STEP_EVENT_FEATURE_TWO',
  0x80: 'API_GREEN_IBI_QUALITY_EVENT', 0x81: 'API_CVA_RAW_PPG_DATA',
  0x82: 'API_SCAN_START', 0x83: 'API_SCAN_END', 0x85: 'API_RTC_BEACON_IND',
};

export function decodeAny(tag: number, body: Uint8Array): Decoded | null {
  if (tag === 0x61) {
    const ext = decodeBodyExt(tag, body);
    if (ext) {

      if (typeof ext.battery_percentage === 'number') ext.battery_pct = ext.battery_percentage;
      if (typeof ext.battery_voltage_mv === 'number') ext.battery_mv = ext.battery_voltage_mv;
      return ext;
    }
    return decodeBody(tag, body);
  }
  return decodeBody(tag, body) ?? decodeBodyExt(tag, body);
}
