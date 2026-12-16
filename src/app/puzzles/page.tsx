'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import ChessBoard from '@/components/ChessBoard';
import { GameEngine } from '@/lib/chess/game';
import { supabase } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/context';
import {
  ArrowRight,
  CircleAlert,
  ExternalLink,
  History,
  Lightbulb,
  LoaderCircle,
  Puzzle,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';

interface Puzzle {
  id: string;
  fen: string;
  rating: number;
  category: string | null;
  difficulty: string | null;
  themes: string[];
  sourceUrl: string;
  attribution: string;
  sourceLicense: string;
}

interface PuzzleAttempt {
  id: string;
  fen: string;
  moveIndex: number;
  status: 'in_progress' | 'solved' | 'failed';
  rating: number;
  hintsUsed: number;
}

interface PuzzleExplanation {
  explanation: string;
  themes: string[];
  recordedLine: string[];
  recordedOpponentResponse: string | null;
  engineEvidence: {
    engine: string;
    depth: number;
    scoreCp: number | null;
    mate: number | null;
    firstMoveConfirmed: boolean;
  };
  humanReviewRequired: boolean;
}

interface PuzzleHistoryEntry {
  id: string;
  puzzleId: string;
  status: 'in_progress' | 'solved' | 'failed';
  ratingChange: number;
  ratingAfter: number | null;
  startedAt: string;
  completedAt: string | null;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const value: unknown = await response.json();
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('The puzzle service returned an invalid response.');
  }
  return value as Record<string, unknown>;
}

