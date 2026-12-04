import { loadProgress, markComplete, type Studio } from './progress';
import './guide.css';

export interface GuideStep {
  title: string;
  instruction: string;
  tool: string;
  also?: string;
}

interface Lesson {
  studio: Studio;
  number: number;
  title: string;
  steps: GuideStep[];
  result: string;
  next: { label: string; href: string };
}

export function createGuide(app: HTMLElement, toolbar: HTMLElement, lesson: Lesson) {
  const panel = document.createElement('section');
  app.classList.add('craft-guided-app');
  panel.className = 'craft-guide';
  panel.setAttribute('aria-label', 'Lesson objectives');
  panel.innerHTML = `
    <div class="craft-guide-top"><a href="?course">Level map</a><a href="./">Leave lesson</a></div>
    <h1></h1>
    <div class="craft-guide-steps"></div>
    <p role="status"></p>
    <div class="craft-guide-actions">
      <button type="button" class="craft-guide-practice" hidden></button>
      <a class="craft-guide-next" hidden></a>
      <button type="button" class="craft-guide-edit" hidden>Keep editing</button>
    </div>
  `;
  panel.querySelector('h1')!.textContent = `Lesson ${lesson.number} · ${lesson.title}`;
  const status = panel.querySelector('p')!;
  const practice = panel.querySelector<HTMLButtonElement>('.craft-guide-practice')!;
  const edit = panel.querySelector<HTMLButtonElement>('.craft-guide-edit')!;
  const next = panel.querySelector<HTMLAnchorElement>('.craft-guide-next')!;
  next.href = lesson.next.href;
  next.textContent = lesson.next.label;
  const steps = lesson.steps.map(({ title }) => {
    const item = document.createElement('span');
    item.textContent = title;
    return item;
  });
  panel.querySelector('.craft-guide-steps')!.append(...steps);
  app.insertBefore(panel, toolbar);
  const controls = [...toolbar.children].filter((node): node is HTMLElement => node instanceof HTMLElement && !node.hidden);
  edit.addEventListener('click', () => {
    for (const control of controls) control.hidden = false;
    edit.hidden = true;
  });
  const resultsTools = new Set(['Export', 'Export SVG', 'Print PDF', 'Save design', 'Share design', 'Night view']);
  toolbar.classList.add('craft-guide-toolbar');
  let current = -1;

  return {
    update(step: number, move?: { label: string; run: () => void }) {
      if (step === current) return;
      current = step;
      const goal = lesson.steps[step];
      for (const [index, item] of steps.entries()) {
        item.dataset.state = index < step ? 'done' : index === step ? 'current' : 'upcoming';
        if (index === step) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
      }
      for (const control of controls) {
        const label = control.getAttribute('aria-label') ?? control.textContent?.trim() ?? '';
        control.hidden = goal
          ? label !== goal.tool && label !== goal.also && label !== 'Undo' && label !== 'Redo'
          : !resultsTools.has(label);
        control.toggleAttribute('data-tutorial-focus', label === goal?.tool);
      }
      practice.hidden = !move;
      practice.textContent = move?.label ?? '';
      practice.onclick = move?.run ?? null;
      status.textContent = goal?.instruction ?? lesson.result;
      panel.classList.toggle('craft-guide-cleared', !goal);
      next.hidden = !!goal;
      edit.hidden = !!goal;
      if (!goal) markComplete(lesson.studio, lesson.number);
    },
  };
}

export function showIntro(app: HTMLElement, studio: Studio, title: string, facts: [string, string][], source: { name: string; url: string }) {
  app.classList.add('craft-intro');
  const panel = document.createElement('main');
  panel.className = 'craft-guide';
  const back = document.createElement('a');
  back.href = '?course';
  back.textContent = 'Level map';
  const heading = document.createElement('h1');
  heading.textContent = `Lesson 1 · ${title}`;
  const description = document.createElement('dl');
  for (const [name, fact] of facts) {
    const term = document.createElement('dt');
    term.textContent = name;
    const detail = document.createElement('dd');
    detail.textContent = fact;
    description.append(term, detail);
  }
  const reference = document.createElement('a');
  reference.href = source.url;
  reference.textContent = source.name;
  const next = document.createElement('a');
  next.className = 'craft-guide-next';
  next.href = '?lesson=2';
  next.textContent = 'Continue to the ghost stencil';
  next.addEventListener('click', () => markComplete(studio, 1));
  const actions = document.createElement('div');
  actions.className = 'craft-guide-actions';
  actions.append(next, reference);
  panel.append(back, heading, description, actions);
  app.replaceChildren(panel);
  return { panel, actions, next };
}

export function showLevelMap(app: HTMLElement, studio: Studio, title: string, lessons: readonly string[]) {
  app.classList.add('craft-intro');
  const panel = document.createElement('main');
  panel.className = 'craft-guide';
  const heading = document.createElement('h1');
  heading.textContent = title;
  const status = document.createElement('p');
  const list = document.createElement('ol');
  const workshop = document.createElement('a');
  workshop.className = 'craft-guide-next';
  workshop.href = './';
  workshop.textContent = 'Open free workshop';
  const refresh = () => {
    const progress = loadProgress(studio);
    status.textContent = `${progress} of ${lessons.length} lessons complete`;
    list.replaceChildren(...lessons.map((name, index) => {
      const item = document.createElement('li');
      if (index <= progress) {
        const link = document.createElement('a');
        link.href = `?lesson=${index + 1}`;
        link.textContent = name;
        item.append(link);
      } else {
        item.textContent = `${name} · Complete lesson ${index}`;
      }
      return item;
    }));
  };
  refresh();
  window.addEventListener('pageshow', refresh);
  panel.append(heading, status, list, workshop);
  app.replaceChildren(panel);
}
