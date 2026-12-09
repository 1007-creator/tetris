import React, { useEffect, useRef } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  RotateCw,
  Repeat2,
} from 'lucide-react';

interface MobileControlsProps {
  disabled: boolean;
  canHold: boolean;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onSoftDrop: () => void;
  onHardDrop: () => void;
  onRotateCW: () => void;
  onRotateCCW: () => void;
  onHold: () => void;
}

interface HoldRepeatButtonProps {
  onTrigger: () => void;
  disabled: boolean;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
  repeatDelay?: number;
  repeatInterval?: number;
}

const HoldRepeatButton: React.FC<HoldRepeatButtonProps> = ({
  onTrigger,
  disabled,
  ariaLabel,
  className = '',
  children,
  repeatDelay = 165,
  repeatInterval = 48,
}) => {
  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);
  const triggerRef = useRef(onTrigger);

  useEffect(() => {
    triggerRef.current = onTrigger;
  }, [onTrigger]);

  const stopRepeat = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopRepeat();
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(8);
    }
    triggerRef.current();
    stopRepeat();
    timerRef.current = window.setTimeout(() => {
      intervalRef.current = window.setInterval(() => {
        triggerRef.current();
      }, repeatInterval);
    }, repeatDelay);
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onPointerUp={stopRepeat}
      onPointerCancel={stopRepeat}
      onContextMenu={(e) => e.preventDefault()}
      className={`select-none touch-none transition-transform duration-100 active:scale-95 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
};

interface TapButtonProps {
  onTrigger: () => void;
  disabled: boolean;
  ariaLabel: string;
  className?: string;
  children: React.ReactNode;
}

const TapButton: React.FC<TapButtonProps> = ({
  onTrigger,
  disabled,
  ariaLabel,
  className = '',
  children,
}) => {
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(10);
    }
    onTrigger();
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => e.preventDefault()}
      className={`select-none touch-none transition-transform duration-100 active:scale-95 disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
};

export const MobileControls: React.FC<MobileControlsProps> = ({
  disabled,
  canHold,
  onMoveLeft,
  onMoveRight,
  onSoftDrop,
  onHardDrop,
  onRotateCW,
  onRotateCCW,
  onHold,
}) => {
  const padBtnClass =
    'flex items-center justify-center rounded-xl bg-[#19202D] border border-white/10 text-slate-100 shadow-[0_3px_0_rgba(0,0,0,0.45)] active:bg-[#232D3F] active:translate-y-[1px]';

  return (
    <div className="lg:hidden w-full max-w-md mx-auto px-3 pt-1.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] select-none touch-none">
      <div className="flex items-center justify-between gap-3">
        {/* Left Thumb Zone: Directional Pad */}
        <div className="grid grid-cols-3 gap-1.5 items-center">
          <HoldRepeatButton
            ariaLabel="왼쪽 이동"
            disabled={disabled}
            onTrigger={onMoveLeft}
            className={`${padBtnClass} w-13 h-13 sm:w-14 sm:h-14`}
          >
            <ArrowLeft className="w-6 h-6" strokeWidth={2.2} />
          </HoldRepeatButton>

          <HoldRepeatButton
            ariaLabel="아래로 빠르게 내리기"
            disabled={disabled}
            onTrigger={onSoftDrop}
            repeatDelay={110}
            repeatInterval={40}
            className={`${padBtnClass} w-13 h-13 sm:w-14 sm:h-14`}
          >
            <ArrowDown className="w-6 h-6" strokeWidth={2.2} />
          </HoldRepeatButton>

          <HoldRepeatButton
            ariaLabel="오른쪽 이동"
            disabled={disabled}
            onTrigger={onMoveRight}
            className={`${padBtnClass} w-13 h-13 sm:w-14 sm:h-14`}
          >
            <ArrowRight className="w-6 h-6" strokeWidth={2.2} />
          </HoldRepeatButton>
        </div>

        {/* Center/Utility Hold Button */}
        <TapButton
          ariaLabel="블록 홀드"
          disabled={disabled || !canHold}
          onTrigger={onHold}
          className={`flex flex-col items-center justify-center w-11 h-13 sm:w-12 sm:h-14 rounded-xl border text-[10px] font-semibold tracking-tight ${
            canHold
              ? 'bg-[#151B26] border-white/10 text-slate-300 active:bg-[#1E2736]'
              : 'bg-[#12161F] border-white/5 text-slate-600'
          }`}
        >
          <Repeat2 className="w-4 h-4 mb-0.5" />
          <span>홀드</span>
        </TapButton>

        {/* Right Thumb Zone: Rotate & Hard Drop */}
        <div className="flex items-center gap-1.5">
          <TapButton
            ariaLabel="반시계 방향 회전"
            disabled={disabled}
            onTrigger={onRotateCCW}
            className={`${padBtnClass} w-12 h-13 sm:w-13 sm:h-14 text-slate-300`}
          >
            <RotateCcw className="w-5 h-5" strokeWidth={2.2} />
          </TapButton>

          <TapButton
            ariaLabel="시계 방향 회전"
            disabled={disabled}
            onTrigger={onRotateCW}
            className={`${padBtnClass} w-13 h-13 sm:w-14 sm:h-14`}
          >
            <RotateCw className="w-6 h-6" strokeWidth={2.2} />
          </TapButton>

          <TapButton
            ariaLabel="하드 드롭"
            disabled={disabled}
            onTrigger={onHardDrop}
            className="flex flex-col items-center justify-center w-13 h-13 sm:w-14 sm:h-14 rounded-xl bg-sky-500 border border-sky-400/50 text-slate-950 font-bold shadow-[0_3px_0_#0369A1] active:bg-sky-400 active:translate-y-[1px]"
          >
            <ArrowDownToLine className="w-5 h-5" strokeWidth={2.5} />
            <span className="text-[10px] leading-none mt-0.5 whitespace-nowrap">드롭</span>
          </TapButton>
        </div>
      </div>
    </div>
  );
};
