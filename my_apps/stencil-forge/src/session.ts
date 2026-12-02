/**
 * Cut session for Stencil_Forge (Req 2.4, 15.2-15.8, 17.4, 17.5).
 *
 * Owns the History / Operation_Log and turns strokes from `input.ts` into Commit_Groups.
 * While the pointer is down it runs `processStroke` + `computeProvisional` once per animation
 * frame and pushes the provisional Design and preview layers to a mask sink. On release it
 * commits the Commit_Group as one undoable step (gouge: closeStroke + resolveNonZero; blade:
 * default width or pressure widths). pointercancel discards the preview and leaves the log
 * untouched.
 *
 * No DOM or WebGL access: the frame scheduler, mask sink, and px→mm scale are injected, so
 * the session runs under plain vitest.
 */
import {
  PRESETS,
  History,
  closeStroke,
  computeProvisional,
  getPreset,
  pressureToHalfWidths,
  processStroke,
  replay,
  resolveNonZero,
} from '@paper-cut-kit/core';
import type {
  Design,
  GhostBridge,
  MaterialPreset,
  Operation,
  OperationLog,
  Polygon,
  Pt,
  SheetBox,
} from '@paper-cut-kit/core';
import type { Input, StrokeInfo, Tool } from './input';

/** Default Auto_Close_Distance in CSS pixels (Req 15.2, 15.3). */
export const AUTO_CLOSE_DISTANCE_PX = 24;

export const LASSO_NOT_CLOSED_MESSAGE = 'Lasso not closed: finish the loop near where you started.';
export const LASSO_TOO_SMALL_MESSAGE = 'Lasso too small: nothing to carve.';

export interface MaskLayers {
  islands: Polygon[];
  ghostBridges: GhostBridge[];
}

/** Receives the Design to rasterize and the preview layers (empty when not previewing). */
export type MaskSink = (design: Design, layers: MaskLayers) => void;

export interface SessionOptions {
  /** Schedules `cb` for the next animation frame, e.g. `requestAnimationFrame`. */
  requestFrame: (cb: () => void) => number;
  cancelFrame?: (handle: number) => void;
  onMask: MaskSink;
  /** Millimetres of sheet per CSS pixel near the screen centre (for Auto_Close_Distance). */
  getMmPerPx: () => number;
  /** Called with a user-facing message, or null to clear it. */
  onMessage?: (message: string | null) => void;
  /** Called after any change to tool, history, or settings (toolbar refresh). */
  onChange?: () => void;
  presetName?: string;
  autoClosePx?: number;
}

export interface CutSession {
  setTool(tool: Tool): void;
  getTool(): Tool;
  /** Attach the pointer input so `setTool` also switches it. */
  attachInput(input: Input): void;
  setPressureWidth(on: boolean): void;
  getPressureWidth(): boolean;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  getDesign(): Design;
  getLog(): OperationLog;
  getPreset(): MaterialPreset;
  getSheet(): SheetBox;
  getMessage(): string | null;
  /** True while a stroke preview is active. */
  isPreviewing(): boolean;
  /** Pass to `createInput` as onStrokeStart/Move/End/Cancel. */
  handlers: {
    onStrokeStart(stroke: StrokeInfo): void;
    onStrokeMove(stroke: StrokeInfo): void;
    onStrokeEnd(stroke: StrokeInfo): void;
    onStrokeCancel(stroke: StrokeInfo): void;
  };
  dispose(): void;
}

/** Resample per-sample pressures onto `n` processed points by relative index. */
function resamplePressures(pressures: number[], n: number): number[] {
  if (n <= 0) return [];
  if (pressures.length === 0) return new Array<number>(n).fill(0.5);
  if (pressures.length === 1 || n === 1) return new Array<number>(n).fill(pressures[0]!);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) * (pressures.length - 1);
    const lo = Math.floor(f);
    const hi = Math.min(pressures.length - 1, lo + 1);
    const t = f - lo;
    out.push(pressures[lo]! * (1 - t) + pressures[hi]! * t);
  }
  return out;
}