async function startPuzzleAttempt(puzzleId: string): Promise<PuzzleAttempt> {
  const response = await fetch(`/api/puzzles/${puzzleId}/attempt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientRequestId: crypto.randomUUID() }),
  });
  const result = await readJson(response);
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Unable to start puzzle attempt.');
  if (
    typeof result.attemptId !== 'string'
    || typeof result.fen !== 'string'
    || (result.status !== 'in_progress' && result.status !== 'solved' && result.status !== 'failed')
    || !Number.isInteger(result.moveIndex)
    || !Number.isInteger(result.rating)
    || !Number.isInteger(result.hintsUsed)
  ) {
    throw new Error('The puzzle service returned invalid attempt data.');
  }
  return {
    id: result.attemptId,
    fen: result.fen,
    moveIndex: result.moveIndex as number,
    status: result.status,
    rating: result.rating as number,
    hintsUsed: result.hintsUsed as number,
  };
}

export default function PuzzlesPage() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [currentPuzzleIndex, setCurrentPuzzleIndex] = useState(0);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  const [attempt, setAttempt] = useState<PuzzleAttempt | null>(null);
  const [explanation, setExplanation] = useState<PuzzleExplanation | null>(null);
  const [history, setHistory] = useState<PuzzleHistoryEntry[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'incorrect' | 'hint'; message: string } | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [solvedThisSession, setSolvedThisSession] = useState(0);
  const [loading, setLoading] = useState(true);
  const [attemptLoading, setAttemptLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [explanationError, setExplanationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadPuzzles = useCallback(async () => {
    if (!supabase) {
      setError('Puzzle data is unavailable because the database is not configured.');
      setLoading(false);
      return;
    }

    try {
      const { data, error: queryError } = await supabase
        .from('public_puzzle_catalog')
        .select('id, fen, rating, category, difficulty, themes, source_url, attribution, source_license')
        .order('rating', { ascending: true })
        .limit(100);
      if (queryError) {
        if (['PGRST204', 'PGRST205', '42P01', '42703'].includes(queryError.code)) {
          throw new Error('The verified puzzle catalog migration is not applied in this environment.');
        }
        throw queryError;
      }

      const loaded = (data ?? []).map((puzzle) => {
        if (
          typeof puzzle.fen !== 'string'
          || typeof puzzle.rating !== 'number'
          || !Array.isArray(puzzle.themes)
          || !puzzle.themes.every((theme: unknown) => typeof theme === 'string')
          || typeof puzzle.source_url !== 'string'
          || typeof puzzle.attribution !== 'string'
          || typeof puzzle.source_license !== 'string'
        ) {
          throw new Error(`Puzzle ${puzzle.id} has invalid catalog data.`);
        }
        let sourceUrl: URL;
        try {
          sourceUrl = new URL(puzzle.source_url);
        } catch {
          throw new Error(`Puzzle ${puzzle.id} has an invalid source URL.`);
        }
        if (sourceUrl.protocol !== 'https:' || sourceUrl.hostname !== 'lichess.org') {
          throw new Error(`Puzzle ${puzzle.id} has an unsupported source URL.`);
        }
        return {
          id: puzzle.id,
          fen: puzzle.fen,
          rating: puzzle.rating,
          category: puzzle.category,
          difficulty: puzzle.difficulty,
          themes: puzzle.themes,
          sourceUrl: sourceUrl.toString(),
          attribution: puzzle.attribution,
          sourceLicense: puzzle.source_license,
        };
      });

      setPuzzles(loaded);
      setCurrentPuzzleIndex(0);
      setEngine(loaded.length ? new GameEngine(loaded[0].fen) : null);
      setAttempt(null);
      setExplanation(null);
      setFeedback(null);
      setIsCompleted(false);
      setError(null);
    } catch (loadError) {
      console.error('Unable to load puzzles:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load puzzles.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPuzzles();
  }, [loadPuzzles]);

  const currentPuzzle = puzzles[currentPuzzleIndex];

  const loadHistory = useCallback(async () => {
    if (!user) {
      setHistory([]);
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const response = await fetch('/api/puzzles/history');
      const result = await readJson(response);
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Unable to load puzzle history.');
      if (!Array.isArray(result.history)) throw new Error('The puzzle service returned invalid history data.');
      setHistory(result.history as PuzzleHistoryEntry[]);
    } catch (historyLoadError) {
      console.error('Unable to load puzzle history:', historyLoadError);
      setHistoryError(historyLoadError instanceof Error ? historyLoadError.message : 'Unable to load puzzle history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setAttempt(null);
      setAttemptLoading(false);
      if (currentPuzzle) setEngine(new GameEngine(currentPuzzle.fen));
      return;
    }
    if (!currentPuzzle) return;

    let active = true;
    setAttemptLoading(true);
    setAttempt(null);
    setExplanation(null);
    setExplanationError(null);
    setFeedback(null);
    setIsCompleted(false);
    setError(null);

    void startPuzzleAttempt(currentPuzzle.id)
      .then((startedAttempt) => {
        if (!active) return;
        setAttempt(startedAttempt);
        setEngine(new GameEngine(startedAttempt.fen));
        setIsCompleted(startedAttempt.status === 'solved');
      })
      .catch((attemptError) => {
        if (!active) return;
        console.error('Unable to start puzzle attempt:', attemptError);
        setError(attemptError instanceof Error ? attemptError.message : 'Unable to start puzzle attempt.');
      })
      .finally(() => {
        if (active) setAttemptLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, currentPuzzle, user]);

  useEffect(() => {
    if (!authLoading) void loadHistory();
  }, [authLoading, loadHistory]);

  const loadExplanation = async (puzzleId: string) => {
    setExplanationError(null);
    try {
      const response = await fetch(`/api/puzzles/${puzzleId}/explanation`);
      const result = await readJson(response);
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Unable to load solution notes.');
      if (
        typeof result.explanation !== 'string'
        || !Array.isArray(result.themes)
        || !result.themes.every((theme: unknown) => typeof theme === 'string')
        || !Array.isArray(result.recordedLine)
        || !result.recordedLine.every((move: unknown) => typeof move === 'string')
        || (result.recordedOpponentResponse !== null && typeof result.recordedOpponentResponse !== 'string')
        || !result.engineEvidence
        || typeof result.engineEvidence !== 'object'
        || result.humanReviewRequired !== true
      ) {
        throw new Error('The puzzle service returned invalid solution notes.');
      }
      const engineEvidence = result.engineEvidence as Record<string, unknown>;
      if (
        typeof engineEvidence.engine !== 'string'
        || typeof engineEvidence.depth !== 'number'
        || (engineEvidence.scoreCp !== null && typeof engineEvidence.scoreCp !== 'number')
        || (engineEvidence.mate !== null && typeof engineEvidence.mate !== 'number')
        || typeof engineEvidence.firstMoveConfirmed !== 'boolean'
      ) {
        throw new Error('The puzzle service returned invalid engine evidence.');
      }
      setExplanation({
        explanation: result.explanation,
        themes: result.themes as string[],
        recordedLine: result.recordedLine as string[],
        recordedOpponentResponse: result.recordedOpponentResponse as string | null,
        engineEvidence: {
          engine: engineEvidence.engine,
          depth: engineEvidence.depth,
          scoreCp: engineEvidence.scoreCp as number | null,
          mate: engineEvidence.mate as number | null,
          firstMoveConfirmed: engineEvidence.firstMoveConfirmed,
        },
        humanReviewRequired: true,
      });
    } catch (loadError) {
      console.error('Unable to load solution notes:', loadError);
      setExplanationError(loadError instanceof Error ? loadError.message : 'Unable to load solution notes.');
    }
  };

  const handleMove = async () => {
    if (!engine || !currentPuzzle || !attempt || attempt.status !== 'in_progress' || isSubmitting) return;
    const playedMove = engine.moveHistory.at(-1)?.move;
    if (!playedMove) return;

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/puzzles/${currentPuzzle.id}/step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'move',
          attemptId: attempt.id,
          expectedMoveIndex: attempt.moveIndex,
          move: playedMove,
        }),
      });
      const result = await readJson(response);
      if (response.status === 409 && typeof result.fen === 'string' && Number.isInteger(result.moveIndex)) {
        setEngine(new GameEngine(result.fen));
        setAttempt((previous) => previous
          ? { ...previous, fen: result.fen as string, moveIndex: result.moveIndex as number }
          : previous);
        setFeedback({ type: 'incorrect', message: 'Your attempt was refreshed to the latest saved position.' });
        return;
      }
      if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Unable to verify puzzle move.');
      if (
        typeof result.fen !== 'string'
        || !Number.isInteger(result.moveIndex)
        || typeof result.correct !== 'boolean'
        || typeof result.solved !== 'boolean'
        || typeof result.failed !== 'boolean'
        || !Number.isInteger(result.rating)
      ) {
        throw new Error('The puzzle service returned invalid move data.');
      }

      const nextAttempt: PuzzleAttempt = {
        ...attempt,
        fen: result.fen,
        moveIndex: result.moveIndex as number,
        status: result.solved ? 'solved' : result.failed ? 'failed' : 'in_progress',
        rating: result.rating as number,
        hintsUsed: Number.isInteger(result.hintsUsed) ? result.hintsUsed as number : attempt.hintsUsed,
      };
      setAttempt(nextAttempt);
      setEngine(new GameEngine(result.fen));

      if (!result.correct || result.failed) {
        setFeedback({
          type: 'incorrect',
          message: `That move is not part of the solution. Puzzle rating: ${nextAttempt.rating} (${Number(result.ratingChange) > 0 ? '+' : ''}${Number(result.ratingChange) || 0}).`,
        });
        void loadHistory();
        return;
      }

      setFeedback({ type: 'correct', message: 'Correct move.' });
      if (result.solved) {
        setIsCompleted(true);
        setSolvedThisSession((count) => count + 1);
        setFeedback({
          type: 'correct',
          message: `Puzzle solved. Puzzle rating: ${nextAttempt.rating} (+${Number(result.ratingChange) || 0}).`,
        });
        await loadExplanation(currentPuzzle.id);
        void loadHistory();
      }
    } catch (moveError) {
      console.error('Unable to verify puzzle move:', moveError);
      setError(moveError instanceof Error ? moveError.message : 'Unable to verify puzzle move.');
      setEngine(new GameEngine(attempt.fen));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    if (!currentPuzzle) return;
    setEngine(new GameEngine(attempt?.fen ?? currentPuzzle.fen));
  };

  const handleHint = async () => {
    if (!currentPuzzle || !attempt || attempt.status !== 'in_progress' || isSubmitting) return;
    try {
      const response = await fetch(`/api/puzzles/${currentPuzzle.id}/step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'hint', attemptId: attempt.id }),
      });
      const result = await readJson(response);
      if (!response.ok) {
        if (response.status === 429) {
          setFeedback({ type: 'hint', message: typeof result.error === 'string' ? result.error : 'No further hints are available.' });
          return;
        }
        throw new Error(typeof result.error === 'string' ? result.error : 'Unable to load a hint.');
      }
      if (
        typeof result.hint !== 'string'
        || !Number.isInteger(result.hintsUsed)
        || !Number.isInteger(result.hintsRemaining)
      ) {
        throw new Error('The puzzle service returned invalid hint data.');
      }
      setAttempt((previous) => previous
        ? { ...previous, hintsUsed: result.hintsUsed as number }
        : previous);
      setFeedback({
        type: 'hint',
        message: `Hint ${result.hintsUsed}/${3}: ${result.hint}`,
      });
    } catch (hintError) {
      console.error('Unable to load puzzle hint:', hintError);
      setError(hintError instanceof Error ? hintError.message : 'Unable to load a hint.');
    }
  };

  const handleRetry = async () => {
    if (!currentPuzzle || !user || isSubmitting || attemptLoading) return;
    setAttemptLoading(true);
    setError(null);
    setExplanation(null);
    setExplanationError(null);
    setFeedback(null);
    setIsCompleted(false);
    try {
      const startedAttempt = await startPuzzleAttempt(currentPuzzle.id);
      setAttempt(startedAttempt);
      setEngine(new GameEngine(startedAttempt.fen));
    } catch (retryError) {
      console.error('Unable to start another puzzle attempt:', retryError);
      setError(retryError instanceof Error ? retryError.message : 'Unable to start another puzzle attempt.');
    } finally {
      setAttemptLoading(false);
    }
  };

  const handleNextPuzzle = () => {
    if (currentPuzzleIndex >= puzzles.length - 1) return;
    setCurrentPuzzleIndex((index) => index + 1);
  };

  if (loading || authLoading) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 p-8 text-center text-text-secondary">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        {t('loadingPuzzles')}
      </p>
    );
  }

  const canPlay = Boolean(
    user
    && attempt
    && attempt.status === 'in_progress'
    && !attemptLoading
    && !isCompleted
    && !isSubmitting
  );

  return (
    <div className="mx-auto max-w-7xl p-4">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-text-primary">
            <Puzzle className="h-7 w-7 text-accent-light" aria-hidden="true" />
            {t('chessPuzzles')}
          </h1>
          <p className="mt-1 text-text-secondary">{t('chessPuzzlesDesc')}</p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-text-secondary">
          <p className="flex items-center gap-1.5">
            <Trophy className="h-4 w-4 text-accent-light" aria-hidden="true" />
            {t('solvedThisSession')}: <strong className="text-accent">{solvedThisSession}</strong>
          </p>
          {user && (
            <p className="flex items-center gap-1.5">
              <Target className="h-4 w-4 text-accent-light" aria-hidden="true" />
              {t('yourPuzzleRating')}: <strong className="text-accent">{attempt?.rating ?? '—'}</strong>
            </p>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {attemptLoading && (
        <p role="status" className="mb-4 flex items-center justify-center gap-2 text-center text-text-secondary">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          {t('preparingPuzzleAttempt')}
        </p>
      )}

      {!currentPuzzle || !engine ? (
        <div className="rounded-xl bg-background-secondary p-8 text-center">
          <p className="text-text-secondary">
            {error ? t('puzzleDataLoadFailed') : t('noPuzzlesAvailable')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-xl bg-background-secondary p-4 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-text-primary">
                {currentPuzzle.category || t('puzzle')} · {currentPuzzle.difficulty || t('unratedDifficulty')}
              </h2>
              <span className="text-sm text-text-secondary">{t('rating')}: {currentPuzzle.rating}</span>
            </div>
            <div className="flex justify-center">
              <ChessBoard
                key={currentPuzzle.id}
                engine={engine}
                onMove={() => void handleMove()}
                onReset={handleReset}
                isWhitePlayer={currentPuzzle.fen.split(' ')[1] === 'w'}
                initialOrientation={currentPuzzle.fen.split(' ')[1] === 'w' ? 'white' : 'black'}
                allowUndo={false}
                isInputEnabled={canPlay}
              />
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                onClick={handleReset}
                disabled={!attempt || attempt.status !== 'in_progress' || isSubmitting}
                className="arena-button-secondary"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t('restoreSavedPosition')}
              </button>
              {attempt?.status === 'failed' && (
                <button
                  onClick={() => void handleRetry()}
                  disabled={attemptLoading || isSubmitting}
                  className="arena-button-primary"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t('tryAgain')}
                </button>
              )}
              <button
                onClick={() => void handleHint()}
                disabled={!canPlay || (attempt?.hintsUsed ?? 0) >= 3}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-yellow-500/30 px-4 py-2 text-sm font-semibold text-yellow-300 transition-colors hover:bg-yellow-500/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Lightbulb className="h-4 w-4" aria-hidden="true" />
                {t('hint')} ({Math.max(0, 3 - (attempt?.hintsUsed ?? 0))})
              </button>
              <button
                onClick={handleNextPuzzle}
                disabled={!isCompleted || currentPuzzleIndex >= puzzles.length - 1}
                className="arena-button-primary"
              >
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                {t('nextPuzzle')}
              </button>
            </div>
            {!user && (
              <p className="mt-4 text-center text-sm text-text-secondary">
                {t('puzzleSignInNotice')}
              </p>
            )}
            {feedback && (
              <p role="status" className={`mt-4 rounded-lg p-3 text-center ${
                feedback.type === 'correct'
                  ? 'bg-green-500/10 text-green-300'
                  : feedback.type === 'hint'
                    ? 'bg-yellow-500/10 text-yellow-300'
                    : 'bg-red-500/10 text-red-300'
              }`}>
                {feedback.message}
              </p>
            )}
          </section>

          <aside className="rounded-xl bg-background-secondary p-6">
            <h2 className="mb-4 text-xl font-bold text-text-primary">{t('puzzleDetails')}</h2>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-text-secondary/10 pb-2">
                <dt className="text-text-secondary">{t('rating')}</dt>
                <dd className="font-bold text-accent">{currentPuzzle.rating}</dd>
              </div>
              {user && (
                <div className="flex justify-between border-b border-text-secondary/10 pb-2">
                  <dt className="text-text-secondary">{t('yourPuzzleRating')}</dt>
                  <dd className="font-bold text-accent">{attempt?.rating ?? '—'}</dd>
                </div>
              )}
              <div className="flex justify-between border-b border-text-secondary/10 pb-2">
                <dt className="text-text-secondary">{t('category')}</dt>
                <dd className="text-text-primary">{currentPuzzle.category || t('notSpecified')}</dd>
              </div>
              <div className="flex justify-between border-b border-text-secondary/10 pb-2">
                <dt className="text-text-secondary">{t('difficultyLabel')}</dt>
                <dd className="text-text-primary">{currentPuzzle.difficulty || t('notSpecified')}</dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-text-secondary/10 pt-4 text-sm">
              <p className="text-text-secondary">{t('source')}</p>
              <a
                href={currentPuzzle.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 break-all text-accent underline"
              >
                {currentPuzzle.attribution}
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
              <p className="mt-1 text-xs text-text-secondary">{t('license')}: {currentPuzzle.sourceLicense}</p>
            </div>
            {isCompleted && (
              <section className="mt-4 border-t border-text-secondary/10 pt-4" aria-label={t('solutionNotes')}>
                <h3 className="flex items-center gap-2 font-semibold text-text-primary">
                  <Sparkles className="h-4 w-4 text-accent-light" aria-hidden="true" />
                  {t('solutionNotes')}
                </h3>
                {explanation ? (
                  <>
                    <p className="mt-2 text-sm text-text-secondary">{explanation.explanation}</p>
                    <p className="mt-2 text-sm text-text-secondary">
                      Recorded line: <strong>{explanation.recordedLine.join(' ')}</strong>
                    </p>
                    <p className="mt-2 text-sm text-text-secondary">
                      Tactical idea and concept (source tags): {explanation.themes.join(', ')}.
                    </p>
                    <p className="mt-2 text-sm text-text-secondary">
                      Why the first move is strong: {explanation.engineEvidence.firstMoveConfirmed
                        ? `the catalog’s ${explanation.engineEvidence.engine} search selected it as best at depth ${explanation.engineEvidence.depth}.`
                        : 'the stored engine check did not confirm it.'}
                    </p>
                    <p className="mt-2 text-sm text-text-secondary">
                      Recorded opponent reply (not independently verified as best): <strong>{explanation.recordedOpponentResponse ?? 'No response recorded'}</strong>
                      {' '}is the source-recorded reply, but its status as best response has not been independently verified.
                    </p>
                    <p className="mt-2 text-xs text-text-secondary">
                      The first-move engine check does not explain the tactical payoff or validate every reply.
                    </p>
                    {explanation.humanReviewRequired && (
                      <p className="mt-2 text-xs text-yellow-300">
                        Coaching rationale, tactical payoff, and best-response explanation still require human review.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-text-secondary">
                      {explanationError || 'Loading solution notes…'}
                    </p>
                    {explanationError && (
                      <button
                        onClick={() => void loadExplanation(currentPuzzle.id)}
                        className="mt-2 rounded-lg border border-text-secondary/20 px-3 py-1 text-text-primary"
                      >
                        Retry loading notes
                      </button>
                    )}
                  </>
                )}
              </section>
            )}
            {user && (
              <section className="mt-4 border-t border-text-secondary/10 pt-4" aria-label={t('recentPuzzleHistory')}>
                <h3 className="flex items-center gap-2 font-semibold text-text-primary">
                  <History className="h-4 w-4 text-accent-light" aria-hidden="true" />
                  {t('recentPuzzleHistory')}
                </h3>
                {historyLoading ? (
                  <p role="status" className="mt-2 text-sm text-text-secondary">Loading history…</p>
                ) : historyError ? (
                  <p role="alert" className="mt-2 text-sm text-red-300">{historyError}</p>
                ) : history.length ? (
                  <ul className="mt-2 space-y-2 text-sm">
                    {history.slice(0, 5).map((entry) => (
                      <li key={entry.id} className="flex justify-between gap-2 text-text-secondary">
                        <span>{entry.status === 'solved' ? 'Solved' : entry.status === 'failed' ? 'Incorrect' : 'In progress'}</span>
                        <span>{entry.ratingChange > 0 ? '+' : ''}{entry.ratingChange} · {entry.ratingAfter ?? '—'}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-text-secondary">No attempts recorded yet.</p>
                )}
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
