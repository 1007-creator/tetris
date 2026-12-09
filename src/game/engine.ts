import {
  BOARD_COLS,
  BUFFER_ROWS,
  I_WALL_KICKS,
  JLSTZ_WALL_KICKS,
  PIECE_SHAPES,
  TETROMINO_TYPES,
  TOTAL_ROWS,
} from './constants';
import { ActivePiece, Board, RotationState, TetrominoType } from './types';

export function createEmptyBoard(): Board {
  return Array.from({ length: TOTAL_ROWS }, () => Array(BOARD_COLS).fill(null));
}

export function generateSevenBag(): TetrominoType[] {
  const bag = [...TETROMINO_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export function spawnPiece(type: TetrominoType): ActivePiece {
  // Spawn centered horizontally in the buffer zone just above the visible top
  const x = type === 'I' || type === 'O' ? 3 : 3;
  const y = type === 'I' ? 0 : 1;
  return {
    type,
    x,
    y,
    rotation: 0,
  };
}

export function getPieceCells(piece: ActivePiece): [number, number][] {
  const shape = PIECE_SHAPES[piece.type][piece.rotation];
  const cells: [number, number][] = [];
  for (let row = 0; row < shape.length; row++) {
    for (let col = 0; col < shape[row].length; col++) {
      if (shape[row][col]) {
        cells.push([piece.x + col, piece.y + row]);
      }
    }
  }
  return cells;
}

export function isValidPosition(board: Board, piece: ActivePiece): boolean {
  const shape = PIECE_SHAPES[piece.type][piece.rotation];
  for (let row = 0; row < shape.length; row++) {
    for (let col = 0; col < shape[row].length; col++) {
      if (!shape[row][col]) continue;
      const nx = piece.x + col;
      const ny = piece.y + row;
      if (nx < 0 || nx >= BOARD_COLS || ny >= TOTAL_ROWS) {
        return false;
      }
      if (ny >= 0 && board[ny][nx] !== null) {
        return false;
      }
    }
  }
  return true;
}

export function tryMovePiece(
  board: Board,
  piece: ActivePiece,
  dx: number,
  dy: number
): ActivePiece | null {
  const candidate: ActivePiece = {
    ...piece,
    x: piece.x + dx,
    y: piece.y + dy,
  };
  return isValidPosition(board, candidate) ? candidate : null;
}

export function tryRotatePiece(
  board: Board,
  piece: ActivePiece,
  direction: 1 | -1
): { piece: ActivePiece; kickIndex: number } | null {
  if (piece.type === 'O') {
    return { piece, kickIndex: 0 };
  }

  const nextRotation = (((piece.rotation + direction) % 4 + 4) % 4) as RotationState;
  const key = `${piece.rotation}->${nextRotation}`;
  const kickTable = piece.type === 'I' ? I_WALL_KICKS[key] : JLSTZ_WALL_KICKS[key];

  for (let i = 0; i < kickTable.length; i++) {
    const [dx, dy] = kickTable[i];
    const candidate: ActivePiece = {
      ...piece,
      x: piece.x + dx,
      y: piece.y + dy,
      rotation: nextRotation,
    };
    if (isValidPosition(board, candidate)) {
      return { piece: candidate, kickIndex: i };
    }
  }

  return null;
}

export function getGhostY(board: Board, piece: ActivePiece): number {
  let y = piece.y;
  while (isValidPosition(board, { ...piece, y: y + 1 })) {
    y++;
  }
  return y;
}

export function checkTSpin(
  board: Board,
  piece: ActivePiece,
  lastActionWasRotate: boolean
): boolean {
  if (piece.type !== 'T' || !lastActionWasRotate) return false;
  // Check the 4 diagonal corners around T's center (piece.x + 1, piece.y + 1)
  const cx = piece.x + 1;
  const cy = piece.y + 1;
  const corners: [number, number][] = [
    [cx - 1, cy - 1],
    [cx + 1, cy - 1],
    [cx - 1, cy + 1],
    [cx + 1, cy + 1],
  ];

  let occupiedCorners = 0;
  for (const [x, y] of corners) {
    if (x < 0 || x >= BOARD_COLS || y < 0 || y >= TOTAL_ROWS || board[y][x] !== null) {
      occupiedCorners++;
    }
  }
  return occupiedCorners >= 3;
}

export function lockPieceToBoard(board: Board, piece: ActivePiece): {
  nextBoard: Board;
  fullRows: number[];
  toppedOut: boolean;
} {
  const nextBoard = board.map((row) => [...row]);
  const cells = getPieceCells(piece);

  let allInBuffer = true;
  for (const [x, y] of cells) {
    if (y >= BUFFER_ROWS) {
      allInBuffer = false;
    }
    if (y >= 0 && y < TOTAL_ROWS && x >= 0 && x < BOARD_COLS) {
      nextBoard[y][x] = piece.type;
    }
  }

  const fullRows: number[] = [];
  for (let r = 0; r < TOTAL_ROWS; r++) {
    if (nextBoard[r].every((cell) => cell !== null)) {
      fullRows.push(r);
    }
  }

  return {
    nextBoard,
    fullRows,
    toppedOut: allInBuffer,
  };
}

export function clearBoardRows(board: Board, rowsToClear: number[]): Board {
  if (rowsToClear.length === 0) return board;
  const rowSet = new Set(rowsToClear);
  const remaining = board.filter((_, idx) => !rowSet.has(idx));
  const emptyRows = Array.from({ length: rowsToClear.length }, () =>
    Array(BOARD_COLS).fill(null)
  );
  return [...emptyRows, ...remaining];
}

export function calculateClearScore(params: {
  linesCleared: number;
  level: number;
  isTSpin: boolean;
  combo: number;
  isBackToBack: boolean;
}): {
  points: number;
  label: string | null;
  qualifiesBackToBack: boolean;
} {
  const { linesCleared, level, isTSpin, combo, isBackToBack } = params;

  if (linesCleared === 0) {
    if (isTSpin) {
      return { points: 400 * level, label: 'T-SPIN', qualifiesBackToBack: false };
    }
    return { points: 0, label: null, qualifiesBackToBack: false };
  }

  let basePoints = 0;
  let label = '';
  let qualifiesB2B = false;

  if (isTSpin) {
    qualifiesB2B = true;
    if (linesCleared === 1) {
      basePoints = 800;
      label = 'T-SPIN SINGLE';
    } else if (linesCleared === 2) {
      basePoints = 1200;
      label = 'T-SPIN DOUBLE';
    } else {
      basePoints = 1600;
      label = 'T-SPIN TRIPLE';
    }
  } else {
    if (linesCleared === 1) {
      basePoints = 100;
      label = '';
    } else if (linesCleared === 2) {
      basePoints = 300;
      label = 'DOUBLE';
    } else if (linesCleared === 3) {
      basePoints = 500;
      label = 'TRIPLE';
    } else if (linesCleared >= 4) {
      basePoints = 800;
      label = 'TETRIS';
      qualifiesB2B = true;
    }
  }

  let total = basePoints * level;
  if (qualifiesB2B && isBackToBack) {
    total = Math.round(total * 1.5);
    label = `B2B ${label}`;
  }

  if (combo > 0) {
    total += 50 * combo * level;
    label = label ? `${label} · ${combo} COMBO` : `${combo} COMBO`;
  }

  return {
    points: total,
    label: label || null,
    qualifiesBackToBack: qualifiesB2B,
  };
}
