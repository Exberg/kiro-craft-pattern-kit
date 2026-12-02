import { snapAngle } from './view';

/** Radians of View_Rotation per wheel delta pixel for Shift+scroll. */
export const WHEEL_RAD_PER_PX = 0.005;

/** Wrap an angle difference into (-π, π] so twists across the ±π seam stay small. */
export function wrapAngle(a: number): number {
  const twoPi = Math.PI * 2;
  let r = a % twoPi;
  if (r > Math.PI) r -= twoPi;
  else if (r <= -Math.PI) r += twoPi;
  return r;
}

interface P {
  x: number;
  y: number;
}

/** Angle (radians) of the line from pointer a to pointer b. */
export function pairAngle(a: P, b: P): number {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/** Change in two-finger angle between two frames (Req 18.2). */
export function twistDelta(prevA: P, prevB: P, curA: P, curB: P): number {
  return wrapAngle(pairAngle(curA, curB) - pairAngle(prevA, prevB));
}

/** Map a wheel event to a View_Rotation delta; non-Shift scrolls do nothing (Req 18.2). */
export function wheelRotationDelta(deltaY: number, shiftKey: boolean): number {
  return shiftKey ? -deltaY * WHEEL_RAD_PER_PX : 0;
}

export interface GestureOptions {
  getViewRot(): number;
  setViewRot(rad: number): void;
  /** Selected Snap_Angle in radians. */
  getSnapStep(): number;
  /** Optional rotation handle; dragging it around the viewport center rotates the view. */
  handle?: HTMLElement | null;
}

/**
 * Attach rotation gestures to `el`. Returns a function that removes all listeners.
 * Rotation changes continuously during a gesture and snaps on gesture end (Req 18.2, 18.3).
 */
export function createGestures(el: HTMLElement, opts: GestureOptions): () => void {
  const pointers = new Map<number, P>();
  let twisting = false;
  let handleId: number | null = null;
  let handleLast = 0;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;

  const snap = () => opts.setViewRot(snapAngle(opts.getViewRot(), opts.getSnapStep()));
  const center = (): P => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  const onDown = (e: PointerEvent) => {
    if (e.target === opts.handle) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) twisting = true;
  };
  const onMove = (e: PointerEvent) => {
    if (handleId === e.pointerId) {
      const c = center();
      const a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
      opts.setViewRot(opts.getViewRot() + wrapAngle(a - handleLast));
      handleLast = a;
      return;
    }
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (twisting && pointers.size === 2) {
      const [idA, idB] = [...pointers.keys()] as [number, number];
      const pa = pointers.get(idA)!;
      const pb = pointers.get(idB)!;
      const na = idA === e.pointerId ? cur : pa;
      const nb = idB === e.pointerId ? cur : pb;
      opts.setViewRot(opts.getViewRot() + twistDelta(pa, pb, na, nb));
    }
    pointers.set(e.pointerId, cur);
  };
  const onUp = (e: PointerEvent) => {
    if (handleId === e.pointerId) {
      handleId = null;
      snap();
      return;
    }
    if (!pointers.delete(e.pointerId)) return;
    if (twisting && pointers.size < 2) {
      twisting = false;
      snap();
    }
  };
  const onWheel = (e: WheelEvent) => {
    const d = wheelRotationDelta(e.deltaY || e.deltaX, e.shiftKey);
    if (d === 0) return;
    e.preventDefault();
    opts.setViewRot(opts.getViewRot() + d);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(snap, 150);
  };
  const onHandleDown = (e: PointerEvent) => {
    const c = center();
    handleId = e.pointerId;
    handleLast = Math.atan2(e.clientY - c.y, e.clientX - c.x);
    opts.handle?.setPointerCapture?.(e.pointerId);
    e.stopPropagation();
  };

  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('wheel', onWheel, { passive: false });
  const h = opts.handle;
  h?.addEventListener('pointerdown', onHandleDown);
  h?.addEventListener('pointermove', onMove);
  h?.addEventListener('pointerup', onUp);
  h?.addEventListener('pointercancel', onUp);

  return () => {
    clearTimeout(wheelTimer);
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onUp);
    el.removeEventListener('wheel', onWheel);
    h?.removeEventListener('pointerdown', onHandleDown);
    h?.removeEventListener('pointermove', onMove);
    h?.removeEventListener('pointerup', onUp);
    h?.removeEventListener('pointercancel', onUp);
  };
}
