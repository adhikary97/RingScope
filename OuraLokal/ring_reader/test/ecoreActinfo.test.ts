import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { actinfoCalculate, classLimits, met32FromU8, met32ToU8, metActCalories, type ActinfoInput } from '../src/ecoreActinfo.ts';

const cases = JSON.parse(readFileSync(new URL('./golden/actinfo_cases.json', import.meta.url), 'utf8')) as any[];
const tables = JSON.parse(readFileSync(new URL('./golden/actinfo_tables.json', import.meta.url), 'utf8')) as any;

test('MET-Tabellen und Grenzen exakt wie das Binary', () => {
  for (let x = 0; x < 256; x++) assert.equal(met32FromU8(x), tables.met32_from_u8[x], `met32FromU8(${x})`);
  for (let v = 0; v < 1300; v++) assert.equal(met32ToU8(v), tables.met32_to_u8[v], `met32ToU8(${v})`);
  for (let x = 0; x < 256; x++) assert.equal(metActCalories(x, 75), tables.act_cal_u8_b75[x], `cal(${x},75)`);
  for (const [k, v] of Object.entries(tables.class_limits) as [string, number[]][]) {
    const [age, g] = k.split(',').map(Number); assert.deepEqual(classLimits(age, g), v, `Grenzen ${k}`);
  }
});

const FIELDS = ['score', 'equivalentWalkingDistanceInMeters', 'nonWearTimeInMinutes', 'restingTimeInMinutes', 'sedentaryTimeInMinutes', 'lightActivityTimeInMinutes',
  'moderateActivityTimeInMinutes', 'vigorousActivityTimeInMinutes', 'steps', 'activeCalories', 'totalCalories', 'targetCalories', 'metMinSedentary', 'metMinLightActivity',
  'metMinModerateActivity', 'metMinVigorousActivity', 'inactivityAlertCount', 'targetDistanceInMeters', 'metersToTarget', 'targetSteps', 'sevenDayTargetScore',
  'twentyFourHourInactiveTimeScore', 'twentyFourHourInactiveAlertScore', 'sevenDayExerciseFrequencyScore', 'sevenDayExerciseAmountScore', 'sevenDayRestScore'];

function toInput(c: any): ActinfoInput {
  const i = c.input;
  return {
    dayStartUtcS: i.activityDayTimeSeconds, tzMin: i.activityDayTimeZone, readiness: i.readinessScore, sitAlerts: i.sitAlerts, metCount: i.metCount,
    ringMet: Uint8Array.from(i.ringMet), previousDayMet: Uint8Array.from(i.previousDayMet), stepCount: i.stepCount, isCompletedDay: i.isCompletedDay,
    distanceAverage: i.distanceAverage, vigorousTimeAverage: i.vigorousTimeAverage, history: i.activityHistory,
    sleepPeriods: i.sleepPeriods.map((s: any) => ({ bedtimeStartS: s.bedtimeStartUtcSeconds, bedtimeEndS: s.bedtimeEndUtcSeconds })),
    user: { age: c.user[0], weightKg: c.user[1], gender: c.user[2], targetType: c.user[3], targetMultiplier: c.user[4] },
  };
}

for (const c of cases) {
  test(`actinfo: ${c.name}`, () => {
    const r = actinfoCalculate(toInput(c)); const o = c.output;
    const diffs: string[] = [];
    for (const f of FIELDS) if ((r as any)[f] !== o[f]) diffs.push(`${f}: ${(r as any)[f]} ≠ ${o[f]}`);
    if (r.classPer5Min !== o.setActivityClassPer5Minutes) {
      const a = r.classPer5Min, b = o.setActivityClassPer5Minutes; let k = 0; while (k < Math.min(a.length, b.length) && a[k] === b[k]) k++;
      diffs.push(`class5 (len ${a.length}/${b.length}) erste Abweichung @${k}: …${a.slice(Math.max(0, k - 5), k + 8)} ≠ …${b.slice(Math.max(0, k - 5), k + 8)}`);
    }
    const mm = o.setMetPerMinute as number[]; let md = 0; for (let k = 0; k < 1440; k++) if (r.metPerMinute[k] !== mm[k]) md++;
    if (md) diffs.push(`metPerMinute ${md} Abweichungen`);
    assert.ok(diffs.length === 0, diffs.join(' | '));
  });
}
