import { describe, expect, it } from 'vitest';
import type { Design, Pt } from '@paper-cut-kit/core';
import { fitFrame } from '../src/raster';
import {
  FOLD_ANIMATION_MS,
  MAX_LAYERS,
  NOTHING_TO_UNFOLD_MESSAGE,
  createSession,
  layerLimitMessage,
} from '../src/session';
import type { Scene } from '../src/render/renderer';
import { sheetToScreen } from '../src/view';

const VIEWPORT = { width: 800, height: 600 };

/** Session with an injected manual frame queue and clock. */
function harness(initialRotDeg = 0) {
  let rotDeg = initialRotDeg;
  let time = 0;
  const frames: Array<() => void> = [];
  const scenes: Scene[] = [];
  const session = createSession({
    requestFrame: (cb) => frames.push(cb),
    now: () => time,
    onScene: (s) => scenes.push(s),
    getViewport: () => VIEWPORT,
    getViewRot: () => (rotDeg * Math.PI) / 180,
  });
  const frame = f(session.getSheet());
  return {
    session,
    scenes,
    setRot: (deg: number) => (rotDeg = deg),
    advance(ms: number) {
      time += ms;
      const cbs = frames.splice(0);
      for (const cb of cbs) cb();
    },
    /** Sheet mm → screen px under the current View_Rotation. */
    toScreen: (mm: Pt): Pt =>
      sheetToScreen({ x: mm.x * frame.scale + frame.ox, y: mm.y * frame.scale + frame.oy }, VIEWPORT, (rotDeg * Math.PI) / 180),
  };
  function f(sheet: { w: number; h: number }) {
    return fitFrame(sheet, VIEWPORT.width, VIEWPORT.height);
  }
}

type Harness = ReturnType<typeof harness>;

/** Draw a closed square lasso (sheet mm) with the gouge tool. */
function cutSquare(h: Harness, x0: number, y0: number, x1: number, y1: number): void {
  const ring = [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ].map(h.toScreen);
  h.session.pointer.down(ring[0]!);
  for (const p of ring.slice(1)) h.session.pointer.move(p);
  h.session.pointer.up(ring[0]!);
}

/** Bounding boxes of every hole in the Design. */
function holeBoxes(design: Design) {
  return design
    .flatMap((p) => p.holes)
    .map((ring) => {
      const xs = ring.map((p) => p.x);
      const ys = ring.map((p) => p.y);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    })
    .sort((a, b) => a.x0 - b.x0);
}

describe('papel-picado session', () => {
  it('maps pointer input through the inverse view rotation (Req 18.5)', () => {
    for (const deg of [0, 45, 90, 202.5]) {
      const h = harness(deg);
      cutSquare(h, 40, 100, 60, 120);
      const boxes = holeBoxes(h.session.getDesign());
      expect(boxes).toHaveLength(1);
      expect(boxes[0]!.x0).toBeCloseTo(40, 3);
      expect(boxes[0]!.x1).toBeCloseTo(60, 3);
      expect(boxes[0]!.y0).toBeCloseTo(100, 3);
      expect(boxes[0]!.y1).toBeCloseTo(120, 3);
    }
  });

  it('rejects a fold that would exceed 64 layers and names the limit (Req 18.8)', () => {
    const h = harness();
    // Six folds doubling each time (found by search), reaching exactly 64 layers.
    for (const deg of [0, 67.5, 101.25, 298.125, 106.875, 112.5]) {
      h.setRot(deg);
      expect(h.session.fold()).toBe(true);
      h.advance(FOLD_ANIMATION_MS * 2);
    }
    expect(h.session.getFoldState().layers).toHaveLength(MAX_LAYERS);
    const opsBefore = h.session.getLog().ops.length;

    // This rotation would make 114 layers.
    h.setRot(113.90625);
    expect(h.session.fold()).toBe(false);
    expect(h.session.getMessage()).toBe(layerLimitMessage(114));
    expect(h.session.getMessage()).toContain(String(MAX_LAYERS));
    expect(h.session.getFoldState().layers).toHaveLength(MAX_LAYERS);
    expect(h.session.getLog().ops).toHaveLength(opsBefore);
  });

  it('shows mirrored holes in the unfolded Design after cutting a folded stack (Req 19.1)', () => {
    const h = harness();
    expect(h.session.fold()).toBe(true);
    expect(h.session.getFoldState().layers).toHaveLength(2);
    cutSquare(h, 40, 100, 60, 120);

    h.session.unfold();
    h.advance(FOLD_ANIMATION_MS * 2);
    expect(h.session.getFoldState().layers).toHaveLength(1);

    const boxes = holeBoxes(h.session.getDesign());
    const { w } = h.session.getSheet();
    expect(boxes).toHaveLength(2);
    expect(boxes[0]!.x0).toBeCloseTo(40, 3);
    expect(boxes[0]!.x1).toBeCloseTo(60, 3);
    expect(boxes[1]!.x0).toBeCloseTo(w - 60, 3);
    expect(boxes[1]!.x1).toBeCloseTo(w - 40, 3);
    expect(boxes[1]!.y0).toBeCloseTo(boxes[0]!.y0, 3);
    expect(boxes[1]!.y1).toBeCloseTo(boxes[0]!.y1, 3);
  });

  it('runs the unfold animation on the injected clock and refuses a flat sheet', () => {
    const h = harness();
    h.session.unfold();
    expect(h.session.getMessage()).toBe(NOTHING_TO_UNFOLD_MESSAGE);

    h.session.fold();
    h.advance(FOLD_ANIMATION_MS);
    expect(h.session.getAnimation()).toBeNull();

    expect(h.session.unfold()).toBe(true);
    h.advance(FOLD_ANIMATION_MS / 2);
    const mid = h.session.getAnimation();
    expect(mid?.kind).toBe('unfold');
    expect(mid!.progress).toBeCloseTo(0.5, 5);
    h.advance(FOLD_ANIMATION_MS);
    expect(h.session.getAnimation()).toBeNull();
    expect(h.session.getAnimationProgress()).toBe(1);
  });
});
