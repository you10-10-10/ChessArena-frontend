'use client';

import { useState } from 'react';
import ChessBoard from '@/components/ChessBoard';
import { GameEngine } from '@/lib/chess/game';
import {
  countReviewPracticeMoves,
  createReviewPracticeExercises,
  matchesReviewPracticeMove,
  type ReviewPracticeExercise,
} from '@/lib/chess/reviewPractice';
import type { ReviewMove } from '@/lib/chess/gameReviewAnalysis';
import { useI18n } from '@/lib/i18n/context';

interface PracticeSession {
  exercises: ReviewPracticeExercise[];
  index: number;
  engine: GameEngine | null;
  solved: boolean;
  revealed: boolean;
  complete: boolean;
  feedbackType: 'success' | 'retry' | 'revealed' | '';
  feedback: string;
  error: string;
}

function translatedTemplate(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => values[name] ?? '');
}

export default function ReviewMistakePractice({
  sanMoves,
  reviewMoves,
}: {
  sanMoves: readonly string[];
  reviewMoves: readonly ReviewMove[];
}) {
  const { t } = useI18n();
  const [session, setSession] = useState<PracticeSession | null>(null);
  const eligibleMoveCount = countReviewPracticeMoves(reviewMoves);
  const currentExercise = session?.exercises[session.index] ?? null;

  const startPractice = () => {
    try {
      const exercises = createReviewPracticeExercises(sanMoves, reviewMoves);
      if (exercises.length === 0) {
        setSession({
          exercises: [],
          index: 0,
          engine: null,
          solved: false,
          revealed: false,
          complete: false,
          feedbackType: '',
          feedback: '',
          error: t('reviewPracticeInvalid'),
        });
        return;
      }
      setSession({
        exercises,
        index: 0,
        engine: new GameEngine(exercises[0].fen),
        solved: false,
        revealed: false,
        complete: false,
        feedbackType: '',
        feedback: '',
        error: '',
      });
    } catch (error) {
      console.error('Unable to prepare review practice:', error);
      setSession({
        exercises: [],
        index: 0,
        engine: null,
        solved: false,
        revealed: false,
        complete: false,
        feedbackType: '',
        feedback: '',
        error: t('reviewPracticeInvalid'),
      });
    }
  };

  const handleMove = (uci: string) => {
    if (!session || !currentExercise || session.solved) return;
    if (matchesReviewPracticeMove(uci, currentExercise.bestMoveUci)) {
      setSession({
        ...session,
        solved: true,
        feedbackType: 'success',
        feedback: translatedTemplate(t('reviewPracticeCorrect'), {
          move: currentExercise.bestMoveSan,
        }),
      });
      return;
    }

    setSession({
      ...session,
      engine: new GameEngine(currentExercise.fen),
      feedbackType: 'retry',
      feedback: t('reviewPracticeTryAgain'),
    });
  };

  const revealMove = () => {
    if (!session || !currentExercise || session.solved) return;
    setSession({
      ...session,
      solved: true,
      revealed: true,
      feedbackType: 'revealed',
      feedback: translatedTemplate(t('reviewPracticeRevealed'), {
        move: currentExercise.bestMoveSan,
      }),
    });
  };

  const advance = () => {
    if (!session || !session.solved) return;
    if (session.index === session.exercises.length - 1) {
      setSession({ ...session, complete: true, engine: null });
      return;
    }
    const index = session.index + 1;
    setSession({
      ...session,
      index,
      engine: new GameEngine(session.exercises[index].fen),
      solved: false,
      revealed: false,
      feedbackType: '',
      feedback: '',
    });
  };

  return (
    <section className="mt-6 rounded-2xl border border-text-secondary/15 bg-background-secondary p-5">
      <h2 className="font-bold">{t('reviewPracticeTitle')}</h2>
      <p className="mt-2 text-sm text-text-secondary">{t('reviewPracticeDescription')}</p>

      {!session && (
        <div className="mt-4">
          {eligibleMoveCount === 0 ? (
            <p className="text-sm text-text-secondary">{t('reviewPracticeNoMistakes')}</p>
          ) : (
            <button
              type="button"
              onClick={startPractice}
              className="rounded-xl bg-accent px-4 py-2 font-bold text-white"
            >
              {t('reviewPracticeStart')} · {eligibleMoveCount}
            </button>
          )}
        </div>
      )}

      {session?.error && <p role="alert" className="mt-4 text-sm text-red-300">{session.error}</p>}

      {session && !session.error && session.complete && (
        <div className="mt-4 space-y-3">
          <p role="status" className="text-sm text-emerald-300">
            {translatedTemplate(t('reviewPracticeComplete'), {
              total: String(session.exercises.length),
            })}
          </p>
          <button
            type="button"
            onClick={() => setSession(null)}
            className="rounded-xl border border-text-secondary/20 px-4 py-2 text-sm"
          >
            {t('reviewPracticeFinish')}
          </button>
        </div>
      )}

      {session && !session.error && !session.complete && currentExercise && session.engine && (
        <div className="mt-4">
          <p className="mb-3 text-sm text-text-secondary">
            {translatedTemplate(t('reviewPracticeProgress'), {
              current: String(session.index + 1),
              total: String(session.exercises.length),
            })}
            {' · '}
            {translatedTemplate(t('reviewPracticePrompt'), {
              side: t(currentExercise.color === 'w' ? 'reviewWhite' : 'reviewBlack'),
            })}
          </p>
          <ChessBoard
            key={`${currentExercise.ply}-${session.index}`}
            engine={session.engine}
            onMove={handleMove}
            onReset={() => setSession((current) => current && currentExercise
              ? {
                  ...current,
                  engine: new GameEngine(currentExercise.fen),
                  solved: false,
                  revealed: false,
                  feedbackType: '',
                  feedback: '',
                }
              : current)}
            isWhitePlayer={currentExercise.color === 'w'}
            initialOrientation={currentExercise.color === 'w' ? 'white' : 'black'}
            allowReset={false}
            allowUndo={false}
            isInputEnabled={!session.solved}
            showPlayerInfo={false}
          />
          {session.feedback && (
            <p role="status" className={`mt-3 text-center text-sm ${
              session.feedbackType === 'success' ? 'text-emerald-300'
                : session.feedbackType === 'revealed' ? 'text-amber-300'
                  : 'text-red-300'
            }`}>
              {session.feedback}
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {!session.solved && (
              <button
                type="button"
                onClick={revealMove}
                className="rounded-xl border border-text-secondary/20 px-4 py-2 text-sm"
              >
                {t('reviewPracticeReveal')}
              </button>
            )}
            {session.solved && (
              <button
                type="button"
                onClick={advance}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white"
              >
                {session.index === session.exercises.length - 1
                  ? t('reviewPracticeFinish')
                  : t('reviewPracticeNext')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
