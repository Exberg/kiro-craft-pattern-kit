import type { LastCut } from '../game/last-cut';
import { ORDER_IDS } from '../stages';
import { publishCut } from './client';
import { loadGuest, saveGuest } from './guest';

export function createPublishControl(cut: LastCut): HTMLElement {
  const root = document.createElement('div');
  root.className = 'result-publish-control';
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'leaderboard-link';
  open.textContent = 'Publish score';

  const dialog = document.createElement('dialog');
  dialog.className = 'pattern-dialog';
  dialog.setAttribute('aria-labelledby', 'publish-title');
  const title = document.createElement('h2');
  title.id = 'publish-title';
  title.textContent = 'Publish your cut';
  const description = document.createElement('p');
  description.textContent = `Your nickname, score and paper cut will be public. Publish all ${ORDER_IDS.length} stages to join the overall board.`;

  const form = document.createElement('form');
  form.className = 'publish-form';
  const label = document.createElement('label');
  label.textContent = 'Public nickname';
  const input = document.createElement('input');
  input.name = 'nickname';
  input.required = true;
  input.maxLength = 24;
  input.setAttribute('autocomplete', 'nickname');
  label.append(input);

  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = 'Publish score and artwork';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.addEventListener('click', () => dialog.close());
  open.addEventListener('click', () => {
    input.value = loadGuest()?.nickname ?? '';
    dialog.showModal();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const nickname = input.value.trim();
    if (submit.disabled || !nickname || !cut.cuts?.length) return;
    submit.disabled = true;
    status.textContent = 'Publishing…';
    try {
      const guest = saveGuest(nickname);
      const saved = await publishCut({ orderId: cut.order, nickname, playerToken: guest.token, cuts: cut.cuts });
      const summary = `${saved.published}/${ORDER_IDS.length} stages published.`;
      status.textContent = `${saved.improved ? 'Published.' : 'Your higher or equal score is already on the board.'} ${summary}`;
      open.textContent = 'Score published';
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Could not publish. Try again.';
      submit.disabled = false;
    }
  });
  form.append(label, submit, close, status);
  dialog.append(title, description, form);
  root.append(open, dialog);
  return root;
}
