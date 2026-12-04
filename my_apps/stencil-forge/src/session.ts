/**
 * Carving session for Pumpkin Carving Simulator.
 *
 * Owns the History / Operation_Log and turns strokes from `input.ts` into Commit_Groups.
 * While the pointer is down it applies the candidate ops once per animation frame and pushes
 * the result to a mask sink, so the user sees pieces fall out before letting go. On release it
 * commits the ops as one undoable step. pointercancel discards the preview and leaves the log
 * untouched.
 *
 * Tools: gouge (closed lasso, cut through), blade (line, cut through), scrape (wide line that
 * removes the skin only, so nothing falls out).
 *
 * No DOM or WebGL access: the frame scheduler, mask sink, and px→mm scale are injected, so
 * the session runs under plain vitest.
 */
import {
  PRESETS,
  History,
  applyOperation,
  closeStroke,
  getPreset,
  layoutText,
  pressureToHalfWidths,
  processStroke,
  replay,
  resolveNonZero,
} from '@paper-cut-kit/core';
import type {
  Design,
  MaterialPreset,
  Operation,
  OperationLog,
  Polygon,
  Pt,
  ReplayResult,
  SheetBox,
} from '@paper-cut-kit/core';
import type { CarveTool, Input, StrokeInfo, Tool } from './input';
import { centreLegacyLog, wrapOperations } from './surface-log';

/** Default Auto_Close_Distance in CSS pixels. */
export const AUTO_CLOSE_DISTANCE_PX = 24;

export const LASSO_NOT_CLOSED_MESSAGE =
  'That loop got away from you. Finish the gouge near where you started.';
export const LASSO_TOO_SMALL_MESSAGE = 'Too tiny to scoop. Draw a bigger loop.';

/** Receives the material left and the scraped surface to rasterize. */
export type MaskSink = (design: Design, etched: Design) => void;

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
  /** Called after a commit that made pieces fall out. */
  onFallout?: (pieces: Polygon[]) => void;
  onCommit?(label: string): void;
  onLoad?(hasEdits: boolean): void;
  presetName?: string;
  autoClosePx?: number;
  wrapSheet?: SheetBox;
  getTextCenterX?: () => number;
}

