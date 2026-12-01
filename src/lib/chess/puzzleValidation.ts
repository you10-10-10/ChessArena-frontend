import { Chess } from 'chess.js';

export function normalizeSan(move: string): string {
  return move.replace(/[+#?!=]+/g, '');
}

export function isLegalPuzzleSolution(fen: string, moves: string[]): boolean {
  if (moves.length === 0) return false;

  try {
    const chess = new Chess(fen);
    for (const move of moves) {
      // Try playing the move directly, or normalized if direct fails
      try {
        const res = chess.move(move);
        if (!res) throw new Error('Invalid move');
      } catch {
        // Fallback: try matching among legal moves by normalized SAN
        const legalMoves = chess.moves({ verbose: true });
        const target = normalizeSan(move);
        const match = legalMoves.find(m => normalizeSan(m.san) === target);
        if (!match) return false;
        chess.move({ from: match.from, to: match.to, promotion: match.promotion });
      }
    }
    return true;
  } catch {
    return false;
  }
}

