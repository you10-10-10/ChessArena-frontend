import { parsePgnCollection, PgnImportError } from '../src/lib/chess/importedPgn';

const firstGame = `[Event "Club night"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 1-0`;

describe('parsePgnCollection', () => {
  it('imports multiple games and derives legal UCI moves', () => {
    const games = parsePgnCollection(
      `${firstGame}\n\n[Event "Weekend"]
[White "Carol"]
[Black "Dan"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1`,
      'club.pgn',
    );

    expect(games).toHaveLength(2);
    expect(games[0]).toMatchObject({
      sourceName: 'club.pgn',
      event: 'Club night',
      white: 'Alice',
      black: 'Bob',
      result: '1-0',
      sanMoves: ['e4', 'e5', 'Nf3', 'Nc6'],
      uciMoves: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
    });
    expect(games[1].result).toBe('0-1');
  });

  it('preserves a PGN starting FEN', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const games = parsePgnCollection(`[Event "From position"]
[SetUp "1"]
[FEN "${fen}"]
[Result "*"]

1... c5 *`);

    expect(games[0].initialFen).toBe(fen);
    expect(games[0].sanMoves).toEqual(['c5']);
    expect(games[0].uciMoves).toEqual(['c7c5']);
  });

  it('rejects empty and invalid PGN clearly', () => {
    expect(() => parsePgnCollection(' \n ')).toThrow(PgnImportError);
    expect(() => parsePgnCollection('[Event "Broken"]\n\n1. e5')).toThrow(PgnImportError);
  });
});
