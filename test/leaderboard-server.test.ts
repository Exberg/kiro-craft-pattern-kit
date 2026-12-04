// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, expect, it } from 'vitest';
import { createLeaderboardHandler } from '../server/leaderboard';
import { createLeaderboardStore } from '../server/leaderboard-store';
import { parseTargetSvg } from '../src/sheet/targets';
import { ORDER_IDS, targetFilename, type OrderId } from '../src/stages';
import type { GhostProfileDetail, RankedArtwork, Ranking, WallGhostProfile } from '../src/leaderboard/types';

const database = new PGlite();
const store = createLeaderboardStore(async (sql, params) => (await database.query(sql, params)).rows);
const route = createLeaderboardHandler(store);
const endpoint = 'http://localhost/api/leaderboard';
const token = '00000000-0000-4000-8000-000000000001';

function submit(art: unknown) {
  return route(new Request(endpoint, { method: 'POST', body: JSON.stringify(art) }));
}

function get(query: string) {
  return route(new Request(`${endpoint}?${query}`));
}

async function trace(orderId: OrderId) {
  const target = parseTargetSvg(await readFile(`src/targets/${targetFilename(orderId)}`, 'utf8'));
  if (!target.ok) throw new Error(target.error);
  return target.value.map(({ outer }) => ({ type: 'gouge' as const, lasso: outer }));
}

afterAll(() => database.close());

it('replays submissions, keeps one best score with its artwork, and ranks only completed players overall', async () => {
  await database.exec(await readFile('db/leaderboard.sql', 'utf8'));
  const stage = '1-1';
  const original = await trace(stage);
  const submission = { orderId: stage, nickname: 'Paper Ghost', playerToken: token, cuts: original };
  const tampered = await submit({ ...submission, cuts: [{ type: 'unfold' }] });
  expect(tampered.status).toBe(400);
  const forgedScore = await submit({ ...submission, score: 10000, cuts: [{ type: 'gouge', lasso: [{ x: -20, y: -20 }, { x: -10, y: -10 }, { x: -20, y: -10 }] }] });
  expect(forgedScore.status).toBe(422);
  const saved = await submit({ ...submission, score: 0 });
  expect(saved.status).toBe(200);
  expect(await saved.json()).toEqual({ improved: true, published: 1 });

  const { rankings } = await (await get(`board=${stage}`)).json() as { rankings: Ranking[] };
  expect(rankings).toEqual([{ playerId: expect.stringMatching(/^[0-9a-f]{64}$/), nickname: 'Paper Ghost', score: 10000 }]);
  const id = rankings[0]!.playerId;
  const detail = await get(`board=${stage}&player=${id}`);
  const { artworks: [art] } = await detail.json() as { artworks: RankedArtwork[] };
  expect(art).toMatchObject({ score: 10000, orderId: stage });
  expect(art!.design[0]!.holes.length).toBeGreaterThan(0);

  const lower = await submit({ ...submission, nickname: 'Other name', cuts: original.slice(0, -1) });
  expect(await lower.json()).toEqual({ improved: false, published: 1 });
  const retained = await (await get(`board=${stage}&player=${id}`)).json();
  expect(retained.artworks).toEqual([art]);
  expect(await (await get('board=overall')).json()).toEqual({ rankings: [] });

  for (const orderId of ORDER_IDS.slice(1)) {
    expect((await submit({ ...submission, orderId, cuts: await trace(orderId) })).status, orderId).toBe(200);
  }
  expect(await (await get('board=overall')).json()).toEqual({ rankings });
  const overall = await (await get(`board=overall&player=${id}`)).json() as { artworks: RankedArtwork[] };
  expect(overall.artworks.map(({ orderId }) => orderId)).toEqual(ORDER_IDS);
}, 30_000);

it('shares only opted-in ghosts, samples nine without yourself, and shows incomplete albums', async () => {
  await database.exec(await readFile('db/leaderboard.sql', 'utf8'));
  const png = await readFile('assets/skin-night-1.png');
  const skin = `data:image/png;base64,${png.toString('base64')}`;
  const ownToken = '00000000-0000-4000-8000-000000000002';
  const wallWrite = (method: string, profile: unknown) =>
    route(new Request(`${endpoint}?view=ghosts`, { method, body: JSON.stringify(profile) }));
  const own = { playerToken: ownToken, nickname: 'Night Apprentice', skin, completed: 3 };
  expect(await (await get('view=ghosts')).json()).toEqual({ ghosts: [] });
  expect((await wallWrite('POST', { ...own, skin: 'data:image/png;base64,aGVsbG8=' })).status).toBe(400);
  expect((await wallWrite('POST', { ...own, completed: 10 })).status).toBe(400);
  const response = await wallWrite('POST', own);
  expect(response.status).toBe(200);
  const { playerId } = await response.json();
  expect(playerId).toMatch(/^[0-9a-f]{64}$/);
  expect((await submit({ playerToken: ownToken, nickname: own.nickname, orderId: '1-1', cuts: await trace('1-1') })).status).toBe(200);
  await wallWrite('PATCH', { playerToken: ownToken, completed: 4 });
  await wallWrite('PATCH', { playerToken: ownToken, completed: 2 });
  const detail = await (await get(`view=ghosts&player=${playerId}`)).json() as GhostProfileDetail;
  expect(detail).toMatchObject({ playerId, nickname: own.nickname, completed: 4, skin });
  expect(detail.artworks).toMatchObject([{ orderId: '1-1', score: 10000 }]);

  for (let index = 10; index < 20; index++) {
    const playerToken = `00000000-0000-4000-8000-0000000000${index}`;
    expect((await wallWrite('POST', { ...own, playerToken, nickname: `Ghost ${index}` })).status).toBe(200);
  }
  const { ghosts } = await (await get(`view=ghosts&exclude=${playerId}`)).json() as { ghosts: WallGhostProfile[] };
  expect(ghosts).toHaveLength(9);
  expect(new Set(ghosts.map((ghost) => ghost.playerId)).size).toBe(9);
  expect(ghosts.every((ghost) => ghost.playerId !== playerId)).toBe(true);
  expect(ghosts.every((ghost) => !('playerToken' in ghost))).toBe(true);
}, 30_000);
