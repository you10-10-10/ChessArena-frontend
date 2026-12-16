import { Chess, DEFAULT_POSITION } from 'chess.js';
import { getBotProfile } from '@/lib/chess/botProfiles';
import {
  acquireDedicatedStockfishClient,
  type StockfishProgress,
  type StockfishSearchResult,
} from '@/lib/chess/stockfishClient';
import {
  averageAccuracy,
  calculateMoveAccuracy,
  calculateOverallAccuracy,
  classifyReviewMove,
  isCriticalReviewMoment,
  type ReviewClassification,
} from '@/lib/chess/gameReviewRules';

export { classifyReviewMove } from '@/lib/chess/gameReviewRules';
export type { ReviewClassification } from '@/lib/chess/gameReviewRules';

export interface ReviewMove {
  ply: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  evalBeforeCp: number;
  evalAfterCp: number;
  evalDeltaCp: number;
  lossCp: number;
  accuracyPercent: number;
  classification: ReviewClassification;
  criticalMoment: boolean;
  bestMoveUci: string;
  bestMoveSan: string;
  principalVariation: string[];
  alternativeLines: string[][];
}

export interface GameReviewResult {
  status: 'complete';
  sourceMoveSignature: string;
  mode: 'quick' | 'deep';
  analyzedAt: string;
  analyzedPlyCount: number;
  accuracy: number;
  whiteAccuracy: number | null;
  blackAccuracy: number | null;
  counts: Record<ReviewClassification, number>;
  moves: ReviewMove[];
}

export interface GameReviewInput {
  uciMoves: readonly string[];
  initialFen?: string;
  mode?: 'quick' | 'deep';
  initialMoves?: readonly ReviewMove[];
  onProgress?: (completed: number, total: number) => void;
  onMove?: (
    move: ReviewMove,
    completed: number,
    total: number,
    analyzedMoves: readonly ReviewMove[],
  ) => void;
  onEngineProgress?: (progress: StockfishProgress) => void;
  isCancelled?: () => boolean;
}

export interface ReviewPositionAnalysis {
  fen: string;
  evalWhiteCp: number;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  principalVariation: string[];
  alternativeLines: string[][];
  gameOver: boolean;
}

export interface ReviewPositionInput {
  fen: string;
  mode?: 'quick' | 'deep';
  onEngineProgress?: (progress: StockfishProgress) => void;
  isCancelled?: () => boolean;
}

export function parseUciMove(uci: string): { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  if (!match) throw new Error(`Invalid UCI move: ${uci}`);
  return {
    from: match[1],
    to: match[2],
    promotion: match[3] as 'q' | 'r' | 'b' | 'n' | undefined,
  };
}

function evaluationForWhite(chess: Chess, result: StockfishSearchResult): number {
  if (chess.isStalemate() || chess.isDraw() || chess.isInsufficientMaterial()) return 0;
  if (result.mateIn !== null) {
    const sideToMove = chess.turn();
    if (result.mateIn > 0) {
      return sideToMove === 'w'
        ? 10_000 - result.mateIn
        : -10_000 + result.mateIn;
    }
    if (result.mateIn < 0) {
      return sideToMove === 'w'
        ? -10_000 + Math.abs(result.mateIn)
        : 10_000 - Math.abs(result.mateIn);
    }
  }
  if (chess.isCheckmate()) return chess.turn() === 'w' ? -10_000 : 10_000;
  return chess.turn() === 'w' ? result.scoreCp : -result.scoreCp;
}

function evaluationForMover(chessBefore: Chess, evaluationForWhiteValue: number): number {
  return chessBefore.turn() === 'w'
    ? evaluationForWhiteValue
    : -evaluationForWhiteValue;
}

function principalVariationSan(chess: Chess, principalVariation: readonly string[]): string[] {
  const copy = new Chess(chess.fen());
  const sanMoves: string[] = [];
  for (const uci of principalVariation.slice(0, 8)) {
    try {
      const parsed = parseUciMove(uci);
      const move = copy.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
      if (!move) break;
      sanMoves.push(move.san);
    } catch {
      break;
    }
  }
  return sanMoves;
}

