/**
 * Fold, cut, and unfold session for Papel_Picado_Studio (Req 2.4, 15.1-15.5, 15.7, 15.8,
 * 18.5-18.8, 19.1, 19.3, 19.4).
 *
 * Owns the History / Operation_Log (`paper` preset by default). Pointer samples arrive in
 * screen CSS px and are mapped screen → sheet px with the inverse view matrix, then sheet px →
 * mm with the renderer's `fitFrame`. While a stroke is down, the candidate cut is applied
 * through the current `foldState` once per animation frame, so pieces fall out live. Release commits one Commit_Group; an
 * open lasso commits nothing; pointercancel discards the preview. Fold and Unfold commit
 * `fold` / `unfold` ops and play a flip animation by emitting interpolated scenes.
 *
 * No DOM or WebGL access: the frame scheduler, clock, viewport, and scene sink are injected,
 * so the session runs under plain vitest.
 */
import {
  PRESETS,
  History,
  applyFold,
  applyOperation,
  closeStroke,
  getPreset,
  initialState,
  processStroke,
  replay,
  resolveNonZero,
} from '@paper-cut-kit/core';
import type {
  Design,
  FoldLine,
  FoldState,
  Layer,
  MaterialPreset,
  Operation,
  OperationLog,
  Pt,
  SheetBox,
} from '@paper-cut-kit/core';
import { hasMovingLayer, interpolateLayers } from './fold-anim';
import { fitFrame } from './raster';
import type { Scene } from './render/renderer';
import { SNAP_ANGLES_DEG, foldLineInSheet, screenToSheet } from './view';
import type { Viewport } from './view';

export type Tool = 'gouge' | 'blade';

/** Auto_Close_Distance in CSS pixels (Req 15.2, 15.3). */
export const AUTO_CLOSE_DISTANCE_PX = 24;
/** Layer limit (Req 18.8). */
export const MAX_LAYERS = 64;
/** The fold flip finishes within this many ms (Req 18.6). */
export const FOLD_ANIMATION_MS = 600;
/** Upper bound on a whole unfold animation; each fold gets `min(600, cap / folds)`. */
export const UNFOLD_ANIMATION_MAX_MS = 1800;

export const LASSO_NOT_CLOSED_MESSAGE = 'Lasso not closed: finish the loop near where you started.';
export const LASSO_TOO_SMALL_MESSAGE = 'Lasso too small: nothing to cut.';
export const NOTHING_TO_UNFOLD_MESSAGE = 'Nothing to unfold: the paper is flat.';
export const NOTHING_TO_FOLD_MESSAGE =
  'Nothing to fold: the fold line does not cross the paper. Rotate the paper and try again.';

export function layerLimitMessage(wouldBe: number): string {
  return `Fold rejected: that would make ${wouldBe} layers, above the limit of ${MAX_LAYERS}.`;
}

/** One pointer sample in CSS px relative to the canvas top-left. */
export interface PointerPoint {
  x: number;
  y: number;
}

export interface AnimationInfo {
  kind: 'fold' | 'unfold';
  /** Overall progress, 0..1. */
  progress: number;
}

export interface SessionOptions {
  /** Schedules `cb` for the next animation frame, e.g. `requestAnimationFrame`. */
  requestFrame: (cb: () => void) => number;
  cancelFrame?: (handle: number) => void;
  /** Monotonic clock in ms, e.g. `performance.now`. */
  now: () => number;
  /** Receives every scene to render (committed, provisional, or mid-animation). */
  onScene: (scene: Scene) => void;
  /** Canvas size in CSS px (must be proportional to the renderer's drawing buffer). */
  getViewport: () => Viewport;
  /** Current View_Rotation in radians. */
  getViewRot: () => number;
  /** Called with a user-facing message, or null to clear it. */
  onMessage?: (message: string | null) => void;
  /** Called after any change to tool, history, swatch, animation, or settings. */
  onChange?: () => void;
  presetName?: string;
  autoClosePx?: number;
  swatchColor?: string;
  snapAngleDeg?: number;
}

