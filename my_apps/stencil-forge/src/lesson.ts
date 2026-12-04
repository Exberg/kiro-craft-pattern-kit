import type { Pt } from '@paper-cut-kit/core';
import { createGuide, showIntro } from '../../tutorial/guide';
import { createTraceCoach, drawnPaths, ghostStencil, traced } from '../../tutorial/stencil';
import type { CarveTool, Input, StrokeInfo } from './input';
import { findScrapedAnchor, regionAt, type Light } from './lights';
import { projectWrap } from './projection';
import type { CutSession } from './session';

export function showPumpkinIntro(app: HTMLElement): void {
  showIntro(app, 'stencil-forge', 'Meet the jack-o’-lantern', [
    ['Before the pumpkin', 'Halloween lanterns were carved from root vegetables such as turnips in Ireland. In North America, pumpkins became the familiar carving material.'],
    ['Two depths, two effects', 'A through-cut opens a hole in the shell. Scraping leaves a thin layer that glows when lit. In the simulator you can give each area its own candle colour.'],
    ['A surface you can turn', 'The shell wraps around the pumpkin. Rotate to a new side, carve there, and turn back to see your first marks again.'],
  ], { name: 'Read more at Smithsonian Gardens', url: 'https://gardens.si.edu/american-garden-story/ghosts-of-pumpkins-past/' });
}

export function startPumpkinLesson(
  app: HTMLElement,
  toolbar: HTMLElement,
  stage: HTMLElement,
  session: CutSession,
  input: Input,
  lesson: '2' | '3',
  getLights: () => Light[],
  getRotation: () => number,
  lightAt: (point: Pt) => void,
) {
  const outline = lesson === '2';
  const traceTool = outline ? 'gouge' : 'scrape';
  session.setTool(traceTool);
  const guide = createGuide(app, toolbar, {
    studio: 'stencil-forge',
    number: Number(lesson),
    title: outline ? 'Carve Gus’s silhouette' : 'Light Gus’s smile',
    steps: outline ? [
      { title: 'Trace the silhouette', tool: 'Gouge', instruction: 'Trace the dotted ghost all the way around with Gouge. Close the loop so the whole silhouette comes out.' },
    ] : [
      { title: 'Left eye', tool: 'Scrape', instruction: 'Start with the first dotted eye. Scrape leaves the wall intact so it can glow.' },
      { title: 'Right eye', tool: 'Scrape', instruction: 'Trace the second eye from the marked start.' },
      { title: 'Scrape the smile', tool: 'Scrape', instruction: 'Trace the dotted smile with Scrape.' },
      { title: 'Light the face', tool: 'Candle', also: 'Candle colour', instruction: 'Pick a candle colour, then tap the candle marker on your scraped smile.' },
    ],
    result: outline ? 'Silhouette complete. There’s an open ghost-shaped window in the pumpkin.' : 'Pumpkin course complete. Save your lantern or carve the whole surface in free play.',
    next: outline ? { label: 'Next · Light Gus’s smile', href: '?lesson=3' } : { label: 'Free pumpkin workshop', href: './' },
  });
  const sheet = session.getSheet();
  const art = ghostStencil(sheet.w / 2 - 84, sheet.h / 2 - 82, 168, 164);
  let finished = false;
  let lighting = false;
  let candleAnchor: Pt | undefined;

  const project = (point: Pt) => projectWrap(point, sheet, { width: stage.clientWidth, height: stage.clientHeight }, getRotation());
  const coach = createTraceCoach(stage, project);
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'sf-lesson-candle';
  marker.hidden = true;
  marker.textContent = '🕯';
  marker.setAttribute('aria-label', 'Light the scraped smile');
  marker.addEventListener('click', () => { if (candleAnchor) lightAt(candleAnchor); });
  if (!outline) stage.append(marker);
  function practice(paths: Pt[][], tool: CarveTool): void {
    if (input.isStroking()) return;
    for (const path of paths) {
      const samples = path.flatMap((sheetPoint, time) => {
        const screen = project(sheetPoint);
        return screen ? [{ screen, sheet: sheetPoint, time, pressure: .5 }] : [];
      });
      if (samples.length !== path.length) continue;
      if (session.getTool() !== tool) session.setTool(tool);
      const stroke: StrokeInfo = { tool, pointerId: -1, pointerType: 'practice', samples };
      session.handlers.onStrokeStart(stroke);
      session.handlers.onStrokeEnd(stroke);
    }
  }

  const update = () => {
    const wasFinished = finished;
    const paths = drawnPaths(session.getLog().ops, outline ? 'gouge' : 'etch');
    const missingEye = art.eyes.findIndex((eye) => !traced(eye, paths, 6));
    const smileDone = traced(art.smile, paths, 6);
    const etched = session.getEtched();
    const nearSmile = (point: Pt) => traced([point, point], [art.smile], 9);
    const litSmile = smileDone && getLights().some((light) => nearSmile(light) && regionAt(etched, light) !== null);
    const step = outline ? Number(traced(art.outline, paths, 11))
      : missingEye >= 0 ? missingEye : !smileDone ? 2 : litSmile ? 4 : 3;
    finished = step === (outline ? 1 : 4);
    const target = finished ? undefined : outline ? art.outline : step < 2 ? art.eyes[step] : step === 2 ? art.smile : undefined;
    const draw = (path: Pt[]) => practice([path], traceTool);
    guide.update(step, target ? { label: 'Trace with help', run: () => draw(target) } : undefined);
    coach(target, draw, paths, outline ? 11 : 6, !finished && !outline ? art.outline : undefined);
    const placeCandle = !outline && step === 3;
    candleAnchor = placeCandle ? findScrapedAnchor(etched, paths.flat().filter(nearSmile), art.smile[2]!) : undefined;
    const screen = candleAnchor && project(candleAnchor);
    marker.hidden = !screen;
    if (screen) {
      marker.style.left = `${screen.x}px`;
      marker.style.top = `${screen.y}px`;
    }
    const selectTool = lighting !== placeCandle || wasFinished;
    lighting = placeCandle;
    const nextTool = placeCandle ? 'light' : traceTool;
    if (selectTool && !finished && session.getTool() !== nextTool) session.setTool(nextTool);
  };
  new ResizeObserver(update).observe(stage);
  update();
  return { update, isActive: () => !finished };
}
