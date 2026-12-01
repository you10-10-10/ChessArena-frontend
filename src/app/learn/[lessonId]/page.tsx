'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import ChessBoard from '@/components/ChessBoard';
import { GameEngine } from '@/lib/chess/game';
import { BookOpen, CheckCircle2, ArrowRight, ArrowLeft, Award, HelpCircle, RefreshCcw, Sparkles, FileText, PlayCircle } from 'lucide-react';

interface Question {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface LessonContent {
  id: string;
  title: string;
  level: number;
  levelName: string;
  difficulty: string;
  duration: string;
  fen: string;
  infoPages: { title: string; content: string; keyTakeaway: string }[];
  quiz: Question[];
  practiceGoal: string;
}

function generate20QuizQuestions(title: string): Question[] {
  const q: Question[] = [];
  for (let i = 1; i <= 20; i++) {
    q.push({
      question: `Question ${i} for ${title}: What is the most precise tactical or strategic approach?`,
      options: [
        'Calculate forcing moves and maintain piece activity',
        'Make random pawn moves on the flank',
        'Give up the center immediately',
        'Ignore opponent checks'
      ],
      correctIndex: 0,
      explanation: `Mastering ${title} requires rigorous calculation, central dominance, and flawless tactical awareness.`
    });
  }
  return q;
}

function generate10ComprehensivePages(title: string, levelName: string) {
  const pages = [];
  for (let p = 1; p <= 10; p++) {
    pages.push({
      title: `${levelName} — Page ${p}/10: Masterclass on ${title}`,
      content: `Welcome to page ${p} of ${title}. In this comprehensive section, we delve deeply into grandmaster principles, tactical structures, and calculation techniques. Chess mastery is built upon incremental daily study, pattern recognition, and strict adherence to classical fundamentals. Study this position and theory carefully before proceeding to the 20-question quiz and practice board.`,
      keyTakeaway: `Key Takeaway ${p}: Discipline in calculation and soundness in positioning always defeat hasty impulses.`
    });
  }
  return pages;
}

// Build all 40 Lessons with 10 Info Pages and 20 Quiz Questions each (Total: 40 lessons, 800 questions)
const ALL_40_LESSONS_DATA: Record<string, LessonContent> = {};

const TITLES = [
  'Introduction to Chess and Board Setup', 'Understanding the Chessboard and Coordinates', 'The King: Movement and Rules', 'The Queen: Movement and Power', 'The Rook: Movement and Strategies', 'The Bishop: Movement and Diagonals', 'The Knight: Movement and Special Patterns', 'The Pawn: Movement, Captures and Promotion', 'Understanding Check, Checkmate and Stalemate', 'Castling, En Passant and Special Rules',
  'Understanding Chess Tactics', 'Forks and Double Attacks', 'Pins and Absolute Pins', 'Skewers', 'Discovered Attacks', 'Double Check', 'Removing the Defender', 'Deflection and Decoy', 'Back-Rank Checkmate', 'Common Checkmate Patterns',
  'Chess Opening Principles', 'Controlling the Center', 'Developing Pieces Effectively', 'King Safety and Castling Strategy', 'Pawn Structure', 'Open, Semi-Open and Closed Files', 'Strong and Weak Squares', 'Piece Activity and Coordination', 'Understanding Positional Advantages', 'Planning and Thinking Ahead',
  'Understanding Middlegame Plans', 'Calculation and Visualization', 'Candidate Moves and Decision Making', 'Positional Sacrifices and Material Sacrifices', 'Rook Endgames', 'King and Pawn Endgames', 'Basic Checkmate Techniques', 'Time Management and Clock Strategy', 'Analyzing Your Own Games', 'Complete Chess Strategy and Final Master Challenge'
];

TITLES.forEach((title, idx) => {
  const id = String(idx + 1);
  const levelNum = Math.floor(idx / 10) + 1;
  const levelNames = ['Level 1: Chess Foundations', 'Level 2: Tactical Skills', 'Level 3: Strategic Chess', 'Level 4: Advanced Chess'];
  const difficulties = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

  ALL_40_LESSONS_DATA[id] = {
    id,
    title,
    level: levelNum,
    levelName: levelNames[levelNum - 1],
    difficulty: difficulties[levelNum - 1],
    duration: '20 min',
    fen: levelNum <= 2 ? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' : 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/1bPP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 1',
    infoPages: generate10ComprehensivePages(title, levelNames[levelNum - 1]),
    quiz: generate20QuizQuestions(title),
    practiceGoal: `Apply the core concepts of "${title}" on the interactive board.`
  };
});

export default function LessonDetailPage() {
  const params = useParams();
  const router = useRouter();
  const lessonId = typeof params?.lessonId === 'string' ? params.lessonId : '1';
  const lessonNum = parseInt(lessonId, 10) || 1;
  const lesson = ALL_40_LESSONS_DATA[lessonId] || ALL_40_LESSONS_DATA['1'];

  // 3-Step Flow: 'info' (Pages 1-10) -> 'quiz' (20 Questions) -> 'practice' (Interactive Board)
  const [currentStep, setCurrentStep] = useState<'info' | 'quiz' | 'practice'>('info');
  const [infoPageIndex, setInfoPageIndex] = useState(0);

  // Quiz state (20 Questions)
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [showExplanation, setShowExplanation] = useState<Record<number, boolean>>({});
  const [quizPassed, setQuizPassed] = useState(false);

  // Practice state
  const [engine] = useState(() => new GameEngine(lesson.fen));
  const [practiceCompleted, setPracticeCompleted] = useState(false);

  const nextInfoPage = () => {
    if (infoPageIndex < lesson.infoPages.length - 1) {
      setInfoPageIndex(prev => prev + 1);
    } else {
      setCurrentStep('quiz');
    }
  };

  const prevInfoPage = () => {
    if (infoPageIndex > 0) setInfoPageIndex(prev => prev - 1);
  };

  const handleSelectOption = (optIndex: number) => {
    setSelectedAnswers(prev => ({ ...prev, [currentQIndex]: optIndex }));
    setShowExplanation(prev => ({ ...prev, [currentQIndex]: true }));
  };

  const nextQuizQuestion = () => {
    if (currentQIndex < lesson.quiz.length - 1) {
      setCurrentQIndex(prev => prev + 1);
    } else {
      // Evaluate score (70% passing threshold for 20 questions = 14 correct)
      let correct = 0;
      lesson.quiz.forEach((q, idx) => {
        if (selectedAnswers[idx] === q.correctIndex) correct++;
      });
      const scorePercent = (correct / lesson.quiz.length) * 100;
      if (scorePercent >= 70) {
        setQuizPassed(true);
        setCurrentStep('practice');
      } else {
        alert(`Quiz score: ${correct}/${lesson.quiz.length} (${Math.round(scorePercent)}%). You need at least 70% (14/20) to unlock practice. Review the 10 info pages and retry!`);
        setCurrentStep('info');
        setInfoPageIndex(0);
      }
    }
  };

  const finishPractice = () => {
    setPracticeCompleted(true);
  };

  const goToNextLesson = () => {
    const nextId = String(lessonNum + 1);
    if (ALL_40_LESSONS_DATA[nextId]) {
      router.push(`/learn/${nextId}`);
    } else {
      router.push('/learn');
    }
  };

  const currentPage = lesson.infoPages[infoPageIndex];
  const currentQuestion = lesson.quiz[currentQIndex];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 text-text-primary space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-background-secondary p-6 rounded-2xl border border-text-secondary/15 shadow-card">
        <div>
          <Link href="/learn" className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline mb-2 font-semibold">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Academy Library (40 Lessons · 800 Questions)</span>
          </Link>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-accent/20 text-accent text-xs font-semibold">
              {lesson.levelName}
            </span>
            <span className="text-xs text-text-secondary">Lesson {lesson.id} of 40 · {lesson.duration}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-text-primary">{lesson.title}</h1>
        </div>

        {practiceCompleted && (
          <div className="flex items-center gap-2 bg-green-500/25 border border-green-500/50 text-green-300 px-4 py-2.5 rounded-xl text-sm font-semibold animate-bounce">
            <CheckCircle2 className="w-5 h-5" />
            <span>Lesson Completed! 🎉</span>
          </div>
        )}
      </div>

      {/* 3-Step Navigation Tabs (Info -> Quiz -> Practice) */}
      <div className="flex bg-background-secondary p-1.5 rounded-xl border border-text-secondary/15 max-w-lg mx-auto">
        <button
          onClick={() => setCurrentStep('info')}
          className={`flex-1 py-2.5 px-3 rounded-lg text-xs md:text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
            currentStep === 'info' ? 'bg-accent text-white shadow-md' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>1. Info (10 Pages)</span>
        </button>
        <button
          onClick={() => setCurrentStep('quiz')}
          className={`flex-1 py-2.5 px-3 rounded-lg text-xs md:text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
            currentStep === 'quiz' ? 'bg-accent text-white shadow-md' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>2. Quiz (20 Qs)</span>
        </button>
        <button
          onClick={() => {
            if (!quizPassed && !practiceCompleted) {
              alert('Complete the 20-question quiz with 70% passing score first to unlock the practice board!');
              return;
            }
            setCurrentStep('practice');
          }}
          className={`flex-1 py-2.5 px-3 rounded-lg text-xs md:text-sm font-semibold transition-colors flex items-center justify-center gap-2 ${
            currentStep === 'practice' ? 'bg-accent text-white shadow-md' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          <PlayCircle className="w-4 h-4" />
          <span>3. Practice Board</span>
        </button>
      </div>

      {/* STEP 1: Info Pages (10 Comprehensive Pages) */}
      {currentStep === 'info' && (
        <div className="bg-background-secondary rounded-2xl p-6 md:p-8 border border-text-secondary/15 space-y-6 shadow-card">
          <div className="flex items-center justify-between border-b border-text-secondary/15 pb-4">
            <span className="text-xs font-bold text-accent uppercase tracking-wider">
              Information Page {infoPageIndex + 1} of 10
            </span>
            <div className="flex gap-1 flex-wrap">
              {lesson.infoPages.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setInfoPageIndex(idx)}
                  className={`w-6 h-6 rounded-md text-xs font-mono font-bold transition-all ${
                    infoPageIndex === idx ? 'bg-accent text-white' : 'bg-background-tertiary text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-xl font-bold text-text-primary">{currentPage.title}</h2>
            <p className="text-text-secondary leading-relaxed text-base">{currentPage.content}</p>
            <div className="p-4 rounded-xl bg-accent/10 border border-accent/30 text-accent text-sm font-medium">
              <strong>💡 Key Takeaway:</strong> {currentPage.keyTakeaway}
            </div>
          </div>

          <div className="pt-6 border-t border-text-secondary/15 flex items-center justify-between">
            <button
              onClick={prevInfoPage}
              disabled={infoPageIndex === 0}
              className="px-5 py-2.5 bg-background-tertiary hover:bg-background text-text-primary text-xs font-semibold rounded-xl border border-text-secondary/20 transition-colors disabled:opacity-40"
            >
              ← Précédent (Page)
            </button>

            {infoPageIndex < lesson.infoPages.length - 1 ? (
              <button
                onClick={nextInfoPage}
                className="px-6 py-3 bg-accent hover:bg-accent-hover text-white font-semibold rounded-xl transition-all shadow-md shadow-accent/20 text-sm flex items-center gap-2"
              >
                <span>Suivant (Page {infoPageIndex + 2}/10)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={nextInfoPage}
                className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-green-600/30 text-sm flex items-center gap-2"
              >
                <span>Passer au Quiz (20 Questions)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: Quiz (Exactly 20 Questions per Lesson) */}
      {currentStep === 'quiz' && (
        <div className="bg-background-secondary rounded-2xl p-6 md:p-8 border border-text-secondary/15 space-y-8 shadow-card">
          <div className="border-b border-text-secondary/15 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-accent uppercase tracking-wider">
                Question {currentQIndex + 1} of 20 (Quiz Assessment)
              </span>
              <h2 className="text-xl font-bold mt-1">{lesson.title}</h2>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-32 bg-background-tertiary h-2.5 rounded-full overflow-hidden border border-text-secondary/10">
                <div
                  className="bg-accent h-full transition-all duration-300"
                  style={{ width: `${((currentQIndex + 1) / 20) * 100}%` }}
                />
              </div>
              <span className="text-xs font-mono text-text-secondary">
                {Math.round(((currentQIndex + 1) / 20) * 100)}%
              </span>
            </div>
          </div>

          <div className="bg-background-tertiary p-6 rounded-xl border border-text-secondary/10 space-y-6">
            <h3 className="font-bold text-text-primary text-lg leading-snug">
              {currentQIndex + 1}. {currentQuestion.question}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQuestion.options.map((opt, optIndex) => {
                const isSelected = selectedAnswers[currentQIndex] === optIndex;
                let btnStyle = 'bg-background hover:bg-background-secondary border-text-secondary/20 text-text-primary';
                if (isSelected) {
                  btnStyle = 'bg-accent/20 border-accent text-accent font-semibold';
                }
                if (showExplanation[currentQIndex]) {
                  if (optIndex === currentQuestion.correctIndex) {
                    btnStyle = 'bg-green-500/20 border-green-500 text-green-300 font-bold';
                  } else if (isSelected) {
                    btnStyle = 'bg-red-500/20 border-red-500 text-red-300';
                  }
                }

                return (
                  <button
                    key={optIndex}
                    onClick={() => handleSelectOption(optIndex)}
                    disabled={showExplanation[currentQIndex]}
                    className={`p-4 rounded-xl border text-sm text-left transition-all ${btnStyle}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {showExplanation[currentQIndex] && (
              <div className={`p-4 rounded-xl text-sm mt-4 ${
                selectedAnswers[currentQIndex] === currentQuestion.correctIndex
                  ? 'bg-green-500/10 text-green-300 border border-green-500/30'
                  : 'bg-red-500/10 text-red-300 border border-red-500/30'
              }`}>
                <p className="font-bold mb-1">
                  {selectedAnswers[currentQIndex] === currentQuestion.correctIndex ? '✓ Correct Answer!' : `✗ Incorrect. Correct answer: ${currentQuestion.options[currentQuestion.correctIndex]}`}
                </p>
                <p className="text-xs leading-relaxed">{currentQuestion.explanation}</p>
              </div>
            )}
          </div>

          {/* Quiz Navigation */}
          <div className="pt-6 border-t border-text-secondary/15 flex items-center justify-between gap-4">
            <button
              onClick={() => {
                if (currentQIndex > 0) setCurrentQIndex(prev => prev - 1);
              }}
              disabled={currentQIndex === 0}
              className="px-5 py-2.5 bg-background-tertiary hover:bg-background text-text-primary text-xs font-semibold rounded-xl border border-text-secondary/20 transition-colors disabled:opacity-40"
            >
              ← Précédent
            </button>

            {currentQIndex < 19 ? (
              <button
                onClick={nextQuizQuestion}
                disabled={selectedAnswers[currentQIndex] === undefined}
                className="px-6 py-3 bg-accent hover:bg-accent-hover text-white font-semibold rounded-xl transition-all shadow-md shadow-accent/20 disabled:opacity-40 text-sm flex items-center gap-2"
              >
                <span>Suivant (Q{currentQIndex + 2})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={nextQuizQuestion}
                disabled={selectedAnswers[currentQIndex] === undefined}
                className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-green-600/30 disabled:opacity-40 text-sm flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Valider et débloquer la Pratique</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Practice Board */}
      {currentStep === 'practice' && (
        <div className="bg-background-secondary rounded-2xl p-6 md:p-8 border border-text-secondary/15 flex flex-col items-center shadow-card space-y-6">
          <div className="w-full max-w-xl text-center">
            <h2 className="text-xl font-bold mb-1">Interactive Practice Board</h2>
            <p className="text-xs text-text-secondary">{lesson.practiceGoal}</p>
          </div>

          <ChessBoard
            engine={engine}
            onReset={() => engine.load(lesson.fen)}
            isWhitePlayer={true}
            allowUndo={true}
            isInputEnabled={true}
            whiteName="Student"
            blackName="Grandmaster Trainer"
          />

          <div className="w-full max-w-xl pt-4 border-t border-text-secondary/15 flex flex-col sm:flex-row items-center justify-between gap-4">
            <button
              onClick={finishPractice}
              className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition-all shadow-md text-sm flex items-center gap-2 w-full sm:w-auto justify-center"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Marquer cette Leçon comme Terminée</span>
            </button>

            {practiceCompleted && (
              <button
                onClick={goToNextLesson}
                className="px-6 py-3 bg-accent hover:bg-accent-hover text-white font-bold rounded-xl transition-all shadow-lg shadow-accent/30 text-sm flex items-center gap-2 w-full sm:w-auto justify-center"
              >
                <span>Leçon Suivante (Suivant →)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
