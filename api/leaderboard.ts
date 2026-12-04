import { connectLeaderboard } from '../server/vercel-leaderboard.js';

const databaseUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
const handler = databaseUrl ? connectLeaderboard(databaseUrl) : null;

export default {
  fetch(request: Request): Promise<Response> | Response {
    return handler?.(request) ?? Response.json({ error: 'The leaderboard database is not connected yet.' }, { status: 503 });
  },
};
