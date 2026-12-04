/**
 * Gus, the ghost guide. A small corner character with a speech bubble that gives tips and
 * never blocks input. The bubble is a polite live region, so screen readers hear each tip.
 */

export interface GhostAction {
  label: string;
  run(): void;
}

export interface Ghost {
  element: HTMLElement;
  /** Show a tip, optionally with buttons. Replaces the current tip. */
  say(text: string, actions?: GhostAction[]): void;
  dismissTip(): void;
  /** Show a tip only the first time `key` is used. Returns whether it was shown. */
  tipOnce(key: string, text: string, actions?: GhostAction[]): boolean;
}

const GHOST_SVG =
  '<svg viewBox="0 0 64 72" width="64" height="72" aria-hidden="true">' +
  '<path d="M8 34 C8 14 20 4 32 4 C44 4 56 14 56 34 L56 66 L48 60 L40 66 L32 60 L24 66 L16 60 L8 66 Z" fill="#f4f1ff" stroke="#b9b0e6" stroke-width="2"/>' +
  '<ellipse cx="23" cy="30" rx="4.5" ry="6" fill="#1b1030"/>' +
  '<ellipse cx="41" cy="30" rx="4.5" ry="6" fill="#1b1030"/>' +
  '<circle cx="24.5" cy="28" r="1.4" fill="#fff"/><circle cx="42.5" cy="28" r="1.4" fill="#fff"/>' +
  '<path d="M26 44 Q32 50 38 44" fill="none" stroke="#1b1030" stroke-width="2.5" stroke-linecap="round"/>' +
  '<ellipse cx="16" cy="40" rx="4" ry="2.4" fill="#ffb3c7" opacity=".7"/>' +
  '<ellipse cx="48" cy="40" rx="4" ry="2.4" fill="#ffb3c7" opacity=".7"/>' +
  '</svg>';

export function createGhost(): Ghost {
  const element = document.createElement('aside');
  element.className = 'sf-ghost';
  element.setAttribute('aria-label', 'Gus the ghost, your guide');

  const body = document.createElement('div');
  body.className = 'sf-ghost-body';
  body.innerHTML = GHOST_SVG;

  const bubble = document.createElement('div');
  bubble.className = 'sf-ghost-bubble';
  bubble.hidden = true;
  const text = document.createElement('p');
  text.setAttribute('role', 'status');
  text.setAttribute('aria-live', 'polite');
  const actionsBox = document.createElement('div');
  actionsBox.className = 'sf-ghost-actions';
  const hide = document.createElement('button');
  hide.type = 'button';
  hide.className = 'sf-ghost-hide';
  hide.textContent = '×';
  hide.title = 'Hide tip';
  hide.setAttribute('aria-label', 'Hide tip');
  hide.addEventListener('click', () => {
    bubble.hidden = true;
  });
  bubble.append(hide, text, actionsBox);
  element.append(bubble, body);

  // Clicking Gus brings the last tip back.
  body.addEventListener('click', () => {
    if (text.textContent) bubble.hidden = false;
  });

  const seen = new Set<string>();

  const say = (msg: string, actions: GhostAction[] = []) => {
    text.textContent = msg;
    actionsBox.replaceChildren(
      ...actions.map((a) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = a.label;
        b.addEventListener('click', () => {
          a.run();
          bubble.hidden = true;
        });
        return b;
      }),
    );
    bubble.hidden = false;
    // Restart the bob so a new tip catches the eye.
    body.classList.remove('sf-ghost-pop');
    void body.offsetWidth;
    body.classList.add('sf-ghost-pop');
  };

  return {
    element,
    say,
    dismissTip: () => {
      bubble.hidden = true;
    },
    tipOnce(key, msg, actions) {
      if (seen.has(key)) return false;
      seen.add(key);
      say(msg, actions);
      return true;
    },
  };
}
