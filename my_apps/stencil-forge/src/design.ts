import { parse, type OperationLog } from '@paper-cut-kit/core';
import type { Light } from './lights';

interface PumpkinView {
  lights: Light[];
  rotation: number;
  night: boolean;
}

export interface PumpkinDesign extends PumpkinView {
  log: OperationLog;
}

// Keep the operation log at the top level so existing pattern tools can read it.
export function serializePumpkinDesign({ log, ...pumpkinView }: PumpkinDesign): string {
  return JSON.stringify({ ...log, pumpkinView }, null, 2);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isLight(value: unknown): value is Light {
  return isRecord(value) && typeof value.x === 'number' && Number.isFinite(value.x)
    && typeof value.y === 'number' && Number.isFinite(value.y)
    && typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color);
}

export function readPumpkinDesign(value: unknown): PumpkinDesign {
  if (!isRecord(value)) throw new Error('Design must be an object.');
  const shared = 'log' in value;
  const log = parse(JSON.stringify(shared ? value.log : value));
  if (!log.ok) throw new Error(log.error);
  const view = shared ? value : isRecord(value.pumpkinView) ? value.pumpkinView : {};
  return {
    log: log.value,
    lights: Array.isArray(view.lights) ? view.lights.filter(isLight) : [],
    rotation: typeof view.rotation === 'number' && Number.isFinite(view.rotation) ? view.rotation : 0,
    night: view.night === true,
  };
}
