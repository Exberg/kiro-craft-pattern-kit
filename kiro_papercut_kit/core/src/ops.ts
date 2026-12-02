import type { Pt, SheetBox } from './types.js';

export const SCHEMA_VERSION = 1;

export type Operation =
  | { type: 'gouge'; lasso: Pt[] }
  | { type: 'blade'; path: Pt[]; halfWidths: number[] }
  | { type: 'fold'; line: { a: Pt; b: Pt } }
  | { type: 'unfold' }
  | { type: 'bridge'; a: Pt; b: Pt; widthMm: number };

export interface OperationLog {
  schemaVersion: number;
  sheet: SheetBox;
  presetName: string;
  ops: Operation[];
}

/** `opIndex` is the index of the first invalid op, or null when the failure is not tied to an op. */
export type OpLogParseResult =
  | { ok: true; value: OperationLog }
  | { ok: false; error: string; opIndex: number | null };

export function createLog(sheet: SheetBox, presetName: string): OperationLog {
  return { schemaVersion: SCHEMA_VERSION, sheet, presetName, ops: [] };
}

/** Returns a new log with `op` appended; the input log is not modified. */
export function append(log: OperationLog, op: Operation): OperationLog {
  return { ...log, ops: [...log.ops, op] };
}

export function serialize(log: OperationLog): string {
  return JSON.stringify({ ...log, schemaVersion: SCHEMA_VERSION });
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isPt = (v: unknown): v is Pt => isObj(v) && isNum(v.x) && isNum(v.y);
const isPts = (v: unknown, min: number): v is Pt[] =>
  Array.isArray(v) && v.length >= min && v.every(isPt);

function validateOp(op: unknown): string | null {
  if (!isObj(op)) return 'operation must be an object';
  switch (op.type) {
    case 'gouge':
      return isPts(op.lasso, 3) ? null : 'gouge requires lasso with at least 3 points';
    case 'blade':
      if (!isPts(op.path, 2)) return 'blade requires path with at least 2 points';
      if (!Array.isArray(op.halfWidths) || op.halfWidths.length !== op.path.length ||
          !op.halfWidths.every((w) => isNum(w) && w >= 0)) {
        return 'blade requires one non-negative halfWidth per path point';
      }
      return null;
    case 'fold':
      return isObj(op.line) && isPt(op.line.a) && isPt(op.line.b) ? null : 'fold requires line with points a and b';
    case 'unfold':
      return null;
    case 'bridge':
      return isPt(op.a) && isPt(op.b) && isNum(op.widthMm) && op.widthMm > 0
        ? null
        : 'bridge requires points a, b and positive widthMm';
    default:
      return `unknown operation type: ${String(op.type)}`;
  }
}

export function parse(json: string): OpLogParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    return { ok: false, error: `invalid JSON: ${(e as Error).message}`, opIndex: null };
  }
  if (!isObj(raw)) return { ok: false, error: 'log must be an object', opIndex: null };
  if (raw.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, error: `unknown schema version: ${String(raw.schemaVersion)}`, opIndex: null };
  }
  const sheet = raw.sheet;
  if (!isObj(sheet) || !isNum(sheet.w) || !isNum(sheet.h) || sheet.w <= 0 || sheet.h <= 0) {
    return { ok: false, error: 'invalid sheet', opIndex: null };
  }
  if (typeof raw.presetName !== 'string') return { ok: false, error: 'invalid presetName', opIndex: null };
  if (!Array.isArray(raw.ops)) return { ok: false, error: 'ops must be an array', opIndex: null };
  for (let i = 0; i < raw.ops.length; i++) {
    const err = validateOp(raw.ops[i]);
    if (err) return { ok: false, error: `invalid operation at index ${i}: ${err}`, opIndex: i };
  }
  return {
    ok: true,
    value: {
      schemaVersion: SCHEMA_VERSION,
      sheet: { w: sheet.w, h: sheet.h },
      presetName: raw.presetName,
      ops: raw.ops as Operation[],
    },
  };
}
