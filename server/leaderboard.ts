import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { orderMatchScore, parse, pressureToHalfWidths, PRESETS, removedRegion, SCHEMA_VERSION } from '../src/core/index.js';
import { prepareOrderReplay, type RankableCut } from '../src/sheet/order-replay.js';
import { parseTargetSvg, unfoldTarget } from '../src/sheet/targets.js';
import { findOrder, isOrderId, ORDER_IDS, orderDifficulty, targetFilename, type OrderId } from '../src/stages.js';
import type { ScoreSubmission } from '../src/leaderboard/types.js';
import { createLeaderboardStore } from './leaderboard-store.js';
import { SKIN_SIZE } from '../src/ghost/skin.js';

const MAX_BODY_BYTES = 160_000;
const MAX_OPERATIONS = 160;
const MAX_POINTS = 3_000;
const MAX_BLADE_WIDTH = pressureToHalfWidths([1], PRESETS.paper)[0]!;
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PLAYER_ID = /^[0-9a-f]{64}$/;
const PNG_PREFIX = 'data:image/png;base64,';
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function validName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name.length >= 1 && name.length <= 24 && !/\p{C}/u.test(name) ? name : null;
}

function playerIdFor(token: string): string {
  return createHash('sha256').update(token.toLowerCase()).digest('hex');
}

function validSkin(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 32_000 || !value.startsWith(PNG_PREFIX)) return false;
  const encoded = value.slice(PNG_PREFIX.length);
  const image = Buffer.from(encoded, 'base64');
  if (image.length < 57 || image.toString('base64') !== encoded || !image.subarray(0, 8).equals(PNG_SIGNATURE)) return false;
  if (image.readUInt32BE(8) !== 13 || image.toString('ascii', 12, 16) !== 'IHDR') return false;
  if (image.readUInt32BE(16) !== SKIN_SIZE || image.readUInt32BE(20) !== SKIN_SIZE) return false;
  let hasData = false;
  for (let start = 33; start + 12 <= image.length;) {
    const length = image.readUInt32BE(start);
    const end = start + 12 + length;
    if (end > image.length) return false;
    const kind = image.toString('ascii', start + 4, start + 8);
    if (kind === 'IEND') return hasData && length === 0 && end === image.length;
    if (kind === 'IDAT' && length > 0) hasData = true;
    start = end;
  }
  return false;
}

export function validSubmission(raw: unknown): ScoreSubmission | null {
  if (!raw || typeof raw !== 'object') return null;
  const { orderId, nickname, playerToken, cuts } = raw as Record<string, unknown>;
  if (!isOrderId(orderId) || typeof playerToken !== 'string' || !TOKEN.test(playerToken)) return null;
  const name = validName(nickname);
  if (!name) return null;
  if (!Array.isArray(cuts) || cuts.length < 1 || cuts.length > MAX_OPERATIONS) return null;

  const { order } = findOrder(orderId);
  const log = parse(JSON.stringify({ schemaVersion: SCHEMA_VERSION, sheet: order.sheet, presetName: 'paper', ops: cuts }));
  if (!log.ok) return null;

  const validCuts: RankableCut[] = [];
  let count = 0;
  for (const op of log.value.ops) {
    if (op.type !== 'blade' && op.type !== 'gouge') return null;
    const points = op.type === 'blade' ? op.path : op.lasso;
    count += points.length;
    if (count > MAX_POINTS || points.some(({ x, y }) => Math.abs(x) > 2_000 || Math.abs(y) > 2_000)) return null;
    if (op.type === 'blade' && op.halfWidths.some((width) => width > MAX_BLADE_WIDTH)) return null;
    validCuts.push(op);
  }
  return { orderId, nickname: name, playerToken, cuts: validCuts };
}

async function readJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty body');
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error('Body too large');
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}

const loadTarget = (orderId: OrderId) => readFile(resolve('src', 'targets', targetFilename(orderId)), 'utf8');

