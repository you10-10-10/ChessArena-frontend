'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, ArrowRight, Trophy, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';

interface LessonMeta {
  id: string;
  title: string;
  level: number;
  levelName: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
  duration: string;
  description: string;
}

const ALL_40_LESSONS: LessonMeta[] = [
  // LEVEL 1 — Chess Foundations (Lessons 1–10)
  { id: '1', title: 'Introduction to Chess and Board Setup', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '15 min', description: 'Learn the history of chess, board orientation, and correct piece placement.' },
  { id: '2', title: 'Understanding the Chessboard and Coordinates', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '15 min', description: 'Master algebraic notation, files, ranks, and diagonals.' },
  { id: '3', title: 'The King: Movement and Rules', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '15 min', description: 'Understand the most important piece on the board and how it moves and defends.' },
  { id: '4', title: 'The Queen: Movement and Power', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '15 min', description: 'Master the most powerful piece combining rook and bishop powers.' },
  { id: '5', title: 'The Rook: Movement and Strategies', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '15 min', description: 'Learn how rooks dominate open files and execute ladder mates.' },
  { id: '6', title: 'The Bishop: Movement and Diagonals', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '15 min', description: 'Understand light-squared and dark-squared bishop controls.' },
  { id: '7', title: 'The Knight: Movement and Special Patterns', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '20 min', description: 'Master L-shaped jumps and how knights hop over other pieces.' },
  { id: '8', title: 'The Pawn: Movement, Captures and Promotion', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '20 min', description: 'Learn pawn marching, diagonal captures, and queen promotion.' },
  { id: '9', title: 'Understanding Check, Checkmate and Stalemate', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '20 min', description: 'Distinguish between check, checkmate, and accidental stalemate draws.' },
  { id: '10', title: 'Castling, En Passant and Special Rules', level: 1, levelName: 'Level 1: Chess Foundations', difficulty: 'Beginner', duration: '20 min', description: 'Master king safety via castling and the tricky en passant pawn capture.' },

  // LEVEL 2 — Tactical Skills (Lessons 11–20)
  { id: '11', title: 'Understanding Chess Tactics', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '20 min', description: 'Introduction to short-term sequences that win material and force checkmates.' },
  { id: '12', title: 'Forks and Double Attacks', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '20 min', description: 'Attack two pieces simultaneously with knights, pawns, or queens.' },
  { id: '13', title: 'Pins and Absolute Pins', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '20 min', description: 'Paralyze enemy pieces that cannot move without exposing their king.' },
  { id: '14', title: 'Skewers', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '20 min', description: 'Attack a high-value piece and force it to move, exposing a piece behind it.' },
  { id: '15', title: 'Discovered Attacks', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '25 min', description: 'Move one piece to reveal a devastating attack from a hidden piece behind.' },
  { id: '16', title: 'Double Check', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '20 min', description: 'Attack the king with two pieces simultaneously, forcing the king to move.' },
  { id: '17', title: 'Removing the Defender', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '25 min', description: 'Eliminate or lure away the piece guarding an important target.' },
  { id: '18', title: 'Deflection and Decoy', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '25 min', description: 'Force an opponent piece away from its defensive post.' },
  { id: '19', title: 'Back-Rank Checkmate', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '20 min', description: 'Trap an un-castled king on its starting rank behind its own pawns.' },
  { id: '20', title: 'Common Checkmate Patterns', level: 2, levelName: 'Level 2: Tactical Skills', difficulty: 'Intermediate', duration: '25 min', description: 'Master classic checkmating nets like Boden\'s mate, Smyslov\'s mate, and more.' },

  // LEVEL 3 — Strategic Chess (Lessons 21–30)
  { id: '21', title: 'Chess Opening Principles', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '25 min', description: 'Control the center, develop minor pieces, and secure king safety.' },
  { id: '22', title: 'Controlling the Center', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '25 min', description: 'Dominate e4, d4, e5, and d5 for maximum piece mobility.' },
  { id: '23', title: 'Developing Pieces Effectively', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '25 min', description: 'Bring knights and bishops to active squares without wasting tempi.' },
  { id: '24', title: 'King Safety and Castling Strategy', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '25 min', description: 'Evaluate when to castle short, long, or keep the king in the center.' },
  { id: '25', title: 'Pawn Structure', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '30 min', description: 'Understand pawn chains, isolated pawns, doubled pawns, and passed pawns.' },
  { id: '26', title: 'Open, Semi-Open and Closed Files', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '25 min', description: 'Place rooks on open files to control the board.' },
  { id: '27', title: 'Strong and Weak Squares', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '30 min', description: 'Identify holes in opponent positions and plant outpost knights.' },
  { id: '28', title: 'Piece Activity and Coordination', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '25 min', description: 'Ensure all pieces work together harmoniously toward a common plan.' },
  { id: '29', title: 'Understanding Positional Advantages', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '30 min', description: 'Convert space advantage, bishop pair, and better pawn structure into wins.' },
  { id: '30', title: 'Planning and Thinking Ahead', level: 3, levelName: 'Level 3: Strategic Chess', difficulty: 'Advanced', duration: '30 min', description: 'Formulate multi-move plans based on positional requirements.' },

  // LEVEL 4 — Advanced Chess (Lessons 31–40)
  { id: '31', title: 'Understanding Middlegame Plans', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '35 min', description: 'Transition smoothly from openings into active middlegame attacks.' },
  { id: '32', title: 'Calculation and Visualization', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '35 min', description: 'Calculate variations multiple moves deep in your head without moving pieces.' },
  { id: '33', title: 'Candidate Moves and Decision Making', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '35 min', description: 'Systematically find all plausible candidate moves before choosing the best one.' },
  { id: '34', title: 'Positional Sacrifices and Material Sacrifices', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '40 min', description: 'Sacrifice material for long-term initiative, attack, or structural dominance.' },
  { id: '35', title: 'Rook Endgames', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '35 min', description: 'Master Lucena and Philidor positions in rook-and-pawn endgames.' },
  { id: '36', title: 'King and Pawn Endgames', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '35 min', description: 'Master the rule of the square, opposition, and key breakthrough squares.' },
  { id: '37', title: 'Basic Checkmate Techniques', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '30 min', description: 'Checkmate efficiently with King + Rook and King + Two Bishops.' },
  { id: '38', title: 'Time Management and Clock Strategy', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '30 min', description: 'Manage your time effectively in bullet, blitz, and classical time controls.' },
  { id: '39', title: 'Analyzing Your Own Games', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '35 min', description: 'Review your losses and wins to discover recurring tactical and strategic mistakes.' },
  { id: '40', title: 'Complete Chess Strategy and Final Master Challenge', level: 4, levelName: 'Level 4: Advanced Chess', difficulty: 'Expert', duration: '45 min', description: 'Ultimate grandmaster curriculum summary and comprehensive final examination.' },
];

