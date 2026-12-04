CREATE TABLE IF NOT EXISTS paper_ghost_scores (
  scoring_version integer NOT NULL,
  player_id text NOT NULL,
  order_id text NOT NULL,
  nickname text NOT NULL,
  score integer NOT NULL CHECK (score BETWEEN 0 AND 10000),
  design jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scoring_version, player_id, order_id)
);

CREATE INDEX IF NOT EXISTS paper_ghost_stage_rank
  ON paper_ghost_scores (scoring_version, order_id, score DESC, updated_at, player_id);

CREATE TABLE IF NOT EXISTS paper_ghost_wall_profiles (
  player_id text PRIMARY KEY,
  nickname text NOT NULL,
  skin text NOT NULL,
  completed integer NOT NULL CHECK (completed >= 0)
);
