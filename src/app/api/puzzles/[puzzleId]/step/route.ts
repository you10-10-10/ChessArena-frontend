import { Chess } from 'chess.js';
import { NextRequest, NextResponse } from 'next/server';
import { isLegalPuzzleSolution, normalizeSan } from '@/lib/chess/puzzleValidation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerClient } from '@/lib/supabase/server';

type RouteContext = { params: Promise<{ puzzleId: string }> };
type PuzzleActionBody = {
  action?: unknown;
  attemptId?: unknown;
  expectedMoveIndex?: unknown;
  move?: unknown;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_HINTS = 3;
const PUZZLE_SCHEMA_ERROR_CODES = new Set(['PGRST204', 'PGRST205', '42P01', '42703']);

const themeHints: Record<string, string> = {
  attraction: 'Look for a way to draw a key opposing piece onto a less favorable square.',
  backRankMate: 'Inspect the king’s escape squares and the pieces guarding its back rank.',
  capturingDefender: 'Check whether removing a defender makes a second target vulnerable.',
  clearance: 'Look for a piece that can move with tempo and open a line for another attacker.',
  deflection: 'Consider whether a defender can be forced away from an important duty.',
  discoveredAttack: 'Look for a move that uncovers an attack by a piece behind the moving piece.',
  doubleCheck: 'A forcing check may involve two attackers at once; examine the king’s legal replies.',
  fork: 'Look for a move that attacks two valuable targets at the same time.',
  hangingPiece: 'Count attackers and defenders; one valuable piece may be left undefended.',
  intermezzo: 'Before the obvious recapture, check for a forcing intermediate move.',
  mate: 'Prioritize forcing checks and count the opponent’s legal king escapes.',
  pin: 'Check whether a piece is shielding its king or a more valuable piece.',
  promotion: 'Look for a pawn advance that creates an immediate promotion threat.',
  sacrifice: 'A material sacrifice may be justified if it creates a forcing attack or wins material back.',
  skewer: 'Look for an attack on a valuable piece that exposes another target behind it.',
  trappedPiece: 'Check whether an opposing piece has safe squares or can be cut off.',
  xRayAttack: 'Inspect lines through a piece to see whether a second target is aligned behind it.',
  zugzwang: 'Consider whether the opponent is running out of useful moves.',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function schemaErrorResponse(error: { code?: string }) {
  if (error.code && PUZZLE_SCHEMA_ERROR_CODES.has(error.code)) {
    return NextResponse.json(
      { error: 'Puzzle database updates are missing. Apply the verified catalog and puzzle security migrations on this environment.' },
      { status: 503 }
    );
  }
  return null;
}

function rpcErrorResponse(
  error: { code?: string; message?: string },
  fallback: string
) {
  const message = error.message ?? '';
  if (error.code === 'PGRST202' || error.code === '42883') {
    return NextResponse.json(
      { error: 'Puzzle security database update is missing. Apply sql/puzzle_security_and_progress.sql before enabling puzzle solving.' },
      { status: 503 }
    );
  }
  if (message.includes('puzzle_hint_limit_reached')) {
    return NextResponse.json({ error: 'No further hints are available for this attempt.' }, { status: 429 });
  }
  if (message.includes('puzzle_attempt_rate_limited')) {
    return NextResponse.json({ error: 'Too many attempts for this puzzle. Try again later.' }, { status: 429 });
  }
  if (message.includes('puzzle_attempt_not_found')) {
    return NextResponse.json({ error: 'Puzzle attempt not found.' }, { status: 404 });
  }
  if (message.includes('puzzle_attempt_not_active')) {
    return NextResponse.json({ error: 'This puzzle attempt is no longer active.' }, { status: 409 });
  }
  if (error.code === '22023') {
    return NextResponse.json({ error: 'Invalid puzzle action.' }, { status: 400 });
  }

  console.error('Puzzle database action failed:', error.code, message);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

function getHint(themes: string[], level: number): string {
  if (level === 1) {
    return 'Start with forcing moves: checks, captures, and direct threats. Calculate the opponent’s strongest reply.';
  }
  if (level === 2) {
    const themeHint = themes.map((theme) => themeHints[theme]).find(Boolean);
    return themeHint ?? 'Look for a tactical relationship between the pieces, such as a loose defender or an exposed king.';
  }
  return 'After finding a candidate, verify what changes on the board and whether the opponent can meet the threat.';
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const { puzzleId } = await params;
    if (!UUID_PATTERN.test(puzzleId)) {
      return NextResponse.json({ error: 'Invalid puzzle ID' }, { status: 400 });
    }

    const authClient = await createServerClient();
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user || !user.email_confirmed_at) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const contentLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > 4096) {
      return NextResponse.json({ error: 'Request body is too large.' }, { status: 413 });
    }

    let parsedBody: unknown;
    try {
      parsedBody = await request.json();
    } catch {
      return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 });
    }
    if (!isRecord(parsedBody)) {
      return NextResponse.json({ error: 'Request body must be a JSON object.' }, { status: 400 });
    }

    const body = parsedBody as PuzzleActionBody;
    if (
      (body.action !== 'hint' && body.action !== 'move')
      || typeof body.attemptId !== 'string'
      || !UUID_PATTERN.test(body.attemptId)
    ) {
      return NextResponse.json({ error: 'Invalid puzzle action.' }, { status: 400 });
    }
    const permittedKeys = body.action === 'hint'
      ? new Set(['action', 'attemptId'])
      : new Set(['action', 'attemptId', 'expectedMoveIndex', 'move']);
    if (Object.keys(parsedBody).some((key) => !permittedKeys.has(key))) {
      return NextResponse.json({ error: 'Unexpected puzzle action fields.' }, { status: 400 });
    }
    if (
      body.action === 'move'
      && (
        !Number.isInteger(body.expectedMoveIndex)
        || (body.expectedMoveIndex as number) < 0
        || (body.expectedMoveIndex as number) > 200
        || typeof body.move !== 'string'
        || body.move.length === 0
        || body.move.length > 20
      )
    ) {
      return NextResponse.json({ error: 'Invalid puzzle move.' }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: attempt, error: attemptError } = await admin
      .from('puzzle_attempts')
      .select('id, user_id, puzzle_id, status, current_move_index, current_fen, hints_used, rating_after, rating_change')
      .eq('id', body.attemptId)
      .eq('user_id', user.id)
      .eq('puzzle_id', puzzleId)
      .maybeSingle();

    if (attemptError) {
      const schemaResponse = schemaErrorResponse(attemptError);
      if (schemaResponse) return schemaResponse;
      console.error('Puzzle attempt lookup failed:', attemptError.message);
      return NextResponse.json({ error: 'Unable to load puzzle attempt.' }, { status: 500 });
    }
    if (!attempt) {
      return NextResponse.json({ error: 'Puzzle attempt not found.' }, { status: 404 });
    }

    if (body.action === 'hint') {
      if (attempt.status !== 'in_progress') {
        return NextResponse.json({ error: 'This puzzle attempt is no longer active.' }, { status: 409 });
      }

      const { data: puzzle, error: puzzleError } = await admin
        .from('puzzles')
        .select('id, themes')
        .eq('id', puzzleId)
        .eq('is_active', true)
        .eq('is_verified', true)
        .maybeSingle();
      if (puzzleError) {
        const schemaResponse = schemaErrorResponse(puzzleError);
        if (schemaResponse) return schemaResponse;
        console.error('Puzzle hint lookup failed:', puzzleError.message);
        return NextResponse.json({ error: 'Unable to load a puzzle hint.' }, { status: 500 });
      }
      if (!puzzle) {
        return NextResponse.json({ error: 'Puzzle not found.' }, { status: 404 });
      }
      if (!Array.isArray(puzzle.themes) || !puzzle.themes.every((theme: unknown) => typeof theme === 'string')) {
        console.error('Puzzle has invalid theme metadata:', puzzleId);
        return NextResponse.json({ error: 'Puzzle data is invalid.' }, { status: 500 });
      }

      const { data: hintData, error: hintError } = await admin.rpc('consume_puzzle_hint', {
        p_user_id: user.id,
        p_attempt_id: body.attemptId,
      });
      if (hintError) return rpcErrorResponse(hintError, 'Unable to load a puzzle hint.');
      if (!isRecord(hintData) || !Number.isInteger(hintData.hintsUsed)) {
        console.error('Puzzle hint operation returned an invalid response.');
        return NextResponse.json({ error: 'Unable to load a puzzle hint.' }, { status: 500 });
      }

      const hintsUsed = hintData.hintsUsed as number;
      return NextResponse.json({
        hint: getHint(puzzle.themes as string[], hintsUsed),
        hintsUsed,
        hintsRemaining: MAX_HINTS - hintsUsed,
      });
    }

    if (attempt.status !== 'in_progress') {
      return NextResponse.json({
        correct: attempt.status === 'solved',
        solved: attempt.status === 'solved',
        failed: attempt.status === 'failed',
        fen: attempt.current_fen,
        moveIndex: attempt.current_move_index,
        rating: attempt.rating_after,
        ratingChange: attempt.rating_change,
      });
    }

    if (body.expectedMoveIndex !== attempt.current_move_index) {
      return NextResponse.json(
        {
          error: 'Puzzle state is out of sync. The current attempt state was returned.',
          fen: attempt.current_fen,
          moveIndex: attempt.current_move_index,
        },
        { status: 409 }
      );
    }

    const { data: puzzle, error: puzzleError } = await admin
      .from('puzzles')
      .select('id, fen, solution_moves')
      .eq('id', puzzleId)
      .eq('is_active', true)
      .eq('is_verified', true)
      .maybeSingle();
    if (puzzleError) {
      const schemaResponse = schemaErrorResponse(puzzleError);
      if (schemaResponse) return schemaResponse;
      console.error('Puzzle solution lookup failed:', puzzleError.message);
      return NextResponse.json({ error: 'Unable to verify puzzle move.' }, { status: 500 });
    }
    if (!puzzle) {
      return NextResponse.json({ error: 'Puzzle not found.' }, { status: 404 });
    }
    if (
      typeof puzzle.fen !== 'string'
      || typeof attempt.current_fen !== 'string'
      || !Array.isArray(puzzle.solution_moves)
      || !puzzle.solution_moves.every((move: unknown): move is string => typeof move === 'string')
      || !isLegalPuzzleSolution(puzzle.fen, puzzle.solution_moves)
    ) {
      console.error('Puzzle has invalid persisted solution data:', puzzleId);
      return NextResponse.json({ error: 'Puzzle data is invalid.' }, { status: 500 });
    }

    const expectedMove = puzzle.solution_moves[attempt.current_move_index];
    if (!expectedMove) {
      return NextResponse.json({ error: 'Puzzle attempt is out of sync.' }, { status: 409 });
    }

    let chess: Chess;
    let playedMove: ReturnType<Chess['move']>;
    try {
      chess = new Chess(attempt.current_fen);
      playedMove = chess.move(body.move as string);
    } catch {
      return NextResponse.json({ error: 'The submitted move is not legal in this position.' }, { status: 400 });
    }

    const isCorrect = normalizeSan(playedMove.san) === normalizeSan(expectedMove);
    let nextMoveIndex = attempt.current_move_index;
    if (isCorrect) {
      nextMoveIndex += 1;
      const opponentReply = puzzle.solution_moves[nextMoveIndex];
      if (opponentReply) {
        try {
          chess.move(opponentReply);
        } catch (moveError) {
          console.error('Puzzle has an invalid persisted reply:', puzzleId, moveError);
          return NextResponse.json({ error: 'Puzzle data is invalid.' }, { status: 500 });
        }
        nextMoveIndex += 1;
      }
    }
    const solved = isCorrect && nextMoveIndex === puzzle.solution_moves.length;

    const { data: moveData, error: moveError } = await admin.rpc('apply_puzzle_attempt_move', {
      p_user_id: user.id,
      p_attempt_id: body.attemptId,
      p_expected_move_index: attempt.current_move_index,
      p_submitted_move: playedMove.san,
      p_is_correct: isCorrect,
      p_next_fen: isCorrect ? chess.fen() : attempt.current_fen,
      p_next_move_index: nextMoveIndex,
      p_is_solved: solved,
    });
    if (moveError) return rpcErrorResponse(moveError, 'Unable to save puzzle move.');
    if (
      !isRecord(moveData)
      || typeof moveData.accepted !== 'boolean'
      || typeof moveData.status !== 'string'
      || typeof moveData.fen !== 'string'
      || !Number.isInteger(moveData.moveIndex)
      || !Number.isInteger(moveData.rating)
    ) {
      console.error('Puzzle move operation returned an invalid response.');
      return NextResponse.json({ error: 'Unable to save puzzle move.' }, { status: 500 });
    }
    if (!moveData.accepted && moveData.status === 'in_progress') {
      return NextResponse.json(
        {
          error: 'Puzzle state changed while saving. The current attempt state was returned.',
          fen: moveData.fen,
          moveIndex: moveData.moveIndex,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      correct: moveData.status !== 'failed',
      solved: moveData.status === 'solved',
      failed: moveData.status === 'failed',
      fen: moveData.fen,
      moveIndex: moveData.moveIndex,
      rating: moveData.rating,
      ratingChange: Number.isInteger(moveData.ratingChange) ? moveData.ratingChange : 0,
      hintsUsed: attempt.hints_used,
    });
  } catch (error) {
    console.error('Puzzle step request failed:', error);
    return NextResponse.json({ error: 'Unable to process puzzle move.' }, { status: 500 });
  }
}
