import { fireEvent, render, screen } from '@testing-library/react';
import LessonDetailPage from '../src/app/learn/[lessonId]/page';

jest.mock('next/navigation', () => ({
  useParams: () => ({ lessonId: 'l1-01' }),
}));

jest.mock('@/lib/i18n/context', () => ({
  useI18n: () => ({ language: 'en', t: (key: string) => key }),
}));

const lesson = {
  id: 'l1-01',
  level_number: 1,
  lesson_number: 1,
  title: { en: 'Chess basics' },
  summary: { en: 'Learn the basics.' },
  content: {
    objectives: [],
    sections: [{ title: { en: 'Theory' }, paragraphs: [{ en: 'Learn.' }] }],
    terminology: [],
    example: {
      fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
      solutionMoves: [],
      annotation: { en: 'Example' },
    },
    commonMistakes: [],
    professionalTips: [],
    exercises: [],
    takeaways: [],
  },
};

const question = {
  id: 'l1-01-q1',
  question_number: 1,
  difficulty: 'easy',
  question_type: 'multiple_choice',
  prompt: { en: 'Which answer is right?' },
  choices: [
    { id: 'right', label: { en: 'Right answer' } },
    { id: 'wrong', label: { en: 'Wrong answer' } },
  ],
  correctAnswer: 'right',
};

const fetchMock = jest.fn();

describe('Academy practice quiz', () => {
  beforeEach(() => {
    window.localStorage.clear();
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ lesson, questions: [question] }),
    } as Response);
    globalThis.fetch = fetchMock as typeof fetch;
  });

  afterEach(() => {
    delete (globalThis as { fetch?: typeof fetch }).fetch;
    fetchMock.mockReset();
  });

  it('reveals the correct answer, completes without scoring, and unlocks the next lesson', async () => {
    render(<LessonDetailPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Start the 20-question quiz' }));
    fireEvent.click(screen.getByRole('button', { name: /Wrong answer/ }));

    expect(screen.getByRole('status').textContent).toContain(
      'Incorrect. The correct answer is: Right answer'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Finish practice' }));

    expect((await screen.findByRole('heading', { name: 'Practice complete' })).textContent)
      .toBe('Practice complete');
    expect(screen.getByRole('link', { name: /Next lesson/ }).getAttribute('href'))
      .toBe('/learn/l1-02');
    expect(window.localStorage.getItem('chessarena_academy_l1-01')).toContain('"completed":true');
    expect(window.localStorage.getItem('chessarena_academy_l1-01')).not.toContain('"score"');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
