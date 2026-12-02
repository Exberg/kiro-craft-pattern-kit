import { describe, expect, it } from 'vitest';
import { createSession, LASSO_NOT_CLOSED_MESSAGE, type MaskLayers } from '../src/session';
import type { StrokeInfo, StrokeSample } from '../src/input';

function setup() {
  const frames: Array<() => void> = [];
  const masks: Array<{ layers: MaskLayers }> = [];
  const messages: Array<string | null> = [];
  const session = createSession({
    requestFrame: (cb) => frames.push(cb),
    cancelFrame: () => {},
    onMask: (_d, layers) => masks.push({ layers }),
    getMmPerPx: () => 1,
    onMessage: (m) => messages.push(m),
  });
  const runFrame = () => frames.splice(0).forEach((f) => f());
  return { session, masks, messages, runFrame };
}

function stroke(tool: 'gouge' | 'blade', pts: Array<[number, number]>): StrokeInfo {
  const samples: StrokeSample[] = pts.map(([x, y], i) => ({
    sheet: { x, y },
    screen: { x, y },
    pressure: 0.5,
    time: i,
  }));
  return { tool, pointerId: 1, pointerType: 'mouse', samples };
}

const circle = (cx: number, cy: number, r: number, close: boolean): Array<[number, number]> => {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  if (!close) pts.splice(-8);
  return pts;
};

describe('cut session', () => {
  it('previews per frame, commits a closed gouge as one undoable group', () => {
    const { session, masks, runFrame } = setup();
    const s = stroke('gouge', circle(150, 125, 40, true));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeMove(s);
    const before = masks.length;
    runFrame();
    expect(masks.length).toBe(before + 1);
    session.handlers.onStrokeEnd(s);
    expect(session.getLog().ops.length).toBeGreaterThan(0);
    expect(session.getLog().ops[0]!.type).toBe('gouge');
    expect(session.canUndo()).toBe(true);
    session.undo();
    expect(session.getLog().ops.length).toBe(0);
    session.redo();
    expect(session.getLog().ops.length).toBeGreaterThan(0);
  });

  it('discards an unclosed lasso with a message', () => {
    const { session, messages } = setup();
    const s = stroke('gouge', circle(150, 125, 40, false));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    expect(session.getLog().ops.length).toBe(0);
    expect(messages).toContain(LASSO_NOT_CLOSED_MESSAGE);
  });

  it('pointercancel leaves the log unchanged', () => {
    const { session } = setup();
    const s = stroke('gouge', circle(150, 125, 40, true));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeCancel(s);
    expect(session.getLog().ops.length).toBe(0);
    expect(session.isPreviewing()).toBe(false);
  });

  it('auto-closes a lasso ending within the Auto_Close_Distance and commits exactly one Commit_Group', () => {
    const { session } = setup();
    // End ~10px (< 24px, mmPerPx = 1) short of the start point.
    const pts = circle(150, 125, 40, true).slice(0, -1);
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    expect(Math.hypot(first[0] - last[0], first[1] - last[1])).toBeGreaterThan(1);
    expect(Math.hypot(first[0] - last[0], first[1] - last[1])).toBeLessThan(24);
    const s = stroke('gouge', pts);
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    expect(session.getLog().ops.length).toBeGreaterThan(0);
    expect(session.getLog().ops.every((o) => o.type === 'gouge' || o.type === 'bridge')).toBe(true);
    expect(session.getMessage()).toBeNull();
    // One undo removes the whole group.
    expect(session.undo()).toBe(true);
    expect(session.getLog().ops.length).toBe(0);
    expect(session.canUndo()).toBe(false);
  });

  it('open lasso commits nothing, sets the message, and leaves undo unavailable', () => {
    const { session, messages } = setup();
    const s = stroke('gouge', circle(150, 125, 40, false));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    expect(session.getLog().ops.length).toBe(0);
    expect(session.canUndo()).toBe(false);
    expect(session.getMessage()).toBe(LASSO_NOT_CLOSED_MESSAGE);
    expect(messages[messages.length - 1]).toBe(LASSO_NOT_CLOSED_MESSAGE);
  });

  it('pointercancel mid-stroke leaves a non-empty log unchanged', () => {
    const { session, runFrame } = setup();
    const a = stroke('gouge', circle(100, 125, 30, true));
    session.handlers.onStrokeStart(a);
    session.handlers.onStrokeEnd(a);
    const before = JSON.stringify(session.getLog());
    const b = stroke('gouge', circle(200, 125, 30, true));
    session.handlers.onStrokeStart(b);
    session.handlers.onStrokeMove(b);
    runFrame();
    session.handlers.onStrokeCancel(b);
    expect(JSON.stringify(session.getLog())).toBe(before);
    expect(session.isPreviewing()).toBe(false);
    expect(session.canRedo()).toBe(false);
  });

  it('undo removes a cut and its auto-added bridges together', () => {
    const { session } = setup();
    // A closed blade ring isolates a disc island, so bridges are added with the cut.
    const s = stroke('blade', circle(150, 125, 40, true));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    const ops = session.getLog().ops;
    expect(ops.some((o) => o.type === 'blade')).toBe(true);
    expect(ops.some((o) => o.type === 'bridge')).toBe(true);
    expect(session.undo()).toBe(true);
    expect(session.getLog().ops.length).toBe(0);
    expect(session.canUndo()).toBe(false);
    expect(session.redo()).toBe(true);
    expect(session.getLog().ops).toEqual(ops);
  });

  it('commits a blade with default width, or per-sample widths when pressure is on', () => {
    const { session } = setup();
    const s = stroke('blade', [[50, 125], [100, 125], [150, 125], [200, 125]]);
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    const op = session.getLog().ops.find((o) => o.type === 'blade');
    expect(op && op.type === 'blade' && op.halfWidths.every((h) => h === 1.5)).toBe(true);
    session.setPressureWidth(true);
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    const ops = session.getLog().ops.filter((o) => o.type === 'blade');
    const second = ops[ops.length - 1]!;
    expect(second.type === 'blade' && second.halfWidths.every((h) => h >= 3 && h <= 4.5)).toBe(true);
  });
});