export default function LearnAcademyPage() {
  const [selectedLevel, setSelectedLevel] = useState<number | 'All'>('All');
  const { t } = useI18n();

  const levels = [
    { id: 'All', name: 'All 40 Lessons' },
    { id: 1, name: 'Level 1: Foundations' },
    { id: 2, name: 'Level 2: Tactics' },
    { id: 3, name: 'Level 3: Strategy' },
    { id: 4, name: 'Level 4: Advanced' },
  ];

  const filteredLessons = selectedLevel === 'All'
    ? ALL_40_LESSONS
    : ALL_40_LESSONS.filter(l => l.level === selectedLevel);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 text-text-primary">
      <header className="mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-background-secondary p-6 rounded-2xl border border-text-secondary/15 shadow-card">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-3 py-1 bg-accent/20 text-accent text-xs font-semibold rounded-full border border-accent/30 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              ChessAcademy Ultimate (40 Lessons · 800 Questions)
            </span>
          </div>
          <h1 className="text-3xl font-bold md:text-4xl text-text-primary">Professional Chess Curriculum</h1>
          <p className="mt-1 text-text-secondary">Master chess through 4 progressive levels, 40 comprehensive lessons, and 800 verified quiz questions.</p>
        </div>
        <div className="bg-background-tertiary p-4 rounded-xl border border-text-secondary/15 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-accent/20 flex items-center justify-center text-accent font-bold">
            <Trophy className="w-6 h-6 text-yellow-400" />
          </div>
          <div>
            <p className="text-xs text-text-secondary">Curriculum Scope</p>
            <p className="font-semibold text-text-primary">40 Lessons · 800 Questions</p>
          </div>
        </div>
      </header>

      {/* Level Filter */}
      <div className="flex overflow-x-auto gap-2 pb-4 mb-8 no-scrollbar">
        {levels.map((lvl) => (
          <button
            key={lvl.id}
            onClick={() => setSelectedLevel(lvl.id as any)}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
              selectedLevel === lvl.id
                ? 'bg-accent text-white shadow-md shadow-accent/20'
                : 'bg-background-secondary text-text-secondary hover:bg-background-tertiary hover:text-text-primary border border-text-secondary/10'
            }`}
          >
            {lvl.name}
          </button>
        ))}
      </div>

      {/* Lessons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredLessons.map((lesson) => (
          <div
            key={lesson.id}
            className="bg-background-secondary rounded-2xl p-6 border border-text-secondary/15 hover:border-accent/40 transition-all flex flex-col justify-between group shadow-card"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs px-2.5 py-1 rounded-full bg-background-tertiary text-text-secondary border border-text-secondary/10 font-mono">
                  Lesson {lesson.id}
                </span>
                <span className="text-xs text-accent font-semibold">{lesson.levelName}</span>
              </div>
              <h3 className="text-lg font-bold text-text-primary mb-2 group-hover:text-accent transition-colors">
                {lesson.title}
              </h3>
              <p className="text-text-secondary text-sm mb-6 line-clamp-3">
                {lesson.description}
              </p>
            </div>

            <div className="pt-4 border-t border-text-secondary/10 flex items-center justify-between">
              <span className="text-xs text-text-secondary font-mono">⏱️ {lesson.duration}</span>
              <Link
                href={`/learn/${lesson.id}`}
                className="px-4 py-2 bg-accent hover:bg-accent-hover text-white text-sm font-semibold rounded-xl transition-colors flex items-center gap-1.5 shadow-md shadow-accent/20"
              >
                <span>Start Lesson</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
