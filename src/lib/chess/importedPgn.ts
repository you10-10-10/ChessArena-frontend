import { Chess, DEFAULT_POSITION } from 'chess.js';

const MAX_PGN_CHARACTERS = 2_000_000;
const MAX_PGN_GAMES = 100;

export type PgnImportErrorCode = 'empty' | 'too-large' | 'too-many-games' | 'invalid';

export class PgnImportError extends Error {
  constructor(readonly code: PgnImportErrorCode) {
    super(`PGN import failed: ${code}.`);
    this.name = 'PgnImportError';
  }
}

export interface ImportedPgnGame {
  id: string;
  sourceName: string;
  event: string;
  white: string;
  black: string;
  result: string | null;
  initialFen: string;
  sanMoves: string[];
  uciMoves: string[];
}

function splitPgnCollection(pgn: string): string[] {
  const eventStarts = [...pgn.matchAll(/^\[Event\s+"/gim)]
    .map((match) => match.index)
    .filter((index): index is number => index !== undefined);
  if (eventStarts.length < 2) return [pgn];

  const boundaries = [0, ...eventStarts.slice(1)];
  return boundaries
    .map((start, index) => pgn.slice(start, boundaries[index + 1] ?? pgn.length).trim())
    .filter(Boolean);
}

function hashMoves(moves: readonly string[]): string {
  let hash = 2166136261;
  for (const move of moves) {
    for (let index = 0; index < move.length; index += 1) {
      hash ^= move.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 255;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function parsePgnCollection(
  input: string,
  sourceName = 'Imported PGN',
): ImportedPgnGame[] {
  const pgn = input.replace(/^\uFEFF/, '').trim();
  if (!pgn) throw new PgnImportError('empty');
  if (pgn.length > MAX_PGN_CHARACTERS) throw new PgnImportError('too-large');

  const gameTexts = splitPgnCollection(pgn);
  if (gameTexts.length > MAX_PGN_GAMES) throw new PgnImportError('too-many-games');

  return gameTexts.map((gameText, index) => {
    try {
      const chess = new Chess();
      chess.loadPgn(gameText, { strict: false });
      const headers = chess.getHeaders();
      const moves = chess.history({ verbose: true });
      const initialFen = moves[0]?.before
        ?? (headers.FEN ? new Chess(headers.FEN).fen() : DEFAULT_POSITION);
      const replay = new Chess(initialFen);
      const sanMoves: string[] = [];
      const uciMoves: string[] = [];

      for (const move of moves) {
        const replayed = replay.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion,
        });
        if (!replayed) throw new Error('Invalid move sequence.');
        sanMoves.push(replayed.san);
        uciMoves.push(`${replayed.from}${replayed.to}${replayed.promotion ?? ''}`);
      }

      const gameNumber = index + 1;
      return {
        id: `${gameNumber}-${hashMoves(uciMoves)}`,
        sourceName,
        event: headers.Event ?? '',
        white: headers.White ?? '',
        black: headers.Black ?? '',
        result: headers.Result ?? null,
        initialFen,
        sanMoves,
        uciMoves,
      };
    } catch {
      throw new PgnImportError('invalid');
    }
  });
}
