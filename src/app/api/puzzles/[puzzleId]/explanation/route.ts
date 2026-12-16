import { NextResponse } from 'next/server';
import { Chess } from 'chess.js';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerClient } from '@/lib/supabase/server';

type RouteContext = { params: Promise<{ puzzleId: string }> };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PUZZLE_SCHEMA_ERROR_CODES = new Set(['PGRST204', 'PGRST205', '42P01', '42703']);

function isMissingPuzzleSchema(code: string | undefined) {
  return code !== undefined && PUZZLE_SCHEMA_ERROR_CODES.has(code);
}

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { puzzleId } = await params;
    if (!UUID_PATTERN.test(puzzleId)) {
      return NextResponse.json({ error: 'Invalid puzzle ID.' }, { status: 400 });
    }

    const authClient = await createServerClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const admin = createAdminClient();
    const { data: solvedAttempt, error: attemptError } = await admin
      .from('puzzle_attempts')
      .select('id')
      .eq('user_id', user.id)
      .eq('puzzle_id', puzzleId)
      .eq('status', 'solved')
      .limit(1)
      .maybeSingle();
    if (attemptError) {
      if (isMissingPuzzleSchema(attemptError.code)) {
        return NextResponse.json(
          { error: 'Puzzle security database update is missing. Apply sql/puzzle_security_and_progress.sql before loading solution notes.' },
          { status: 503 }
        );
      }
      console.error('Solved puzzle attempt lookup failed:', attemptError.message);
      return NextResponse.json({ error: 'Unable to verify puzzle completion.' }, { status: 500 });
    }
    if (!solvedAttempt) {
      return NextResponse.json({ error: 'Solve the puzzle before viewing its solution notes.' }, { status: 403 });
    }

    const { data: puzzle, error: puzzleError } = await admin
      .from('puzzles')
      .select('fen, solution_moves, explanation, themes, engine_verification')
      .eq('id', puzzleId)
      .eq('is_active', true)
      .eq('is_verified', true)
      .maybeSingle();
    if (puzzleError) {
      if (isMissingPuzzleSchema(puzzleError.code)) {
        return NextResponse.json(
          { error: 'Puzzle catalog database update is missing. Apply the verified catalog and puzzle security migrations.' },
          { status: 503 }
        );
      }
      console.error('Puzzle explanation lookup failed:', puzzleError.message);
      return NextResponse.json({ error: 'Unable to load solution notes.' }, { status: 500 });
    }
    if (
      !puzzle
      || typeof puzzle.fen !== 'string'
      || !Array.isArray(puzzle.solution_moves)
      || !puzzle.solution_moves.every((move: unknown) => typeof move === 'string')
      || typeof puzzle.explanation !== 'string'
      || !Array.isArray(puzzle.themes)
      || !puzzle.themes.every((theme: unknown) => typeof theme === 'string')
      || !puzzle.engine_verification
      || typeof puzzle.engine_verification !== 'object'
    ) {
      return NextResponse.json({ error: 'Solution notes are unavailable.' }, { status: 404 });
    }

    const engineVerification = puzzle.engine_verification as {
      engine?: unknown;
      depth?: unknown;
      best_move_uci?: unknown;
      score_cp?: unknown;
      mate?: unknown;
    };
    if (
      typeof engineVerification.engine !== 'string'
      || typeof engineVerification.depth !== 'number'
      || typeof engineVerification.best_move_uci !== 'string'
      || (engineVerification.score_cp !== null && typeof engineVerification.score_cp !== 'number')
      || (engineVerification.mate !== null && typeof engineVerification.mate !== 'number')
    ) {
      console.error('Puzzle has invalid engine verification metadata:', puzzleId);
      return NextResponse.json({ error: 'Solution notes are unavailable.' }, { status: 500 });
    }

    let firstMoveEngineConfirmed = false;
    try {
      const chess = new Chess(puzzle.fen);
      const firstMove = chess.move(puzzle.solution_moves[0]);
      const firstMoveUci = firstMove
        ? `${firstMove.from}${firstMove.to}${firstMove.promotion ?? ''}`
        : '';
      firstMoveEngineConfirmed = firstMoveUci === engineVerification.best_move_uci;
    } catch (verificationError) {
      console.error('Unable to verify puzzle explanation metadata:', puzzleId, verificationError);
      return NextResponse.json({ error: 'Solution notes are unavailable.' }, { status: 500 });
    }

    return NextResponse.json({
      explanation: puzzle.explanation,
      themes: puzzle.themes,
      recordedLine: puzzle.solution_moves,
      recordedOpponentResponse: puzzle.solution_moves[1] ?? null,
      engineEvidence: {
        engine: engineVerification.engine,
        depth: engineVerification.depth,
        scoreCp: engineVerification.score_cp,
        mate: engineVerification.mate,
        firstMoveConfirmed: firstMoveEngineConfirmed,
      },
      humanReviewRequired: true,
    });
  } catch (error) {
    console.error('Puzzle explanation request failed:', error);
    return NextResponse.json({ error: 'Unable to load solution notes.' }, { status: 500 });
  }
}
