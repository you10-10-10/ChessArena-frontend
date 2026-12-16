'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Chess } from 'chess.js';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import ChessBoard from '@/components/ChessBoard';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/context';
import { createGame, type GameEngine } from '@/lib/chess/game';
import { createGamePgn } from '@/lib/chess/gamePgn';
import {
  analyzeGameReview,
  parseUciMove,
  type GameReviewResult,
  type ReviewMove,
  type ReviewClassification,
} from '@/lib/chess/gameReviewAnalysis';
import { winChancePercentFromCp } from '@/lib/chess/gameReviewRules';
import type { StockfishProgress } from '@/lib/chess/stockfishClient';
import ReviewMistakePractice from './ReviewMistakePractice';

interface CompletedGame {
  id: string;
  status: 'completed';
  result: string | null;
  moves: string[];
  fen: string;
  whiteUsername: string;
  blackUsername: string;
  whiteRating: number;
  blackRating: number;
  whitePlayerId: string;
  blackPlayerId: string;
}

interface PartialReviewCache {
  status: 'partial';
  sourceMoveSignature: string;
  mode: 'quick' | 'deep';
  analyzedPlyCount: number;
  moves: ReviewMove[];
}

const REVIEW_CLASSIFICATIONS: ReviewClassification[] = [
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];

const CLASSIFICATION_TRANSLATION_KEYS: Record<ReviewClassification, string> = {
  best: 'reviewClassBest',
  excellent: 'reviewClassExcellent',
  good: 'reviewClassGood',
  inaccuracy: 'reviewClassInaccuracy',
  mistake: 'reviewClassMistake',
  blunder: 'reviewClassBlunder',
};

const ERROR_TRANSLATION_KEYS: Record<string, string> = {
  'Invalid game URL.': 'reviewInvalidGameUrl',
  'Sign in to review this game.': 'reviewSignIn',
  'Unable to load game.': 'reviewLoadFailure',
  'Unable to load game review.': 'reviewLoadFailure',
  'Only completed games can be reviewed.': 'reviewCompletedOnly',
};

function translatedTemplate(
  translate: (key: string) => string,
  key: string,
  values: Record<string, string>,
): string {
  return translate(key).replace(/\{(\w+)\}/g, (_match, name: string) => values[name] ?? '');
}

function signedCentipawns(value: number): string {
  const rounded = Math.round(value);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}

function formatEvaluation(value: number): string {
  if (Math.abs(value) >= 9900) return value > 0 ? '+M' : '−M';
  return `${value > 0 ? '+' : ''}${(value / 100).toFixed(2)}`;
}

