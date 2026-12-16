# Game Review persistence proposal

## Scope

This proposal adds persistent, player-owned Game Review results without changing live move submission or Elo processing.

## Database objects

Do not execute this proposal yet.

Create one review table keyed by `game_id` and engine analysis version:

- `game_id UUID`
- `engine_version TEXT`
- `analysis_version INTEGER`
- `mode TEXT` (`quick` or `deep`)
- `source_move_signature TEXT`
- `status TEXT` (`queued`, `running`, `complete`, `failed`)
- `accuracy INTEGER`
- `summary JSONB`
- `moves JSONB`
- `analyzed_ply_count INTEGER`
- `analyzed_at TIMESTAMPTZ`
- `error_code TEXT`
- `attempt_count INTEGER`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`

Add one unique constraint on `(game_id, engine_version, analysis_version, mode)`. Add an index on `(status, updated_at)`.

## Ownership and RLS

- Only game participants may read review rows.
- Anonymous roles receive no review access.
- Review writes remain service-role-only.
- A review may be complete only when `analyzed_ply_count` equals the canonical persisted move count.
- `source_move_signature` must match the canonical game move sequence.
- A stale result must be rejected when the move sequence or result changes.

## Worker model

Use a separate, low-concurrency worker and never the live gameplay or bot worker. The worker should:

1. Claim one `running` row atomically.
2. Re-read canonical moves and expected FEN from the trusted game record.
3. Analyze only completed games.
4. Validate every persisted move and expected final FEN.
5. Write results only if the source signature is unchanged.
6. Mark failed jobs with bounded retries.
7. Never present partial results as complete.

## Reliability

- Duplicate requests return the existing row/job.
- Repeated worker delivery is idempotent.
- Failed jobs retry with a capped attempt count.
- Deep reviews may be more expensive and should require lower concurrency.
- Browser cache remains a convenience cache, never the only source of truth.

## Cost

Start with Supabase only for queues and results. Add Vercel Queues or another external worker only after server-side Stockfish throughput is measured.
