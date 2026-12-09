import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameBoard } from './components/GameBoard';
import { MobileControls } from './components/MobileControls';
import { PiecePreview } from './components/PiecePreview';
import {
  getGravityIntervalMs,
  LOCK_DELAY_MS,
  MAX_LOCK_RESETS,
} from './game/constants';
import {
  calculateClearScore,
  checkTSpin,
  clearBoardRows,
  createEmptyBoard,
  generateSevenBag,
  getGhostY,
  isValidPosition,
  lockPieceToBoard,
  spawnPiece,
  tryMovePiece,
  tryRotatePiece,
} from './game/engine';
import {
  ActivePiece,
  Board,
  CalloutEvent,
  GameSettings,
  GameStatus,
  TetrominoType,
} from './game/types';
import { sound } from './utils/sound';

const STORAGE_BEST_SCORE = 'blockstack_best_score_v1';
const STORAGE_BEST_LINES = 'blockstack_best_lines_v1';
const STORAGE_SETTINGS = 'blockstack_settings_v1';

interface EngineSnapshot {
  status: GameStatus;
  board: Board;
  activePiece: ActivePiece | null;
  queue: TetrominoType[];
  holdPiece: TetrominoType | null;
  canHold: boolean;
  score: number;
  lines: number;
  startLevel: number;
  level: number;
  combo: number;
  isBackToBack: boolean;
  clearingRows: number[];
  lastActionWasRotate: boolean;
  lockElapsedMs: number;
  lockResets: number;
  gravityElapsedMs: number;
  callout: CalloutEvent | null;
}

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        soundEnabled: parsed.soundEnabled ?? true,
        ghostEnabled: parsed.ghostEnabled ?? true,
        swipeEnabled: parsed.swipeEnabled ?? true,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    soundEnabled: true,
    ghostEnabled: true,
    swipeEnabled: true,
  };
}

