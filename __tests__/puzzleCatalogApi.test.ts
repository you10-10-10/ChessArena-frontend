/** @jest-environment node */

import type { NextRequest } from 'next/server';
import { Chess } from 'chess.js';
import { POST as startPuzzleAttempt } from '../src/app/api/puzzles/[puzzleId]/attempt/route';
import { GET as getPuzzleExplanation } from '../src/app/api/puzzles/[puzzleId]/explanation/route';
import { POST as stepPuzzle } from '../src/app/api/puzzles/[puzzleId]/step/route';
import { GET as getPuzzleHistory } from '../src/app/api/puzzles/history/route';
import { createAdminClient } from '../src/lib/supabase/admin';
import { createServerClient } from '../src/lib/supabase/server';

jest.mock('../src/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

jest.mock('../src/lib/supabase/server', () => ({
  createServerClient: jest.fn(),
}));

const puzzleId = '00000000-0000-4000-8000-000000000001';
const userId = '00000000-0000-4000-8000-000000000002';
const attemptId = '00000000-0000-4000-8000-000000000003';
const requestId = '00000000-0000-4000-8000-000000000004';
const puzzleFen = '7k/8/5KQ1/8/8/8/8/8 w - - 0 1';

function makeQuery(data: unknown, error: unknown = null) {
  const query = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: jest.fn().mockResolvedValue({ data, error }),
    limit: jest.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.limit.mockReturnValue(query);
  return query;
}

function makeRequest(body: unknown): NextRequest {
  return {
    headers: new Headers({ 'content-type': 'application/json' }),
    json: jest.fn().mockResolvedValue(body),
  } as unknown as NextRequest;
}

function mockAuth(user: { id: string; email_confirmed_at?: string | null } | null) {
  mockedCreateServerClient.mockResolvedValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: { user: user ? { ...user, email_confirmed_at: user.email_confirmed_at ?? '2026-01-01T00:00:00Z' } : null },
        error: user ? null : { message: 'No active session' },
      }),
    },
  });
}

const mockedCreateAdminClient = createAdminClient as unknown as jest.Mock<unknown, []>;
const mockedCreateServerClient = createServerClient as unknown as jest.Mock<Promise<unknown>, []>;

