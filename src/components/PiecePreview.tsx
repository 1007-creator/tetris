import React from 'react';
import { PIECE_SHAPES, PIECE_THEMES } from '../game/constants';
import { TetrominoType } from '../game/types';

interface PiecePreviewProps {
  type: TetrominoType | null;
  compact?: boolean;
  muted?: boolean;
}

export const PiecePreview: React.FC<PiecePreviewProps> = ({
  type,
  compact = false,
  muted = false,
}) => {
  if (!type) {
    return (
      <div
        className={`flex items-center justify-center ${
          compact ? 'h-9 w-12' : 'h-14 w-20'
        }`}
      >
        <span className="text-xs text-slate-600 font-mono-tabular">—</span>
      </div>
    );
  }

  const shape = PIECE_SHAPES[type][0];
  const theme = PIECE_THEMES[type];

  // Trim empty outer rows & columns so every piece is visually centered
  let minR = shape.length;
  let maxR = -1;
  let minC = shape[0].length;
  let maxC = -1;

  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }

  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  const cellPx = compact ? 10 : 16;

  return (
    <div
      className={`flex items-center justify-center ${
        compact ? 'h-9 w-12' : 'h-14 w-20'
      } ${muted ? 'opacity-40 grayscale-[35%]' : ''}`}
    >
      <div
        className="grid gap-[1.5px]"
        style={{
          gridTemplateColumns: `repeat(${cols}, ${cellPx}px)`,
          gridTemplateRows: `repeat(${rows}, ${cellPx}px)`,
        }}
      >
        {Array.from({ length: rows }).map((_, rIdx) =>
          Array.from({ length: cols }).map((__, cIdx) => {
            const filled = shape[minR + rIdx][minC + cIdx] === 1;
            if (!filled) {
              return <div key={`${rIdx}-${cIdx}`} />;
            }
            return (
              <div
                key={`${rIdx}-${cIdx}`}
                className="rounded-[2.5px]"
                style={{
                  backgroundColor: theme.fill,
                  boxShadow: `inset 0 1.5px 0 ${theme.highlight}, inset 0 -1.5px 0 ${theme.shadow}`,
                  border: `1px solid ${theme.border}`,
                }}
              />
            );
          })
        )}
      </div>
    </div>
  );
};
