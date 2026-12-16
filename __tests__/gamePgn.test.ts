import { Chess } from 'chess.js';
import { createGamePgn } from '../src/lib/chess/gamePgn';

describe('game PGN export', () => {
  it('exports replayable moves with player names and the completed result', () => {
    const pgn = createGamePgn(['e4', 'e5', 'Nf3'], {
      white: 'White player',
      black: 'Black player',
      result: 'white_wins',
    });
    const replay = new Chess();
    replay.loadPgn(pgn);

    expect(replay.history()).toEqual(['e4', 'e5', 'Nf3']);
    expect(replay.getHeaders()).toMatchObject({
      White: 'White player',
      Black: 'Black player',
      Result: '1-0',
    });
  });

  it('preserves unknown results and rejects invalid saved move histories', () => {
    const pgn = createGamePgn([], { white: 'White', black: 'Black', result: null });
    expect(pgn).toContain('[Result "*"]');
    expect(() => createGamePgn(['not a move'], {
      white: 'White',
      black: 'Black',
      result: 'draw',
    })).toThrow('invalid move at ply 1');
  });

  it('preserves a custom starting FEN when exporting', () => {
    const initialFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const pgn = createGamePgn(['c5'], {
      white: 'Alice',
      black: 'Bob',
      result: '1/2-1/2',
      initialFen,
    });

    expect(pgn).toContain('[SetUp "1"]');
    expect(pgn).toContain(`[FEN "${initialFen}"]`);
    expect(pgn).toContain('[Result "1/2-1/2"]');
    expect(pgn).toContain('1... c5');
  });
});
