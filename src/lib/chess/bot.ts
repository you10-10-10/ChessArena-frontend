export type BotDifficulty = 'easy' | 'medium' | 'hard' | '100' | '300' | '500' | '700' | '900' | '1100' | '1300' | '1500' | '1800' | '2200' | '2500' | '2800';

export function chooseBotMove(fen: string, difficulty: string = 'medium'): { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null {
  return null; // Fallback sync
}

export async function chooseBotMoveAsync(
  fen: string,
  color: 'w' | 'b',
  difficulty: string = 'medium',
  isCancelled: () => boolean = () => false
): Promise<{ from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null> {
  const { Chess } = await import('chess.js');
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0 || isCancelled()) return null;

  // Simple heuristic evaluation for better bot play based on difficulty / ELO
  const pieceValues: Record<string, number> = { p: 10, n: 30, b: 35, r: 50, q: 90, k: 1000 };

  const scoredMoves = moves.map((move) => {
    let score = 0;
    // Prefer captures
    if (move.captured) {
      score += (pieceValues[move.captured] || 10) * 10 - (pieceValues[move.piece] || 10);
    }
    // Prefer center control for higher difficulties
    if (['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(move.to)) {
      score += 15;
    }
    // Prefer pawn advancement or piece development
    if (move.piece !== 'p') {
      score += 10;
    }
    // Add randomness based on difficulty
    const randomness = difficulty === 'easy' || difficulty === '100' || difficulty === '300' ? 80
      : difficulty === 'medium' || difficulty === '500' || difficulty === '700' ? 40
      : 10;
    score += Math.floor(Math.random() * randomness);
    return { move, score };
  });

  scoredMoves.sort((a, b) => b.score - a.score);
  const bestMove = scoredMoves[0]?.move || moves[Math.floor(Math.random() * moves.length)];

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion,
  };
}
