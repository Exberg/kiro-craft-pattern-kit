import type { RankedArtwork } from '../leaderboard/types';
import { drawPatternPreview } from '../render/sheet';
import { findOrder, type OrderId } from '../stages';

export function stageName(id: OrderId): string {
  const { night, order, position } = findOrder(id);
  return `Night ${night.id} · Stage ${position} · ${order.title}`;
}

export function scoreText(score: number): string {
  return `${(score / 100).toFixed(2)}%`;
}

export function actionButton(text: string): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  return element;
}

export function createArtworkGallery(grain: HTMLImageElement | null) {
  const el = document.createElement('section');
  el.hidden = true;
  const controls = document.createElement('div');
  controls.className = 'artwork-controls';
  const picker = document.createElement('select');
  picker.setAttribute('aria-label', 'Artwork stage');
  const zoomOut = actionButton('Zoom out');
  const zoomIn = actionButton('Zoom in');
  const zoomLevel = document.createElement('output');
  zoomLevel.setAttribute('aria-label', 'Zoom level');
  controls.append(picker, zoomOut, zoomLevel, zoomIn);
  const caption = document.createElement('p');
  caption.setAttribute('role', 'status');
  const viewport = document.createElement('div');
  viewport.className = 'artwork-viewport';
  viewport.tabIndex = 0;
  viewport.setAttribute('role', 'region');
  viewport.setAttribute('aria-label', 'Scrollable artwork');
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 900;
  canvas.setAttribute('role', 'img');
  viewport.append(canvas);
  el.append(caption, controls, viewport);

  let artworks: RankedArtwork[] = [];
  let zoom = 100;

  function setZoom(value: number) {
    zoom = value;
    canvas.style.width = `${zoom}%`;
    zoomLevel.value = `${zoom}%`;
    zoomOut.disabled = zoom <= 100;
    zoomIn.disabled = zoom >= 300;
  }

  function drawArtwork() {
    const art = artworks.find((piece) => piece.orderId === picker.value);
    if (!art) return;
    const { night, order } = findOrder(art.orderId);
    const label = `${stageName(art.orderId)} · ${scoreText(art.score)}`;
    caption.textContent = label;
    canvas.setAttribute('aria-label', label);
    drawPatternPreview(canvas, art.design, order.sheet, order.tint ?? night.tint, grain);
    setZoom(100);
    viewport.scrollTop = 0;
    viewport.scrollLeft = 0;
  }

  picker.addEventListener('change', drawArtwork);
  zoomOut.addEventListener('click', () => setZoom(zoom - 50));
  zoomIn.addEventListener('click', () => setZoom(zoom + 50));

  return {
    el,
    setArtworks(pieces: RankedArtwork[]) {
      artworks = pieces;
      picker.replaceChildren(...pieces.map(({ orderId }) => new Option(stageName(orderId), orderId)));
      picker.hidden = pieces.length <= 1;
      el.hidden = pieces.length === 0;
      drawArtwork();
    },
  };
}
