import { PieceTheme, RotationState, TetrominoType } from './types';

export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;
export const BUFFER_ROWS = 2; // Hidden rows above the visible 20 rows for authentic spawning
export const TOTAL_ROWS = BOARD_ROWS + BUFFER_ROWS;

export const LOCK_DELAY_MS = 500;
export const MAX_LOCK_RESETS = 15;

export const TETROMINO_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// SRS 4-state matrices per piece type
export const PIECE_SHAPES: Record<TetrominoType, Record<RotationState, number[][]>> = {
  I: {
    0: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    1: [
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
      [0, 0, 1, 0],
    ],
    2: [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
    ],
    3: [
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
      [0, 1, 0, 0],
    ],
  },
  O: {
    0: [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ],
    1: [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ],
    2: [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ],
    3: [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
    ],
  },
  T: {
    0: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    1: [
      [0, 1, 0],
      [0, 1, 1],
      [0, 1, 0],
    ],
    2: [
      [0, 0, 0],
      [1, 1, 1],
      [0, 1, 0],
    ],
    3: [
      [0, 1, 0],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  S: {
    0: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    1: [
      [0, 1, 0],
      [0, 1, 1],
      [0, 0, 1],
    ],
    2: [
      [0, 0, 0],
      [0, 1, 1],
      [1, 1, 0],
    ],
    3: [
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  Z: {
    0: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    1: [
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    2: [
      [0, 0, 0],
      [1, 1, 0],
      [0, 1, 1],
    ],
    3: [
      [0, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
    ],
  },
  J: {
    0: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    1: [
      [0, 1, 1],
      [0, 1, 0],
      [0, 1, 0],
    ],
    2: [
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, 1],
    ],
    3: [
      [0, 1, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
  L: {
    0: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
    1: [
      [0, 1, 0],
      [0, 1, 0],
      [0, 1, 1],
    ],
    2: [
      [0, 0, 0],
      [1, 1, 1],
      [1, 0, 0],
    ],
    3: [
      [1, 1, 0],
      [0, 1, 0],
      [0, 1, 0],
    ],
  },
};

// Standard SRS Wall Kick offsets (dx, dy where +y is downward on screen, so SRS +y is negated)
export const JLSTZ_WALL_KICKS: Record<string, [number, number][]> = {
  '0->1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1->0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1->2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2->1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2->3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3->2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3->0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0->3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

export const I_WALL_KICKS: Record<string, [number, number][]> = {
  '0->1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1->0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1->2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2->1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2->3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3->2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3->0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0->3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

// High-contrast, crisp tactile palette for each tetromino
export const PIECE_THEMES: Record<TetrominoType, PieceTheme> = {
  I: {
    fill: '#06B6D4',
    highlight: '#67E8F9',
    shadow: '#0E7490',
    border: '#0891B2',
    ghostBorder: 'rgba(34, 211, 238, 0.55)',
    ghostFill: 'rgba(6, 182, 212, 0.10)',
  },
  O: {
    fill: '#EAB308',
    highlight: '#FEF08A',
    shadow: '#A16207',
    border: '#CA8A04',
    ghostBorder: 'rgba(250, 204, 21, 0.55)',
    ghostFill: 'rgba(234, 179, 8, 0.10)',
  },
  T: {
    fill: '#A855F7',
    highlight: '#E9D5FF',
    shadow: '#7E22CE',
    border: '#9333EA',
    ghostBorder: 'rgba(192, 132, 252, 0.55)',
    ghostFill: 'rgba(168, 85, 247, 0.10)',
  },
  S: {
    fill: '#10B981',
    highlight: '#A7F3D0',
    shadow: '#047857',
    border: '#059669',
    ghostBorder: 'rgba(52, 211, 153, 0.55)',
    ghostFill: 'rgba(16, 185, 129, 0.10)',
  },
  Z: {
    fill: '#F43F5E',
    highlight: '#FECDD3',
    shadow: '#BE123C',
    border: '#E11D48',
    ghostBorder: 'rgba(251, 113, 133, 0.55)',
    ghostFill: 'rgba(244, 63, 94, 0.10)',
  },
  J: {
    fill: '#3B82F6',
    highlight: '#BFDBFE',
    shadow: '#1D4ED8',
    border: '#2563EB',
    ghostBorder: 'rgba(96, 165, 250, 0.55)',
    ghostFill: 'rgba(59, 130, 246, 0.10)',
  },
  L: {
    fill: '#F97316',
    highlight: '#FED7AA',
    shadow: '#C2410C',
    border: '#EA580C',
    ghostBorder: 'rgba(251, 146, 60, 0.55)',
    ghostFill: 'rgba(249, 115, 22, 0.10)',
  },
};

export function getGravityIntervalMs(level: number): number {
  // Tetris Guideline speed formula: (0.8 - ((level - 1) * 0.007))^(level - 1) seconds
  const clamped = Math.max(1, Math.min(20, level));
  const seconds = Math.pow(0.8 - (clamped - 1) * 0.007, clamped - 1);
  return Math.max(55, Math.round(seconds * 1000));
}
