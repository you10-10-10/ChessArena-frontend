'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Download,
  Pause,
  Play,
  Upload,
  X,
} from 'lucide-react';
import { Chess } from 'chess.js';
import ChessBoard from '@/components/ChessBoard';
import { GameEngine } from '@/lib/chess/game';
import {
  analyzeGameReview,
  analyzeReviewPosition,
  parseUciMove,
  type GameReviewResult,
  type ReviewMove,
  type ReviewPositionAnalysis,
} from '@/lib/chess/gameReviewAnalysis';
import {
  PgnImportError,
  parsePgnCollection,
  type ImportedPgnGame,
} from '@/lib/chess/importedPgn';
import { createGamePgn } from '@/lib/chess/gamePgn';
import { winChancePercentFromCp } from '@/lib/chess/gameReviewRules';
import type { StockfishProgress } from '@/lib/chess/stockfishClient';
import { useI18n } from '@/lib/i18n/context';

interface AnalysisToken {
  id: number;
  cancelled: boolean;
}

interface SelectedVariation {
  fen: string;
  moves: string[];
  step: number;
}

const CLASSIFICATION_KEYS: Record<ReviewMove['classification'], string> = {
  best: 'reviewClassBest',
  excellent: 'reviewClassExcellent',
  good: 'reviewClassGood',
  inaccuracy: 'reviewClassInaccuracy',
  mistake: 'reviewClassMistake',
  blunder: 'reviewClassBlunder',
};

const CLASSIFICATION_STYLES: Record<ReviewMove['classification'], string> = {
  best: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  excellent: 'border-green-500/40 bg-green-500/10 text-green-300',
  good: 'border-lime-500/40 bg-lime-500/10 text-lime-300',
  inaccuracy: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-200',
  mistake: 'border-orange-500/40 bg-orange-500/10 text-orange-200',
  blunder: 'border-red-500/40 bg-red-500/10 text-red-300',
};

function buildEngineAt(
  initialFen: string,
  moves: readonly string[],
): GameEngine | null {
  try {
    const engine = new GameEngine(initialFen);
    for (const san of moves) {
      if (!engine.move(san).success) return null;
    }
    return engine;
  } catch {
    return null;
  }
}