function createMoveSignature(sanMoves: readonly string[]): string {
  let hash = 2166136261;
  for (const move of sanMoves) {
    for (let index = 0; index < move.length; index += 1) {
      hash ^= move.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 255;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function isValidReviewMoves(value: unknown, uciMoves: readonly string[]): value is ReviewMove[] {
  if (!Array.isArray(value) || value.length > uciMoves.length) return false;
  const chess = new Chess();
  return value.every((item: unknown, index: number) => {
    if (!item || typeof item !== 'object') return false;
    const move = item as Partial<ReviewMove>;
    if (
      move.ply !== index + 1
      || move.uci !== uciMoves[index]
      || typeof move.san !== 'string'
      || (move.color !== 'w' && move.color !== 'b')
      || !Number.isFinite(move.evalBeforeCp)
      || !Number.isFinite(move.evalAfterCp)
      || !Number.isFinite(move.evalDeltaCp)
      || !Number.isFinite(move.lossCp)
      || typeof move.accuracyPercent !== 'number'
      || !Number.isFinite(move.accuracyPercent)
      || move.accuracyPercent < 0
      || move.accuracyPercent > 100
      || typeof move.classification !== 'string'
      || !REVIEW_CLASSIFICATIONS.some((classification) => classification === move.classification)
      || typeof move.criticalMoment !== 'boolean'
      || typeof move.bestMoveUci !== 'string'
      || typeof move.bestMoveSan !== 'string'
      || !Array.isArray(move.principalVariation)
      || !move.principalVariation.every((san) => typeof san === 'string')
      || !Array.isArray(move.alternativeLines)
      || !move.alternativeLines.every((line) =>
        Array.isArray(line) && line.every((san) => typeof san === 'string'),
      )
    ) return false;

    try {
      const parsed = parseUciMove(move.uci);
      const replayed = chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
      return !!replayed && replayed.san === move.san && replayed.color === move.color;
    } catch {
      return false;
    }
  });
}

function isValidReviewCounts(value: unknown, moveCount: number): value is GameReviewResult['counts'] {
  if (!value || typeof value !== 'object') return false;
  const counts = value as Record<string, unknown>;
  return REVIEW_CLASSIFICATIONS.every((classification) =>
    Number.isInteger(counts[classification]) && Number(counts[classification]) >= 0,
  ) && REVIEW_CLASSIFICATIONS.reduce(
    (total, classification) => total + Number(counts[classification]),
    0,
  ) === moveCount;
}

const CLASSIFICATION_COLORS: Record<ReviewClassification, string> = {
  best: 'bg-green-500 text-white',
  excellent: 'bg-emerald-500 text-white',
  good: 'bg-lime-500 text-black',
  inaccuracy: 'bg-yellow-400 text-black',
  mistake: 'bg-orange-500 text-black',
  blunder: 'bg-red-500 text-white',
};

function movesToUci(sanMoves: readonly string[]): string[] {
  const chess = new Chess();
  const uciMoves: string[] = [];
  for (const san of sanMoves) {
    const move = chess.move(san);
    if (!move) throw new Error(`Saved game contains an invalid SAN move: ${san}`);
    uciMoves.push(`${move.from}${move.to}${move.promotion ?? ''}`);
  }
  return uciMoves;
}

function rebuildReplay(sanMoves: readonly string[], ply: number): GameEngine {
  const engine = createGame();
  for (const san of sanMoves.slice(0, ply)) {
    const move = engine.move(san);
    if (!move.success) throw new Error(`Unable to replay move ${san}.`);
  }
  return engine;
}

export default function GameReviewPage() {
  const params = useParams();
  const gameIdParam = params?.gameId;
  const gameId = Array.isArray(gameIdParam) ? gameIdParam[0] : gameIdParam;
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const [game, setGame] = useState<CompletedGame | null>(null);
  const [review, setReview] = useState<GameReviewResult | null>(null);
  const [partialMoves, setPartialMoves] = useState<ReviewMove[]>([]);
  const [loading, setLoading] = useState(true);
  const [analysisMode, setAnalysisMode] = useState<'quick' | 'deep'>('quick');
  const [analyzing, setAnalyzing] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState({ completed: 0, total: 0 });
  const [engineProgress, setEngineProgress] = useState<StockfishProgress | null>(null);
  const [error, setError] = useState('');
  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(900);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(true);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const cancelAnalysisRef = useRef(false);
  const analysisRunIdRef = useRef(0);
  const mountedRef = useRef(false);
  const partialMovesRef = useRef<ReviewMove[]>([]);
  const coachTextFor = useCallback((move: ReviewMove) => translatedTemplate(t, 'reviewCoachLine', {
    played: move.san,
    before: formatEvaluation(move.evalBeforeCp),
    after: formatEvaluation(move.evalAfterCp),
    delta: formatEvaluation(move.evalDeltaCp),
    loss: String(Math.round(move.lossCp)),
    best: move.bestMoveSan,
    line: move.principalVariation.join(' ') || t('reviewNoLine'),
  }), [t]);
  const cacheKey = gameId
    ? `chessarena:game-review:${gameId}:${analysisMode}:v5`
    : '';

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    setError('');
    setGame(null);
    setReview(null);
    setPartialMoves([]);
    partialMovesRef.current = [];
    setAnalyzing(false);
    if (!gameId) {
      setError('Invalid game URL.');
      setLoading(false);
      return;
    }
    if (!user) {
      setError('Sign in to review this game.');
      setLoading(false);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const response = await fetch(`/api/games/${encodeURIComponent(gameId)}`, { cache: 'no-store' });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Unable to load game.');
        if (payload.status !== 'completed') throw new Error('Only completed games can be reviewed.');
        if (active) {
          setGame(payload as CompletedGame);
          setReview(null);
          setPartialMoves([]);
          partialMovesRef.current = [];
          setPly(payload.moves?.length ?? 0);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load game review.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      cancelAnalysisRef.current = true;
      analysisRunIdRef.current += 1;
    };
  }, [authLoading, gameId, user]);

  useEffect(() => {
    if (!game || typeof window === 'undefined') return;
    try {
      const uciMoves = movesToUci(game.moves);
      const sourceMoveSignature = createMoveSignature(uciMoves);
      const cached = window.localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as Partial<GameReviewResult>;
        if (
          parsed.status === 'complete'
          && parsed.mode === analysisMode
          && parsed.sourceMoveSignature === sourceMoveSignature
          && parsed.analyzedPlyCount === uciMoves.length
          && isValidReviewMoves(parsed.moves, uciMoves)
          && parsed.moves.length === uciMoves.length
          && isValidReviewCounts(parsed.counts, uciMoves.length)
          && Number.isFinite(parsed.accuracy)
          && (parsed.whiteAccuracy === null || Number.isFinite(parsed.whiteAccuracy))
          && (parsed.blackAccuracy === null || Number.isFinite(parsed.blackAccuracy))
        ) {
          setReview(parsed as GameReviewResult);
          setPartialMoves([]);
          partialMovesRef.current = [];
          return;
        }
        window.localStorage.removeItem(cacheKey);
      }

      setReview(null);
      const partialKey = `${cacheKey}:partial`;
      const partial = window.localStorage.getItem(partialKey);
      if (!partial) {
        setPartialMoves([]);
        partialMovesRef.current = [];
        return;
      }
      const parsed = JSON.parse(partial) as PartialReviewCache;
      if (
        parsed.status === 'partial'
        && parsed.mode === analysisMode
        && parsed.sourceMoveSignature === sourceMoveSignature
        && parsed.analyzedPlyCount > 0
        && parsed.analyzedPlyCount === parsed.moves.length
        && isValidReviewMoves(parsed.moves, uciMoves)
      ) {
        setPartialMoves(parsed.moves);
        partialMovesRef.current = parsed.moves;
        setAnalysisProgress({ completed: parsed.moves.length, total: uciMoves.length });
      } else {
        window.localStorage.removeItem(partialKey);
        setPartialMoves([]);
        partialMovesRef.current = [];
      }
    } catch (cacheError) {
      setReview(null);
      setPartialMoves([]);
      partialMovesRef.current = [];
      setError(cacheError instanceof Error ? cacheError.message : 'Unable to restore saved analysis.');
    }
  }, [analysisMode, cacheKey, game]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setVoiceAvailable('speechSynthesis' in window);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelAnalysisRef.current = true;
      analysisRunIdRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!playing || !game) return;
    if (ply >= game.moves.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setPly((value) => value + 1), speed);
    return () => window.clearTimeout(timer);
  }, [game, ply, playing, speed]);

  useEffect(() => {
    if (!voiceEnabled || !review) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const move = ply > 0 ? review.moves[ply - 1] : null;
    if (!move) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(coachTextFor(move));
    speechRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, [coachTextFor, ply, review, voiceEnabled]);

  const replayEngine = useMemo(() => {
    if (!game) return null;
    try {
      return rebuildReplay(game.moves, ply);
    } catch {
      return null;
    }
  }, [game, ply]);

  const startAnalysis = async () => {
    if (!game || analyzing) return;
    const runId = analysisRunIdRef.current + 1;
    analysisRunIdRef.current = runId;
    cancelAnalysisRef.current = false;
    setCancelRequested(false);
    setEngineReady(false);
    partialMovesRef.current = partialMoves;
    let sourceMoveSignature = '';
    setAnalyzing(true);
    setError('');
    setReview(null);
    setAnalysisProgress({ completed: partialMoves.length, total: game.moves.length });
    setPly(partialMoves.length);
    setEngineProgress(null);
    try {
      sourceMoveSignature = createMoveSignature(movesToUci(game.moves));
      const result = await analyzeGameReview({
        uciMoves: movesToUci(game.moves),
        mode: analysisMode,
        initialMoves: partialMoves,
        onProgress: (completed, total) => {
          if (mountedRef.current && analysisRunIdRef.current === runId) {
            setEngineReady(true);
            setAnalysisProgress({ completed, total });
          }
        },
        onMove: (move, completed, total, analyzedMoves) => {
          if (!mountedRef.current || analysisRunIdRef.current !== runId) return;
          partialMovesRef.current = [...analyzedMoves];
          setPartialMoves(partialMovesRef.current);
          setPly((currentPly) => currentPly === completed - 1 ? completed : currentPly);
          setAnalysisProgress({ completed, total });
          if (completed % 4 === 0 || completed === total) {
            const partial: PartialReviewCache = {
              status: 'partial',
              sourceMoveSignature,
              mode: analysisMode,
              analyzedPlyCount: completed,
              moves: partialMovesRef.current,
            };
            try {
              window.localStorage.setItem(`${cacheKey}:partial`, JSON.stringify(partial));
            } catch {
              setError(t('reviewCheckpointSaveFailed'));
            }
          }
        },
        onEngineProgress: (progress) => {
          if (mountedRef.current && analysisRunIdRef.current === runId) setEngineProgress(progress);
        },
        isCancelled: () =>
          cancelAnalysisRef.current || analysisRunIdRef.current !== runId,
      });
      if (mountedRef.current && analysisRunIdRef.current === runId) {
        try {
          window.localStorage.setItem(cacheKey, JSON.stringify(result));
          window.localStorage.removeItem(`${cacheKey}:partial`);
        } catch {
          setError(t('reviewResultCacheFailed'));
        }
        partialMovesRef.current = [];
        setPartialMoves([]);
        setReview(result);
      }
    } catch (analysisError) {
      if (!mountedRef.current || analysisRunIdRef.current !== runId) return;
      const message = analysisError instanceof Error ? analysisError.message : '';
      if (
        message === 'Analysis was cancelled.'
        && sourceMoveSignature
        && partialMovesRef.current.length > 0
      ) {
        const partial: PartialReviewCache = {
          status: 'partial',
          sourceMoveSignature,
          mode: analysisMode,
          analyzedPlyCount: partialMovesRef.current.length,
          moves: partialMovesRef.current,
        };
        try {
          window.localStorage.setItem(`${cacheKey}:partial`, JSON.stringify(partial));
        } catch {
          setError(t('reviewStoppedCheckpointFailed'));
        }
      } else if (message !== 'Analysis was cancelled.') {
        setError(t('reviewAnalysisFailed'));
      }
    } finally {
      if (mountedRef.current && analysisRunIdRef.current === runId) {
        setAnalyzing(false);
        setCancelRequested(false);
        setEngineProgress(null);
      }
    }
  };

  const toggleVoice = () => {
    if (!voiceAvailable) return;
    if (voiceEnabled) window.speechSynthesis.cancel();
    setVoiceEnabled((enabled) => !enabled);
  };

  const exportPgn = () => {
    if (!game) return;
    try {
      const pgn = createGamePgn(game.moves, {
        white: game.whiteUsername,
        black: game.blackUsername,
        result: game.result,
      });
      const objectUrl = URL.createObjectURL(
        new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' }),
      );
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `chessarena-game-${game.id}.pgn`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setError('');
    } catch (exportError) {
      console.error('Unable to export the game PGN:', exportError);
      setError(t('reviewPgnExportFailed'));
    }
  };

  if (loading || authLoading) {
    return <p role="status" className="p-8 text-center text-text-secondary">{t('reviewLoading')}</p>;
  }
  if (!game) {
    return (
      <main className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-2xl font-bold">{t('reviewUnavailable')}</h1>
        <p role="alert" className="mt-3 text-red-300">
          {error
            ? ERROR_TRANSLATION_KEYS[error]
              ? t(ERROR_TRANSLATION_KEYS[error])
              : error
            : ''}
        </p>
        <Link href="/games" className="mt-6 inline-block rounded-xl bg-accent px-5 py-3 font-bold text-white">
          {t('reviewBackToHistory')}
        </Link>
      </main>
    );
  }

  const displayedMoves = review?.moves ?? partialMoves;
  const displayedCounts = review?.counts ?? displayedMoves.reduce<Record<ReviewClassification, number>>((counts, move) => {
    counts[move.classification] += 1;
    return counts;
  }, {
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  });
  const currentMove = displayedMoves[Math.max(0, ply - 1)] ?? null;
  const evaluation = ply === 0
    ? displayedMoves[0]?.evalBeforeCp ?? null
    : displayedMoves[ply - 1]?.evalAfterCp ?? null;
  const whiteShare = evaluation === null ? 50 : winChancePercentFromCp(evaluation);

  const graphWidth = 720;
  const graphHeight = 160;
  const graphValues = displayedMoves.length > 0
    ? [displayedMoves[0].evalBeforeCp, ...displayedMoves.map((move) => move.evalAfterCp)]
    : [];
  const graphPoints = graphValues.map((value, index) => {
    const x = graphValues.length <= 1
      ? graphWidth / 2
      : (index / (graphValues.length - 1)) * graphWidth;
    const y = graphHeight / 2
      - (Math.max(-1000, Math.min(1000, value)) / 1000) * (graphHeight * 0.42);
    return `${x},${y}`;
  }).join(' ');
  const selectedGraphPly = Math.min(ply, Math.max(0, graphValues.length - 1));
  const selectedGraphX = graphValues.length <= 1
    ? graphWidth / 2
    : (selectedGraphPly / (graphValues.length - 1)) * graphWidth;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 text-text-primary">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/games" className="mb-3 inline-flex items-center gap-2 text-sm text-text-secondary hover:text-accent">
            <ArrowLeft className="h-4 w-4" /> {t('reviewHistory')}
          </Link>
          <h1 className="text-3xl font-bold">{t('reviewTitle')}</h1>
          <p className="mt-1 text-sm text-text-secondary">{game.whiteUsername} vs {game.blackUsername}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportPgn}
            className="inline-flex items-center gap-2 rounded-xl border border-text-secondary/20 px-3 py-2 text-sm"
          >
            <Download className="h-4 w-4" />
            {t('reviewExportPgn')}
          </button>
          <button
            type="button"
            onClick={toggleVoice}
            disabled={!voiceAvailable}
            className="inline-flex items-center gap-2 rounded-xl border border-text-secondary/20 px-3 py-2 text-sm disabled:opacity-40"
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {voiceEnabled ? t('reviewVoiceOn') : t('reviewVoiceOff')}
          </button>
          <select
            aria-label={t('reviewReplaySpeed')}
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
            className="rounded-xl border border-text-secondary/20 bg-background-secondary px-3 py-2 text-sm"
          >
            <option value={1800}>0.5×</option>
            <option value={900}>1×</option>
            <option value={450}>2×</option>
          </select>
        </div>
      </header>

      {error && <p role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.7fr)]">
        <section className="min-w-0">
          <div
            className="mb-1 flex h-4 overflow-hidden rounded-full border border-text-secondary/20"
            role="img"
            aria-label={evaluation === null
              ? t('reviewEvaluationUnavailable')
              : `${t('reviewEvaluation')} ${formatEvaluation(evaluation)} · ${translatedTemplate(t, 'reviewWinningChance', {
                  percent: String(Math.round(whiteShare)),
                })}`}
          >
            {evaluation === null
              ? <div className="w-full bg-background-tertiary" />
              : (
                <>
                  <div className="bg-white transition-[width]" style={{ width: `${whiteShare}%` }} />
                  <div className="bg-neutral-900 transition-[width]" style={{ width: `${100 - whiteShare}%` }} />
                </>
              )}
          </div>
          <p className="mb-4 text-right text-xs text-text-secondary">
            {evaluation === null
              ? t('reviewEvaluationUnavailable')
              : `${t('reviewEvaluation')}: ${formatEvaluation(evaluation)}`}
          </p>

          {replayEngine ? (
            <ChessBoard
              engine={replayEngine}
              onReset={() => setPly(0)}
              isWhitePlayer
              isInputEnabled={false}
              allowUndo={false}
              allowReset={false}
              whiteName={game.whiteUsername}
              blackName={game.blackUsername}
              whiteRating={game.whiteRating}
              blackRating={game.blackRating}
            />
          ) : (
            <p role="alert" className="rounded-xl bg-red-500/10 p-4 text-red-300">{t('reviewCannotReplay')}</p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
            <button
              type="button"
              aria-label={t('reviewPreviousMove')}
              onClick={() => setPly((value) => Math.max(0, value - 1))}
              disabled={ply === 0}
              className="rounded-xl border border-text-secondary/20 p-3 disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label={playing ? t('reviewPauseReplay') : t('reviewPlayReplay')}
              onClick={() => {
                if (playing) {
                  setPlaying(false);
                  return;
                }
                if (ply >= game.moves.length) setPly(0);
                setPlaying(true);
              }}
              disabled={game.moves.length === 0}
              className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white disabled:opacity-40"
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button
              type="button"
              aria-label={t('reviewNextMove')}
              onClick={() => setPly((value) => Math.min(game.moves.length, value + 1))}
              disabled={ply >= game.moves.length}
              className="rounded-xl border border-text-secondary/20 p-3 disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <input
              aria-label={t('reviewMovePosition')}
              type="range"
              min={0}
              max={game.moves.length}
              value={ply}
              onChange={(event) => setPly(Number(event.target.value))}
              className="max-w-md flex-1"
            />
            <span className="font-mono text-xs text-text-secondary">{ply}/{game.moves.length}</span>
          </div>
          {review && (
            <ReviewMistakePractice
              sanMoves={game.moves}
              reviewMoves={review.moves}
            />
          )}
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-bold">{t('reviewAccuracy')}</h2>
              {review && <span className="text-2xl font-black text-accent">{review.accuracy}%</span>}
            </div>
            <div className="mt-4 space-y-3">
              {review && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-text-secondary/10 px-3 py-2">
                    <p className="text-xs text-text-secondary">{t('reviewWhite')}</p>
                    <p className="font-bold">{review.whiteAccuracy === null ? '—' : `${review.whiteAccuracy}%`}</p>
                  </div>
                  <div className="rounded-lg border border-text-secondary/10 px-3 py-2">
                    <p className="text-xs text-text-secondary">{t('reviewBlack')}</p>
                    <p className="font-bold">{review.blackAccuracy === null ? '—' : `${review.blackAccuracy}%`}</p>
                  </div>
                </div>
              )}
              <label className="block text-sm text-text-secondary">
                {t('reviewAnalysisLevel')}
                <select
                  value={analysisMode}
                  onChange={(event) => {
                    setAnalysisMode(event.target.value as 'quick' | 'deep');
                    setReview(null);
                    partialMovesRef.current = [];
                    setPartialMoves([]);
                    setAnalysisProgress({ completed: 0, total: game.moves.length });
                  }}
                  disabled={analyzing}
                  className="mt-2 w-full rounded-xl border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                >
                  <option value="quick">{t('reviewQuick')}</option>
                  <option value="deep">{t('reviewDeep')}</option>
                </select>
              </label>
              <p className="text-xs text-text-secondary">
                {analysisMode === 'quick' ? t('reviewQuickDescription') : t('reviewDeepDescription')}
              </p>
              <p className="text-xs text-text-secondary">
                {t('reviewAccuracyExplanation')}
              </p>
              {review && (
                <p className="text-xs text-text-secondary">
                  {translatedTemplate(t, 'reviewCompletedPlies', {
                    completed: String(review.analyzedPlyCount),
                    total: String(game.moves.length),
                  })}
                </p>
              )}
              {partialMoves.length > 0 && !review && (
                <p role="status" className="text-xs text-text-secondary">
                  {analyzing
                    ? translatedTemplate(t, 'reviewAnalyzedPlies', {
                        completed: String(analysisProgress.completed),
                        total: String(analysisProgress.total),
                      })
                    : translatedTemplate(t, 'reviewPausedAt', {
                        completed: String(partialMoves.length),
                        total: String(game.moves.length),
                      })}
                  {engineProgress?.phase === 'download' && (
                    engineProgress.totalBytes
                      ? ` · ${translatedTemplate(t, 'reviewLoadingPercent', {
                          percent: String(Math.floor((engineProgress.loadedBytes / engineProgress.totalBytes) * 100)),
                        })}`
                      : ` · ${t('reviewPreparing')}`)}
                  {engineProgress?.phase === 'engine' && ` · ${t('reviewPreparing')}`}
                </p>
              )}
              {analyzing ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelAnalysisRef.current = true;
                    setCancelRequested(true);
                  }}
                  disabled={cancelRequested}
                  className="w-full rounded-xl border border-red-500/40 px-4 py-3 font-bold text-red-300"
                >
                  {cancelRequested ? t('reviewStopping') : t('reviewCancel')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startAnalysis()}
                  className="w-full rounded-xl bg-accent px-4 py-3 font-bold text-white"
                >
                  {partialMoves.length > 0 && !review
                    ? translatedTemplate(t, 'reviewResume', {
                        completed: String(partialMoves.length),
                        total: String(game.moves.length),
                      })
                    : review
                      ? t('reviewAnalyzeAgain')
                      : t('reviewAnalyze')}
                </button>
              )}
              {analyzing && partialMoves.length === 0 && (
                <p role="status" className="text-xs text-text-secondary">
                  {engineReady ? t('reviewAnalyzingFirst') : t('reviewPreparing')}
                  {engineProgress?.phase === 'download' && (
                    engineProgress.totalBytes
                      ? ` ${translatedTemplate(t, 'reviewLoadingPercent', {
                          percent: String(Math.floor((engineProgress.loadedBytes / engineProgress.totalBytes) * 100)),
                        })}`
                      : ` ${t('reviewPreparing')}`)}
                  {engineProgress?.phase === 'engine' && ` ${t('reviewPreparing')}`}
                </p>
              )}
            </div>
            {review && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                {REVIEW_CLASSIFICATIONS.map((classification) => (
                  <div key={classification} className="rounded-lg border border-text-secondary/10 px-3 py-2">
                    <p className="text-xs text-text-secondary">{t(CLASSIFICATION_TRANSLATION_KEYS[classification])}</p>
                    <p className="font-bold">{displayedCounts[classification]}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {currentMove && (
            <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-5">
              <div className="flex items-center gap-3">
                <span className={`rounded-lg px-3 py-1.5 text-xs font-black uppercase ${CLASSIFICATION_COLORS[currentMove.classification]}`}>
                  {t(CLASSIFICATION_TRANSLATION_KEYS[currentMove.classification])}
                </span>
                <span className="font-mono font-bold">{currentMove.san}</span>
              </div>
              <p className="mt-4 text-sm leading-6 text-text-secondary">{coachTextFor(currentMove)}</p>
              <p className="mt-3 text-xs text-text-secondary">
                {translatedTemplate(t, 'reviewLossEstimate', { loss: String(Math.round(currentMove.lossCp)) })}
                {' · '}
                {translatedTemplate(t, 'reviewBestMove', { move: currentMove.bestMoveSan })}
              </p>
              {currentMove.alternativeLines.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-bold text-text-secondary">{t('reviewAlternativeLines')}</h3>
                  <ol className="mt-2 space-y-1">
                    {currentMove.alternativeLines.map((line, index) => (
                      <li key={`${currentMove.ply}-${index}`} className="font-mono text-xs text-text-secondary">
                        {index + 2}. {line.join(' ')}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}

          {displayedMoves.length > 0 && (
            <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
              <h2 className="mb-3 font-bold">{t('reviewEvaluation')}</h2>
              <svg
                viewBox={`0 0 ${graphWidth} ${graphHeight}`}
                preserveAspectRatio="none"
                className="h-40 w-full cursor-crosshair touch-pan-y"
                role="slider"
                aria-label={t('reviewEvaluationGraph')}
                aria-valuemin={0}
                aria-valuemax={graphValues.length - 1}
                aria-valuenow={selectedGraphPly}
                aria-valuetext={evaluation === null
                  ? t('reviewEvaluationUnavailable')
                  : formatEvaluation(evaluation)}
                tabIndex={0}
                onClick={(event) => {
                  const bounds = event.currentTarget.getBoundingClientRect();
                  if (bounds.width === 0) return;
                  const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
                  setPly(Math.round(ratio * (graphValues.length - 1)));
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    setPly((value) => Math.max(0, value - 1));
                  } else if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    setPly((value) => Math.min(graphValues.length - 1, value + 1));
                  }
                }}
              >
                <rect x="0" y="0" width={graphWidth} height={graphHeight} fill="transparent" />
                <line x1="0" y1={graphHeight / 2} x2={graphWidth} y2={graphHeight / 2} stroke="currentColor" opacity="0.2" />
                <polyline points={graphPoints} fill="none" stroke="#56a0ff" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                {evaluation !== null && (
                  <>
                    <line
                      x1={selectedGraphX}
                      y1="0"
                      x2={selectedGraphX}
                      y2={graphHeight}
                      stroke="currentColor"
                      strokeDasharray="4 4"
                      opacity="0.65"
                    />
                    <circle
                      cx={selectedGraphX}
                      cy={graphHeight / 2 - (Math.max(-1000, Math.min(1000, evaluation)) / 1000) * (graphHeight * 0.42)}
                      r="5"
                      fill="#56a0ff"
                    />
                  </>
                )}
              </svg>
              {!review && analyzing && (
                <p className="mb-2 text-xs text-text-secondary">
                  {translatedTemplate(t, 'reviewPartialResults', {
                    completed: String(partialMoves.length),
                    total: String(game.moves.length),
                  })}
                </p>
              )}
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {displayedMoves.map((move, index) => (
                  <button
                    key={move.ply}
                    type="button"
                    onClick={() => setPly(index + 1)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                      index + 1 === ply ? 'bg-accent/15' : 'hover:bg-background-tertiary'
                    }`}
                  >
                    <span>{index + 1}. {move.san}</span>
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${CLASSIFICATION_COLORS[move.classification]}`}>
                      {t(CLASSIFICATION_TRANSLATION_KEYS[move.classification])}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {displayedMoves.length > 0 && (
            <section className="rounded-2xl border border-text-secondary/15 bg-background-secondary p-4">
              <h2 className="mb-3 font-bold">{t('reviewCriticalMoments')}</h2>
              {displayedMoves.some((move) => move.criticalMoment) ? (
                <div className="space-y-1">
                  {displayedMoves.filter((move) => move.criticalMoment).map((move) => (
                    <button
                      key={move.ply}
                      type="button"
                      onClick={() => setPly(move.ply)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-background-tertiary"
                    >
                      <span>{move.ply}. {move.san}</span>
                      <span className="font-mono text-xs text-text-secondary">
                        {signedCentipawns(move.evalDeltaCp)} cp
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-text-secondary">{t('reviewNoCriticalMoments')}</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