export interface PapelSession {
  setTool(tool: Tool): void;
  getTool(): Tool;
  /** Fold along the center Fold_Line. Returns false when rejected. */
  fold(): boolean;
  /** Unfold every active fold, newest first. Returns false when the paper is flat. */
  unfold(): boolean;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  setSwatch(color: string): void;
  getSwatch(): string;
  /** Snap_Angle in degrees; must be one of 15, 22.5, 45. */
  setSnapAngle(deg: number): void;
  getSnapAngle(): number;
  /** Snap_Angle in radians, for `createGestures`. */
  getSnapStep(): number;
  getDesign(): Design;
  getLog(): OperationLog;
  cutStamp(points: Pt[]): boolean;
  loadDesign(log: OperationLog): void;
  getFoldState(): FoldState;
  getPreset(): MaterialPreset;
  getSheet(): SheetBox;
  getMessage(): string | null;
  isPreviewing(): boolean;
  /** Null when idle. */
  getAnimation(): AnimationInfo | null;
  /** Overall animation progress 0..1; 1 when no animation is running. */
  getAnimationProgress(): number;
  /** Raw pointer input in canvas CSS px; wire these to Pointer Events. */
  pointer: {
    down(p: PointerPoint): boolean;
    move(p: PointerPoint): void;
    up(p: PointerPoint): void;
    cancel(): void;
  };
  dispose(): void;
}

interface AnimStep {
  line: FoldLine;
  lower: readonly Layer[];
  upper: readonly Layer[];
  upperStack: Layer[][];
}

interface Animation {
  kind: 'fold' | 'unfold';
  steps: AnimStep[];
  start: number;
  stepMs: number;
  sheet: SheetBox;
}

/** Fold lines still active after replaying `ops` (oldest first). */
function activeFoldLines(ops: readonly Operation[]): FoldLine[] {
  const lines: FoldLine[] = [];
  for (const op of ops) {
    if (op.type === 'fold') lines.push(op.line);
    else if (op.type === 'unfold') lines.pop();
  }
  return lines;
}

