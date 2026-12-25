import { registerPlugin } from '@capacitor/core';
import type { AadDay } from './aadInputs';
import { EE_ACTIVITY_MET } from './eeFeatures';
import {
  eeNetInput, eePostProcess, eeClosedForm, hasEnoughMotion, hasEnoughHr,
  type EeInputs, type EeResult,
} from './ee';

interface CoreMLTensor { data: number[]; shape: number[] }
interface CoreMLRunnerPlugin {
  run(options: { model: string; inputs: Record<string, CoreMLTensor> }): Promise<{ outputs: Record<string, CoreMLTensor> }>;
}
const CoreMLRunner = registerPlugin<CoreMLRunnerPlugin>('CoreMLRunner');

export interface WorkoutEe extends EeResult { avgHr: number | null }

function sliceWin(rows: number[][], a: number, b: number): number[][] {
  return rows.filter((r) => r[0] >= a && r[0] <= b);
}

async function runEeNet(model: 'ee_hr' | 'ee_no_hr', x: Float32Array): Promise<number> {
  const res = await CoreMLRunner.run({ model, inputs: { x: { data: Array.from(x), shape: [1, x.length] } } });
  const out = res.outputs.kcal ?? Object.values(res.outputs)[0];
  return out.data[0];
}

export async function computeWorkoutEe(
  day: AadDay, startMin: number, endMin: number, activityId: number,
  demographic: [number, number, number, number, number],
): Promise<WorkoutEe> {
  const durationMin = Math.max(1e-6, endMin - startMin);
  const motionRows = sliceWin(day.motion, startMin, endMin);
  const stepRows = sliceWin(day.stepmotion, startMin, endMin);
  const hrRows = sliceWin(day.hr, startMin, endMin);
  const tempRows = sliceWin(day.temp, startMin, endMin);
  const hrBpm = hrRows.map((r) => r[1]);
  const met = EE_ACTIVITY_MET[activityId] ?? EE_ACTIVITY_MET[65535];

  const inp: EeInputs = {
    demographic, activityMet: met, durationMin,
    motion: motionRows.map((r) => r.slice(1, 9)),
    stepMotion: stepRows.map((r) => r.slice(1, 12)),
    hrBpm, temperature: tempRows.map((r) => r[1]),
  };
  const avgHr = hrBpm.length ? Math.round(hrBpm.reduce((a, b) => a + b, 0) / hrBpm.length) : null;

  let result: EeResult;
  if (hasEnoughMotion(motionRows.length, stepRows.length, durationMin)) {
    const withHr = hasEnoughHr(hrRows.length, durationMin);
    try {
      const netOut = await runEeNet(withHr ? 'ee_hr' : 'ee_no_hr', eeNetInput(inp, withHr));
      result = eePostProcess(netOut, durationMin, demographic[0], demographic[2], demographic[3]);
      result.mode = withHr ? 1 : 2;
    } catch {
      result = eeClosedForm(inp, -1);
    }
  } else {
    result = eeClosedForm(inp, -1);
  }
  return { ...result, avgHr };
}

export async function eeAvailable(): Promise<boolean> {
  try { await runEeNet('ee_no_hr', new Float32Array(42)); return true; }
  catch { return false; }
}
