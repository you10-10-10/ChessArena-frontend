'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react';
import { LESSON_CATALOG } from '@/lib/learning/lessonCatalog';

const PROGRESS_KEY = 'chessarena.lesson-progress.v1';

export default function LearnAcademyPage() {
  const [completedLessons, setCompletedLessons] = useState<string[]>([]);
  const [progressError, setProgressError] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PROGRESS_KEY);
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
        throw new Error('Invalid saved lesson progress');
      }
      setCompletedLessons(parsed.filter((id) => LESSON_CATALOG.some((lesson) => lesson.id === id)));
    } catch (error) {
      console.error('Unable to load saved lesson progress:', error);
      setProgressError(true);
    }
  }, []);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 text-text-primary">
      <header className="mb-8 rounded-2xl border border-text-secondary/15 bg-background-secondary p-6 shadow-card">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
          <BookOpen className="h-4 w-4" />
          Interactive chess lessons
        </div>
        <h1 className="text-3xl font-bold md:text-4xl">Chess Academy</h1>
        <p className="mt-2 max-w-2xl text-text-secondary">
          At least 40 focused lessons across four levels, with topic-specific explanations, quizzes, and a legal-move practice board.
        </p>
        <p className="mt-4 text-sm text-text-secondary">
          Progress saved on this device: <span className="font-semibold text-text-primary">{completedLessons.length}/{LESSON_CATALOG.length}</span>
        </p>
        {progressError && (
          <p role="status" className="mt-2 text-sm text-amber-400">
            Saved progress could not be read. Your lessons are still available; browser storage may be disabled or contain invalid data.
          </p>
        )}
      </header>

      <section aria-label="Available lessons" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {LESSON_CATALOG.map((lesson) => {
          const completed = completedLessons.includes(lesson.id);
          return (
            <article
              key={lesson.id}
              className="flex flex-col justify-between rounded-2xl border border-text-secondary/15 bg-background-secondary p-6 shadow-card transition-colors hover:border-accent/40"
            >
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <span className="rounded-full border border-text-secondary/15 bg-background-tertiary px-3 py-1 text-xs text-text-secondary">
                    {lesson.level} · {lesson.duration} min
                  </span>
                  {completed && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-400">
                      <CheckCircle2 className="h-4 w-4" /> Completed
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold">{lesson.title}</h2>
                <p className="mt-2 text-sm leading-6 text-text-secondary">{lesson.description}</p>
                <p className="mt-4 text-xs text-text-secondary">
                  {lesson.infoPages.length} learning sections · {lesson.quiz.length} quiz questions · interactive practice
                </p>
              </div>
              <Link
                href={`/learn/${lesson.id}`}
                className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                {completed ? 'Review lesson' : 'Start lesson'} <ArrowRight className="h-4 w-4" />
              </Link>
            </article>
          );
        })}
      </section>
    </main>
  );
}