export function createSession(opts: SessionOptions): PapelSession {
  const presetResult = getPreset(opts.presetName ?? 'paper');
  const preset = presetResult.ok ? presetResult.value : PRESETS.paper;
  const sheet: SheetBox = { ...preset.maxSheetMm };
  let history = new History(sheet, preset.name);
  const autoClosePx = opts.autoClosePx ?? AUTO_CLOSE_DISTANCE_PX;

  let tool: Tool = 'gouge';
  let swatch = opts.swatchColor ?? '#f06292';
  let snapDeg: number = opts.snapAngleDeg ?? SNAP_ANGLES_DEG[0];
  let state = replay(history.log());
  let message: string | null = null;

  let samples: Pt[] | null = null;
  let strokeTool: Tool = tool;
  let dirty = false;
  let provisional: { design: Design; dropping: Design } | null = null;

  let anim: Animation | null = null;
  let frameHandle: number | null = null;

  const setMessage = (m: string | null) => {
    message = m;
    opts.onMessage?.(m);
  };
  const changed = () => opts.onChange?.();

  const emit = (foldState: FoldState = state.foldState) => {
    opts.onScene({
      design: provisional?.design ?? state.design,
      dropping: provisional?.dropping,
      foldState,
      swatchColor: swatch,
    });
  };

  /** Screen CSS px → sheet mm: inverse view matrix, then the renderer's fitFrame (Req 18.5). */
  const sheetPxToMm = (px: Pt): Pt => {
    const vp = opts.getViewport();
    const f = fitFrame(sheet, vp.width, vp.height);
    return { x: (px.x - f.ox) / f.scale, y: (px.y - f.oy) / f.scale };
  };
  const toMm = (p: PointerPoint): Pt => sheetPxToMm(screenToSheet(p, opts.getViewport(), opts.getViewRot()));
  const mmPerPx = (): number => {
    const vp = opts.getViewport();
    return 1 / fitFrame(sheet, vp.width, vp.height).scale;
  };

  /** Apply `candidates` one after another through the fold stack, from the committed state. */
  const chain = (candidates: Operation[]) => {
    let s = state;
    const dropping: Design = [];
    for (const op of candidates) {
      s = applyOperation(s, op, sheet);
      dropping.push(...s.dropped);
    }
    return { design: s.design, dropping };
  };

  /** Gouge ops from a ring: smooth, then resolve self-intersections with NonZero (Req 13.4). */
  const gougeOps = (ring: Pt[]): Operation[] => {
    if (ring.length < 3) return [];
    const smooth = processStroke(ring, 'gouge');
    if (smooth.length < 3) return [];
    return resolveNonZero(smooth)
      .filter((p) => p.outer.length >= 3)
      .map((p): Operation => ({ type: 'gouge', lasso: p.outer }));
  };

  const bladeOp = (pts: Pt[]): Operation | null => {
    if (pts.length < 2) return null;
    const path = processStroke(pts, 'blade');
    if (path.length < 2) return null;
    return { type: 'blade', path, halfWidths: path.map(() => preset.defaultBladeWidthMm / 2) };
  };

  const strokeOps = (pts: Pt[], t: Tool): Operation[] => {
    if (t === 'gouge') return gougeOps(pts);
    const op = bladeOp(pts);
    return op ? [op] : [];
  };

  const schedule = () => {
    if (frameHandle === null) frameHandle = opts.requestFrame(tick);
  };
  const unschedule = () => {
    if (frameHandle !== null) opts.cancelFrame?.(frameHandle);
    frameHandle = null;
  };

  const animProgress = (a: Animation): number => {
    const total = a.stepMs * a.steps.length;
    return total > 0 ? Math.min(1, Math.max(0, (opts.now() - a.start) / total)) : 1;
  };

  const animFoldState = (a: Animation, overall: number): FoldState => {
    const n = a.steps.length;
    const pos = overall * n;
    const idx = Math.min(n - 1, Math.floor(pos));
    const local = Math.min(1, pos - idx);
    const step = a.steps[idx]!;
    const t = a.kind === 'fold' ? local : 1 - local;
    return {
      sheet: a.sheet,
      layers: interpolateLayers(step.lower, step.upper, step.line, t),
      stack: step.upperStack,
    };
  };

  const endAnimation = () => {
    anim = null;
    emit();
    changed();
  };

  const tick = () => {
    frameHandle = null;
    if (anim) {
      const p = animProgress(anim);
      if (p >= 1) {
        endAnimation();
      } else {
        emit(animFoldState(anim, p));
        schedule();
      }
      return;
    }
    if (samples) {
      if (dirty) {
        dirty = false;
        const ops = strokeOps(samples, strokeTool);
        if (ops.length === 0) {
          provisional = null;
        } else {
          provisional = chain(ops);
        }
        emit();
      }
      schedule();
    }
  };

  /** Jump any running animation to its end so a new action can start cleanly. */
  const finishAnimation = () => {
    if (!anim) return;
    unschedule();
    endAnimation();
  };

  const endStroke = () => {
    samples = null;
    dirty = false;
    provisional = null;
    unschedule();
  };

  const rebuild = () => {
    state = replay(history.log());
    emit();
    changed();
  };

  const commit = (ops: Operation[]) => {
    history.commit(ops);
    rebuild();
  };

  const startAnimation = (kind: 'fold' | 'unfold', steps: AnimStep[], stepMs: number) => {
    anim = { kind, steps, start: opts.now(), stepMs, sheet };
    emit(animFoldState(anim, 0));
    changed();
    schedule();
  };

  const session: PapelSession = {
    cutStamp(points) {
      finishAnimation();
      if (samples || points.length < 3) return false;
      setMessage(null);
      commit([{ type: 'gouge', lasso: points }]);
      if (state.dropped.length) setMessage('Loose paper fell away. Undo to restore it.');
      return true;
    },
    setTool(next) {
      if (samples) {
        endStroke();
        emit();
      }
      tool = next;
      changed();
    },
    getTool: () => tool,

    fold() {
      finishAnimation();
      if (samples) return false;
      const vp = opts.getViewport();
      if (!(vp.width > 0 && vp.height > 0)) return false;
      // foldLineInSheet runs from the screen top (a) to the bottom (b). applyFold keeps the
      // side with normal (-uy, ux) stationary, which for a downward line is the screen-left
      // half; the right half flips over onto it.
      const px = foldLineInSheet(vp, opts.getViewRot());
      const line: FoldLine = { a: sheetPxToMm(px.a), b: sheetPxToMm(px.b) };
      let after: FoldState;
      try {
        after = applyFold(state.foldState, line);
      } catch {
        setMessage(NOTHING_TO_FOLD_MESSAGE);
        return false;
      }
      if (after.layers.length > MAX_LAYERS) {
        setMessage(layerLimitMessage(after.layers.length));
        return false;
      }
      if (!hasMovingLayer(state.foldState.layers, after.layers)) {
        setMessage(NOTHING_TO_FOLD_MESSAGE);
        return false;
      }
      setMessage(null);
      const before = state.foldState;
      commit([{ type: 'fold', line }]);
      startAnimation(
        'fold',
        [{ line, lower: before.layers, upper: after.layers, upperStack: after.stack }],
        FOLD_ANIMATION_MS,
      );
      return true;
    },

    unfold() {
      finishAnimation();
      if (samples) return false;
      const folded = state.foldState;
      const lines = activeFoldLines(history.log().ops);
      const n = folded.stack.length;
      if (n === 0 || lines.length !== n) {
        setMessage(NOTHING_TO_UNFOLD_MESSAGE);
        return false;
      }
      setMessage(null);
      // Snapshot every level before committing: level k is the layer stack after k folds.
      const levels: Layer[][] = [...folded.stack, folded.layers];
      const steps: AnimStep[] = [];
      for (let k = n - 1; k >= 0; k--) {
        steps.push({
          line: lines[k]!,
          lower: levels[k]!,
          upper: levels[k + 1]!,
          upperStack: folded.stack.slice(0, k + 1),
        });
      }
      commit(Array.from({ length: n }, (): Operation => ({ type: 'unfold' })));
      startAnimation('unfold', steps, Math.min(FOLD_ANIMATION_MS, UNFOLD_ANIMATION_MAX_MS / n));
      return true;
    },

    undo() {
      finishAnimation();
      if (samples) return false;
      const ok = history.undo();
      if (ok) {
        setMessage(null);
        rebuild();
      }
      return ok;
    },
    redo() {
      finishAnimation();
      if (samples) return false;
      const ok = history.redo();
      if (ok) {
        setMessage(null);
        rebuild();
      }
      return ok;
    },
    canUndo: () => history.canUndo(),
    canRedo: () => history.canRedo(),

    setSwatch(color) {
      swatch = color;
      emit(anim ? animFoldState(anim, animProgress(anim)) : undefined);
      changed();
    },
    getSwatch: () => swatch,
    setSnapAngle(deg) {
      if (!(SNAP_ANGLES_DEG as readonly number[]).includes(deg)) return;
      snapDeg = deg;
      changed();
    },
    getSnapAngle: () => snapDeg,
    getSnapStep: () => (snapDeg * Math.PI) / 180,

    getDesign: () => state.design,
    getLog: () => history.log(),
    loadDesign(log) {
      if (samples || anim) throw new Error('Finish the current cut or fold before opening a design.');
      if (log.presetName !== preset.name || log.sheet.w !== sheet.w || log.sheet.h !== sheet.h) {
        throw new Error('This design uses a different material or sheet size.');
      }
      let next = initialState(sheet);
      for (const op of log.ops) {
        next = applyOperation(next, op, sheet);
        if (next.foldState.layers.length > MAX_LAYERS) throw new Error(layerLimitMessage(next.foldState.layers.length));
      }
      history = new History(sheet, preset.name);
      history.commit(log.ops);
      state = next;
      setMessage(null);
      emit();
      changed();
    },
    getFoldState: () => state.foldState,
    getPreset: () => preset,
    getSheet: () => sheet,
    getMessage: () => message,
    isPreviewing: () => samples !== null,
    getAnimation: () => (anim ? { kind: anim.kind, progress: animProgress(anim) } : null),
    getAnimationProgress: () => (anim ? animProgress(anim) : 1),

    pointer: {
      down(p) {
        finishAnimation();
        if (samples) return false;
        samples = [toMm(p)];
        strokeTool = tool;
        dirty = true;
        setMessage(null);
        schedule();
        return true;
      },
      move(p) {
        if (!samples) return;
        samples.push(toMm(p));
        dirty = true;
      },
      up(p) {
        if (!samples) return;
        const pts = [...samples, toMm(p)];
        const t = strokeTool;
        endStroke();
        let ops: Operation[] = [];
        if (t === 'gouge') {
          const closed = closeStroke(pts, autoClosePx * mmPerPx());
          if (!closed.ok) {
            setMessage(LASSO_NOT_CLOSED_MESSAGE);
            emit();
            return;
          }
          ops = gougeOps(closed.value.outer);
          if (ops.length === 0) {
            setMessage(LASSO_TOO_SMALL_MESSAGE);
            emit();
            return;
          }
        } else {
          ops = strokeOps(pts, t);
        }
        if (ops.length === 0) {
          emit();
          return;
        }
        commit(ops);
        if (state.dropped.length) setMessage(`Loose paper fell away. Undo to restore it.`);
      },
      cancel() {
        if (!samples) return;
        endStroke();
        emit();
      },
    },

    dispose() {
      endStroke();
      anim = null;
      unschedule();
    },
  };

  emit();
  return session;
}