describe('secure puzzle API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects unauthenticated hint requests before accessing puzzle data', async () => {
    mockAuth(null);
    const response = await stepPuzzle(
      makeRequest({ action: 'hint', attemptId }),
      { params: Promise.resolve({ puzzleId }) }
    );

    expect(response.status).toBe(401);
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated attempt and history requests before privileged access', async () => {
    mockAuth(null);

    const attemptResponse = await startPuzzleAttempt(
      makeRequest({ clientRequestId: requestId }),
      { params: Promise.resolve({ puzzleId }) }
    );
    const historyResponse = await getPuzzleHistory();

    expect(attemptResponse.status).toBe(401);
    expect(historyResponse.status).toBe(401);
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
  });

  it('rejects malicious and solution-bearing request fields', async () => {
    mockAuth({ id: userId });
    const response = await stepPuzzle(
      makeRequest({ action: 'hint', attemptId, history: ['Qg7#'] }),
      { params: Promise.resolve({ puzzleId }) }
    );

    expect(response.status).toBe(400);
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
  });

  it('caps progressive hints and never returns a solution move', async () => {
    mockAuth({ id: userId });
    const attemptQuery = makeQuery({
      id: attemptId,
      user_id: userId,
      puzzle_id: puzzleId,
      status: 'in_progress',
      current_move_index: 0,
      current_fen: puzzleFen,
      hints_used: 0,
      rating_after: null,
      rating_change: 0,
    });
    const puzzleQuery = makeQuery({ id: puzzleId, themes: ['pin'] });
    const admin = {
      from: jest.fn((table: string) => table === 'puzzle_attempts' ? attemptQuery : puzzleQuery),
      rpc: jest.fn()
        .mockResolvedValueOnce({ data: { hintsUsed: 1 }, error: null })
        .mockResolvedValueOnce({ data: { hintsUsed: 2 }, error: null })
        .mockResolvedValueOnce({ data: { hintsUsed: 3 }, error: null })
        .mockResolvedValueOnce({
          data: null,
          error: { code: 'P0001', message: 'puzzle_hint_limit_reached' },
        }),
    };
    mockedCreateAdminClient.mockReturnValue(admin);

    for (let index = 1; index <= 3; index += 1) {
      const response = await stepPuzzle(
        makeRequest({ action: 'hint', attemptId }),
        { params: Promise.resolve({ puzzleId }) }
      );
      const payload = await response.json();

      expect(response.status).toBe(200);
      expect(payload).toHaveProperty('hintsUsed', index);
      expect(payload).not.toHaveProperty('move');
      expect(payload).not.toHaveProperty('moves');
      expect(payload).not.toHaveProperty('reply');
      expect(payload).not.toHaveProperty('solution_moves');
      expect(JSON.stringify(payload)).not.toContain('Qg7#');
    }

    const exhaustedResponse = await stepPuzzle(
      makeRequest({ action: 'hint', attemptId }),
      { params: Promise.resolve({ puzzleId }) }
    );
    expect(exhaustedResponse.status).toBe(429);
  });

  it('starts an authenticated attempt without returning private puzzle fields', async () => {
    mockAuth({ id: userId });
    const admin = {
      rpc: jest.fn().mockResolvedValue({
        data: {
          attemptId,
          status: 'in_progress',
          fen: puzzleFen,
          moveIndex: 0,
          rating: 100,
          hintsUsed: 0,
        },
        error: null,
      }),
    };
    mockedCreateAdminClient.mockReturnValue(admin);

    const response = await startPuzzleAttempt(
      makeRequest({ clientRequestId: requestId }),
      { params: Promise.resolve({ puzzleId }) }
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({
      attemptId,
      status: 'in_progress',
      fen: puzzleFen,
      moveIndex: 0,
      rating: 100,
      hintsUsed: 0,
    });
    expect(payload).not.toHaveProperty('solution_moves');
    expect(admin.rpc).toHaveBeenCalledWith('start_puzzle_attempt', {
      p_user_id: userId,
      p_puzzle_id: puzzleId,
      p_client_request_id: requestId,
    });
  });

  it('validates a correct answer server-side without returning the move line', async () => {
    mockAuth({ id: userId });
    const attemptQuery = makeQuery({
      id: attemptId,
      user_id: userId,
      puzzle_id: puzzleId,
      status: 'in_progress',
      current_move_index: 0,
      current_fen: puzzleFen,
      hints_used: 0,
      rating_after: null,
      rating_change: 0,
    });
    const puzzleQuery = makeQuery({ id: puzzleId, fen: puzzleFen, solution_moves: ['Qg7#'] });
    const admin = {
      from: jest.fn((table: string) => table === 'puzzle_attempts' ? attemptQuery : puzzleQuery),
      rpc: jest.fn().mockResolvedValue({
        data: {
          accepted: true,
          status: 'solved',
          fen: '7k/6Q1/5K2/8/8/8/8/8 b - - 1 1',
          moveIndex: 1,
          rating: 108,
          ratingChange: 8,
        },
        error: null,
      }),
    };
    mockedCreateAdminClient.mockReturnValue(admin);

    const response = await stepPuzzle(
      makeRequest({ action: 'move', attemptId, expectedMoveIndex: 0, move: 'Qg7#' }),
      { params: Promise.resolve({ puzzleId }) }
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ correct: true, solved: true, rating: 108, ratingChange: 8 });
    expect(payload).not.toHaveProperty('moves');
    expect(payload).not.toHaveProperty('reply');
    expect(payload).not.toHaveProperty('solution_moves');
    expect(admin.rpc).toHaveBeenCalledWith('apply_puzzle_attempt_move', expect.objectContaining({
      p_user_id: userId,
      p_attempt_id: attemptId,
      p_expected_move_index: 0,
      p_submitted_move: 'Qg7#',
      p_is_correct: true,
      p_is_solved: true,
    }));
    expect(puzzleQuery.eq).toHaveBeenCalledWith('is_active', true);
    expect(puzzleQuery.eq).toHaveBeenCalledWith('is_verified', true);
  });

  it('records an incorrect legal move as a failed attempt', async () => {
    mockAuth({ id: userId });
    const attemptQuery = makeQuery({
      id: attemptId,
      user_id: userId,
      puzzle_id: puzzleId,
      status: 'in_progress',
      current_move_index: 0,
      current_fen: puzzleFen,
      hints_used: 0,
      rating_after: null,
      rating_change: 0,
    });
    const puzzleQuery = makeQuery({ id: puzzleId, fen: puzzleFen, solution_moves: ['Qg7#'] });
    const admin = {
      from: jest.fn((table: string) => table === 'puzzle_attempts' ? attemptQuery : puzzleQuery),
      rpc: jest.fn().mockResolvedValue({
        data: {
          accepted: true,
          status: 'failed',
          fen: puzzleFen,
          moveIndex: 0,
          rating: 92,
          ratingChange: -8,
        },
        error: null,
      }),
    };
    mockedCreateAdminClient.mockReturnValue(admin);
    const incorrectMove = new Chess(puzzleFen).moves().find((move) => move !== 'Qg7#');
    expect(incorrectMove).toBeDefined();

    const response = await stepPuzzle(
      makeRequest({ action: 'move', attemptId, expectedMoveIndex: 0, move: incorrectMove }),
      { params: Promise.resolve({ puzzleId }) }
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ correct: false, failed: true, rating: 92, ratingChange: -8 });
    expect(admin.rpc).toHaveBeenCalledWith('apply_puzzle_attempt_move', expect.objectContaining({
      p_is_correct: false,
      p_is_solved: false,
    }));
  });

  it('does not expose explanation or solution data before a solved attempt exists', async () => {
    mockAuth({ id: userId });
    const attemptQuery = makeQuery(null);
    const admin = {
      from: jest.fn(() => attemptQuery),
    };
    mockedCreateAdminClient.mockReturnValue(admin);

    const response = await getPuzzleExplanation(
      new Request('https://chessarena.test/api/puzzles/example/explanation'),
      { params: Promise.resolve({ puzzleId }) }
    );

    expect(response.status).toBe(403);
    expect(admin.from).toHaveBeenCalledTimes(1);
  });

  it('rejects unauthenticated explanation requests before privileged access', async () => {
    mockAuth(null);

    const response = await getPuzzleExplanation(
      new Request('https://chessarena.test/api/puzzles/example/explanation'),
      { params: Promise.resolve({ puzzleId }) }
    );

    expect(response.status).toBe(401);
    expect(mockedCreateAdminClient).not.toHaveBeenCalled();
  });

  it('returns structured engine evidence only after the user has solved the puzzle', async () => {
    mockAuth({ id: userId });
    const attemptQuery = makeQuery({ id: attemptId });
    const puzzleQuery = makeQuery({
      fen: puzzleFen,
      solution_moves: ['Qg7#'],
      explanation: 'Source-derived note.',
      themes: ['mate'],
      engine_verification: {
        engine: 'Stockfish 19.0.1 single-threaded',
        depth: 16,
        best_move_uci: 'g6g7',
        score_cp: 474,
        mate: null,
      },
    });
    const admin = {
      from: jest.fn((table: string) => table === 'puzzle_attempts' ? attemptQuery : puzzleQuery),
    };
    mockedCreateAdminClient.mockReturnValue(admin);

    const response = await getPuzzleExplanation(
      new Request('https://chessarena.test/api/puzzles/example/explanation'),
      { params: Promise.resolve({ puzzleId }) }
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      recordedLine: ['Qg7#'],
      recordedOpponentResponse: null,
      humanReviewRequired: true,
      engineEvidence: { firstMoveConfirmed: true, depth: 16 },
    });
  });
});
