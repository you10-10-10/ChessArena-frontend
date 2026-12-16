'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import ChessBoard from '@/components/ChessBoard';
import { GameEngine } from '@/lib/chess/game';
import { LESSON_CATALOG } from '@/lib/learning/lessonCatalog';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react';

const PROGRESS_KEY = 'chessarena.lesson-progress.v1';
const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export default function LessonDetailPage() {
  const params = useParams();
  const lessonId = typeof params?.lessonId === 'string' ? params.lessonId : '';
  const lesson = LESSON_CATALOG.find((item) => item.id === lessonId);
  const [step, setStep] = useState<'learn' | 'quiz' | 'practice'>('learn');
  const [pageIndex, setPageIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [quizError, setQuizError] = useState('');
  const [practiceMoves, setPracticeMoves] = useState(0);
  const [practiceCompleted, setPracticeCompleted] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [engine] = useState(() => new GameEngine(lesson?.fen ?? STARTING_FEN));

  useEffect(() => {
    if (!lesson) return;
    try {
      const saved = window.localStorage.getItem(PROGRESS_KEY);
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
        throw new Error('Invalid saved lesson progress');
      }
      setPracticeCompleted(parsed.includes(lesson.id));
    } catch (error) {
      console.error('Unable to load saved lesson progress:', error);
      setProgressError('Saved progress could not be read. You can still complete this lesson.');
    }
  }, [lesson]);

  if (!lesson) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center text-text-primary">
        <h1 className="text-2xl font-bold">Lesson not found</h1>
        <p className="mt-2 text-text-secondary">This lesson is not part of the current academy catalog.</p>
        <Link href="/learn" className="mt-6 inline-flex rounded-xl bg-accent px-5 py-3 font-semibold text-white">
          Return to the academy
        </Link>
      </main>
    );
  }

  const currentQuestion = lesson.quiz[questionIndex];

  const finishQuiz = () => {
    const correct = lesson.quiz.reduce(
      (total, question, index) => total + (answers[index] === question.correctIndex ? 1 : 0),
      0,
    );
    const required = lesson.quiz.length === 0
      ? 1
      : lesson.quiz.length;
    if (correct >= required) {
      setQuizError('');
      setStep('practice');
      return;
    }

    setQuizError(`You got ${correct} of ${lesson.quiz.length} correct. Review the explanations and try the quiz again.`);
    setQuestionIndex(0);
    setAnswers({});
    setRevealed({});
  };

  const advanceQuiz = () => {
    if (questionIndex < lesson.quiz.length - 1) {
      setQuestionIndex((index) => index + 1);
      return;
    }
    finishQuiz();
  };

  const finishPractice = () => {
    if (practiceMoves === 0) return;

    try {
      const saved = window.localStorage.getItem(PROGRESS_KEY);
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
        throw new Error('Invalid saved lesson progress');
      }
      const completed = [...new Set([...parsed, lesson.id])];
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(completed));
      setPracticeCompleted(true);
      setProgressError('');
    } catch (error) {
      console.error('Unable to save lesson progress:', error);
      setPracticeCompleted(true);
      setProgressError('Lesson completed, but browser storage could not save your progress.');
    }
  };

  const nextLesson = LESSON_CATALOG[LESSON_CATALOG.findIndex((item) => item.id === lesson.id) + 1];
  const currentPage = lesson.infoPages[pageIndex];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 text-text-primary">
      <Link href="/learn" className="mb-6 inline-flex items-center gap-2 text-sm text-text-secondary hover:text-accent">
        <ArrowLeft className="h-4 w-4" /> Academy
      </Link>

      <header className="mb-6 rounded-2xl border border-text-secondary/15 bg-background-secondary p-6 shadow-card">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-1 h-5 w-5 shrink-0 text-accent" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">
              {step === 'learn' ? `Section ${pageIndex + 1} of ${lesson.infoPages.length}` : step === 'quiz' ? `Question ${questionIndex + 1} of ${lesson.quiz.length}` : 'Practice'}
            </p>
            <h1 className="mt-1 text-2xl font-bold">{lesson.title}</h1>
          </div>
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-background-tertiary">
          <div
            className="h-full bg-accent transition-all"
            style={{
              width: `${step === 'learn'
                ? ((pageIndex + 1) / (lesson.infoPages.length + lesson.quiz.length + 1)) * 100
                : step === 'quiz'
                  ? ((lesson.infoPages.length + questionIndex + 1) / (lesson.infoPages.length + lesson.quiz.length + 1)) * 100
                  : 100}%`,
            }}
          />
        </div>
      </header>

      {progressError && <p role="status" className="mb-4 text-sm text-amber-400">{progressError}</p>}

      {step === 'learn' && (
        <section className="space-y-6 rounded-2xl border border-text-secondary/15 bg-background-secondary p-6 shadow-card">
          <div>
            <h2 className="text-xl font-bold">{currentPage.title}</h2>
            <p className="mt-3 leading-7 text-text-secondary">{currentPage.content}</p>
          </div>
          <p className="rounded-xl border border-accent/30 bg-accent/10 p-4 text-sm text-text-primary">
            <strong>Key takeaway:</strong> {currentPage.keyTakeaway}
          </p>
          <div className="flex justify-between gap-3 border-t border-text-secondary/15 pt-5">
            <button
              onClick={() => setPageIndex((index) => Math.max(0, index - 1))}
              disabled={pageIndex === 0}
              className="rounded-xl border border-text-secondary/20 px-4 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => {
                if (pageIndex < lesson.infoPages.length - 1) setPageIndex((index) => index + 1);
                else setStep('quiz');
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              {pageIndex < lesson.infoPages.length - 1 ? 'Next section' : 'Start quiz'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {step === 'quiz' && (
        <section className="space-y-6 rounded-2xl border border-text-secondary/15 bg-background-secondary p-6 shadow-card">
          <div>
            <h2 className="text-xl font-bold">{currentQuestion.question}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {currentQuestion.options.map((option, optionIndex) => {
                const selected = answers[questionIndex] === optionIndex;
                const correct = optionIndex === currentQuestion.correctIndex;
                const style = revealed[questionIndex]
                  ? correct
                    ? 'border-green-500 bg-green-500/10 text-green-300'
                    : selected
                      ? 'border-red-500 bg-red-500/10 text-red-300'
                      : 'border-text-secondary/15 bg-background-tertiary'
                  : selected
                    ? 'border-accent bg-accent/10'
                    : 'border-text-secondary/15 bg-background-tertiary hover:border-accent/50';
                return (
                  <button
                    key={option}
                    onClick={() => {
                      if (revealed[questionIndex]) return;
                      setAnswers((previous) => ({ ...previous, [questionIndex]: optionIndex }));
                      setRevealed((previous) => ({ ...previous, [questionIndex]: true }));
                    }}
                    disabled={Boolean(revealed[questionIndex])}
                    className={`rounded-xl border p-4 text-left text-sm transition-colors ${style}`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>
          {revealed[questionIndex] && (
            <p className="rounded-xl border border-text-secondary/15 bg-background-tertiary p-4 text-sm text-text-secondary">
              {currentQuestion.explanation}
            </p>
          )}
          {quizError && <p role="alert" className="text-sm text-amber-400">{quizError}</p>}
          <div className="flex justify-between gap-3 border-t border-text-secondary/15 pt-5">
            <button
              onClick={() => setQuestionIndex((index) => Math.max(0, index - 1))}
              disabled={questionIndex === 0}
              className="rounded-xl border border-text-secondary/20 px-4 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={advanceQuiz}
              disabled={answers[questionIndex] === undefined}
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              {questionIndex < lesson.quiz.length - 1 ? 'Next question' : 'Unlock practice'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {step === 'practice' && (
        <section className="flex flex-col items-center gap-5 rounded-2xl border border-text-secondary/15 bg-background-secondary p-6 shadow-card">
          <div className="max-w-xl text-center">
            <h2 className="text-xl font-bold">Practice the idea</h2>
            <p className="mt-2 text-sm text-text-secondary">{lesson.practiceGoal}</p>
          </div>
          <ChessBoard
            engine={engine}
            onMove={() => setPracticeMoves((moves) => moves + 1)}
            onReset={() => {
              engine.load(lesson.fen);
              setPracticeMoves(0);
            }}
            isWhitePlayer
            allowUndo
            isInputEnabled
            whiteName="You"
            blackName="Practice board"
          />
          <div className="w-full max-w-xl border-t border-text-secondary/15 pt-5">
            {!practiceCompleted ? (
              <button
                onClick={finishPractice}
                disabled={practiceMoves === 0}
                className="w-full rounded-xl bg-green-600 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
              >
                Complete lesson
              </button>
            ) : (
              <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-green-400">
                  <CheckCircle2 className="h-5 w-5" /> Lesson completed
                </p>
                <Link
                  href={nextLesson ? `/learn/${nextLesson.id}` : '/learn'}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white"
                >
                  {nextLesson ? 'Next lesson' : 'Back to academy'} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
            {practiceMoves === 0 && !practiceCompleted && (
              <p className="mt-3 text-xs text-text-secondary">Make a legal move on the board to complete the practice.</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
