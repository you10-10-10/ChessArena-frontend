import { LESSON_CATALOG } from '../src/lib/learning/lessonCatalog';

describe('learning catalog', () => {
  it('contains at least 40 distinct lessons with lesson-specific content and quizzes', () => {
    expect(LESSON_CATALOG.length).toBeGreaterThanOrEqual(40);
    expect(new Set(LESSON_CATALOG.map((lesson) => lesson.id)).size).toBe(LESSON_CATALOG.length);
    expect(new Set(LESSON_CATALOG.map((lesson) => lesson.title)).size).toBe(LESSON_CATALOG.length);

    for (const lesson of LESSON_CATALOG) {
      expect(lesson.infoPages.length).toBeGreaterThanOrEqual(2);
      expect(lesson.quiz.length).toBeGreaterThanOrEqual(3);
      expect(lesson.fen.length).toBeGreaterThan(20);
      expect(lesson.practiceGoal.length).toBeGreaterThan(10);
    }
  });

  it('does not duplicate quiz questions across the catalog', () => {
    const questions = LESSON_CATALOG.flatMap((lesson) => lesson.quiz.map((quiz) => quiz.question));
    expect(new Set(questions).size).toBe(questions.length);
  });
});
