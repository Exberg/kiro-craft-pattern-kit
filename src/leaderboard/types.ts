import type { Design } from '../core/types.js';
import type { RankableCut } from '../sheet/order-replay.js';
import type { OrderId } from '../stages.js';

export const RANKING_VERSION = 1;
export type Board = OrderId | 'overall';

export interface Ranking {
  playerId: string;
  nickname: string;
  /** Basis points (10000 is 100%). */
  score: number;
}

export interface RankedArtwork {
  orderId: OrderId;
  score: number;
  design: Design;
}

export interface ScoreSubmission {
  orderId: OrderId;
  nickname: string;
  playerToken: string;
  cuts: RankableCut[];
}

export interface WallGhostProfile {
  playerId: string;
  nickname: string;
  skin: string;
  completed: number;
}

export interface GhostProfileDetail extends WallGhostProfile {
  artworks: RankedArtwork[];
}
