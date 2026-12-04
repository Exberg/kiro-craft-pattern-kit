import { getArtwork, getRankings } from '../leaderboard/client';
import type { Board, Ranking } from '../leaderboard/types';
import { actionButton as button, createArtworkGallery, scoreText, stageName } from './artwork-gallery';
import { isOrderId, NIGHTS, ORDER_IDS } from '../stages';
import { createStage, type ScreenContext, type ScreenInstance } from './context';

export function createLeaderboardScreen(ctx: ScreenContext): ScreenInstance {
  const { el, stage } = createStage(ctx.assets, 'bg-shop.webp', 'leaderboard-screen');
  const content = document.createElement('section');
  content.className = 'leaderboard-panel';
  const heading = document.createElement('h1');
  heading.textContent = 'Leaderboard';
  const back = button('Back');
  back.addEventListener('click', () => ctx.send({ type: 'back' }));
  const header = document.createElement('header');
  header.append(heading, back);

  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Leaderboard');
  select.add(new Option('Overall completion', 'overall'));
  for (const night of NIGHTS) {
    const group = document.createElement('optgroup');
    group.label = night.title;
    for (const order of night.orders) group.append(new Option(stageName(order.id), order.id));
    select.append(group);
  }
  const summary = document.createElement('p');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const list = document.createElement('ol');
  list.className = 'leaderboard-list';
  const reload = button('Try again');
  reload.hidden = true;

  const dialog = document.createElement('dialog');
  dialog.className = 'pattern-dialog artwork-dialog';
  dialog.setAttribute('aria-labelledby', 'ranked-artwork-title');
  const title = document.createElement('h2');
  title.id = 'ranked-artwork-title';
  const close = button('Close artwork');
  close.autofocus = true;
  close.addEventListener('click', () => dialog.close());
  const artworkHeader = document.createElement('header');
  artworkHeader.append(title, close);
  const grain = ctx.assets.get('paper.webp');
  const gallery = createArtworkGallery(grain instanceof HTMLImageElement ? grain : null);
  const artworkStatus = document.createElement('p');
  artworkStatus.setAttribute('role', 'status');
  dialog.append(artworkHeader, artworkStatus, gallery.el);
  content.append(header, select, summary, status, reload, list, dialog);
  stage.append(content);

  let board: Board = 'overall';
  let rankingRequest: AbortController | undefined;
  let artworkRequest: AbortController | undefined;
  async function openArtwork(entry: Ranking) {
    artworkRequest?.abort();
    const request = new AbortController();
    artworkRequest = request;
    gallery.setArtworks([]);
    artworkStatus.textContent = 'Loading artwork…';
    title.textContent = `${entry.nickname}’s artwork`;
    dialog.showModal();
    try {
      const result = await getArtwork(board, entry.playerId, request.signal);
      if (request.signal.aborted) return;
      artworkStatus.textContent = '';
      gallery.setArtworks(result.artworks);
    } catch (error) {
      if (!request.signal.aborted) artworkStatus.textContent = error instanceof Error ? error.message : 'Could not open the artwork.';
    }
  }

  async function load() {
    rankingRequest?.abort();
    const request = new AbortController();
    rankingRequest = request;
    list.replaceChildren();
    reload.hidden = true;
    summary.textContent = board === 'overall'
      ? `Ranked by the average of each player’s best scores across all ${ORDER_IDS.length} published stages.`
      : 'Best published score per player.';
    status.textContent = 'Loading rankings…';
    try {
      const { rankings } = await getRankings(board, request.signal);
      if (request.signal.aborted) return;
      status.textContent = rankings.length ? '' : 'No scores published here yet.';
      for (const [index, entry] of rankings.entries()) {
        const row = document.createElement('li');
        const view = button('View artwork');
        view.setAttribute('aria-label', `View artwork by ${entry.nickname}`);
        view.addEventListener('click', () => { void openArtwork(entry); });
        const player = document.createElement('span');
        player.textContent = `${index + 1}. ${entry.nickname}`;
        const score = document.createElement('strong');
        score.textContent = scoreText(entry.score);
        row.append(player, score, view);
        list.append(row);
      }
    } catch (error) {
      if (request.signal.aborted) return;
      status.textContent = error instanceof Error ? error.message : 'Could not load rankings.';
      reload.hidden = false;
    }
  }

  dialog.addEventListener('close', () => artworkRequest?.abort());
  select.addEventListener('change', () => {
    board = isOrderId(select.value) ? select.value : 'overall';
    void load();
  });
  reload.addEventListener('click', () => { void load(); });
  void load();
  return { el, dispose() { rankingRequest?.abort(); artworkRequest?.abort(); } };
}
