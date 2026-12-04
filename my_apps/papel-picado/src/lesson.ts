import type { Pt } from '@paper-cut-kit/core';
import { createLog, replay, type Operation } from '@paper-cut-kit/core';
import { createGuide, showIntro } from '../../tutorial/guide';
import { createTraceCoach, drawnPaths, ghostStencil, traced } from '../../tutorial/stencil';
import { fitFrame } from './raster';
import type { PapelSession } from './session';
import { sheetToScreen } from './view';
import { paperPicture } from './preview';

export function showPaperIntro(app: HTMLElement): void {
  const { panel, actions, next } = showIntro(app, 'papel-picado', 'Meet papel picado', [
    ['Paper that tells a story', 'Papel picado is a Mexican folk art made by cutting designs into colourful tissue paper. Banners are used during Día de Muertos and other celebrations.'],
    ['Cut through layers', 'Artisans can cut the same pattern through stacks of tissue paper. Here, folding one sheet makes a cut repeat in the reflected position when you unfold it.'],
    ['Keep a frame', 'In the ghost stencils, take out the marked shapes and leave the surrounding paper connected. A cut that isolates a piece can make it fall away.'],
  ], { name: 'Read more at the Lam Museum', url: 'https://lammuseum.wfu.edu/exhibits/virtual/day-of-the-dead-artifact-profiles/papel-picado/' });
  const experiment = document.createElement('section');
  experiment.className = 'pp-fold-experiment';
  experiment.innerHTML = '<h2>Fold once, cut once</h2><p>A sheet is folded in half. How many holes will this one cut leave when you open it?</p><div class="craft-guide-actions"><button type="button">One hole</button><button type="button">Two holes</button><button type="button" disabled>Make the cut</button></div><div class="pp-experiment-view"></div><p role="status"></p>';
  const buttons = [...experiment.querySelectorAll('button')];
  const cutButton = buttons[2]!;
  const view = experiment.querySelector('.pp-experiment-view')!;
  const note = experiment.querySelector<HTMLElement>('[role="status"]')!;
  const sheet = { w: 120, h: 88 };
  const fold: Operation = { type: 'fold', line: { a: { x: 60, y: 0 }, b: { x: 60, y: 88 } } };
  const cut: Operation = { type: 'gouge', lasso: [{ x: 22, y: 34 }, { x: 33, y: 44 }, { x: 22, y: 54 }, { x: 11, y: 44 }] };
  const folded = paperPicture({ w: 60, h: 88 }, replay(createLog({ w: 60, h: 88 }, 'paper')).design, '#d74f8f');
  const target = paperPicture({ w: 60, h: 88 }, [{ outer: cut.lasso, holes: [] }], '#ffe3ab');
  view.append(folded, target);
  next.hidden = true;
  buttons.slice(0, 2).forEach((button, index) => {
    button.addEventListener('click', () => {
      buttons.slice(0, 2).forEach((choice) => choice.setAttribute('aria-pressed', String(choice === button)));
      note.textContent = `Your guess: ${index === 0 ? 'one hole' : 'two holes'}. Try the cut.`;
      cutButton.disabled = false;
    });
  });
  cutButton.addEventListener('click', () => {
    const design = replay({ ...createLog(sheet, 'paper'), ops: [fold, cut, { type: 'unfold' }] }).design;
    view.replaceChildren(paperPicture(sheet, design, '#d74f8f'));
    for (const button of buttons) button.disabled = true;
    note.textContent = 'Two holes. The cut went through both layers, so the second hole is its mirror image.';
    next.hidden = false;
  });
  panel.insertBefore(experiment, actions);
}

export function startPaperLesson(
  app: HTMLElement,
  toolbar: HTMLElement,
  stage: HTMLElement,
  session: PapelSession,
  lesson: '2' | '3',
  getRotation: () => number,
) {
  const outline = lesson === '2';
  const lessonTool = outline ? 'gouge' : 'blade';
  session.setTool(lessonTool);
  const guide = createGuide(app, toolbar, {
    studio: 'papel-picado',
    number: Number(lesson),
    title: outline ? 'Cut out Gus' : 'Give Gus a face',
    steps: outline ? [
      { title: 'Trace the silhouette', tool: 'Gouge', instruction: 'Pick Gouge. Follow the dotted ghost from head to hem and close the loop where you started.' },
    ] : [
      { title: 'Left eye', tool: 'Blade', instruction: 'With Blade, trace the first dotted eye from the marked start.' },
      { title: 'Right eye', tool: 'Blade', instruction: 'Trace the other eye. Follow the highlighted gaps if you missed a piece.' },
      { title: 'A smile', tool: 'Blade', instruction: 'Follow the dots under the eyes to cut a smile.' },
    ],
    result: outline ? 'Silhouette complete. The ghost lifts out and the paper frame stays together.' : 'Paper course complete. Export your ghost or make a fresh design in free play.',
    next: outline ? { label: 'Next · Give Gus a face', href: '?lesson=3' } : { label: 'Free paper workshop', href: './' },
  });
  const coach = createTraceCoach(stage, project);
  const sheet = session.getSheet();
  const art = ghostStencil(sheet.w * .25, sheet.h * .22, sheet.w * .5, sheet.h * .56);
  let finished = false;

  function project(point: Pt) {
    const viewport = { width: stage.clientWidth, height: stage.clientHeight };
    const frame = fitFrame(sheet, viewport.width, viewport.height);
    return sheetToScreen({ x: frame.ox + point.x * frame.scale, y: frame.oy + point.y * frame.scale }, viewport, getRotation());
  }

  function practice(paths: Pt[][]): void {
    for (const path of paths) {
      const screen = path.map(project);
      if (session.getTool() !== lessonTool) session.setTool(lessonTool);
      if (!session.pointer.down(screen[0]!)) continue;
      for (const point of screen.slice(1)) session.pointer.move(point);
      session.pointer.up(screen.at(-1)!);
    }
  }

  const update = () => {
    const wasFinished = finished;
    const paths = drawnPaths(session.getLog().ops, outline ? 'gouge' : 'blade');
    const missingEye = art.eyes.findIndex((eye) => !traced(eye, paths, 5));
    const step = outline ? Number(traced(art.outline, paths, 10))
      : missingEye >= 0 ? missingEye : traced(art.smile, paths, 5) ? 3 : 2;
    finished = step === (outline ? 1 : 3);
    const target = finished ? undefined : outline ? art.outline : step < 2 ? art.eyes[step] : art.smile;
    guide.update(step, target ? { label: 'Trace with help', run: () => practice([target]) } : undefined);
    coach(target, (path) => practice([path]), paths, outline ? 10 : 5, !finished && !outline ? art.outline : undefined);
    if (wasFinished && !finished && session.getTool() !== lessonTool) session.setTool(lessonTool);
  };
  update();
  return update;
}