export function createSession(opts: SessionOptions): CutSession {
  const presetResult = getPreset(opts.presetName ?? 'pumpkin');
  const preset = presetResult.ok ? presetResult.value : PRESETS.pumpkin;
  const sheet: SheetBox = { ...preset.maxSheetMm };
  const history = new History(sheet, preset.name);
  const autoClosePx = opts.autoClosePx ?? AUTO_CLOSE_DISTANCE_PX;

  let tool: Tool = 'none';
  let input: Input | null = null;
  let pressureWidth = false;
  let design: Design = replay(history.log()).design;
  let message: string | null = null;

  let active: StrokeInfo | null = null;
  let dirty = false;
  let frameHandle: number | null = null;

  const setMessage = (m: string | null) => {
    message = m;
    opts.onMessage?.(m);
  };
  const changed = () => opts.onChange?.();
  const pushCommitted = () => opts.onMask(design, { islands: [], ghostBridges: [] });

  /** Apply `ops` one after another, each with its own bridges, from `base`. */
  const chain = (base: Design, candidates: Operation[]) => {
    let d = base;
    const ops: Operation[] = [];
    const islands: Polygon[] = [];
    const ghostBridges: GhostBridge[] = [];
    for (const op of candidates) {
      const r = computeProvisional(d, op, { sheet, preset });
      d = r.design;
      ops.push(...r.ops);
      islands.push(...r.islands);
      ghostBridges.push(...r.ghostBridges);
    }
    return { design: d, ops, islands, ghostBridges };
  };

  /** Gouge ops from a closed ring: smooth, then resolve self-intersections with NonZero (Req 13.4). */
  const gougeOps = (ring: Pt[]): Operation[] => {
    if (ring.length < 3) return [];
    const smooth = processStroke(ring, 'gouge');
    if (smooth.length < 3) return [];
    const resolved = resolveNonZero(smooth);
    // Holes under NonZero need winding 0 inside a loop (e.g. spirals); only outer rings are cut.
    return resolved
      .filter((p) => p.outer.length >= 3)
      .map((p): Operation => ({ type: 'gouge', lasso: p.outer }));
  };

  const bladeOp = (samples: StrokeInfo['samples']): Operation | null => {
    if (samples.length < 2) return null;
    const path = processStroke(
      samples.map((s) => s.sheet),
      'blade',
    );
    if (path.length < 2) return null;
    const halfWidths = pressureWidth
      ? pressureToHalfWidths(
          resamplePressures(
            samples.map((s) => s.pressure),
            path.length,
          ),
          preset,
        )
      : path.map(() => preset.defaultBladeWidthMm / 2);
    return { type: 'blade', path, halfWidths };
  };

  const stopLoop = () => {
    if (frameHandle !== null) opts.cancelFrame?.(frameHandle);
    frameHandle = null;
    dirty = false;
  };

  /** Preview ops for the in-progress stroke (gouge is closed implicitly for display). */
  const previewOps = (stroke: StrokeInfo): Operation[] => {
    const samples = stroke.samples;
    if (stroke.tool === 'gouge') return gougeOps(samples.map((s) => s.sheet));
    const op = bladeOp(samples);
    return op ? [op] : [];
  };

  const frame = () => {
    frameHandle = null;
    if (!active) return;
    if (dirty) {
      dirty = false;
      const ops = previewOps(active);
      if (ops.length === 0) {
        pushCommitted();
      } else {
        const r = chain(design, ops);
        opts.onMask(r.design, { islands: r.islands, ghostBridges: r.ghostBridges });
      }
    }
    frameHandle = opts.requestFrame(frame);
  };

  const startLoop = () => {
    if (frameHandle === null) frameHandle = opts.requestFrame(frame);
  };

  const endPreview = () => {
    active = null;
    stopLoop();
  };

  const rebuild = () => {
    design = replay(history.log()).design;
    pushCommitted();
    changed();
  };

  const commit = (ops: Operation[]) => {
    history.commit(ops);
    rebuild();
  };

  const session: CutSession = {
    setTool(next) {
      if (input) input.setTool(next);
      tool = next;
      changed();
    },
    getTool: () => (input ? input.getTool() : tool),
    attachInput(i) {
      input = i;
      i.setTool(tool);
    },
    setPressureWidth(on) {
      pressureWidth = on;
      changed();
    },
    getPressureWidth: () => pressureWidth,
    undo() {
      if (active) return false;
      const ok = history.undo();
      if (ok) {
        setMessage(null);
        rebuild();
      }
      return ok;
    },
    redo() {
      if (active) return false;
      const ok = history.redo();
      if (ok) {
        setMessage(null);
        rebuild();
      }
      return ok;
    },
    canUndo: () => history.canUndo(),
    canRedo: () => history.canRedo(),
    getDesign: () => design,
    getLog: () => history.log(),
    getPreset: () => preset,
    getSheet: () => sheet,
    getMessage: () => message,
    isPreviewing: () => active !== null,
    handlers: {
      onStrokeStart(stroke) {
        active = stroke;
        dirty = true;
        setMessage(null);
        startLoop();
      },
      onStrokeMove(stroke) {
        if (!active) return;
        active = stroke;
        dirty = true;
      },
      onStrokeEnd(stroke) {
        if (!active) return;
        endPreview();
        const samples = stroke.samples;
        let ops: Operation[] = [];
        if (stroke.tool === 'gouge') {
          const closeMm = autoClosePx * opts.getMmPerPx();
          const closed = closeStroke(
            samples.map((s) => s.sheet),
            closeMm,
          );
          if (!closed.ok) {
            setMessage(LASSO_NOT_CLOSED_MESSAGE);
            pushCommitted();
            return;
          }
          ops = gougeOps(closed.value.outer);
          if (ops.length === 0) {
            setMessage(LASSO_TOO_SMALL_MESSAGE);
            pushCommitted();
            return;
          }
        } else {
          const op = bladeOp(samples);
          if (op) ops = [op];
        }
        if (ops.length === 0) {
          pushCommitted();
          return;
        }
        commit(chain(design, ops).ops);
      },
      onStrokeCancel() {
        if (!active) return;
        endPreview();
        pushCommitted();
      },
    },
    dispose() {
      endPreview();
    },
  };

  pushCommitted();
  return session;
}