function loadNumber(key: string): number {
  try {
    const val = Number(localStorage.getItem(key) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function createInitialSnapshot(startLevel = 1): EngineSnapshot {
  const bag1 = generateSevenBag();
  const bag2 = generateSevenBag();
  return {
    status: 'TITLE_MENU',
    board: createEmptyBoard(),
    activePiece: null,
    queue: [...bag1, ...bag2],
    holdPiece: null,
    canHold: true,
    score: 0,
    lines: 0,
    startLevel,
    level: startLevel,
    combo: -1,
    isBackToBack: false,
    clearingRows: [],
    lastActionWasRotate: false,
    lockElapsedMs: 0,
    lockResets: 0,
    gravityElapsedMs: 0,
    callout: null,
  };
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [bestScore, setBestScore] = useState<number>(() =>
    loadNumber(STORAGE_BEST_SCORE)
  );
  const [bestLines, setBestLines] = useState<number>(() =>
    loadNumber(STORAGE_BEST_LINES)
  );
  const [selectedStartLevel, setSelectedStartLevel] = useState<number>(1);

  const engineRef = useRef<EngineSnapshot>(createInitialSnapshot(1));
  const [view, setView] = useState<EngineSnapshot>(engineRef.current);

  const clearTimerRef = useRef<number | null>(null);
  const calloutTimerRef = useRef<number | null>(null);
  const calloutSeqRef = useRef<number>(1);

  // Sync sound setting
  useEffect(() => {
    sound.setEnabled(settings.soundEnabled);
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore storage errors
    }
  }, [settings]);

  const commitView = useCallback(() => {
    setView({ ...engineRef.current });
  }, []);

  const updateBestRecords = useCallback((score: number, lines: number) => {
    setBestScore((prev) => {
      const next = Math.max(prev, score);
      try {
        localStorage.setItem(STORAGE_BEST_SCORE, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
    setBestLines((prev) => {
      const next = Math.max(prev, lines);
      try {
        localStorage.setItem(STORAGE_BEST_LINES, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const triggerCallout = useCallback(
    (label: string, points: number) => {
      if (calloutTimerRef.current !== null) {
        window.clearTimeout(calloutTimerRef.current);
      }
      engineRef.current.callout = {
        id: calloutSeqRef.current++,
        label,
        points,
      };
      calloutTimerRef.current = window.setTimeout(() => {
        engineRef.current.callout = null;
        commitView();
      }, 1100);
    },
    [commitView]
  );

  const ensureQueue = (queue: TetrominoType[]): TetrominoType[] => {
    if (queue.length >= 7) return queue;
    return [...queue, ...generateSevenBag()];
  };

  const spawnNextFromQueue = useCallback(() => {
    const s = engineRef.current;
    const filledQueue = ensureQueue(s.queue);
    const [nextType, ...rest] = filledQueue;
    const spawned = spawnPiece(nextType);

    if (!isValidPosition(s.board, spawned)) {
      s.activePiece = null;
      s.status = 'GAME_OVER';
      sound.gameOver();
      updateBestRecords(s.score, s.lines);
      commitView();
      return;
    }

    s.queue = ensureQueue(rest);
    s.activePiece = spawned;
    s.canHold = true;
    s.lastActionWasRotate = false;
    s.lockElapsedMs = 0;
    s.lockResets = 0;
    s.gravityElapsedMs = 0;
    commitView();
  }, [commitView, updateBestRecords]);

  const finalizeLock = useCallback(() => {
    const s = engineRef.current;
    if (!s.activePiece || s.status !== 'PLAYING') return;

    const isTSpin = checkTSpin(s.board, s.activePiece, s.lastActionWasRotate);
    const { nextBoard, fullRows, toppedOut } = lockPieceToBoard(
      s.board,
      s.activePiece
    );

    if (toppedOut && fullRows.length === 0) {
      s.board = nextBoard;
      s.activePiece = null;
      s.status = 'GAME_OVER';
      sound.gameOver();
      updateBestRecords(s.score, s.lines);
      commitView();
      return;
    }

    s.board = nextBoard;
    s.activePiece = null;

    if (fullRows.length > 0) {
      const nextCombo = s.combo + 1;
      const { points, label, qualifiesBackToBack } = calculateClearScore({
        linesCleared: fullRows.length,
        level: s.level,
        isTSpin,
        combo: nextCombo,
        isBackToBack: s.isBackToBack,
      });

      s.score += points;
      s.lines += fullRows.length;
      s.combo = nextCombo;
      s.isBackToBack = qualifiesBackToBack;

      const computedLevel = s.startLevel + Math.floor(s.lines / 10);
      if (computedLevel > s.level) {
        s.level = computedLevel;
        sound.levelUp();
      } else {
        sound.lineClear(fullRows.length);
      }

      if (label) {
        triggerCallout(label, points);
      }

      updateBestRecords(s.score, s.lines);
      s.clearingRows = fullRows;
      commitView();

      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
      clearTimerRef.current = window.setTimeout(() => {
        const cur = engineRef.current;
        if (cur.status !== 'PLAYING') return;
        cur.board = clearBoardRows(cur.board, cur.clearingRows);
        cur.clearingRows = [];
        spawnNextFromQueue();
      }, 190);
    } else {
      s.combo = -1;
      if (isTSpin) {
        const { points, label } = calculateClearScore({
          linesCleared: 0,
          level: s.level,
          isTSpin: true,
          combo: -1,
          isBackToBack: s.isBackToBack,
        });
        s.score += points;
        if (label) triggerCallout(label, points);
      }
      sound.lock();
      updateBestRecords(s.score, s.lines);
      spawnNextFromQueue();
    }
  }, [commitView, spawnNextFromQueue, triggerCallout, updateBestRecords]);

  const startGame = useCallback(
    (levelOverride?: number) => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
      if (calloutTimerRef.current !== null) {
        window.clearTimeout(calloutTimerRef.current);
        calloutTimerRef.current = null;
      }
      const startLv = levelOverride ?? selectedStartLevel;
      const fresh = createInitialSnapshot(startLv);
      const [firstType, ...rest] = fresh.queue;
      fresh.queue = ensureQueue(rest);
      fresh.activePiece = spawnPiece(firstType);
      fresh.status = 'PLAYING';
      engineRef.current = fresh;
      commitView();
    },
    [commitView, selectedStartLevel]
  );

  const togglePause = useCallback(() => {
    const s = engineRef.current;
    if (s.status === 'PLAYING') {
      s.status = 'PAUSED';
      commitView();
    } else if (s.status === 'PAUSED') {
      s.status = 'PLAYING';
      s.gravityElapsedMs = 0;
      commitView();
    }
  }, [commitView]);

  const resetLockTimerOnAction = () => {
    const s = engineRef.current;
    if (!s.activePiece) return;
    const isGrounded = !tryMovePiece(s.board, s.activePiece, 0, 1);
    if (isGrounded && s.lockResets < MAX_LOCK_RESETS) {
      s.lockElapsedMs = 0;
      s.lockResets += 1;
    }
  };

  const moveHorizontal = useCallback(
    (dx: -1 | 1) => {
      const s = engineRef.current;
      if (s.status !== 'PLAYING' || !s.activePiece || s.clearingRows.length > 0) {
        return;
      }
      const moved = tryMovePiece(s.board, s.activePiece, dx, 0);
      if (moved) {
        s.activePiece = moved;
        s.lastActionWasRotate = false;
        resetLockTimerOnAction();
        sound.move();
        commitView();
      }
    },
    [commitView]
  );

  const rotatePiece = useCallback(
    (dir: 1 | -1) => {
      const s = engineRef.current;
      if (s.status !== 'PLAYING' || !s.activePiece || s.clearingRows.length > 0) {
        return;
      }
      const result = tryRotatePiece(s.board, s.activePiece, dir);
      if (result) {
        s.activePiece = result.piece;
        s.lastActionWasRotate = true;
        resetLockTimerOnAction();
        sound.rotate();
        commitView();
      }
    },
    [commitView]
  );

  const softDrop = useCallback(() => {
    const s = engineRef.current;
    if (s.status !== 'PLAYING' || !s.activePiece || s.clearingRows.length > 0) {
      return;
    }
    const moved = tryMovePiece(s.board, s.activePiece, 0, 1);
    if (moved) {
      s.activePiece = moved;
      s.score += 1;
      s.lastActionWasRotate = false;
      s.gravityElapsedMs = 0;
      sound.softDrop();
      updateBestRecords(s.score, s.lines);
      commitView();
    } else {
      // Pressing down while grounded locks slightly faster
      s.lockElapsedMs += 140;
      if (s.lockElapsedMs >= LOCK_DELAY_MS) {
        finalizeLock();
      }
    }
  }, [commitView, finalizeLock, updateBestRecords]);

  const hardDrop = useCallback(() => {
    const s = engineRef.current;
    if (s.status !== 'PLAYING' || !s.activePiece || s.clearingRows.length > 0) {
      return;
    }
    const ghostY = getGhostY(s.board, s.activePiece);
    const distance = Math.max(0, ghostY - s.activePiece.y);
    s.activePiece = { ...s.activePiece, y: ghostY };
    s.score += distance * 2;
    if (distance > 0) {
      s.lastActionWasRotate = false;
    }
    sound.hardDrop();
    updateBestRecords(s.score, s.lines);
    finalizeLock();
  }, [finalizeLock, updateBestRecords]);

  const holdCurrentPiece = useCallback(() => {
    const s = engineRef.current;
    if (
      s.status !== 'PLAYING' ||
      !s.activePiece ||
      !s.canHold ||
      s.clearingRows.length > 0
    ) {
      return;
    }
    const currentType = s.activePiece.type;
    if (s.holdPiece === null) {
      s.holdPiece = currentType;
      sound.hold();
      spawnNextFromQueue();
      engineRef.current.canHold = false;
      commitView();
    } else {
      const swapType = s.holdPiece;
      s.holdPiece = currentType;
      const spawned = spawnPiece(swapType);
      if (!isValidPosition(s.board, spawned)) {
        s.status = 'GAME_OVER';
        sound.gameOver();
        commitView();
        return;
      }
      s.activePiece = spawned;
      s.canHold = false;
      s.lastActionWasRotate = false;
      s.lockElapsedMs = 0;
      s.lockResets = 0;
      s.gravityElapsedMs = 0;
      sound.hold();
      commitView();
    }
  }, [commitView, spawnNextFromQueue]);

  // Main requestAnimationFrame loop for smooth gravity & lock delay
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const delta = Math.min(100, now - lastTime);
      lastTime = now;

      const s = engineRef.current;
      if (
        s.status === 'PLAYING' &&
        s.activePiece &&
        s.clearingRows.length === 0
      ) {
        const isGrounded = !tryMovePiece(s.board, s.activePiece, 0, 1);
        if (isGrounded) {
          s.lockElapsedMs += delta;
          if (s.lockElapsedMs >= LOCK_DELAY_MS) {
            finalizeLock();
          }
        } else {
          s.lockElapsedMs = 0;
          s.gravityElapsedMs += delta;
          const interval = getGravityIntervalMs(s.level);
          if (s.gravityElapsedMs >= interval) {
            s.gravityElapsedMs -= interval;
            const fallen = tryMovePiece(s.board, s.activePiece, 0, 1);
            if (fallen) {
              s.activePiece = fallen;
              s.lastActionWasRotate = false;
              commitView();
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [commitView, finalizeLock]);

  // Keyboard controls with DAS/ARR for left, right, and soft drop
  useEffect(() => {
    const heldKeys = new Set<string>();
    const repeatTimers = new Map<
      string,
      { timeoutId: number | null; intervalId: number | null }
    >();

    const clearKeyRepeat = (code: string) => {
      const timers = repeatTimers.get(code);
      if (!timers) return;
      if (timers.timeoutId !== null) window.clearTimeout(timers.timeoutId);
      if (timers.intervalId !== null) window.clearInterval(timers.intervalId);
      repeatTimers.delete(code);
    };

    const startKeyRepeat = (
      code: string,
      action: () => void,
      delay = 155,
      interval = 42
    ) => {
      clearKeyRepeat(code);
      action();
      const timeoutId = window.setTimeout(() => {
        const intervalId = window.setInterval(() => {
          action();
        }, interval);
        repeatTimers.set(code, { timeoutId: null, intervalId });
      }, delay);
      repeatTimers.set(code, { timeoutId, intervalId: null });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      const s = engineRef.current;

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (s.status === 'PLAYING' || s.status === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'Enter' && (s.status === 'TITLE_MENU' || s.status === 'GAME_OVER')) {
        e.preventDefault();
        startGame();
        return;
      }

      if (s.status !== 'PLAYING') return;

      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      if (heldKeys.has(e.code)) return;
      heldKeys.add(e.code);

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          startKeyRepeat(e.code, () => moveHorizontal(-1));
          break;
        case 'ArrowRight':
        case 'KeyD':
          startKeyRepeat(e.code, () => moveHorizontal(1));
          break;
        case 'ArrowDown':
        case 'KeyS':
          startKeyRepeat(e.code, () => softDrop(), 90, 36);
          break;
        case 'ArrowUp':
        case 'KeyX':
        case 'KeyW':
          rotatePiece(1);
          break;
        case 'KeyZ':
          rotatePiece(-1);
          break;
        case 'Space':
          hardDrop();
          break;
        case 'KeyC':
        case 'ShiftLeft':
        case 'ShiftRight':
          holdCurrentPiece();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
      clearKeyRepeat(e.code);
    };

    const onBlur = () => {
      heldKeys.clear();
      for (const code of repeatTimers.keys()) {
        clearKeyRepeat(code);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      onBlur();
    };
  }, [
    hardDrop,
    holdCurrentPiece,
    moveHorizontal,
    rotatePiece,
    softDrop,
    startGame,
    togglePause,
  ]);

  // Auto-pause when tab is hidden
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && engineRef.current.status === 'PLAYING') {
        engineRef.current.status = 'PAUSED';
        commitView();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [commitView]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      if (calloutTimerRef.current !== null) window.clearTimeout(calloutTimerRef.current);
    };
  }, []);

  const isPlaying = view.status === 'PLAYING';
  const nextThree = view.queue.slice(0, 3);

  return (
    <div className="h-[100dvh] w-full bg-[#0B0E14] text-slate-100 flex flex-col overflow-hidden select-none">
      {/* Top Bar: Clean 3-Zone Contract on Desktop, Compact App Bar on Mobile */}
      <header className="w-full shrink-0 border-b border-white/[0.07] bg-[#0E121A]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="grid grid-cols-2 gap-[2px] p-1 rounded-md bg-[#171D29] border border-white/10">
              <span className="w-2 h-2 rounded-[1.5px] bg-sky-400" />
              <span className="w-2 h-2 rounded-[1.5px] bg-amber-400" />
              <span className="w-2 h-2 rounded-[1.5px] bg-emerald-400" />
              <span className="w-2 h-2 rounded-[1.5px] bg-rose-400" />
            </div>
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
              BlockStack
            </span>
          </div>

          {/* Zone 2: Clean inline preference toggles on desktop; Best Score inline on mobile */}
          <div className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, ghostEnabled: !prev.ghostEnabled }))
              }
              className={`flex items-center gap-1.5 py-1.5 transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                settings.ghostEnabled ? 'text-slate-200' : 'text-slate-500'
              }`}
            >
              {settings.ghostEnabled ? (
                <Eye className="w-4 h-4 text-sky-400" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
              <span>고스트 블록 {settings.ghostEnabled ? '켜짐' : '꺼짐'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, swipeEnabled: !prev.swipeEnabled }))
              }
              className={`flex items-center gap-1.5 py-1.5 transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                settings.swipeEnabled ? 'text-slate-200' : 'text-slate-500'
              }`}
            >
              <Hand className={`w-4 h-4 ${settings.swipeEnabled ? 'text-sky-400' : ''}`} />
              <span>보드 터치 {settings.swipeEnabled ? '켜짐' : '꺼짐'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              className={`flex items-center gap-1.5 py-1.5 transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                settings.soundEnabled ? 'text-slate-200' : 'text-slate-500'
              }`}
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-sky-400" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span>효과음 {settings.soundEnabled ? '켜짐' : '꺼짐'}</span>
            </button>
          </div>

          {/* Mobile inline Best Score summary */}
          <div className="flex lg:hidden items-center gap-2 text-xs text-slate-400">
            <span>최고</span>
            <span className="font-mono-tabular font-bold text-slate-100">
              {bestScore.toLocaleString()}
            </span>
          </div>

          {/* Zone 3: Primary Action & Mobile quick icon toggles */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              aria-label={settings.soundEnabled ? '음소거' : '소리 켜기'}
              onClick={() =>
                setSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5 text-sky-400" />
              ) : (
                <VolumeX className="w-5 h-5 text-slate-500" />
              )}
            </button>

            {view.status === 'PLAYING' || view.status === 'PAUSED' ? (
              <button
                type="button"
                onClick={togglePause}
                className="min-h-[40px] sm:min-h-[40px] px-3 sm:px-4 py-2 rounded-lg bg-[#18202E] hover:bg-[#212B3D] border border-white/10 text-xs sm:text-sm font-semibold text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {view.status === 'PAUSED' ? (
                  <>
                    <Play className="w-4 h-4 text-sky-400 fill-sky-400" />
                    <span>계속하기</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>일시정지</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startGame()}
                className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs sm:text-sm font-bold text-slate-950 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>게임 시작</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Compact HUD Strip (HOLD · SCORE/LV/LINES · NEXT) */}
      <div className="lg:hidden w-full max-w-md mx-auto px-3 pt-2 pb-1 shrink-0">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5 bg-[#121722] border border-white/[0.08] rounded-xl px-2.5 py-1.5">
          {/* Tappable Hold Slot */}
          <button
            type="button"
            onClick={holdCurrentPiece}
            disabled={!isPlaying || !view.canHold}
            aria-label="홀드 블록 교체"
            className="flex flex-col items-center justify-center pr-2.5 border-r border-white/[0.07] min-h-[44px] active:opacity-75"
          >
            <span className="text-[10px] font-semibold text-slate-400 leading-none mb-0.5">
              홀드
            </span>
            <PiecePreview
              type={view.holdPiece}
              compact
              muted={!view.canHold && view.holdPiece !== null}
            />
          </button>

          {/* Unboxed Tabular Stats */}
          <div className="grid grid-cols-3 gap-1 text-center">
            <div className="min-w-0">
              <div className="text-[10px] text-slate-400 font-medium">점수</div>
              <div className="text-sm font-mono-tabular font-bold text-white truncate">
                {view.score.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 font-medium">레벨</div>
              <div className="text-sm font-mono-tabular font-bold text-sky-400">
                {view.level}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 font-medium">라인</div>
              <div className="text-sm font-mono-tabular font-bold text-slate-200">
                {view.lines}
              </div>
            </div>
          </div>

          {/* Next Piece Slot */}
          <div className="flex flex-col items-center justify-center pl-2.5 border-l border-white/[0.07]">
            <span className="text-[10px] font-semibold text-slate-400 leading-none mb-0.5">
              다음
            </span>
            <PiecePreview type={nextThree[0] ?? null} compact />
          </div>
        </div>
      </div>

      {/* Main Content Stage */}
      <main className="flex-1 min-h-0 w-full max-w-5xl mx-auto px-3 sm:px-6 py-2 lg:py-6 flex items-center justify-center">
        <div className="w-full h-full flex items-center justify-center lg:grid lg:grid-cols-[210px_minmax(0,1fr)_220px] lg:gap-8 lg:items-center">
          {/* Desktop Left Column: Hold, Records & Keyboard Guide */}
          <aside className="hidden lg:flex flex-col gap-5 self-stretch justify-center">
            <div className="bg-[#121722] border border-white/[0.08] rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-400">홀드</span>
                <span className="text-xs font-mono-tabular text-slate-500">C / Shift</span>
              </div>
              <div className="flex items-center justify-center py-2 bg-[#0B0E14] rounded-lg border border-white/[0.05]">
                <PiecePreview
                  type={view.holdPiece}
                  muted={!view.canHold && view.holdPiece !== null}
                />
              </div>
            </div>

            <div className="bg-[#121722] border border-white/[0.08] rounded-xl p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-400">최고 기록</div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-400">최고 점수</span>
                <span className="text-base font-mono-tabular font-bold text-white">
                  {bestScore.toLocaleString()}
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-2 border-t border-white/[0.06]">
                <span className="text-xs text-slate-400">최다 라인</span>
                <span className="text-sm font-mono-tabular font-semibold text-slate-200">
                  {bestLines}
                </span>
              </div>
            </div>

            <div className="bg-[#121722] border border-white/[0.08] rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-400 mb-3">키보드 조작</div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">이동</dt>
                  <dd className="font-mono-tabular text-slate-200">← / →</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">회전</dt>
                  <dd className="font-mono-tabular text-slate-200">↑ / Z / X</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">소프트 드롭</dt>
                  <dd className="font-mono-tabular text-slate-200">↓</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">하드 드롭</dt>
                  <dd className="font-mono-tabular text-slate-200">Space</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">홀드 · 일시정지</dt>
                  <dd className="font-mono-tabular text-slate-200">C · P</dd>
                </div>
              </dl>
            </div>
          </aside>

          {/* Center Focal Anchor: Playfield + State Overlays */}
          <section className="relative h-full max-h-[760px] w-full flex items-center justify-center">
            <GameBoard
              board={view.board}
              activePiece={view.activePiece}
              clearingRows={view.clearingRows}
              ghostEnabled={settings.ghostEnabled}
              swipeEnabled={settings.swipeEnabled}
              isPlaying={isPlaying}
              callout={view.callout}
              onMoveLeft={() => moveHorizontal(-1)}
              onMoveRight={() => moveHorizontal(1)}
              onSoftDrop={softDrop}
              onHardDrop={hardDrop}
              onRotateCW={() => rotatePiece(1)}
              onHold={holdCurrentPiece}
            />

            {/* Overlay: Title Menu, Paused, or Game Over */}
            {view.status !== 'PLAYING' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center p-4">
                <div className="w-full max-w-[290px] sm:max-w-[320px] rounded-2xl bg-[#131823]/95 backdrop-blur-md border border-white/12 p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)] text-center">
                  {view.status === 'TITLE_MENU' && (
                    <>
                      <h1 className="text-2xl font-extrabold tracking-tight text-white mb-1.5">
                        테트리스
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-400 leading-relaxed mb-5">
                        블록을 맞춰 가로줄을 완성하세요. 모바일에서는 하단 버튼과 보드 스와이프로 조작할 수 있습니다.
                      </p>

                      <div className="mb-5 text-left">
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                          <span>시작 레벨</span>
                          <span className="font-mono-tabular font-bold text-sky-400">
                            Lv. {selectedStartLevel}
                          </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {[1, 3, 5, 7, 10].map((lv) => (
                            <button
                              key={lv}
                              type="button"
                              onClick={() => setSelectedStartLevel(lv)}
                              className={`min-h-[40px] rounded-lg text-xs font-mono-tabular font-bold transition-colors ${
                                selectedStartLevel === lv
                                  ? 'bg-sky-500 text-slate-950'
                                  : 'bg-[#1B2230] text-slate-300 hover:bg-[#232C3E] border border-white/[0.06]'
                              }`}
                            >
                              {lv}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => startGame(selectedStartLevel)}
                        className="w-full min-h-[48px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all"
                      >
                        <Play className="w-4 h-4 fill-slate-950" />
                        <span>게임 시작</span>
                      </button>
                    </>
                  )}

                  {view.status === 'PAUSED' && (
                    <>
                      <h2 className="text-xl font-extrabold text-white mb-1">
                        일시정지
                      </h2>
                      <p className="text-xs text-slate-400 mb-5">
                        현재 점수 {view.score.toLocaleString()} · 레벨 {view.level}
                      </p>

                      {/* Mobile-accessible quick toggles inside Pause */}
                      <div className="lg:hidden grid grid-cols-2 gap-2 mb-4">
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((p) => ({ ...p, ghostEnabled: !p.ghostEnabled }))
                          }
                          className="min-h-[44px] rounded-lg bg-[#1A2130] border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5"
                        >
                          {settings.ghostEnabled ? (
                            <Eye className="w-3.5 h-3.5 text-sky-400" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                          )}
                          <span>고스트 {settings.ghostEnabled ? 'ON' : 'OFF'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((p) => ({ ...p, swipeEnabled: !p.swipeEnabled }))
                          }
                          className="min-h-[44px] rounded-lg bg-[#1A2130] border border-white/10 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5"
                        >
                          <Hand
                            className={`w-3.5 h-3.5 ${
                              settings.swipeEnabled ? 'text-sky-400' : 'text-slate-500'
                            }`}
                          />
                          <span>스와이프 {settings.swipeEnabled ? 'ON' : 'OFF'}</span>
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={togglePause}
                          className="w-full min-h-[48px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all"
                        >
                          <Play className="w-4 h-4 fill-slate-950" />
                          <span>계속하기</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startGame(selectedStartLevel)}
                          className="w-full min-h-[44px] rounded-xl bg-[#1B2230] hover:bg-[#232C3E] border border-white/10 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>처음부터 다시</span>
                        </button>
                      </div>
                    </>
                  )}

                  {view.status === 'GAME_OVER' && (
                    <>
                      <h2 className="text-xl font-extrabold text-white mb-1">
                        게임 종료
                      </h2>
                      <p className="text-xs text-slate-400 mb-4">
                        {view.score > 0 && view.score >= bestScore
                          ? '새로운 최고 점수를 달성했습니다!'
                          : '다음 판에서 기록에 도전해보세요.'}
                      </p>

                      <div className="grid grid-cols-3 gap-2 bg-[#0C1018] border border-white/[0.06] rounded-xl p-3 mb-5">
                        <div>
                          <div className="text-[11px] text-slate-400">점수</div>
                          <div className="text-sm font-mono-tabular font-bold text-white">
                            {view.score.toLocaleString()}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400">레벨</div>
                          <div className="text-sm font-mono-tabular font-bold text-sky-400">
                            {view.level}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400">라인</div>
                          <div className="text-sm font-mono-tabular font-bold text-slate-200">
                            {view.lines}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => startGame(selectedStartLevel)}
                        className="w-full min-h-[48px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>다시 플레이</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Desktop Right Column: Score Telemetry & Next Queue */}
          <aside className="hidden lg:flex flex-col gap-5 self-stretch justify-center">
            <div className="bg-[#121722] border border-white/[0.08] rounded-xl p-4 space-y-3.5">
              <div>
                <div className="text-xs font-medium text-slate-400 mb-0.5">점수</div>
                <div className="text-2xl font-mono-tabular font-bold text-white tracking-tight">
                  {view.score.toLocaleString()}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/[0.06]">
                <div>
                  <div className="text-xs font-medium text-slate-400 mb-0.5">레벨</div>
                  <div className="text-lg font-mono-tabular font-bold text-sky-400">
                    {view.level}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-400 mb-0.5">라인</div>
                  <div className="text-lg font-mono-tabular font-bold text-slate-100">
                    {view.lines}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#121722] border border-white/[0.08] rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-400 mb-3">다음 블록</div>
              <div className="flex flex-col gap-2.5 items-center py-2 bg-[#0B0E14] rounded-lg border border-white/[0.05]">
                {nextThree.map((pieceType, idx) => (
                  <div
                    key={`${idx}-${pieceType}`}
                    className={idx === 0 ? 'scale-100' : 'scale-90 opacity-75'}
                  >
                    <PiecePreview type={pieceType} />
                  </div>
                ))}
              </div>
            </div>

            {(view.status === 'PLAYING' || view.status === 'PAUSED') && (
              <button
                type="button"
                onClick={() => startGame(selectedStartLevel)}
                className="w-full min-h-[44px] rounded-xl bg-[#151B27] hover:bg-[#1D2535] border border-white/[0.08] text-xs font-semibold text-slate-300 hover:text-white flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>새 게임 시작</span>
              </button>
            )}
          </aside>
        </div>
      </main>

      {/* Mobile Ergonomic Thumb Controls */}
      <MobileControls
        disabled={!isPlaying}
        canHold={view.canHold}
        onMoveLeft={() => moveHorizontal(-1)}
        onMoveRight={() => moveHorizontal(1)}
        onSoftDrop={softDrop}
        onHardDrop={hardDrop}
        onRotateCW={() => rotatePiece(1)}
        onRotateCCW={() => rotatePiece(-1)}
        onHold={holdCurrentPiece}
      />
    </div>
  );
}
