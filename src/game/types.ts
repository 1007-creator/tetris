export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

export type RotationState = 0 | 1 | 2 | 3;

export type CellValue = TetrominoType | null;

export type Board = CellValue[][];

export type GameStatus = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export interface ActivePiece {
  type: TetrominoType;
  x: number;
  y: number;
  rotation: RotationState;
}

export interface CalloutEvent {
  id: number;
  label: string;
  points: number;
}

export interface GameSettings {
  soundEnabled: boolean;
  ghostEnabled: boolean;
  swipeEnabled: boolean;
}

export interface PieceTheme {
  fill: string;
  highlight: string;
  shadow: string;
  border: string;
  ghostBorder: string;
  ghostFill: string;
}
