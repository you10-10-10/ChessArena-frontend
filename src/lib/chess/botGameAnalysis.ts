import {
  type BotGameAnalysis,
  type BotGameRecord,
} from '@/lib/chess/botGameHistory';
import { analyzeGameReview } from '@/lib/chess/gameReviewAnalysis';
import { averageAccuracy } from '@/lib/chess/gameReviewRules';
import type { StockfishProgress } from '@/lib/chess/stockfishClient';

export async function analyzeBotGame(
  record: BotGameRecord,
  onProgress?: (completed: number, total: number) => void,
  onEngineProgress?: (progress: StockfishProgress) => void,
): Promise<BotGameAnalysis> {
  const review = await analyzeGameReview({
    uciMoves: record.uciMoves,
    mode: 'deep',
    onProgress,
    onEngineProgress,
  });
  const playerMoves = review.moves.filter((move) => move.color === record.playerColor);
  return {
    accuracy: averageAccuracy(playerMoves.map((move) => move.accuracyPercent)) ?? 0,
    best: playerMoves.filter((move) =>
      move.classification === 'best'
      || move.classification === 'excellent',
    ).length,
    good: playerMoves.filter((move) => move.classification === 'good').length,
    inaccuracies: playerMoves.filter((move) => move.classification === 'inaccuracy').length,
    mistakes: playerMoves.filter((move) => move.classification === 'mistake').length,
    blunders: playerMoves.filter((move) => move.classification === 'blunder').length,
    analyzedAt: review.analyzedAt,
    moves: review.moves.map((move) => ({
      ply: move.ply,
      color: move.color,
      san: move.san,
      bestMoveUci: move.bestMoveUci,
      bestMoveSan: move.bestMoveSan,
      evalBeforeCp: move.evalBeforeCp,
      evalAfterCp: move.evalAfterCp,
      lossCp: move.lossCp,
      classification: move.classification === 'excellent'
        ? 'best'
        : move.classification,
    })),
  };
}