async function handleGhostWall(
  request: Request,
  params: URLSearchParams,
  store: ReturnType<typeof createLeaderboardStore>,
): Promise<Response> {
  if (request.method === 'GET') {
    const player = params.get('player');
    const exclude = params.get('exclude');
    if ((player !== null && !PLAYER_ID.test(player)) || (exclude !== null && !PLAYER_ID.test(exclude))) {
      return json({ error: 'Unknown player.' }, 400);
    }
    if (player === null) return json({ ghosts: await store.sampleGhosts(exclude) });
    const profile = await store.ghostProfile(player);
    return profile ? json(profile) : json({ error: 'This ghost is no longer on the wall.' }, 404);
  }
  if (request.method !== 'POST' && request.method !== 'PATCH') return json({ error: 'Method not supported.' }, 405);
  const raw = await readJson(request).catch(() => null);
  if (!raw || typeof raw !== 'object') return json({ error: 'Invalid ghost profile.' }, 400);
  const { playerToken, completed, nickname, skin } = raw as Record<string, unknown>;
  if (typeof playerToken !== 'string' || !TOKEN.test(playerToken) || typeof completed !== 'number' ||
      !Number.isInteger(completed) || completed < 0 || completed > ORDER_IDS.length) {
    return json({ error: 'Invalid ghost profile.' }, 400);
  }
  const playerId = playerIdFor(playerToken);
  if (request.method === 'PATCH') return json({ updated: await store.updateGhostCompletion(playerId, completed) });
  const name = validName(nickname);
  if (!name || !validSkin(skin)) return json({ error: 'A valid nickname and 64 × 64 ghost are required.' }, 400);
  await store.shareGhost({ playerId, nickname: name, skin, completed });
  return json({ playerId });
}

export function createLeaderboardHandler(store: ReturnType<typeof createLeaderboardStore>, readTarget = loadTarget) {
  return async (request: Request): Promise<Response> => {
    try {
      const { searchParams } = new URL(request.url);
      if (searchParams.get('view') === 'ghosts') return await handleGhostWall(request, searchParams, store);
      if (request.method === 'GET') {
        const board = searchParams.get('board');
        const playerId = searchParams.get('player');
        if (board !== 'overall' && !isOrderId(board)) return json({ error: 'Unknown leaderboard.' }, 400);
        if (playerId === null) return json({ rankings: await store.rankings(board) });
        if (!PLAYER_ID.test(playerId)) return json({ error: 'Unknown player.' }, 400);
        const artworks = await store.artwork(board, playerId);
        return artworks.length ? json({ artworks }) : json({ error: 'Artwork is unavailable.' }, 404);
      }

      if (request.method !== 'POST') return json({ error: 'Method not supported.' }, 405);
      const submission = validSubmission(await readJson(request).catch(() => null));
      if (!submission) return json({ error: 'This entry could not be published. Check your nickname or try a simpler cut.' }, 400);
      const { orderId, nickname, playerToken, cuts } = submission;
      const { order } = findOrder(orderId);
      const target = parseTargetSvg(await readTarget(orderId));
      if (!target.ok) throw new Error(`Unable to load target for ${orderId}`);

      const design = prepareOrderReplay(order)(cuts).design;
      const targetRemoved = removedRegion(unfoldTarget(order, target.value), order.sheet);
      const { cutToleranceMm, passScore } = orderDifficulty(orderId);
      const score = orderMatchScore(removedRegion(design, order.sheet), targetRemoved, cutToleranceMm);
      if (score < passScore) return json({ error: 'Only served orders qualify for the leaderboard.' }, 422);

      const playerId = playerIdFor(playerToken);
      const saved = await store.save(playerId, nickname, { orderId, score: Math.round(score * 10_000), design });
      return json(saved);
    } catch (error) {
      console.error('Leaderboard request failed', error instanceof Error ? error.name : 'Unknown error');
      return json({ error: 'The leaderboard is temporarily unavailable.' }, 503);
    }
  };
}
