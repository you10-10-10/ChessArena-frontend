'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Chessboard } from 'react-chessboard';
import { GameEngine } from '@/lib/chess/game';
import { useI18n } from '@/lib/i18n/context';
import { formatTime } from '@/lib/utils';
import { ArrowLeftRight, CircleAlert, RotateCcw, Undo2 } from 'lucide-react';

interface ChessBoardProps {
  engine: GameEngine;
  onMove?: (move: string) => void;
  onReset: () => void;
  isWhitePlayer: boolean;
  whiteTime?: number;
  blackTime?: number;
  initialOrientation?: 'white' | 'black';
  allowReset?: boolean;
  allowUndo?: boolean;
  undoPlies?: number;
  isInputEnabled?: boolean;
  isHotSeat?: boolean;
  showPlayerInfo?: boolean;
  onPositionChange?: () => void;
  whiteName?: string;
  blackName?: string;
  whiteRating?: number;
  blackRating?: number;
}

export default function ChessBoard({
  engine,
  onMove,
  onReset,
  isWhitePlayer,
  whiteTime,
  blackTime,
  initialOrientation = 'white',
  allowReset = true,
  allowUndo = true,
  undoPlies = 1,
  isInputEnabled = true,
  isHotSeat = false,
  showPlayerInfo = true,
  onPositionChange,
  whiteName = 'White Player',
  blackName = 'Black Player',
  whiteRating = 200,
  blackRating = 200,
}: ChessBoardProps) {
  const { t } = useI18n();
  const [orientation, setOrientation] = useState<'white' | 'black'>(initialOrientation);
  const [lastMove, setLastMove] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [promotionMove, setPromotionMove] = useState<{ from: string; to: string } | null>(null);
  const [, setPositionVersion] = useState(0);

  const fen = engine.fen;
  const check = engine.inCheck;
  const gameOver = engine.gameOver;
  const result = engine.result;
  const canPlayTurn = isInputEnabled && !gameOver
    && (isHotSeat || engine.turn === (isWhitePlayer ? 'w' : 'b'));
  const legalDestinations = selectedSquare ? engine.getLegalDestinations(selectedSquare) : [];
  const moveHistory = useMemo(() => engine.moveHistory, [engine, fen]);

  useEffect(() => {
    const previousMove = engine.moveHistory.at(-1);
    setLastMove(previousMove ? `${previousMove.from}${previousMove.to}` : null);
    setSelectedSquare(null);
    setPositionVersion(version => version + 1);
  }, [engine, fen]);

  const completeMove = (from: string, to: string, promotion: 'q' | 'r' | 'b' | 'n' = 'q') => {
    const moveResult = engine.moveFromSquares(from, to, promotion);
    if (!moveResult.success || !moveResult.move) return false;

    setLastMove(`${from}${to}`);
    setSelectedSquare(null);
    setPromotionMove(null);
    setPositionVersion(version => version + 1);
    onMove?.(`${from}${to}${promotion === 'q' ? '' : promotion}`);
    return true;
  };

  const onPieceDrop = ({ sourceSquare, targetSquare }: { sourceSquare: string; targetSquare: string | null }) => {
    if (!targetSquare || !canPlayTurn) return false;

    const destinations = engine.getLegalDestinations(sourceSquare)
      .filter(destination => destination.to === targetSquare);
    if (destinations.length === 0) return false;

    if (destinations.some(destination => destination.promotion)) {
      setPromotionMove({ from: sourceSquare, to: targetSquare });
      return false;
    }

    completeMove(sourceSquare, targetSquare);
    return true;
  };

  const handleSquareClick = ({ piece, square }: { piece: { pieceType: string } | null; square: string }) => {
    if (!canPlayTurn || promotionMove) return;

    if (selectedSquare) {
      const destinations = engine.getLegalDestinations(selectedSquare)
        .filter(destination => destination.to === square);
      if (destinations.length > 0) {
        if (destinations.some(destination => destination.promotion)) {
          setPromotionMove({ from: selectedSquare, to: square });
          return;
        }
        completeMove(selectedSquare, square);
        return;
      }
    }

    const selectedPiece = piece ? engine.getPieceAt(square) : null;
    if (selectedPiece?.color === engine.turn) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleUndo = () => {
    let undone = false;
    for (let index = 0; index < Math.max(1, undoPlies); index += 1) {
      if (!engine.undo()) break;
      undone = true;
    }
    if (!undone) return;
    setLastMove(null);
    setSelectedSquare(null);
    setPositionVersion(version => version + 1);
    onPositionChange?.();
  };

  const handleReset = () => {
    engine.reset();
    setLastMove(null);
    setSelectedSquare(null);
    setPromotionMove(null);
    setPositionVersion(version => version + 1);
    onReset();
  };

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.slice(0, 2)] = { backgroundColor: 'rgba(250, 204, 21, 0.4)' };
    squareStyles[lastMove.slice(2, 4)] = { backgroundColor: 'rgba(250, 204, 21, 0.4)' };
  }
  if (selectedSquare) {
    squareStyles[selectedSquare] = { boxShadow: 'inset 0 0 0 4px rgba(59, 130, 246, 0.9)' };
  }
  for (const destination of legalDestinations) {
    const occupied = engine.getPieceAt(destination.to);
    squareStyles[destination.to] = {
      ...(squareStyles[destination.to] ?? {}),
      ...(destination.capture || occupied
        ? { boxShadow: 'inset 0 0 0 4px rgba(34, 197, 94, 0.85)' }
        : { backgroundImage: 'radial-gradient(circle, rgba(34, 197, 94, 0.75) 18%, transparent 20%)' }),
    };
  }

  const topPlayerName = orientation === 'white' ? blackName : whiteName;
  const topPlayerRating = orientation === 'white' ? blackRating : whiteRating;
  const topPlayerTime = orientation === 'white' ? blackTime : whiteTime;

  const bottomPlayerName = orientation === 'white' ? whiteName : blackName;
  const bottomPlayerRating = orientation === 'white' ? whiteRating : blackRating;
  const bottomPlayerTime = orientation === 'white' ? whiteTime : blackTime;
  const topIsToMove = !gameOver && engine.turn === (orientation === 'white' ? 'b' : 'w');
  const bottomIsToMove = !gameOver && engine.turn === (orientation === 'white' ? 'w' : 'b');

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:gap-6">
      {/* Main Chessboard Column */}
      <section className="flex min-w-0 flex-col items-center rounded-3xl border border-text-secondary/15 bg-gradient-to-br from-background-secondary via-background-secondary to-background-tertiary/70 p-3 shadow-2xl sm:p-5">
        <div className="mb-3 flex w-full items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent-light">
              {t('boardMoveCount')}
            </p>
            <p className="mt-0.5 truncate text-xs tabular-nums text-text-secondary">
              {moveHistory.length.toLocaleString()}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-text-secondary/10 bg-background/70 px-3 py-1.5 text-xs font-medium text-text-secondary">
            <span className={`h-2 w-2 rounded-full ${gameOver ? 'bg-text-muted' : 'bg-accent shadow-[0_0_10px_rgba(165,209,134,0.65)]'}`} />
            {gameOver
              ? result === 'white_wins'
                ? t('boardWhiteWins')
                : result === 'black_wins'
                  ? t('boardBlackWins')
                  : t('boardDraw')
              : `${t('boardToMove')}: ${engine.turn === 'w' ? t('white') : t('black')}`}
          </div>
        </div>
        {showPlayerInfo && (
          <div className={`mb-2 flex min-h-16 w-full items-center justify-between rounded-xl border px-3 py-2.5 transition-colors sm:px-4 ${topIsToMove ? 'border-accent/45 bg-accent/10 shadow-[0_0_24px_rgba(165,209,134,0.08)]' : 'border-text-secondary/10 bg-background-tertiary/75'}`}>
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-background-secondary text-sm font-bold text-text-primary ring-1 ring-inset ring-text-secondary/10">
                {topPlayerName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text-primary">{topPlayerName}</p>
                <p className="text-xs text-text-secondary">{t('boardRating')}: {topPlayerRating}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {topIsToMove && <span className="hidden text-[10px] font-bold uppercase tracking-wide text-accent-light sm:inline">{t('boardToMove')}</span>}
              {topPlayerTime !== undefined && (
              <div className={`rounded-lg border px-3 py-1 font-mono text-lg font-bold tabular-nums ${topIsToMove ? 'border-accent/30 bg-accent/10 text-accent-light' : 'border-text-secondary/15 bg-background text-text-primary'}`}>
                {formatTime(topPlayerTime)}
              </div>
              )}
            </div>
          </div>
        )}

        {/* Proportional Chessboard Container */}
        <div className="w-full rounded-2xl bg-gradient-to-br from-accent/70 via-text-secondary/20 to-accent/30 p-1 shadow-[0_20px_60px_rgba(0,0,0,0.36)]">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-background shadow-inner">
            <Chessboard
              options={{
                position: fen,
                boardOrientation: orientation,
                squareStyles,
                allowDragging: canPlayTurn && !promotionMove,
                canDragPiece: ({ square }) => {
                  const piece = square ? engine.getPieceAt(square) : null;
                  return canPlayTurn && Boolean(piece)
                    && (isHotSeat || piece?.color === (isWhitePlayer ? 'w' : 'b'));
                },
                onPieceDrop,
                onSquareClick: handleSquareClick,
                showNotation: true,
                allowDrawingArrows: true,
                boardStyle: {
                  width: '100%',
                  height: '100%',
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '8px',
                },
              }}
            />
          </div>
        </div>

        {showPlayerInfo && (
          <div className={`mt-2 flex min-h-16 w-full items-center justify-between rounded-xl border px-3 py-2.5 transition-colors sm:px-4 ${bottomIsToMove ? 'border-accent/45 bg-accent/10 shadow-[0_0_24px_rgba(165,209,134,0.08)]' : 'border-text-secondary/10 bg-background-tertiary/75'}`}>
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-sm font-bold text-[#0B1210] shadow-md shadow-accent/20">
                {bottomPlayerName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text-primary">{bottomPlayerName}</p>
                <p className="text-xs text-text-secondary">{t('boardRating')}: {bottomPlayerRating}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {bottomIsToMove && <span className="hidden text-[10px] font-bold uppercase tracking-wide text-accent-light sm:inline">{t('boardToMove')}</span>}
              {bottomPlayerTime !== undefined && (
              <div className={`rounded-lg border px-3 py-1 font-mono text-lg font-bold tabular-nums ${bottomIsToMove ? 'border-accent/30 bg-accent/10 text-accent-light' : 'border-text-secondary/15 bg-background text-text-primary'}`}>
                {formatTime(bottomPlayerTime)}
              </div>
              )}
            </div>
          </div>
        )}

        {/* Check & Game Over Alerts */}
        {check && !gameOver && (
          <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/20 p-2.5 text-center text-sm font-semibold text-red-300">
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('boardCheck')}
          </div>
        )}

        {gameOver && (
          <div className="mt-3 w-full p-4 bg-accent/20 border border-accent/50 rounded-xl text-center">
            <h3 className="text-xl font-bold text-accent mb-2">
              {result === 'white_wins' ? t('boardWhiteWins') :
               result === 'black_wins' ? t('boardBlackWins') : t('boardDraw')}
            </h3>
            <button
              onClick={handleReset}
              className="px-6 py-2.5 bg-accent hover:bg-accent-hover text-white font-semibold rounded-xl transition-colors shadow-md shadow-accent/20"
            >
              {t('newGame')}
            </button>
          </div>
        )}

        {/* Promotion Modal */}
        {promotionMove && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="promotion-title">
            <div className="w-full max-w-sm rounded-2xl bg-background-secondary p-6 text-text-primary shadow-2xl border border-text-secondary/20">
              <h2 id="promotion-title" className="text-lg font-bold">{t('boardPromotePawn')}</h2>
              <p className="mt-1 text-sm text-text-secondary">{t('boardChoosePromotion')}</p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {(['q', 'r', 'b', 'n'] as const).map((piece) => (
                  <button
                    key={piece}
                    aria-label={t(
                      piece === 'q' ? 'boardPromoteQueen' :
                      piece === 'r' ? 'boardPromoteRook' :
                      piece === 'b' ? 'boardPromoteBishop' : 'boardPromoteKnight',
                    )}
                    onClick={() => completeMove(promotionMove.from, promotionMove.to, piece)}
                    className="rounded-xl border border-text-secondary/20 py-3 text-center font-bold uppercase hover:bg-background-tertiary hover:border-accent transition-colors"
                  >
                    {piece}
                  </button>
                ))}
              </div>
              <button onClick={() => setPromotionMove(null)} className="mt-4 w-full rounded-xl px-3 py-2 text-sm text-text-secondary hover:bg-background-tertiary">
                {t('boardCancel')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right Sidebar: Move History & Controls */}
      <aside className="flex min-h-[300px] flex-col justify-between rounded-2xl border border-text-secondary/15 bg-background-secondary p-4 shadow-card sm:p-5 lg:sticky lg:top-20 lg:min-h-[520px]">
        <div>
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <span>{t('boardMoveHistory')}</span>
          </h2>
          {moveHistory.length === 0 ? (
            <p className="text-sm text-text-secondary italic">{t('boardNoMoves')}</p>
          ) : (
            <ol className="grid max-h-[min(45vh,24rem)] grid-cols-2 gap-x-3 gap-y-2 overflow-y-auto pe-1 font-mono text-sm">
              {moveHistory.map((move, index) => (
                <li key={`${move.index}-${move.move}`} className="flex items-center gap-2 bg-background-tertiary px-3 py-1.5 rounded-lg border border-text-secondary/10">
                  <span className="text-text-secondary text-xs">{index % 2 === 0 ? `${Math.floor(index / 2) + 1}.` : ''}</span>
                  <span className="text-text-primary font-semibold">{move.move}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Action Controls */}
        <div className="pt-4 border-t border-text-secondary/15 space-y-2 mt-4">
          <div className="grid grid-cols-2 gap-2">
            {allowUndo && (
              <button
                onClick={handleUndo}
                disabled={moveHistory.length === 0}
                aria-label={t('boardUndo')}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-background-tertiary hover:bg-background text-text-primary text-xs font-semibold rounded-xl border border-text-secondary/20 transition-colors disabled:opacity-50"
              >
                <Undo2 className="w-4 h-4 text-accent" />
                <span>{t('boardUndo')}</span>
              </button>
            )}
            <button
              onClick={() => setOrientation(o => o === 'white' ? 'black' : 'white')}
              aria-label={t('boardFlip')}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-background-tertiary hover:bg-background text-text-primary text-xs font-semibold rounded-xl border border-text-secondary/20 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4 text-accent" />
              <span>{t('boardFlip')}</span>
            </button>
          </div>
          {allowReset && (
            <button
              onClick={handleReset}
              aria-label={t('boardReset')}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-background-tertiary hover:bg-background text-text-primary text-xs font-semibold rounded-xl border border-text-secondary/20 transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-accent" />
              <span>{t('boardReset')}</span>
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