function createMoveSignature(
  uciMoves: readonly string[],
  initialFen: string,
): string {
  let hash = 2166136261;
  const signedMoves = initialFen === DEFAULT_POSITION
    ? uciMoves
    : [initialFen, ...uciMoves];
  for (const move of signedMoves) {
    for (let index = 0; index < move.length; index += 1) {
      hash ^= move.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 255;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function analyzeReviewPosition(
  input: ReviewPositionInput,
): Promise<ReviewPositionAnalysis> {
  const chess = new Chess(input.fen);
  const fen = chess.fen();
  if (chess.isGameOver()) {
    return {
      fen,
      evalWhiteCp: chess.isCheckmate() ? chess.turn() === 'w' ? -10_000 : 10_000 : 0,
      bestMoveUci: null,
      bestMoveSan: null,
      principalVariation: [],
      alternativeLines: [],
      gameOver: true,
    };
  }

  const profile = getBotProfile('super-grandmaster');
  if (!profile) throw new Error('The analysis profile is unavailable.');
  const isCancelled = input.isCancelled ?? (() => false);
  const lease = await acquireDedicatedStockfishClient(input.onEngineProgress, isCancelled);
  let discardEngine = false;
  try {
    if (isCancelled()) throw new Error('Analysis was cancelled.');
    await lease.client.configure(profile, true, 2);
    if (isCancelled()) throw new Error('Analysis was cancelled.');
    const result = await searchPosition(
      lease.client,
      fen,
      input.mode === 'deep' ? 900 : 300,
      isCancelled,
    );
    if (!result) {
      if (isCancelled()) throw new Error('Analysis was cancelled.');
      throw new Error('The position analysis stopped before completing.');
    }

    const variations = result.variations.length > 0
      ? result.variations
      : [{
          scoreCp: result.scoreCp,
          mateIn: result.mateIn,
          depth: result.depth,
          principalVariation: result.principalVariation,
        }];
    const bestMove = new Chess(fen).move(parseUciMove(result.bestMove));
    if (!bestMove) throw new Error('The analysis returned an illegal move.');

    return {
      fen,
      evalWhiteCp: evaluationForWhite(chess, result),
      bestMoveUci: result.bestMove,
      bestMoveSan: bestMove.san,
      principalVariation: principalVariationSan(chess, variations[0].principalVariation),
      alternativeLines: variations
        .slice(1)
        .map((variation) => principalVariationSan(chess, variation.principalVariation))
        .filter((line) => line.length > 0),
      gameOver: false,
    };
  } catch (error) {
    discardEngine = !(error instanceof Error && error.message === 'Analysis was cancelled.');
    throw error;
  } finally {
    lease.release(discardEngine);
  }
}

const MAX_CACHED_POSITIONS = 512;
const positionCache = new Map<string, StockfishSearchResult>();

function cloneSearchResult(result: StockfishSearchResult): StockfishSearchResult {
  return {
    ...result,
    principalVariation: [...result.principalVariation],
    variations: result.variations.map((variation) => ({
      ...variation,
      principalVariation: [...variation.principalVariation],
    })),
  };
}

async function searchPosition(
  engine: Awaited<ReturnType<typeof acquireDedicatedStockfishClient>>['client'],
  fen: string,
  moveTimeMs: number,
  isCancelled: () => boolean,
): Promise<StockfishSearchResult | null> {
  const cacheKey = `${moveTimeMs}:${fen}`;
  const cached = positionCache.get(cacheKey);
  if (cached) {
    positionCache.delete(cacheKey);
    positionCache.set(cacheKey, cached);
    return cloneSearchResult(cached);
  }

  const result = await engine.search(fen, moveTimeMs, isCancelled);
  if (!result) return null;
  positionCache.set(cacheKey, cloneSearchResult(result));
  if (positionCache.size > MAX_CACHED_POSITIONS) {
    const oldestKey = positionCache.keys().next().value;
    if (oldestKey !== undefined) positionCache.delete(oldestKey);
  }
  return result;
}

export async function analyzeGameReview(
  input: GameReviewInput,
): Promise<GameReviewResult> {
  if (input.uciMoves.length === 0) {
    throw new Error('There are no moves to analyze.');
  }
  const initialFen = input.initialFen
    ? new Chess(input.initialFen).fen()
    : DEFAULT_POSITION;
  const profile = getBotProfile('super-grandmaster');
  if (!profile) throw new Error('The Stockfish analysis profile is unavailable.');

  const chess = new Chess(initialFen);
  const moves: ReviewMove[] = [...(input.initialMoves ?? [])];
  const mode = input.mode ?? 'quick';
  const moveTimeMs = mode === 'deep' ? 900 : 300;
  const total = input.uciMoves.length;

  if (moves.length > total) {
    throw new Error('Saved partial analysis does not match this game.');
  }
  for (let index = 0; index < moves.length; index += 1) {
    const savedMove = moves[index];
    if (savedMove.ply !== index + 1 || savedMove.uci !== input.uciMoves[index]) {
      throw new Error('Saved partial analysis does not match this game.');
    }
    const parsed = parseUciMove(savedMove.uci);
    const replayed = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    if (!replayed || replayed.san !== savedMove.san) {
      throw new Error('Saved partial analysis does not match this game.');
    }
  }
  if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');

  const lease = await acquireDedicatedStockfishClient(
    input.onEngineProgress,
    input.isCancelled,
  );
  let discardEngine = false;
  try {
    const engine = lease.client;
    await engine.configure(profile, true, 2);
    if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');
    input.onProgress?.(moves.length, total);

    for (let index = moves.length; index < total; index += 1) {
      if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');

      const uci = input.uciMoves[index];
      const before = await searchPosition(
        engine,
        chess.fen(),
        moveTimeMs,
        input.isCancelled ?? (() => false),
      );
      if (!before) {
        if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');
        throw new Error('Stockfish stopped before analysis completed.');
      }
      if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');

      const beforeForWhite = evaluationForWhite(chess, before);
      const beforeMoverEval = evaluationForMover(chess, beforeForWhite);

      const parsedBest = parseUciMove(before.bestMove);
      const bestPosition = new Chess(chess.fen());
      const bestMove = bestPosition.move({
        from: parsedBest.from,
        to: parsedBest.to,
        promotion: parsedBest.promotion,
      });
      if (!bestMove) throw new Error(`Stockfish returned an illegal best move: ${before.bestMove}`);

      const variations = before.variations.length > 0
        ? before.variations
        : [{
            scoreCp: before.scoreCp,
            mateIn: before.mateIn,
            depth: before.depth,
            principalVariation: before.principalVariation,
          }];
      const pvSan = principalVariationSan(chess, variations[0].principalVariation);
      const alternativeLines = variations
        .slice(1)
        .map((variation) => principalVariationSan(chess, variation.principalVariation))
        .filter((line) => line.length > 0);
      const parsedPlayed = parseUciMove(uci);
      const played = chess.move({
        from: parsedPlayed.from,
        to: parsedPlayed.to,
        promotion: parsedPlayed.promotion,
      });
      if (!played) throw new Error(`The saved game contains an illegal move: ${uci}`);

      let evalAfterCp = 0;
      if (chess.isCheckmate()) {
        evalAfterCp = chess.turn() === 'w' ? -10_000 : 10_000;
      } else if (!chess.isGameOver()) {
        const after = await searchPosition(
          engine,
          chess.fen(),
          moveTimeMs,
          input.isCancelled ?? (() => false),
        );
        if (!after) {
          if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');
          throw new Error('Stockfish stopped before analysis completed.');
        }
        evalAfterCp = evaluationForWhite(chess, after);
      }
      if (input.isCancelled?.()) throw new Error('Analysis was cancelled.');

      const afterMoverEval = played.color === 'w' ? evalAfterCp : -evalAfterCp;
      const isEngineBest = uci.toLowerCase() === before.bestMove.toLowerCase();
      const lossCp = isEngineBest ? 0 : Math.max(0, beforeMoverEval - afterMoverEval);
      const classification = classifyReviewMove(lossCp, isEngineBest);
      const evalDeltaCp = evalAfterCp - beforeForWhite;
      const accuracyPercent = calculateMoveAccuracy(beforeForWhite, evalAfterCp, played.color);

      const analyzedMove: ReviewMove = {
        ply: index + 1,
        san: played.san,
        uci,
        color: played.color,
        evalBeforeCp: beforeForWhite,
        evalAfterCp,
        evalDeltaCp,
        lossCp,
        accuracyPercent,
        classification,
        criticalMoment: isCriticalReviewMoment(beforeForWhite, evalAfterCp),
        bestMoveUci: before.bestMove,
        bestMoveSan: bestMove.san,
        principalVariation: pvSan,
        alternativeLines,
      };
      moves.push(analyzedMove);
      input.onMove?.(analyzedMove, index + 1, total, [...moves]);
      input.onProgress?.(index + 1, total);
    }

    const counts: Record<ReviewClassification, number> = {
      best: 0,
      excellent: 0,
      good: 0,
      inaccuracy: 0,
      mistake: 0,
      blunder: 0,
    };
    for (const move of moves) counts[move.classification] += 1;

    const whiteAccuracy = averageAccuracy(
      moves.filter((move) => move.color === 'w').map((move) => move.accuracyPercent),
    );
    const blackAccuracy = averageAccuracy(
      moves.filter((move) => move.color === 'b').map((move) => move.accuracyPercent),
    );

    return {
      status: 'complete',
      sourceMoveSignature: createMoveSignature(input.uciMoves, initialFen),
      mode,
      analyzedAt: new Date().toISOString(),
      analyzedPlyCount: moves.length,
      accuracy: calculateOverallAccuracy(whiteAccuracy, blackAccuracy),
      whiteAccuracy,
      blackAccuracy,
      counts,
      moves,
    };
  } catch (error) {
    discardEngine = !(error instanceof Error && error.message === 'Analysis was cancelled.');
    throw error;
  } finally {
    lease.release(discardEngine);
  }
}
