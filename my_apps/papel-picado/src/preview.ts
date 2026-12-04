import { designToPathData, type Design, type SheetBox } from '@paper-cut-kit/core';
import type { Scene } from './render/renderer';

let paperId = 0;

export function paperPicture(sheet: SheetBox, design: Design, color: string, dropping: Design = []): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${sheet.w} ${sheet.h}`);
  svg.setAttribute('aria-hidden', 'true');
  const paper = document.createElementNS(ns, 'path');
  paper.setAttribute('d', designToPathData(design));
  paper.setAttribute('fill-rule', 'evenodd');
  paper.setAttribute('fill', color);
  svg.append(paper);
  if (dropping.length) {
    const id = `pp-loose-${++paperId}`;
    const pattern = document.createElementNS(ns, 'pattern');
    for (const [name, value] of Object.entries({ id, width: '8', height: '8', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' })) pattern.setAttribute(name, value);
    const stripe = document.createElementNS(ns, 'path');
    stripe.setAttribute('d', 'M0 0V8');
    stripe.setAttribute('stroke', '#ff594d');
    stripe.setAttribute('stroke-width', '4');
    pattern.append(stripe);
    const loose = document.createElementNS(ns, 'path');
    loose.setAttribute('d', designToPathData(dropping));
    loose.setAttribute('fill-rule', 'evenodd');
    loose.setAttribute('fill', `url(#${id})`);
    loose.setAttribute('stroke', '#ff7167');
    loose.setAttribute('stroke-width', '2');
    svg.append(pattern, loose);
  }
  return svg;
}

export function createPaperPreview(stage: HTMLElement) {
  const panel = document.createElement('aside');
  panel.className = 'pp-preview';
  panel.setAttribute('aria-label', 'Unfolded preview');
  panel.innerHTML = '<h2>Unfolded preview</h2><div></div><small role="status"></small>';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'pp-preview-toggle';
  button.textContent = 'Preview';
  button.setAttribute('aria-expanded', 'false');
  stage.append(button);
  button.addEventListener('click', () => {
    const shown = panel.classList.toggle('pp-preview-open');
    button.setAttribute('aria-expanded', String(shown));
    button.textContent = shown ? 'Hide preview' : 'Preview';
  });
  let previous: Scene | undefined;
  return {
    panel,
    render(scene: Scene) {
      if (scene.design === previous?.design && scene.swatchColor === previous.swatchColor && scene.dropping === previous.dropping) return;
      previous = scene;
      panel.querySelector('div')!.replaceChildren(paperPicture(scene.foldState.sheet, scene.design, scene.swatchColor, scene.dropping));
      const message = scene.dropping?.length ? 'Striped sections will fall away.' : 'Full sheet after unfolding';
      const note = panel.querySelector('small')!;
      if (note.textContent !== message) note.textContent = message;
    },
  };
}
