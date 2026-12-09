import React, { useRef } from 'react';
import { BOARD_COLS, BOARD_ROWS, BUFFER_ROWS, PIECE_THEMES } from '../game/constants';
import { getGhostY, getPieceCells } from '../game/engine';
import { ActivePiece, Board, CalloutEvent, TetrominoType } from '../game/types';

interface GameBoardProps {
  board: Board;
  activePiece: ActivePiece | null;
  clearingRows: number[];
  ghostEnabled: boolean;
  swipeEnabled: boolean;
  isPlaying: boolean;
  callout: CalloutEvent | null;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onSoftDrop: () => void;
  onHardDrop: () => void;
  onRotateCW: () => void;
  onHold: () => void;
}

export const GameBoard: React.FC<GameBoardProps> = ({
  board,
  activePiece,
  clearingRows,
  ghostEnabled,
  swipeEnabled,
  isPlaying,
  callout,
  onMoveLeft,
  onMoveRight,
  onSoftDrop,
  onHardDrop,
  onRotateCW,
  onHold,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastStepX: number;
    lastStepY: number;
    startTime: number;
    moved: boolean;
  } | null>(null);

  // Build fast lookup sets for active and ghost cells
  const activeMap = new Map<string, TetrominoType>();
  const ghostMap = new Map<string, TetrominoType>();

  if (activePiece) {
    const activeCells = getPieceCells(activePiece);
    if (ghostEnabled) {
      const ghostY = getGhostY(board, activePiece);
      if (ghostY !== activePiece.y) {
        const ghostCells = getPieceCells({ ...activePiece, y: ghostY });
        for (const [gx, gy] of ghostCells) {
          if (gy >= BUFFER_ROWS) {
            ghostMap.set(`${gx},${gy}`, activePiece.type);
          }
        }
      }
    }
    for (const [ax, ay] of activeCells) {
      if (ay >= BUFFER_ROWS) {
        activeMap.set(`${ax},${ay}`, activePiece.type);
      }
    }
  }

  const clearingSet = new Set(clearingRows);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeEnabled || !isPlaying) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastStepX: e.clientX,
      lastStepY: e.clientY,
      startTime: performance.now(),
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId || !swipeEnabled || !isPlaying) return;

    const width = boardRef.current?.clientWidth || 260;
    const cellPx = width / BOARD_COLS;
    const stepXThreshold = Math.max(18, cellPx * 0.9);
    const stepYThreshold = Math.max(20, cellPx * 1.0);

    const dxFromStep = e.clientX - g.lastStepX;
    if (Math.abs(dxFromStep) >= stepXThreshold) {
      const steps = Math.trunc(dxFromStep / stepXThreshold);
      for (let i = 0; i < Math.abs(steps); i++) {
        if (steps > 0) onMoveRight();
        else onMoveLeft();
      }
      g.lastStepX += steps * stepXThreshold;
      g.moved = true;
    }

    const dyFromStep = e.clientY - g.lastStepY;
    if (dyFromStep >= stepYThreshold) {
      onSoftDrop();
      g.lastStepY += stepYThreshold;
      g.moved = true;
    }

    if (
      Math.abs(e.clientX - g.startX) > 10 ||
      Math.abs(e.clientY - g.startY) > 10
    ) {
      g.moved = true;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gestureRef.current = null;

    if (!swipeEnabled || !isPlaying) return;

    const elapsed = performance.now() - g.startTime;
    const totalDx = e.clientX - g.startX;
    const totalDy = e.clientY - g.startY;
    const distance = Math.hypot(totalDx, totalDy);

    // Quick tap -> rotate clockwise
    if (!g.moved && distance < 12 && elapsed < 260) {
      onRotateCW();
      return;
    }

    // Fast downward flick -> hard drop
    if (totalDy > 56 && elapsed < 220 && Math.abs(totalDy) > Math.abs(totalDx) * 1.5) {
      onHardDrop();
      return;
    }

    // Upward swipe -> hold piece
    if (totalDy < -44 && elapsed < 300 && Math.abs(totalDy) > Math.abs(totalDx) * 1.4) {
      onHold();
    }
  };

  const handlePointerCancel = () => {
    gestureRef.current = null;
  };

  return (
    <div className="relative h-full w-full flex items-center justify-center">
      <div
        ref={boardRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className="relative aspect-[10/20] h-full max-h-full max-w-full rounded-xl bg-[#0F131C] p-1 sm:p-1.5 border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.65)] touch-none select-none overflow-hidden"
      >
        <div
          className="grid w-full h-full bg-[#090C12] rounded-lg overflow-hidden border border-white/[0.05]"
          style={{
            gridTemplateColumns: `repeat(${BOARD_COLS}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${BOARD_ROWS}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: BOARD_ROWS }).map((_, visRow) => {
            const rowIdx = visRow + BUFFER_ROWS;
            const isClearing = clearingSet.has(rowIdx);

            return Array.from({ length: BOARD_COLS }).map((__, colIdx) => {
              const key = `${colIdx},${rowIdx}`;
              const activeType = activeMap.get(key);
              const lockedType = board[rowIdx][colIdx];
              const ghostType = ghostMap.get(key);

              const solidType = activeType ?? lockedType;

              if (isClearing) {
                return (
                  <div
                    key={key}
                    className="w-full h-full animate-line-flash border-[0.5px] border-white/20"
                  />
                );
              }

              if (solidType) {
                const theme = PIECE_THEMES[solidType];
                return (
                  <div
                    key={key}
                    className="w-full h-full p-[0.5px]"
                  >
                    <div
                      className="w-full h-full rounded-[3px] relative"
                      style={{
                        backgroundColor: theme.fill,
                        boxShadow: `inset 0 2px 0 ${theme.highlight}, inset 0 -2px 0 ${theme.shadow}`,
                        border: `1px solid ${theme.border}`,
                      }}
                    >
                      <div
                        className="absolute inset-[22%] rounded-[1.5px] opacity-30"
                        style={{ backgroundColor: theme.highlight }}
                      />
                    </div>
                  </div>
                );
              }

              if (ghostType) {
                const theme = PIECE_THEMES[ghostType];
                return (
                  <div
                    key={key}
                    className="w-full h-full p-[1px]"
                  >
                    <div
                      className="w-full h-full rounded-[3px]"
                      style={{
                        backgroundColor: theme.ghostFill,
                        border: `1.5px dashed ${theme.ghostBorder}`,
                      }}
                    />
                  </div>
                );
              }

              return (
                <div
                  key={key}
                  className="w-full h-full border-[0.5px] border-white/[0.028]"
                />
              );
            });
          })}
        </div>

        {/* Floating Combo / Line Clear Callout */}
        {callout && (
          <div
            key={callout.id}
            className="pointer-events-none absolute inset-x-0 top-1/4 flex flex-col items-center justify-center z-20 animate-float-callout"
          >
            <span className="text-sm sm:text-base font-extrabold tracking-wide text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {callout.label}
            </span>
            <span className="text-xs font-mono-tabular font-bold text-sky-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
              +{callout.points.toLocaleString()}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
