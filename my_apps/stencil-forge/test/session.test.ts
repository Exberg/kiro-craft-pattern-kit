import { describe, expect, it } from 'vitest';
import { parse, serialize, type Polygon } from '@paper-cut-kit/core';
import sampleDesign from '../designs/sample.oplog.json?raw';
import { createSession, LASSO_NOT_CLOSED_MESSAGE } from '../src/session';
import type { StrokeInfo, StrokeSample } from '../src/input';

function setup() {
  const frames: Array<() => void> = [];
  const masks: number[] = [];
  const messages: Array<string | null> = [];
  const fallouts: Polygon[][] = [];
  const session = createSession({
    requestFrame: (cb) => frames.push(cb),
    cancelFrame: () => {},
    onMask: (d) => masks.push(d.length),
    getMmPerPx: () => 1,
    onMessage: (m) => messages.push(m),
    onFallout: (p) => fallouts.push(p),
  });
  const runFrame = () => frames.splice(0).forEach((f) => f());
  return { session, masks, messages, fallouts, runFrame };
}

function stroke(tool: 'gouge' | 'blade' | 'scrape', pts: Array<[number, number]>): StrokeInfo {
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
  it('uses the selected width in both the pointer preview and committed carving', () => {
    const { session } = setup();
    session.setTool('scrape');
    const medium = session.getWidthMm();
    session.setWidthScale(1.8);
    const s = stroke('scrape', [[80, 100], [110, 102], [140, 104]]);
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    const edit = session.getLog().ops[0];
    expect(session.getWidthMm()).toBeCloseTo(medium * 1.8);
    expect(edit?.type === 'etch' && edit.halfWidths[0]).toBeCloseTo(medium * 1.8 / 2);
  });
  it('round-trips through cuts and scrapes, and rejects incompatible designs without losing edits', () => {
    const { session } = setup();
    const sample = parse(sampleDesign);
    if (!sample.ok) throw new Error(sample.error);
    session.loadDesign(sample.value);
    expect(session.getDesign()[0]?.holes).toHaveLength(4);
    expect(session.getEtched()).toHaveLength(2);

    const saved = parse(serialize(session.getLog()));
    if (!saved.ok) throw new Error(saved.error);
    const reopened = setup().session;
    reopened.loadDesign(saved.value);
    expect(reopened.getDesign()).toEqual(session.getDesign());
    expect(reopened.getEtched()).toEqual(session.getEtched());
    expect(() => reopened.loadDesign({ ...saved.value, ops: [{ type: 'unfold' }] })).toThrow(/cannot contain folds/);
    expect(reopened.getLog()).toEqual(saved.value);
    expect(reopened.undo()).toBe(true);
    expect(reopened.getLog().ops).toHaveLength(0);
    expect(reopened.redo()).toBe(true);
    expect(reopened.getLog()).toEqual(saved.value);
  });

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
    expect(session.getLog().ops.every((o) => o.type === 'gouge')).toBe(true);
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

  it('a closed knife loop drops the middle and reports it, with no extra ops', () => {
    const { session, fallouts } = setup();
    const s = stroke('blade', circle(150, 125, 40, true));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    expect(session.getLog().ops.map((o) => o.type)).toEqual(['blade']);
    expect(fallouts).toHaveLength(1);
    expect(fallouts[0]).toHaveLength(1);
    // Only the sheet with one hole is left.
    expect(session.getDesign()).toHaveLength(1);
    expect(session.undo()).toBe(true);
    expect(session.getLog().ops.length).toBe(0);
  });

  it('a closed scrape loop keeps everything and records the scraped surface', () => {
    const { session, fallouts } = setup();
    const s = stroke('scrape', circle(150, 125, 40, true));
    session.handlers.onStrokeStart(s);
    session.handlers.onStrokeEnd(s);
    const op = session.getLog().ops[0]!;
    expect(op.type).toBe('etch');
    expect(op.type === 'etch' && op.halfWidths.every((h) => h === session.getPreset().defaultEtchWidthMm / 2)).toBe(true);
    expect(fallouts).toHaveLength(0);
    expect(session.getDesign()[0]!.holes).toHaveLength(0);
    expect(session.getEtched().length).toBeGreaterThan(0);
  });

  it('cut text drops the middle of an O; scraped text drops nothing', () => {
    const cut = setup();
    expect(cut.session.carveText('O', 'blade')).toBe(true);
    expect(cut.fallouts).toHaveLength(1);
    const scraped = setup();
    expect(scraped.session.carveText('O', 'scrape')).toBe(true);
    expect(scraped.fallouts).toHaveLength(0);
    expect(scraped.session.getEtched().length).toBeGreaterThan(0);
    // The whole word is one undo step.
    const word = setup();
    word.session.carveText('BOO', 'blade');
    expect(word.session.getLog().ops.length).toBeGreaterThan(1);
    word.session.undo();
    expect(word.session.getLog().ops).toHaveLength(0);
  });

  it('carveText with nothing drawable commits nothing', () => {
    const { session } = setup();
    expect(session.carveText('   ', 'blade')).toBe(false);
    expect(session.carveText('~~', 'scrape')).toBe(false);
    expect(session.canUndo()).toBe(false);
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
    expect(second.type === 'blade' && second.halfWidths.every((h) => h >= 0.75 && h <= 4.5)).toBe(true);
  });
});
