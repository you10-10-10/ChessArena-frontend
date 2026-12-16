import { Chess } from 'chess.js';

export interface GamePgnMetadata {
  white: string;
  black: string;
  result: string | null;
  initialFen?: string;
}

function pgnResult(result: string | null): '1-0' | '0-1' | '1/2-1/2' | '*' {
  if (result === 'white_wins' || result === '1-0') return '1-0';
  if (result === 'black_wins' || result === '0-1') return '0-1';
  if (result === 'draw' || result === '1/2-1/2') return '1/2-1/2';
  return '*';
}

export function createGamePgn(
  sanMoves: readonly string[],
  metadata: GamePgnMetadata,
): string {
  const chess = new Chess(metadata.initialFen);
  for (let index = 0; index < sanMoves.length; index += 1) {
    try {
      chess.move(sanMoves[index]);
    } catch {
      throw new Error(`The saved game contains an invalid move at ply ${index + 1}.`);
    }
  }

  chess.setHeader('Event', 'ChessArena game');
  chess.setHeader('Site', 'ChessArena');
  chess.setHeader('White', metadata.white);
  chess.setHeader('Black', metadata.black);
  chess.setHeader('Result', pgnResult(metadata.result));
  return chess.pgn({ maxWidth: 80 });
}
