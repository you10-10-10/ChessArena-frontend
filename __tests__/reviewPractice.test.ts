import { Chess } from 'chess.js';
import type { ReviewMove } from '../src/lib/chess/gameReviewAnalysis';
import {
  countReviewPracticeMoves,
  createReviewPracticeExercises,
  matchesReviewPracticeMove,
} from '../src/lib/chess/reviewPractice';

function createReviewMove(
  overrides: Partial<ReviewMove> = {},
): ReviewMove {
  return {
    ply: 1,
    san: 'e4',
    uci: 'e2e4',
    color: 'w',
    evalBeforeCp: 0,
    evalAfterCp: -120,
    evalDeltaCp: -120,
    lossCp: 120,
    accuracyPercent: 20,
    classification: 'mistake',
    criticalMoment: false,
    bestMoveUci: 'd2d4',
    bestMoveSan: 'd4',
    principalVariation: ['d4'],
    alternativeLines: [],
    ...overrides,
  };
}

describe('review mistake practice', () => {
  it('creates legal exercises from analyzed mistakes and skips non-mistakes', () => {
    const moves = [
      createReviewMove(),
      createReviewMove({
        ply: 2,
        san: 'e5',
        uci: 'e7e5',
        color: 'b',
        classification: 'best',
        bestMoveUci: 'e7e5',
        bestMoveSan: 'e5',
      }),
    ];

    expect(countReviewPracticeMoves(moves)).toBe(1);
    const exercises = createReviewPracticeExercises(['e4', 'e5'], moves);
    expect(exercises).toHaveLength(1);
    expect(exercises[0]).toMatchObject({
      fen: new Chess().fen(),
      ply: 1,
      color: 'w',
      playedSan: 'e4',
      bestMoveUci: 'd2d4',
      bestMoveSan: 'd4',
      classification: 'mistake',
    });
  });

  it('rejects mismatched review data and illegal engine recommendations', () => {
    expect(() => createReviewPracticeExercises(['e4'], []))
      .toThrow('Review data does not match the saved game.');
    expect(() => createReviewPracticeExercises(
      ['e4'],
      [createReviewMove({ bestMoveUci: 'a1a1', bestMoveSan: 'Ra1' })],
    )).toThrow('The review contains an invalid recommended move.');
  });

  it('matches queen promotions whether the board callback includes the promotion suffix or not', () => {
    expect(matchesReviewPracticeMove('a7a8', 'a7a8q')).toBe(true);
    expect(matchesReviewPracticeMove('a7a8r', 'a7a8q')).toBe(false);
  });

  it('builds exercises for the side to move as well as White', () => {
    const positionAfterE4 = new Chess();
    positionAfterE4.move('e4');
    const blackMistake = createReviewMove({
      ply: 2,
      san: 'e5',
      uci: 'e7e5',
      color: 'b',
      classification: 'blunder',
      bestMoveUci: 'c7c5',
      bestMoveSan: 'c5',
    });

    const exercises = createReviewPracticeExercises(
      ['e4', 'e5'],
      [createReviewMove({
        classification: 'best',
        bestMoveUci: 'e2e4',
        bestMoveSan: 'e4',
      }), blackMistake],
    );
    expect(exercises).toHaveLength(1);
    expect(exercises[0].color).toBe('b');
    expect(exercises[0].fen).toBe(positionAfterE4.fen());
    expect(exercises[0].bestMoveSan).toBe('c5');
  });
});
