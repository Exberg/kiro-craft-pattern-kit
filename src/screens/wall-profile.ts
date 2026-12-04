import { getGhostProfile, shareGhost } from '../leaderboard/client';
import { loadGuest, publicGuestId, saveGuest } from '../leaderboard/guest';
import { drawGhost, type GhostParts } from '../render/ghost';
import { ORDER_IDS } from '../stages';
import { actionButton, createArtworkGallery } from './artwork-gallery';
import type { ScreenContext } from './context';

export type WallProfile =
  | { kind: 'self'; skin: HTMLCanvasElement | null }
  | { kind: 'sample'; skin: HTMLCanvasElement | null; nickname: string }
  | { kind: 'community'; skin: HTMLCanvasElement | null; nickname: string; playerId: string; completed: number };

export function createWallProfile(ctx: ScreenContext, parts: GhostParts) {
  const el = document.createElement('dialog');
  el.className = 'pattern-dialog artwork-dialog ghost-profile';
  el.setAttribute('aria-labelledby', 'ghost-profile-title');
  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.id = 'ghost-profile-title';
  const close = actionButton('Close profile');
  close.autofocus = true;
  close.addEventListener('click', () => el.close());
  header.append(title, close);

  const summary = document.createElement('div');
  summary.className = 'ghost-profile-summary';
  const avatar = document.createElement('canvas');
  avatar.className = 'ghost-profile-avatar';
  avatar.width = parts.silhouette.width;
  avatar.height = parts.silhouette.height;
  avatar.setAttribute('aria-hidden', 'true');
  const completion = document.createElement('p');
  summary.append(avatar, completion);

  const form = document.createElement('form');
  form.className = 'publish-form ghost-profile-share';
  const help = document.createElement('p');
  help.textContent = 'Sharing makes your nickname, custom ghost, and completed-order count public on the Ghost Wall. Cuts you publish on the leaderboard appear here too.';
  const label = document.createElement('label');
  label.textContent = 'Public nickname';
  const nickname = document.createElement('input');
  nickname.required = true;
  nickname.maxLength = 24;
  nickname.setAttribute('autocomplete', 'nickname');
  label.append(nickname);
  const submit = actionButton('Share my ghost');
  submit.type = 'submit';
  const shareStatus = document.createElement('p');
  shareStatus.setAttribute('role', 'status');
  form.append(help, label, submit, shareStatus);

  const artStatus = document.createElement('p');
  artStatus.setAttribute('role', 'status');
  const grain = ctx.assets.get('paper.webp');
  const gallery = createArtworkGallery(grain instanceof HTMLImageElement ? grain : null);
  el.append(header, summary, form, artStatus, gallery.el);

  let active: WallProfile | null = null;
  let reading: AbortController | null = null;
  let publishing = false;

  function showCompletion(count: number) {
    completion.textContent = `${Math.round(count * 100 / ORDER_IDS.length)}% complete · ${count}/${ORDER_IDS.length} orders served`;
  }

  async function loadArtwork(playerId: string, profile: WallProfile) {
    reading?.abort();
    const request = new AbortController();
    reading = request;
    artStatus.textContent = 'Loading published cuts…';
    try {
      const data = await getGhostProfile(playerId, request.signal);
      if (request.signal.aborted || active !== profile) return;
      if (profile.kind === 'community') showCompletion(data.completed);
      artStatus.textContent = data.artworks.length ? 'Published paper cuts' : 'No paper cuts published yet.';
      gallery.setArtworks(data.artworks);
    } catch (error) {
      if (!request.signal.aborted && active === profile) artStatus.textContent = error instanceof Error ? error.message : 'Could not load the artwork.';
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const profile = active;
    const skin = ctx.progress.skin;
    const name = nickname.value.trim();
    if (publishing || profile?.kind !== 'self' || !skin || !name) return;
    const guest = saveGuest(name);
    publishing = true;
    submit.disabled = true;
    shareStatus.textContent = 'Sharing…';
    try {
      const shared = await shareGhost({ playerToken: guest.token, nickname: name, skin, completed: ctx.progress.served.length });
      saveGuest(name, true);
      if (active === profile) {
        shareStatus.textContent = 'Your ghost is on the community wall.';
        submit.textContent = 'Update my profile';
        void loadArtwork(shared.playerId, profile);
      }
    } catch (error) {
      if (active === profile) shareStatus.textContent = error instanceof Error ? error.message : 'Could not share your ghost.';
    } finally {
      publishing = false;
      submit.disabled = false;
    }
  });

  el.addEventListener('close', () => {
    if (el.open) return;
    active = null;
    reading?.abort();
  });

  return {
    el,
    open(profile: WallProfile) {
      active = profile;
      const guest = loadGuest();
      const isSelf = profile.kind === 'self';
      title.textContent = isSelf ? 'Your ghost' : profile.nickname;
      const canvas = avatar.getContext('2d');
      if (canvas) {
        canvas.clearRect(0, 0, avatar.width, avatar.height);
        drawGhost(canvas, parts, profile.skin, 'neutral', 0, 0, 1);
      }
      form.hidden = !isSelf;
      nickname.value = guest?.nickname ?? '';
      submit.disabled = publishing;
      submit.textContent = guest?.wallShared ? 'Update my profile' : 'Share my ghost';
      shareStatus.textContent = '';
      gallery.setArtworks([]);
      artStatus.textContent = '';
      if (profile.kind === 'sample') completion.textContent = 'Sample guest skin';
      else showCompletion(isSelf ? ctx.progress.served.length : profile.completed);
      el.showModal();
      if (profile.kind === 'community') void loadArtwork(profile.playerId, profile);
      else if (isSelf && guest?.wallShared) {
        void publicGuestId().then((id) => {
          if (id && active === profile) void loadArtwork(id, profile);
        }).catch(() => {});
      }
    },
    dispose() {
      active = null;
      reading?.abort();
    },
  };
}
