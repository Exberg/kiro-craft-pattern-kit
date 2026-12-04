import type { Board, GhostProfileDetail, RankedArtwork, Ranking, ScoreSubmission, WallGhostProfile } from './types';

const ENDPOINT = `${import.meta.env.BASE_URL}api/leaderboard`;

async function request<T>(suffix: string, options?: RequestInit): Promise<T> {
  const response = await fetch(ENDPOINT + suffix, options);
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) throw new Error(body?.error ?? 'The leaderboard is unavailable. Try again in a moment.');
  return body;
}

export function getRankings(board: Board, signal: AbortSignal) {
  return request<{ rankings: Ranking[] }>(`?${new URLSearchParams({ board })}`, { signal });
}

export function getArtwork(board: Board, player: string, signal: AbortSignal) {
  return request<{ artworks: RankedArtwork[] }>(`?${new URLSearchParams({ board, player })}`, { signal });
}

export function publishCut(submission: ScoreSubmission) {
  return request<{ improved: boolean; published: number }>('', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(submission),
  });
}

export function sampleGhosts(exclude: string | null, signal: AbortSignal) {
  const params = new URLSearchParams({ view: 'ghosts' });
  if (exclude) params.set('exclude', exclude);
  return request<{ ghosts: WallGhostProfile[] }>(`?${params}`, { signal });
}

export function getGhostProfile(player: string, signal: AbortSignal) {
  return request<GhostProfileDetail>(`?${new URLSearchParams({ view: 'ghosts', player })}`, { signal });
}

export function shareGhost(profile: Omit<WallGhostProfile, 'playerId'> & { playerToken: string }) {
  return request<{ playerId: string }>('?view=ghosts', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(profile),
  });
}

export function updateGhostCompletion(playerToken: string, completed: number) {
  return request<{ updated: boolean }>('?view=ghosts', {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ playerToken, completed }),
  });
}