function formatEvaluation(value: number): string {
  if (Math.abs(value) >= 9900) return value > 0 ? '+M' : '−M';
  return `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}

function translateError(error: unknown, t: (key: string) => string): string {
  if (error instanceof PgnImportError) {
    if (error.code === 'too-large') return t('analysisPgnTooLarge');
    if (error.code === 'too-many-games') return t('analysisTooManyGames');
    return t('analysisInvalidPgn');
  }
  return t('analysisInvalidPgn');
}

export default function LocalAnalysisPage() {
  const { t } = useI18n();
  const [pgnText, setPgnText] = useState('');
  const [fenText, setFenText] = useState('');
  const [games, setGames] = useState<ImportedPgnGame[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [mode, setMode] = useState<'quick' | 'deep'>('quick');
  const [review, setReview] = useState<GameReviewResult | null>(null);
  const [partialMoves, setPartialMoves] = useState<ReviewMove[]>([]);
  const [positionReport, setPositionReport] = useState<ReviewPositionAnalysis | null>(null);
  const [positionMoves, setPositionMoves] = useState<string[]>([]);
  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(900);
  const [analyzing, setAnalyzing] = useState(false);
  const [positionAnalyzing, setPositionAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState({ completed: 0, total: 0 });
  const [engineProgress, setEngineProgress] = useState<StockfishProgress | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [variation, setVariation] = useState<SelectedVariation | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(false);
  const tokenIdRef = useRef(0);
  const activeTokenRef = useRef<AnalysisToken | null>(null);
  const engineQueueRef = useRef<Promise<void>>(Promise.resolve());
  const partialMovesRef = useRef<ReviewMove[]>([]);

  const game = games.find((item) => item.id === selectedId) ?? null;
  const shownMoves = review?.moves ?? partialMoves;
  const currentMove = shownMoves.find((move) => move.ply === ply) ?? null;
  const positionOnly = Boolean(game && game.uciMoves.length === 0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      tokenIdRef.current += 1;
      if (activeTokenRef.current) activeTokenRef.current.cancelled = true;
      activeTokenRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!playing || !game || positionOnly) return;
    if (ply >= game.sanMoves.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setPly((value) => value + 1), replaySpeed);
    return () => window.clearTimeout(timer);
  }, [game, ply, playing, positionOnly, replaySpeed]);

  const cancelActiveAnalysis = () => {
    tokenIdRef.current += 1;
    if (activeTokenRef.current) activeTokenRef.current.cancelled = true;
    activeTokenRef.current = null;
    setAnalyzing(false);
    setPositionAnalyzing(false);
    setEngineProgress(null);
  };

  const resetForGame = (nextGame: ImportedPgnGame) => {
    cancelActiveAnalysis();
    setSelectedId(nextGame.id);
    setReview(null);
    setPartialMoves([]);
    partialMovesRef.current = [];
    setPositionReport(null);
    setPositionMoves([]);
    setAnalysisProgress({ completed: 0, total: nextGame.uciMoves.length });
    setPly(0);
    setPlaying(false);
    setVariation(null);
    setError('');
    setNotice('');
  };

  const appendGames = (newGames: ImportedPgnGame[]) => {
    if (games.length + newGames.length > 100) {
      setError(t('analysisTooManyGames'));
      return;
    }
    const batch = Date.now();
    const uniqueGames = newGames.map((item, index) => ({
      ...item,
      id: `${batch}-${index}-${item.id}`,
    }));
    setGames((current) => [...current, ...uniqueGames]);
    if (uniqueGames[0]) resetForGame(uniqueGames[0]);
  };

  const importPgnText = () => {
    setError('');
    setNotice('');
    try {
      appendGames(parsePgnCollection(pgnText));
    } catch (importError) {
      setError(translateError(importError, t));
    }
  };

  const importPgnFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    setNotice('');
    try {
      const selectedFiles = Array.from(files);
      if (
        selectedFiles.length > 20
        || selectedFiles.some((file) => file.size > 2_000_000)
        || selectedFiles.reduce((total, file) => total + file.size, 0) > 4_000_000
      ) {
        setError(t('analysisPgnTooLarge'));
        return;
      }
      const fileGames = await Promise.all(selectedFiles.map(async (file) =>
        parsePgnCollection(await file.text(), file.name),
      ));
      appendGames(fileGames.flat());
    } catch (importError) {
      setError(translateError(importError, t));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const loadFen = () => {
    setError('');
    setNotice('');
    if (games.length >= 100) {
      setError(t('analysisTooManyGames'));
      return;
    }
    try {
      const initialFen = new Chess(fenText.trim()).fen();
      const nextGame: ImportedPgnGame = {
        id: `fen-${Date.now()}`,
        sourceName: t('analysisCustomPosition'),
        event: '',
        white: '',
        black: '',
        result: null,
        initialFen,
        sanMoves: [],
        uciMoves: [],
      };
      setGames((current) => [...current, nextGame]);
      resetForGame(nextGame);
    } catch {
      setError(t('analysisInvalidFen'));
    }
  };

  const selectGame = (id: string) => {
    const nextGame = games.find((item) => item.id === id);
    if (nextGame) resetForGame(nextGame);
  };

  const newToken = (): AnalysisToken => {
    if (activeTokenRef.current) activeTokenRef.current.cancelled = true;
    const token = { id: ++tokenIdRef.current, cancelled: false };
    activeTokenRef.current = token;
    return token;
  };

  const analyzeCurrentPosition = (fen: string) => {
    const token = newToken();
    setError('');
    setNotice('');
    setVariation(null);
    setPositionAnalyzing(true);
    setPositionReport(null);
    setEngineProgress(null);

    const task = engineQueueRef.current.catch(() => undefined).then(async () => {
      if (token.cancelled || !mountedRef.current) return;
      try {
        const report = await analyzeReviewPosition({
          fen,
          mode,
          onEngineProgress: (progress) => {
            if (mountedRef.current && activeTokenRef.current === token) setEngineProgress(progress);
          },
          isCancelled: () => token.cancelled || !mountedRef.current,
        });
        if (mountedRef.current && activeTokenRef.current === token) setPositionReport(report);
      } catch {
        if (mountedRef.current && activeTokenRef.current === token && !token.cancelled) {
          setError(t('reviewAnalysisFailed'));
        }
      } finally {
        if (mountedRef.current && activeTokenRef.current === token) {
          activeTokenRef.current = null;
          setPositionAnalyzing(false);
          setEngineProgress(null);
        }
      }
    });
    engineQueueRef.current = task;
  };

  const startAnalysis = () => {
    if (!game || analyzing || positionAnalyzing) return;
    if (game.uciMoves.length === 0) {
      const currentFen = positionEngine?.fen ?? game.initialFen;
      analyzeCurrentPosition(currentFen);
      return;
    }

    const token = newToken();
    setError('');
    setNotice('');
    setVariation(null);
    setAnalyzing(true);
    setReview(null);
    partialMovesRef.current = [...partialMoves];
    setAnalysisProgress({ completed: partialMoves.length, total: game.uciMoves.length });
    setEngineProgress(null);

    const task = engineQueueRef.current.catch(() => undefined).then(async () => {
      if (token.cancelled || !mountedRef.current) return;
      try {
        const result = await analyzeGameReview({
          initialFen: game.initialFen,
          uciMoves: game.uciMoves,
          mode,
          initialMoves: partialMovesRef.current,
          onProgress: (completed, total) => {
            if (mountedRef.current && activeTokenRef.current === token) {
              setAnalysisProgress({ completed, total });
            }
          },
          onMove: (_move, completed, total, moves) => {
            if (!mountedRef.current || activeTokenRef.current !== token) return;
            partialMovesRef.current = [...moves];
            setPartialMoves(partialMovesRef.current);
            setAnalysisProgress({ completed, total });
          },
          onEngineProgress: (progress) => {
            if (mountedRef.current && activeTokenRef.current === token) setEngineProgress(progress);
          },
          isCancelled: () => token.cancelled || !mountedRef.current,
        });
        if (mountedRef.current && activeTokenRef.current === token) {
          setReview(result);
          setPartialMoves([]);
          partialMovesRef.current = [];
          setPly(0);
        }
      } catch {
        if (mountedRef.current && activeTokenRef.current === token && !token.cancelled) {
          setError(t('reviewAnalysisFailed'));
        }
      } finally {
        if (mountedRef.current && activeTokenRef.current === token) {
          activeTokenRef.current = null;
          setAnalyzing(false);
          setEngineProgress(null);
        }
      }
    });
    engineQueueRef.current = task;
  };

  const cancelAnalysis = () => {
    cancelActiveAnalysis();
  };

  const updatePositionAfterMove = () => {
    if (!positionEngine) return;
    setPositionMoves(positionEngine.moveHistory.map((move) => move.move));
    analyzeCurrentPosition(positionEngine.fen);
  };

  const replayEngine = useMemo(() => {
    if (!game || game.uciMoves.length === 0) return null;
    return buildEngineAt(game.initialFen, game.sanMoves.slice(0, ply));
  }, [game, ply]);

  const positionEngine = useMemo(() => {
    if (!game || game.uciMoves.length > 0) return null;
    try {
      return new GameEngine(game.initialFen);
    } catch {
      return null;
    }
  }, [game]);

  const variationEngine = useMemo(() => {
    if (!variation) return null;
    return buildEngineAt(variation.fen, variation.moves.slice(0, variation.step));
  }, [variation]);

  const boardEngine = variationEngine ?? replayEngine ?? positionEngine;
  const positionOnlyEvaluation = positionOnly ? positionReport?.evalWhiteCp ?? null : null;
  const reviewEvaluation = ply === 0
    ? shownMoves[0]?.evalBeforeCp ?? null
    : shownMoves.find((move) => move.ply === ply)?.evalAfterCp ?? null;
  const evaluation = positionOnly ? positionOnlyEvaluation : reviewEvaluation;
  const whiteChance = evaluation === null ? 50 : winChancePercentFromCp(evaluation);
  const graphValues = shownMoves.length > 0
    ? [shownMoves[0].evalBeforeCp, ...shownMoves.map((move) => move.evalAfterCp)]
    : [];
  const graphWidth = 720;
  const graphHeight = 150;
  const graphPoints = graphValues.map((value, index) => {
    const x = graphValues.length <= 1 ? graphWidth / 2 : index / (graphValues.length - 1) * graphWidth;
    const y = graphHeight / 2 - Math.max(-1000, Math.min(1000, value)) / 1000 * graphHeight * 0.42;
    return `${x},${y}`;
  }).join(' ');
  const currentGraphPly = Math.min(ply, Math.max(0, graphValues.length - 1));
  const currentGraphX = graphValues.length <= 1
    ? graphWidth / 2
    : currentGraphPly / (graphValues.length - 1) * graphWidth;

  const showVariation = (fen: string, moves: string[]) => {
    setPlaying(false);
    setVariation({ fen, moves, step: 0 });
  };

  const currentVariationLines = positionOnly && positionReport
    ? [positionReport.principalVariation, ...positionReport.alternativeLines]
      .filter((line) => line.length > 0)
    : currentMove
      ? [currentMove.principalVariation, ...currentMove.alternativeLines]
        .filter((line) => line.length > 0)
      : [];
  const variationBaseFen = positionOnly
    ? positionReport?.fen
    : game && currentMove
      ? buildEngineAt(
          game.initialFen,
          game.sanMoves.slice(0, Math.max(0, currentMove.ply - 1)),
        )?.fen
      : undefined;

  const exportPgn = (): string | null => {
    if (!game) return null;
    const sanMoves = game.uciMoves.length === 0 ? positionMoves : game.sanMoves;
    return createGamePgn(sanMoves, {
      white: game.white || t('reviewWhite'),
      black: game.black || t('reviewBlack'),
      result: game.result,
      initialFen: game.initialFen,
    });
  };

  const downloadPgn = () => {
    try {
      const pgn = exportPgn();
      if (!game || pgn === null) return;
      const objectUrl = URL.createObjectURL(
        new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `chessarena-analysis-${game.id}.pgn`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setError('');
    } catch {
      setError(t('reviewPgnExportFailed'));
    }
  };

  const copyPgn = async () => {
    try {
      const pgn = exportPgn();
      if (pgn === null) return;
      await navigator.clipboard.writeText(pgn);
      setNotice(t('analysisPgnCopied'));
      setError('');
    } catch {
      setError(t('analysisPgnCopyFailed'));
    }
  };

  return (
    <main className="mx-auto max-w-7xl text-text-primary">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">{t('analysisTitle')}</h1>
        <p className="mt-2 max-w-3xl text-sm text-text-secondary">{t('analysisDescription')}</p>
      </header>

      <section className="mb-6 grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-5">
          <label htmlFor="analysis-pgn" className="mb-2 block text-sm font-bold">{t('analysisPastePgn')}</label>
          <textarea
            id="analysis-pgn"
            value={pgnText}
            onChange={(event) => setPgnText(event.target.value)}
            placeholder={t('analysisPgnPlaceholder')}
            rows={5}
            maxLength={2_000_000}
            className="w-full resize-y rounded-xl border border-text-secondary/20 bg-background-tertiary p-3 font-mono text-xs text-text-primary outline-none focus:border-accent"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={importPgnText}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white"
            >
              <Upload className="h-4 w-4" />
              {t('analysisImportPgn')}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-xl border border-text-secondary/20 px-4 py-2.5 text-sm font-semibold"
            >
              {t('analysisImportFiles')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pgn,.txt,text/plain"
              multiple
              aria-label={t('analysisImportFiles')}
              className="sr-only"
              onChange={(event) => void importPgnFiles(event.target.files)}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-5">
          <label htmlFor="analysis-fen" className="mb-2 block text-sm font-bold">{t('analysisFen')}</label>
          <textarea
            id="analysis-fen"
            value={fenText}
            onChange={(event) => setFenText(event.target.value)}
            placeholder={t('analysisFenPlaceholder')}
            rows={3}
            className="w-full resize-y rounded-xl border border-text-secondary/20 bg-background-tertiary p-3 font-mono text-xs text-text-primary outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={loadFen}
            className="mt-3 rounded-xl border border-text-secondary/20 px-4 py-2.5 text-sm font-semibold"
          >
            {t('analysisLoadFen')}
          </button>
        </div>
      </section>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</p>}

      {games.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-text-secondary/20 p-8 text-center text-sm text-text-secondary">
          {t('analysisNoGames')}
        </p>
      ) : (
        <>
          <section className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="analysis-game" className="mb-2 block text-xs font-semibold text-text-secondary">
                {t('analysisSelectGame')} · {t('analysisLoadedGames').replace('{count}', String(games.length))}
              </label>
              <select
                id="analysis-game"
                value={selectedId}
                onChange={(event) => selectGame(event.target.value)}
                className="w-full rounded-xl border border-text-secondary/20 bg-background-tertiary px-3 py-2.5 text-sm"
              >
                {games.map((item, index) => (
                  <option key={item.id} value={item.id}>
                    {item.event || item.sourceName || `${t('analysisGameReady')} ${index + 1}`}
                    {' · '}
                    {item.white || t('reviewWhite')} – {item.black || t('reviewBlack')}
                  </option>
                ))}
              </select>
            </div>
            {game && (
              <div className="flex flex-wrap gap-2">
                <label className="sr-only" htmlFor="analysis-mode">{t('reviewAnalysisLevel')}</label>
                <select
                  id="analysis-mode"
                  value={mode}
                  onChange={(event) => {
                    setMode(event.target.value as 'quick' | 'deep');
                    setReview(null);
                    setPartialMoves([]);
                    partialMovesRef.current = [];
                    setPositionReport(null);
                    setAnalysisProgress({ completed: 0, total: game.uciMoves.length });
                  }}
                  disabled={analyzing || positionAnalyzing}
                  className="rounded-xl border border-text-secondary/20 bg-background-tertiary px-3 py-2.5 text-sm"
                >
                  <option value="quick">{t('reviewQuick')}</option>
                  <option value="deep">{t('reviewDeep')}</option>
                </select>
                <button
                  type="button"
                  onClick={startAnalysis}
                  disabled={analyzing || positionAnalyzing}
                  className="rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {t('analysisAnalyze')}
                </button>
                {(analyzing || positionAnalyzing) && (
                  <button
                    type="button"
                    onClick={cancelAnalysis}
                    className="inline-flex items-center gap-2 rounded-xl border border-red-500/40 px-4 py-2.5 text-sm font-semibold text-red-300"
                  >
                    <X className="h-4 w-4" />
                    {t('analysisCancel')}
                  </button>
                )}
              </div>
            )}
          </section>

          {game && (
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
              <section className="min-w-0">
                <div
                  className="mb-1 flex h-4 overflow-hidden rounded-full border border-text-secondary/20"
                  role="img"
                  aria-label={evaluation === null
                    ? t('reviewEvaluationUnavailable')
                    : `${t('reviewEvaluation')} ${formatEvaluation(evaluation)} · ${Math.round(whiteChance)}%`}
                >
                  {evaluation === null
                    ? <div className="w-full bg-background-tertiary" />
                    : (
                      <>
                        <div className="bg-white transition-[width]" style={{ width: `${whiteChance}%` }} />
                        <div className="bg-neutral-900 transition-[width]" style={{ width: `${100 - whiteChance}%` }} />
                      </>
                    )}
                </div>
                <p className="mb-3 text-right text-xs text-text-secondary">
                  {evaluation === null
                    ? t('reviewEvaluationUnavailable')
                    : `${t('reviewEvaluation')}: ${formatEvaluation(evaluation)}`}
                </p>

                {boardEngine ? (
                  <ChessBoard
                    key={`${game.id}-${variation ? 'variation' : positionOnly ? 'position' : 'replay'}`}
                    engine={boardEngine}
                    onReset={() => {
                      if (positionOnly) updatePositionAfterMove();
                      else setPly(0);
                    }}
                    onPositionChange={updatePositionAfterMove}
                    onMove={positionOnly ? updatePositionAfterMove : undefined}
                    isWhitePlayer
                    isHotSeat={positionOnly}
                    isInputEnabled={positionOnly && !positionAnalyzing && !variation}
                    initialOrientation={positionOnly && boardEngine.turn === 'b' ? 'black' : 'white'}
                    allowUndo={positionOnly}
                    allowReset={positionOnly}
                    showPlayerInfo={false}
                  />
                ) : (
                  <p role="alert" className="rounded-xl bg-red-500/10 p-4 text-red-300">{t('analysisInvalidFen')}</p>
                )}

                {game.uciMoves.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-text-secondary/15 bg-background-secondary p-3">
                    <button
                      type="button"
                      aria-label={t('reviewPreviousMove')}
                      onClick={() => {
                        setVariation(null);
                        setPly((value) => Math.max(0, value - 1));
                      }}
                      disabled={ply === 0 || Boolean(variation)}
                      className="rounded-xl border border-text-secondary/20 p-2.5 disabled:opacity-40"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label={playing ? t('reviewPauseReplay') : t('reviewPlayReplay')}
                      onClick={() => {
                        if (playing) setPlaying(false);
                        else {
                          if (ply >= game.sanMoves.length) setPly(0);
                          setPlaying(true);
                        }
                      }}
                      disabled={Boolean(variation)}
                      className="grid h-11 w-11 place-items-center rounded-full bg-accent text-white disabled:opacity-40"
                    >
                      {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                    </button>
                    <button
                      type="button"
                      aria-label={t('reviewNextMove')}
                      onClick={() => {
                        setVariation(null);
                        setPly((value) => Math.min(game.sanMoves.length, value + 1));
                      }}
                      disabled={ply >= game.sanMoves.length || Boolean(variation)}
                      className="rounded-xl border border-text-secondary/20 p-2.5 disabled:opacity-40"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={game.sanMoves.length}
                      value={ply}
                      aria-label={t('reviewMovePosition')}
                      onChange={(event) => {
                        setVariation(null);
                        setPly(Number(event.target.value));
                      }}
                      className="min-w-28 flex-1"
                    />
                    <select
                      aria-label={t('reviewReplaySpeed')}
                      value={replaySpeed}
                      onChange={(event) => setReplaySpeed(Number(event.target.value))}
                      className="rounded-lg border border-text-secondary/20 bg-background-tertiary px-2 py-2 text-xs"
                    >
                      <option value={1800}>0.5×</option>
                      <option value={900}>1×</option>
                      <option value={450}>2×</option>
                    </select>
                    <span className="font-mono text-xs text-text-secondary">{ply}/{game.sanMoves.length}</span>
                  </div>
                )}

                {variation && (
                  <div className="mt-3 rounded-xl border border-accent/30 bg-accent/5 p-3">
                    <label className="flex items-center gap-3 text-xs text-text-secondary">
                      <span>{t('analysisLineStep')}</span>
                      <input
                        type="range"
                        min={0}
                        max={variation.moves.length}
                        value={variation.step}
                        onChange={(event) => setVariation({ ...variation, step: Number(event.target.value) })}
                        className="flex-1"
                      />
                      <span className="font-mono">{variation.step}/{variation.moves.length}</span>
                    </label>
                    <p className="mt-2 font-mono text-xs">{variation.moves.join(' ')}</p>
                    <button
                      type="button"
                      onClick={() => setVariation(null)}
                      className="mt-2 text-xs font-semibold text-accent-light"
                    >
                      {t('analysisReturnToGame')}
                    </button>
                  </div>
                )}

                {game.uciMoves.length > 0 && (
                  <div className="mt-4 max-h-56 overflow-y-auto rounded-2xl border border-text-secondary/15 bg-background-secondary p-3">
                    <div className="flex flex-wrap gap-2">
                      {game.sanMoves.map((san, index) => {
                        const move = shownMoves[index];
                        return (
                          <button
                            key={`${game.id}-${index}`}
                            type="button"
                            onClick={() => {
                              setPlaying(false);
                              setVariation(null);
                              setPly(index + 1);
                            }}
                            aria-current={ply === index + 1 ? 'step' : undefined}
                            className={`rounded-lg border px-2 py-1 font-mono text-xs ${
                              move ? CLASSIFICATION_STYLES[move.classification]
                                : ply === index + 1 ? 'border-accent bg-accent/10 text-accent-light'
                                  : 'border-text-secondary/10 text-text-secondary'
                            }`}
                          >
                            {index % 2 === 0 && `${Math.floor(index / 2) + 1}.`}{san}
                            {move?.criticalMoment && <span className="ms-1" aria-label={t('analysisCritical')}>●</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              <aside className="space-y-4">
                {(analyzing || positionAnalyzing) && (
                  <p role="status" className="rounded-xl border border-accent/20 bg-accent/5 p-3 text-sm text-text-secondary">
                    {game.uciMoves.length === 0
                      ? t('analysisAnalyzingPosition')
                      : t('analysisProgress')
                        .replace('{completed}', String(analysisProgress.completed))
                        .replace('{total}', String(analysisProgress.total))}
                    {engineProgress?.phase === 'download' && engineProgress.totalBytes
                      ? ` · ${Math.floor(engineProgress.loadedBytes / engineProgress.totalBytes * 100)}%`
                      : ''}
                  </p>
                )}
                {positionOnly && positionReport && (
                  <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
                    <h2 className="font-bold">{t('analysisPositionOnly')}</h2>
                    <p className="mt-3 text-sm text-text-secondary">
                      {t('reviewEvaluation')}: <span className="font-mono text-text-primary">{formatEvaluation(positionReport.evalWhiteCp)}</span>
                    </p>
                    {positionReport.bestMoveSan && (
                      <p className="mt-2 text-sm text-text-secondary">
                        {t('analysisRecommendedMove')}: <span className="font-mono font-bold text-emerald-300">{positionReport.bestMoveSan}</span>
                      </p>
                    )}
                    {currentVariationLines.map((line, index) => (
                      <button
                        key={`${line.join('-')}-${index}`}
                        type="button"
                        onClick={() => showVariation(positionReport.fen, line)}
                        className="mt-3 block w-full rounded-lg border border-text-secondary/10 px-3 py-2 text-start font-mono text-xs hover:border-accent/40"
                      >
                        {index === 0
                          ? t('analysisExploreBest')
                          : t('analysisExploreAlternative').replace('{number}', String(index))}
                        <span className="ms-2 text-text-secondary">{line.join(' ')}</span>
                      </button>
                    ))}
                  </section>
                )}

                {currentMove && (
                  <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-bold">{t('analysisMoveReview')}</h2>
                      <span className={`rounded-lg border px-2 py-1 text-xs font-bold ${CLASSIFICATION_STYLES[currentMove.classification]}`}>
                        {t(CLASSIFICATION_KEYS[currentMove.classification])}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-text-secondary/10 p-2">
                        <p className="text-xs text-text-secondary">{t('analysisPlayedMove')}</p>
                        <p className="font-mono font-bold">{currentMove.san}</p>
                      </div>
                      <div className="rounded-lg border border-emerald-500/20 p-2">
                        <p className="text-xs text-text-secondary">{t('analysisRecommendedMove')}</p>
                        <p className="font-mono font-bold text-emerald-300">{currentMove.bestMoveSan}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-text-secondary">
                      {t('reviewEvaluation')}: {formatEvaluation(currentMove.evalBeforeCp)} → {formatEvaluation(currentMove.evalAfterCp)}
                      {' · '}{t('reviewLossEstimate').replace('{loss}', String(Math.round(currentMove.lossCp)))}
                    </p>
                    <p className="mt-3 text-sm leading-6 text-text-secondary">
                      {t('reviewCoachLine')
                        .replace('{played}', currentMove.san)
                        .replace('{before}', formatEvaluation(currentMove.evalBeforeCp))
                        .replace('{after}', formatEvaluation(currentMove.evalAfterCp))
                        .replace('{delta}', formatEvaluation(currentMove.evalDeltaCp))
                        .replace('{loss}', String(Math.round(currentMove.lossCp)))
                        .replace('{best}', currentMove.bestMoveSan)
                        .replace('{line}', currentMove.principalVariation.join(' ') || t('reviewNoLine'))}
                    </p>
                    {currentMove.criticalMoment && (
                      <p className="mt-2 text-xs font-semibold text-amber-300">{t('analysisCritical')}</p>
                    )}
                    {variationBaseFen && currentVariationLines.map((line, index) => (
                      <button
                        key={`${currentMove.ply}-${line.join('-')}-${index}`}
                        type="button"
                        onClick={() => showVariation(variationBaseFen, line)}
                        className="mt-3 block w-full rounded-lg border border-text-secondary/10 px-3 py-2 text-start font-mono text-xs hover:border-accent/40"
                      >
                        <span className="font-sans font-semibold">
                          {index === 0
                            ? t('analysisExploreBest')
                            : t('analysisExploreAlternative').replace('{number}', String(index))}
                        </span>
                        <span className="ms-2 text-text-secondary">{line.join(' ')}</span>
                      </button>
                    ))}
                  </section>
                )}

                {review && (
                  <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
                    <h2 className="font-bold">{t('reviewAccuracy')} · {review.accuracy}%</h2>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                      <p>{t('reviewWhite')}: {review.whiteAccuracy === null ? '—' : `${review.whiteAccuracy}%`}</p>
                      <p>{t('reviewBlack')}: {review.blackAccuracy === null ? '—' : `${review.blackAccuracy}%`}</p>
                    </div>
                  </section>
                )}

                {shownMoves.length > 0 && (
                  <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
                    <h2 className="mb-3 font-bold">{t('reviewEvaluation')}</h2>
                    <svg
                      viewBox={`0 0 ${graphWidth} ${graphHeight}`}
                      preserveAspectRatio="none"
                      className="h-36 w-full cursor-crosshair touch-pan-y"
                      role="slider"
                      aria-label={t('reviewEvaluationGraph')}
                      aria-valuemin={0}
                      aria-valuemax={graphValues.length - 1}
                      aria-valuenow={currentGraphPly}
                      tabIndex={0}
                      onClick={(event) => {
                        const bounds = event.currentTarget.getBoundingClientRect();
                        if (!bounds.width) return;
                        const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
                        setVariation(null);
                        setPly(Math.round(ratio * (graphValues.length - 1)));
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowLeft') setPly((value) => Math.max(0, value - 1));
                        if (event.key === 'ArrowRight') setPly((value) => Math.min(game.sanMoves.length, value + 1));
                      }}
                    >
                      <rect width={graphWidth} height={graphHeight} fill="transparent" />
                      <line x1="0" y1={graphHeight / 2} x2={graphWidth} y2={graphHeight / 2} stroke="currentColor" opacity="0.2" />
                      <polyline points={graphPoints} fill="none" stroke="#56a0ff" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                      <line x1={currentGraphX} y1="0" x2={currentGraphX} y2={graphHeight} stroke="currentColor" strokeDasharray="4 4" opacity="0.6" />
                    </svg>
                    {review && (
                      <p className="text-xs text-text-secondary">
                        {analysisProgress.completed || review.analyzedPlyCount}/{game.uciMoves.length}
                      </p>
                    )}
                  </section>
                )}

                <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
                  <h2 className="font-bold">{t('analysisPgnActions')}</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={downloadPgn}
                      className="inline-flex items-center gap-2 rounded-lg border border-text-secondary/20 px-3 py-2 text-xs font-semibold"
                    >
                      <Download className="h-4 w-4" /> {t('analysisDownloadPgn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPgn()}
                      className="inline-flex items-center gap-2 rounded-lg border border-text-secondary/20 px-3 py-2 text-xs font-semibold"
                    >
                      <Clipboard className="h-4 w-4" /> {t('analysisCopyPgn')}
                    </button>
                  </div>
                </section>
              </aside>
            </div>
          )}
        </>
      )}
    </main>
  );
}
