/**
 * Pointer capture and carving-surface mapping (Req 15.1, 16.7, 17.1, 17.2).
 *
 * Captures strokes with Pointer Events (mouse, touch, pen), recording position
 * and pressure per sample. Each sample is mapped screen → surface → clamped to
 * the Carvable_Region → sheet mm. Raw CSS-pixel positions are kept alongside so
 * the session can apply the Auto_Close_Distance check on screen.
 *
 * When the tool is 'none', this module ignores pointers so the drag-to-rotate
 * handler in main.ts takes over (it checks `input.getTool()`).
 */
import {
  clampToCarvable,
  screenToSurface,
  surfaceToStencil,
  surfaceToWrap,
  nearestWrapX,
  type SheetPoint,
  type SheetSize,
} from './projection';

/** gouge and blade cut through; scrape removes the skin only. */
export type CarveTool = 'gouge' | 'blade' | 'scrape';
/** 'light' places candles in carved areas; like 'none' it never starts a carving stroke. */
export type Tool = CarveTool | 'light' | 'none';

export interface StrokeSample {
  /** Position in sheet mm (Stencil_Coordinates), clamped to the Carvable_Region. */
  sheet: SheetPoint;
  /** Raw position in CSS px relative to the canvas top-left. */
  screen: SheetPoint;
  /** Normalized pressure 0..1 (0.5 for devices that report none while down). */
  pressure: number;
  /** event.timeStamp in ms. */
  time: number;
}

export interface StrokeInfo {
  tool: CarveTool;
  pointerId: number;
  pointerType: string;
  samples: readonly StrokeSample[];
}

export interface InputOptions {
  /** Current View_Rotation in radians. */
  getViewRot: () => number;
  /** Current sheet size in mm. */
  getSheet: () => SheetSize;
  wrapSurface?: boolean;
  onStrokeStart?: (stroke: StrokeInfo) => void;
  onStrokeMove?: (stroke: StrokeInfo) => void;
  onStrokeEnd?: (stroke: StrokeInfo) => void;
  /** pointercancel / lostpointercapture: discard the stroke. */
  onStrokeCancel?: (stroke: StrokeInfo) => void;
}

export interface Input {
  getTool(): Tool;
  setTool(tool: Tool): void;
  /** True while a carving stroke is in progress. */
  isStroking(): boolean;
  /** Map a CSS-px canvas position to a sample's sheet point (clamped). */
  mapToSheet(px: number, py: number): SheetPoint;
  dispose(): void;
}

/**
 * Map a canvas-local CSS px point to sheet mm. Points outside the pumpkin
 * silhouette are pulled onto its rim first so the stroke stays continuous.
 */
export function mapScreenToSheet(
  px: number,
  py: number,
  width: number,
  height: number,
  viewRot: number,
  sheet: SheetSize,
  wrapSurface = false,
): SheetPoint {
  const viewport = { width, height };
  let surface = screenToSurface(px, py, viewport, viewRot);
  if (!surface) {
    const cx = width / 2;
    const cy = height / 2;
    const dx = px - cx;
    const dy = py - cy;
    const nx = dx / cx;
    const ny = dy / cy;
    const len = Math.hypot(nx, ny) || 1;
    surface = screenToSurface(cx + (nx / len) * cx, cy + (ny / len) * cy, viewport, viewRot);
    if (!surface) surface = { lon: viewRot, lat: 0 };
  }
  if (wrapSurface) return surfaceToWrap(surface.lon, surface.lat, sheet);
  const c = clampToCarvable(surface.lon, surface.lat);
  return surfaceToStencil(c.lon, c.lat, sheet);
}

export function createInput(canvas: HTMLCanvasElement, opts: InputOptions): Input {
  let tool: Tool = 'none';
  let active: { info: StrokeInfo; samples: StrokeSample[] } | null = null;

  const makeSample = (e: PointerEvent): StrokeSample => {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const sheet = opts.getSheet();
    const point = mapScreenToSheet(px, py, rect.width, rect.height, opts.getViewRot(), sheet, opts.wrapSurface);
    const previous = active?.samples.at(-1)?.sheet;
    if (opts.wrapSurface && previous) point.x = nearestWrapX(point.x, previous.x, sheet.w);
    return {
      sheet: point,
      screen: { x: px, y: py },
      pressure: e.pressure > 0 ? e.pressure : 0.5,
      time: e.timeStamp,
    };
  };

  const onDown = (e: PointerEvent) => {
    if (tool === 'none' || tool === 'light' || active || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const samples: StrokeSample[] = [makeSample(e)];
    const info: StrokeInfo = { tool: tool as CarveTool, pointerId: e.pointerId, pointerType: e.pointerType, samples };
    active = { info, samples };
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    opts.onStrokeStart?.(info);
  };

  const onMove = (e: PointerEvent) => {
    if (!active || e.pointerId !== active.info.pointerId) return;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ce of events.length > 0 ? events : [e]) active.samples.push(makeSample(ce));
    opts.onStrokeMove?.(active.info);
  };

  const finish = (e: PointerEvent, cancel: boolean) => {
    if (!active || e.pointerId !== active.info.pointerId) return;
    const done = active;
    if (!cancel) done.samples.push(makeSample(e));
    active = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (cancel) {
      opts.onStrokeCancel?.(done.info);
    } else {
      opts.onStrokeEnd?.(done.info);
    }
  };

  const onUp = (e: PointerEvent) => finish(e, false);
  const onCancel = (e: PointerEvent) => finish(e, true);

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('lostpointercapture', onCancel);

  return {
    getTool: () => tool,
    setTool(next) {
      if (next === tool) return;
      if (active) {
        const done = active;
        active = null;
        opts.onStrokeCancel?.(done.info);
      }
      tool = next;
    },
    isStroking: () => active !== null,
    mapToSheet(px, py) {
      const rect = canvas.getBoundingClientRect();
      return mapScreenToSheet(px, py, rect.width, rect.height, opts.getViewRot(), opts.getSheet(), opts.wrapSurface);
    },
    dispose() {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('lostpointercapture', onCancel);
    },
  };
}
