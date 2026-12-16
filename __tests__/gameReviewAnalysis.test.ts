jest.mock('../src/lib/chess/stockfishClient', () => ({
  ...jest.requireActual('../src/lib/chess/stockfishClient'),
  acquireDedicatedStockfishClient: jest.fn(),
}));

import { Chess } from 'chess.js';
import {
  analyzeReviewPosition,
  analyzeGameReview,
  classifyReviewMove,
  parseUciMove,
  type ReviewMove,
} from '../src/lib/chess/gameReviewAnalysis';
import {
  averageAccuracy,
  calculateMoveAccuracy,
  calculateOverallAccuracy,
  isCriticalReviewMoment,
  winChancePercentFromCp,
} from '../src/lib/chess/gameReviewRules';
import {
  acquireDedicatedStockfishClient,
  StockfishClient,
  type StockfishWorkerFactory,
} from '../src/lib/chess/stockfishClient';

class FakeReviewWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  currentFen = '';
  searchCount = 0;
  private readonly bestMoves: Map<string, string>;
  private readonly alternativeMoves: Map<string, string>;

  constructor(bestMoves: Map<string, string>, alternativeMoves = new Map<string, string>()) {
    this.bestMoves = bestMoves;
    this.alternativeMoves = alternativeMoves;
  }

  postMessage(command: string): void {
    if (command === 'uci') {
      queueMicrotask(() => {
        this.emit('option name UCI_LimitStrength type check default false');
        this.emit('option name UCI_Elo type spin default 1320 min 1320 max 3190');
        this.emit('option name Skill Level type spin default 20 min 0 max 20');
        this.emit('option name Hash type spin default 16 min 1 max 33554432');
        this.emit('option name MultiPV type spin default 1 min 1 max 500');
        this.emit('uciok');
      });
    } else if (command === 'isready') {
      queueMicrotask(() => this.emit('readyok'));
    } else if (command.startsWith('position fen ')) {
      this.currentFen = command.slice('position fen '.length);
    } else if (command.startsWith('go ')) {
      this.searchCount += 1;
      const bestMove = this.bestMoves.get(this.currentFen) ?? 'g1f3';
      queueMicrotask(() => {
        this.emit(`info depth 8 multipv 1 score cp 0 pv ${bestMove}`);
        const alternativeMove = this.alternativeMoves.get(this.currentFen);
        if (alternativeMove) {
          this.emit(`info depth 8 multipv 2 score cp 5 pv ${alternativeMove}`);
        }
        this.emit(`bestmove ${bestMove}`);
      });
    }
  }

  terminate(): void {}

  private emit(line: string): void {
    this.onmessage?.(new MessageEvent('message', { data: line }));
  }
}

