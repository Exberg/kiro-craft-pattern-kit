import { describe, expect, it } from 'vitest';
import {
  computeProvisional,
  createLog,
  detectIslands,
  History,
  initialFoldState,
  replay,
  type Design,
  type MaterialPreset,
  type Operation,
  type Pt,
} from '../src/index.js';

const preset: MaterialPreset = {
  name: 'test',
  minFeatureWidthMm: 1,
  minBridgeWidthMm: 2,
  maxSheetMm: { w: 1000, h: 1000 },
  defaultBladeWidthMm: 0.5,
};
const sheet = { w: 200, h: 200 };

const rect = (x: number, y: number, w: number, h: number): Pt[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];
const circle = (cx: number, cy: number, r: number, n: number): Pt[] =>
  Array.from({ length: n }, (_, i) => ({
    x: cx + r * Math.cos((2 * Math.PI * i) / n),
    y: cy + r * Math.sin((2 * Math.PI * i) / n),
  }));
const flat = (): Design => replay(createLog(sheet, 'test')).design;

/** Closed square blade path: cuts a ring and leaves the inside as an island. */
const ringCut: Operation = {
  type: 'blade',
  path: [...rect(60, 60, 40, 40), { x: 60, y: 60 }],
  halfWidths: [1, 1, 1, 1, 1],
};

describe('computeProvisional', () => {
  it('does not mutate the input design or log', () => {
    const design = flat();
    const log = createLog(sheet, 'test');
    const designBefore = structuredClone(design);
    const logBefore = structuredClone(log);
    computeProvisional(design, ringCut, { sheet, preset });
    expect(design).toEqual(designBefore);
    expect(log).toEqual(logBefore);
  });

  it('returns no islands, bridges or extra ops for a cut that keeps one piece', () => {
    const op: Operation = { type: 'gouge', lasso: rect(10, 10, 20, 20) };
    const r = computeProvisional(flat(), op, { sheet, preset });
    expect(r.islands).toHaveLength(0);
    expect(r.ghostBridges).toHaveLength(0);
    expect(r.ops).toEqual([op]);
  });

  it('reports one ghost bridge per island, and the bridged design has no islands', () => {
    const r = computeProvisional(flat(), ringCut, { sheet, preset });
    expect(r.islands).toHaveLength(1);
    expect(r.ghostBridges).toHaveLength(r.islands.length);
    expect(r.ghostBridges[0]!.widthMm).toBe(preset.minBridgeWidthMm);
    expect(r.ops).toHaveLength(1 + r.ghostBridges.length);
    expect(r.ops[0]).toBe(ringCut);
    expect(detectIslands(r.design).islands).toHaveLength(0);
  });

  it('committing ops through History replays to the provisional design', () => {
    const r = computeProvisional(flat(), ringCut, { sheet, preset });
    const h = new History(sheet, 'test');
    h.commit(r.ops);
    expect(replay(h.log()).design).toEqual(r.design);
    h.undo();
    expect(replay(h.log()).design).toEqual(flat());
  });

  it('applies the candidate through a given foldState', () => {
    const foldState = replay({
      ...createLog(sheet, 'test'),
      ops: [{ type: 'fold', line: { a: { x: 100, y: 0 }, b: { x: 100, y: 200 } } }],
    }).foldState;
    const op: Operation = { type: 'gouge', lasso: rect(20, 50, 20, 20) };
    const folded = computeProvisional(flat(), op, { sheet, preset, foldState });
    const flatR = computeProvisional(flat(), op, { sheet, preset, foldState: initialFoldState(sheet) });
    // A cut through a fold also removes its mirror image, so more material goes.
    expect(folded.design).not.toEqual(flatR.design);
    expect(folded.design[0]!.holes.length).toBeGreaterThan(flatR.design[0]!.holes.length);
  });

  it('returns within 33 ms (median) for a 2,000-vertex design', () => {
    // Hole of 1,000 vertices with a 1,000-vertex disc floating inside it, plus a cut.
    const design: Design = [
      { outer: rect(0, 0, 200, 200), holes: [circle(100, 100, 60, 1000)] },
      { outer: circle(100, 100, 30, 1000), holes: [] },
    ];
    const op: Operation = { type: 'gouge', lasso: rect(5, 5, 20, 20) };
    const run = (): ReturnType<typeof computeProvisional> => computeProvisional(design, op, { sheet, preset });
    const first = run();
    expect(first.islands).toHaveLength(1);
    expect(first.ghostBridges).toHaveLength(1);
    const times: number[] = [];
    for (let i = 0; i < 9; i++) {
      const t0 = performance.now();
      run();
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[4]!).toBeLessThan(33);
  });
});
