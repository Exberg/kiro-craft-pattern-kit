/**
 * Pointer Events → session adapter (Req 15.1). Captures mouse, touch, and pen on the canvas
 * and forwards canvas-local CSS px to `session.pointer`. A second simultaneous pointer (a
 * two-finger twist) cancels the stroke so the rotation gesture can take over.
 */
import type { PapelSession } from './session';

export function attachInput(canvas: HTMLCanvasElement, session: PapelSession): () => void {
  let activeId: number | null = null;
  const down = new Set<number>();

  const local = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onDown = (e: PointerEvent) => {
    down.add(e.pointerId);
    if (down.size > 1) {
      if (activeId !== null) {
        session.pointer.cancel();
        activeId = null;
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (session.pointer.down(local(e))) {
      activeId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== activeId) return;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ce of events.length > 0 ? events : [e]) session.pointer.move(local(ce));
  };
  const finish = (e: PointerEvent, cancel: boolean) => {
    down.delete(e.pointerId);
    if (e.pointerId !== activeId) return;
    activeId = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (cancel) session.pointer.cancel();
    else session.pointer.up(local(e));
  };
  const onUp = (e: PointerEvent) => finish(e, false);
  const onCancel = (e: PointerEvent) => finish(e, true);

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('lostpointercapture', onCancel);
  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
    canvas.removeEventListener('lostpointercapture', onCancel);
  };
}
