import { RANKING_VERSION, type Board, type RankedArtwork, type Ranking, type WallGhostProfile } from '../src/leaderboard/types.js';
import { ORDER_IDS } from '../src/stages.js';

export type Query = (statement: string, params: unknown[]) => Promise<unknown[]>;

export function createLeaderboardStore(query: Query) {
  async function findArtwork(playerId: string, orderId: Board | null): Promise<RankedArtwork[]> {
    const rows = await query(`
      SELECT order_id AS "orderId", score, design FROM paper_ghost_scores
      WHERE scoring_version = $1 AND player_id = $2 AND ($3::text IS NULL OR order_id = $3)`,
    [RANKING_VERSION, playerId, orderId === 'overall' ? null : orderId]) as RankedArtwork[];
    return rows.sort((a, b) => ORDER_IDS.indexOf(a.orderId) - ORDER_IDS.indexOf(b.orderId));
  }

  return {
    async save(playerId: string, nickname: string, artwork: RankedArtwork) {
      const inserted = await query(`
        INSERT INTO paper_ghost_scores (scoring_version, player_id, order_id, nickname, score, design)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
        ON CONFLICT (scoring_version, player_id, order_id) DO UPDATE
        SET nickname = excluded.nickname, score = excluded.score, design = excluded.design, updated_at = now()
        WHERE paper_ghost_scores.score < excluded.score
        RETURNING score`,
      [RANKING_VERSION, playerId, artwork.orderId, nickname, artwork.score, JSON.stringify(artwork.design)]);
      const [progress] = await query(`
        SELECT count(*)::integer AS published FROM paper_ghost_scores
        WHERE scoring_version = $1 AND player_id = $2`, [RANKING_VERSION, playerId]) as { published: number }[];
      return { improved: inserted.length > 0, published: progress?.published ?? 0 };
    },

    async rankings(board: Board): Promise<Ranking[]> {
      if (board === 'overall') {
        return await query(`
          SELECT player_id AS "playerId", (array_agg(nickname ORDER BY updated_at DESC, order_id))[1] AS nickname,
            round(avg(score))::integer AS score
          FROM paper_ghost_scores WHERE scoring_version = $1
          GROUP BY player_id HAVING count(*) = $2
          ORDER BY sum(score) DESC, max(updated_at), player_id LIMIT 25`, [RANKING_VERSION, ORDER_IDS.length]) as Ranking[];
      }
      return await query(`
        SELECT player_id AS "playerId", nickname, score
        FROM paper_ghost_scores WHERE scoring_version = $1 AND order_id = $2
        ORDER BY score DESC, updated_at, player_id LIMIT 25`, [RANKING_VERSION, board]) as Ranking[];
    },

    async artwork(board: Board, playerId: string): Promise<RankedArtwork[]> {
      const rows = await findArtwork(playerId, board);
      if (board === 'overall' && rows.length !== ORDER_IDS.length) return [];
      return rows;
    },

    async shareGhost({ playerId, nickname, skin, completed }: WallGhostProfile): Promise<void> {
      await query(`INSERT INTO paper_ghost_wall_profiles (player_id, nickname, skin, completed)
        VALUES ($1, $2, $3, $4) ON CONFLICT (player_id) DO UPDATE SET
        nickname = excluded.nickname, skin = excluded.skin,
        completed = greatest(paper_ghost_wall_profiles.completed, excluded.completed)`,
      [playerId, nickname, skin, completed]);
    },

    async updateGhostCompletion(playerId: string, completed: number): Promise<boolean> {
      const rows = await query(`UPDATE paper_ghost_wall_profiles SET completed = greatest(completed, $2)
        WHERE player_id = $1 RETURNING player_id`, [playerId, completed]);
      return rows.length > 0;
    },

    async sampleGhosts(exclude: string | null): Promise<WallGhostProfile[]> {
      return await query(`SELECT player_id AS "playerId", nickname, skin, completed FROM paper_ghost_wall_profiles
        WHERE player_id IS DISTINCT FROM $1::text ORDER BY random() LIMIT 9`, [exclude]) as WallGhostProfile[];
    },

    async ghostProfile(playerId: string) {
      const [profile] = await query(`SELECT player_id AS "playerId", nickname, skin, completed
        FROM paper_ghost_wall_profiles WHERE player_id = $1`, [playerId]) as WallGhostProfile[];
      return profile ? { ...profile, artworks: await findArtwork(playerId, null) } : null;
    },
  };
}
