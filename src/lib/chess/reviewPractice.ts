import { Chess } from 'chess.js';
import {
  parseUciMove,
  type ReviewClassification,
  type ReviewMove,
} from '@/lib/chess/gameReviewAnalysis';

const PRACTICE_CLASSIFICATIONS = new Set<ReviewClassification>([
  'inaccuracy',
  'mistake',
  'blunder',
]);

export interface ReviewPracticeExercise {
  fen: string;
  ply: number;
  color: 'w' | 'b';
  playedSan: string;
  bestMoveUci: string;
  bestMoveSan: string;
  classification: ReviewClassification;
}

export function countReviewPracticeMoves(moves: readonly ReviewMove[]): number {
  return moves.filter((move) => PRACTICE_CLASSIFICATIONS.has(move.classification)).length;
}

export function matchesReviewPracticeMove(playedUci: string, bestMoveUci: string): boolean {
  const normalize = (uci: string) => {
    const value = uci.toLowerCase();
    return /^[a-h][1-8][a-h][1-8]q$/.test(value) ? value.slice(0, 4) : value;
  };
  return normalize(playedUci) === normalize(bestMoveUci);
}

export function createReviewPracticeExercises(
  sanMoves: readonly string[],
  reviewMoves: readonly ReviewMove[],
): ReviewPracticeExercise[] {
  if (sanMoves.length !== reviewMoves.length) {
    throw new Error('Review data does not match the saved game.');
  }

  const chess = new Chess();
  const exercises: ReviewPracticeExercise[] = [];

  for (let index = 0; index < sanMoves.length; index += 1) {
    const fen = chess.fen();
    let playedUci = '';
    let playedSan = '';
    let playedColor: 'w' | 'b' = 'w';
    try {
      const playedMove = chess.move(sanMoves[index]);
      playedUci = `${playedMove.from}${playedMove.to}${playedMove.promotion ?? ''}`;
      playedSan = playedMove.san;
      playedColor = playedMove.color;
    } catch {
      throw new Error('The saved game contains an invalid move.');
    }

    const analyzedMove = reviewMoves[index];
    if (
      analyzedMove.ply !== index + 1
      || analyzedMove.san !== playedSan
      || analyzedMove.uci.toLowerCase() !== playedUci.toLowerCase()
      || analyzedMove.color !== playedColor
    ) {
      throw new Error('Review data does not match the saved game.');
    }

    if (!PRACTICE_CLASSIFICATIONS.has(analyzedMove.classification)) continue;

    let bestMoveSan = '';
    try {
      const position = new Chess(fen);
      const parsedBestMove = parseUciMove(analyzedMove.bestMoveUci);
      const bestMove = position.move({
        from: parsedBestMove.from,
        to: parsedBestMove.to,
        promotion: parsedBestMove.promotion,
      });
      if (!bestMove || bestMove.san !== analyzedMove.bestMoveSan) {
        throw new Error('The recommended move is invalid.');
      }
      bestMoveSan = bestMove.san;
    } catch {
      throw new Error('The review contains an invalid recommended move.');
    }

    exercises.push({
      fen,
      ply: analyzedMove.ply,
      color: analyzedMove.color,
      playedSan: analyzedMove.san,
      bestMoveUci: analyzedMove.bestMoveUci,
      bestMoveSan,
      classification: analyzedMove.classification,
    });
  }

  return exercises;
}