export interface CutSession {
  setTool(tool: Tool): void;
  getTool(): Tool;
  /** Attach the pointer input so `setTool` also switches it. */
  attachInput(input: Input): void;
  setPressureWidth(on: boolean): void;
  getPressureWidth(): boolean;
  setWidthScale(scale: number): void;
  getWidthMm(): number;
  /** Lay out `text` across the carving area and cut or scrape it as one undoable step. */
  carveText(text: string, how: 'blade' | 'scrape'): boolean;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  getDesign(): Design;
  getEtched(): Design;
  getLog(): OperationLog;
  loadDesign(log: OperationLog): void;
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

/** Text fills at most this share of the sheet width, and its capitals this share of the height. */
const TEXT_MAX_WIDTH = 0.86;
const TEXT_CAP_HEIGHT = 0.42;
/** Letter stroke width as a share of cap height. */
const TEXT_WEIGHT = 0.11;

export function createSession(opts: SessionOptions): CutSession {
  const presetResult = getPreset(opts.presetName ?? 'pumpkin');
  const preset = presetResult.ok ? presetResult.value : PRESETS.pumpkin;
  const sheet: SheetBox = { ...(opts.wrapSheet ?? preset.maxSheetMm) };
  let history = new History(sheet, preset.name);
  const autoClosePx = opts.autoClosePx ?? AUTO_CLOSE_DISTANCE_PX;

  let tool: Tool = 'none';
  let input: Input | null = null;
  let pressureWidth = false;
  let widthScale = 1;
  let state: ReplayResult = replay(history.log());
  let message: string | null = null;
  let active: StrokeInfo | null = null;
  let dirty = false;
  let frameHandle: number | null = null;

  const setMessage = (m: string | null) => {
    message = m;
    opts.onMessage?.(m);
  };
  const changed = () => opts.onChange?.();
  const pushCommitted = () => opts.onMask(state.design, state.etched);

  /** Apply `ops` in order from the committed state; collects every piece that fell out. */
  const chain = (ops: Operation[]) => {
    let s = state;
    const dropped: Polygon[] = [];
    for (const op of ops) {
      s = applyOperation(s, op, sheet);
      dropped.push(...s.dropped);
    }
    return { state: s, dropped };
  };

  /** Gouge ops from a closed ring: smooth, then resolve self-intersections with NonZero. */
  const gougeOps = (ring: Pt[]): Operation[] => {
    if (ring.length < 3) return [];
    const smooth = processStroke(ring, 'gouge');
    if (smooth.length < 3) return [];
    // Holes under NonZero need winding 0 inside a loop (e.g. spirals); only outer rings are cut.
    return resolveNonZero(smooth)
      .filter((p) => p.outer.length >= 3)
      .map((p): Operation => ({ type: 'gouge', lasso: p.outer }));
  };

  const lineOp = (samples: StrokeInfo['samples'], kind: 'blade' | 'scrape'): Operation | null => {
    if (samples.length < 2) return null;
    const path = processStroke(
      samples.map((s) => s.sheet),
      'blade',
    );
    if (path.length < 2) return null;
    if (kind === 'scrape') {
      return { type: 'etch', path, halfWidths: path.map(() => preset.defaultEtchWidthMm * widthScale / 2) };
    }
    const halfWidths = pressureWidth
      ? pressureToHalfWidths(
          resamplePressures(
            samples.map((s) => s.pressure),
            path.length,
          ),
          preset,
        )
      : path.map(() => preset.defaultBladeWidthMm / 2);
    return { type: 'blade', path, halfWidths: halfWidths.map((w) => w * widthScale) };
  };

  const stopLoop = () => {
    if (frameHandle !== null) opts.cancelFrame?.(frameHandle);
    frameHandle = null;
    dirty = false;
  };

  const strokeOps = (t: CarveTool, samples: StrokeInfo['samples']): Operation[] => {
    if (t === 'gouge') return onSurface(gougeOps(samples.map((s) => s.sheet)));
    const op = lineOp(samples, t);
    return op ? onSurface([op]) : [];
  };
  const onSurface = (ops: Operation[]) => opts.wrapSheet ? wrapOperations(ops, sheet.w) : ops;

  const frame = () => {
    frameHandle = null;
    if (!active) return;
    if (dirty) {
      dirty = false;
      const ops = strokeOps(active.tool, active.samples);
      if (ops.length === 0) {
        pushCommitted();
      } else {
        const r = chain(ops).state;
        opts.onMask(r.design, r.etched);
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
    state = replay(history.log());
    pushCommitted();
    changed();
  };

  const commit = (ops: Operation[], label: string) => {
    if (!ops.length) return;
    const { dropped } = chain(ops);
    history.commit(ops);
    rebuild();
    opts.onCommit?.(label);
    if (dropped.length > 0) opts.onFallout?.(dropped);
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
    setWidthScale(scale) {
      if (Number.isFinite(scale) && scale > 0) {
        widthScale = scale;
        changed();
      }
    },
    getWidthMm: () => widthScale * (tool === 'scrape' ? preset.defaultEtchWidthMm : preset.defaultBladeWidthMm),
    carveText(text, how) {
      if (active) return false;
      const capHeightMm = preset.maxSheetMm.h * TEXT_CAP_HEIGHT;
      const strokes = layoutText(text.trim(), {
        center: { x: opts.getTextCenterX?.() ?? sheet.w / 2, y: sheet.h / 2 },
        capHeightMm,
        maxWidthMm: preset.maxSheetMm.w * TEXT_MAX_WIDTH,
      });
      if (strokes.length === 0) return false;
      // Shrunk text gets thinner strokes, so measure the laid-out cap height.
      const ys = strokes.flat().map((p) => p.y);
      const half = (Math.max(...ys) - Math.min(...ys)) * TEXT_WEIGHT * 0.5;
      const type = how === 'scrape' ? 'etch' : 'blade';
      const ops = strokes.map((path): Operation => ({ type, path, halfWidths: path.map(() => half) }));
      setMessage(null);
      commit(onSurface(ops), how === 'scrape' ? 'Scraped text' : 'Cut text');
      return true;
    },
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
    getDesign: () => state.design,
    getEtched: () => state.etched,
    getLog: () => history.log(),
    loadDesign(log) {
      if (active) throw new Error('Finish the current stroke before opening a design.');
      if (opts.wrapSheet && log.sheet.w === preset.maxSheetMm.w && log.sheet.h === preset.maxSheetMm.h) {
        log = centreLegacyLog(log, sheet);
      }
      if (log.presetName !== preset.name || log.sheet.w !== sheet.w || log.sheet.h !== sheet.h) {
        throw new Error('This design uses a different material or sheet size.');
      }
      if (log.ops.some((op) => op.type === 'fold' || op.type === 'unfold')) {
        throw new Error('Pumpkin designs cannot contain folds.');
      }
      const next = replay(log);
      history = new History(sheet, preset.name);
      history.commit(log.ops);
      state = next;
      setMessage(null);
      pushCommitted();
      changed();
      opts.onLoad?.(log.ops.length > 0);
    },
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
          ops = onSurface(gougeOps(closed.value.outer));
          if (ops.length === 0) {
            setMessage(LASSO_TOO_SMALL_MESSAGE);
            pushCommitted();
            return;
          }
        } else {
          ops = strokeOps(stroke.tool, samples);
        }
        if (ops.length === 0) {
          pushCommitted();
          return;
        }
        commit(ops, stroke.tool === 'scrape' ? 'Scraped the shell' : stroke.tool === 'gouge' ? 'Gouged a shape' : 'Knife cut');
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
