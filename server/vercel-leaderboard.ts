import { neon } from '@neondatabase/serverless';
import { createLeaderboardHandler } from './leaderboard';
import { createLeaderboardStore } from './leaderboard-store';

export function connectLeaderboard(databaseUrl: string) {
  const sql = neon(databaseUrl);
  return createLeaderboardHandler(createLeaderboardStore((statement, params) => sql.query(statement, params)));
}