describe('game review move analysis', () => {
  beforeEach(() => {
    jest.mocked(acquireDedicatedStockfishClient).mockReset();
  });

  it('uses engine-loss thresholds to classify moves consistently', () => {
    expect(classifyReviewMove(0, true)).toBe('best');
    expect(classifyReviewMove(0)).toBe('excellent');
    expect(classifyReviewMove(20)).toBe('excellent');
    expect(classifyReviewMove(21)).toBe('good');
    expect(classifyReviewMove(50)).toBe('good');
    expect(classifyReviewMove(51)).toBe('inaccuracy');
    expect(classifyReviewMove(100)).toBe('inaccuracy');
    expect(classifyReviewMove(101)).toBe('mistake');
    expect(classifyReviewMove(300)).toBe('mistake');
    expect(classifyReviewMove(301)).toBe('blunder');
  });

  it('maps evaluations to winning chances and calculates position-aware move accuracy', () => {
    expect(winChancePercentFromCp(0)).toBe(50);
    expect(winChancePercentFromCp(100)).toBeCloseTo(59.1, 0);
    expect(winChancePercentFromCp(1000)).toBeCloseTo(97.5, 0);
    expect(winChancePercentFromCp(-1000)).toBeCloseTo(2.5, 0);
    expect(calculateMoveAccuracy(0, 0, 'w')).toBe(100);
    expect(calculateMoveAccuracy(100, -100, 'w'))
    .toBe(calculateMoveAccuracy(-100, 100, 'b'));
  });

  it('averages per-move accuracy and computes critical-moment thresholds', () => {
    expect(averageAccuracy([])).toBeNull();
    expect(averageAccuracy([80, 100])).toBe(90);
    expect(() => averageAccuracy([101])).toThrow('Move accuracy values');
    expect(calculateOverallAccuracy(90, 80)).toBe(85);
    expect(isCriticalReviewMoment(0, 175)).toBe(true);
    expect(isCriticalReviewMoment(0, 174)).toBe(false);
  });

  it('rejects malformed UCI moves', () => {
    expect(parseUciMove('e2e4')).toEqual({ from: 'e2', to: 'e4', promotion: undefined });
    expect(() => parseUciMove('not-a-move')).toThrow('Invalid UCI move');
  });

  it('analyzes imported games from their PGN starting FEN', async () => {
    const initialFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const afterMove = new Chess(initialFen);
    afterMove.move('c5');
    const worker = new FakeReviewWorker(new Map([
      [initialFen, 'c7c5'],
      [afterMove.fen(), 'g8f6'],
    ]));
    jest.mocked(acquireDedicatedStockfishClient).mockResolvedValue({
      client: new StockfishClient(() => worker),
      release: jest.fn(),
    });

    const result = await analyzeGameReview({
      initialFen,
      uciMoves: ['c7c5'],
    });

    expect(result.moves[0]).toMatchObject({
      san: 'c5',
      color: 'b',
      bestMoveSan: 'c5',
    });
    expect(result.analyzedPlyCount).toBe(1);
  });

  it('returns a legal best move and alternative lines for a custom FEN position', async () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const worker = new FakeReviewWorker(
      new Map([[fen, 'd2d4']]),
      new Map([[fen, 'g1f3']]),
    );
    jest.mocked(acquireDedicatedStockfishClient).mockResolvedValue({
      client: new StockfishClient(() => worker),
      release: jest.fn(),
    });

    const result = await analyzeReviewPosition({ fen });

    expect(result).toMatchObject({
      fen,
      evalWhiteCp: 0,
      bestMoveUci: 'd2d4',
      bestMoveSan: 'd4',
      principalVariation: ['d4'],
      alternativeLines: [['Nf3']],
      gameOver: false,
    });
  });

  it('emits completed plies progressively and resumes from a verified partial prefix', async () => {
    const opening = new Chess();
    const initialFen = opening.fen();
    opening.move('e4');
    const afterE4Fen = opening.fen();
    opening.move('e5');
    const afterE5Fen = opening.fen();
    const worker = new FakeReviewWorker(new Map([
      [initialFen, 'e2e4'],
      [afterE4Fen, 'e7e5'],
      [afterE5Fen, 'g1f3'],
    ]), new Map([[initialFen, 'd2d4']]));
    const workerFactory: StockfishWorkerFactory = () => worker;
    jest.mocked(acquireDedicatedStockfishClient).mockResolvedValue({
      client: new StockfishClient(workerFactory),
      release: jest.fn(),
    });

    const completedMoves: ReviewMove[] = [];
    const result = await analyzeGameReview({
      uciMoves: ['e2e4', 'e7e5'],
      onMove: (move) => completedMoves.push(move),
    });

    expect(result.status).toBe('complete');
    expect(result.analyzedPlyCount).toBe(2);
    expect(completedMoves.map(({ ply }) => ply)).toEqual([1, 2]);
    expect(worker.searchCount).toBe(3);
    expect(result.moves[0].classification).toBe('best');
    expect(result.moves[0].alternativeLines).toEqual([['d4']]);
    expect(result.whiteAccuracy).toBe(100);
    expect(result.blackAccuracy).toBe(100);

    worker.searchCount = 0;
    const resumed = await analyzeGameReview({
      uciMoves: ['e2e4', 'e7e5'],
      initialMoves: result.moves.slice(0, 1),
    });
    expect(resumed.moves.map(({ ply }) => ply)).toEqual([1, 2]);
    expect(worker.searchCount).toBe(0);
  });

  it('rejects a partial prefix that does not match the saved game before acquiring an engine', async () => {
    await expect(analyzeGameReview({
      uciMoves: ['e2e4'],
      initialMoves: [{
        ply: 1,
        san: 'd4',
        uci: 'd2d4',
        color: 'w',
        evalBeforeCp: 0,
        evalAfterCp: 0,
        evalDeltaCp: 0,
        lossCp: 0,
        accuracyPercent: 100,
        criticalMoment: false,
        classification: 'best',
        bestMoveUci: 'd2d4',
        bestMoveSan: 'd4',
        principalVariation: ['d4'],
        alternativeLines: [],
      }],
    })).rejects.toThrow('Saved partial analysis does not match this game.');
    expect(acquireDedicatedStockfishClient).not.toHaveBeenCalled();
  });
});
