import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Rocket,
  Snowflake,
  Shuffle,
  Droplets,
  Crosshair,
  Minimize2,
  Maximize2,
  Zap,
  Flame,
  Sparkles,
  Shield,
  Skull,
  Lock,
  Delete,
} from 'lucide-react';
import type { TrollActionType } from '../shared/types';
import { soundFX } from '../game/audio';

const TROLL_ACCESS_CODE = '2222';

export interface TrollRacerTarget {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  isBot: boolean;
}

interface TrollMenuProps {
  racers: TrollRacerTarget[];
  moonGravity: boolean;
  unlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onTriggerTroll: (action: TrollActionType, targetId: string | 'opponents' | 'all') => void;
  onGrantGodShield: () => void;
  onClose: () => void;
}

const TROLL_ACTIONS: Array<{
  id: TrollActionType;
  label: string;
  sub: string;
  iconTone: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    id: 'yeet',
    label: 'Sky launch',
    sub: 'Launch into orbit',
    iconTone: 'text-amber-300',
    icon: Rocket,
  },
  {
    id: 'reverse',
    label: 'Invert steer',
    sub: 'Flip L/R (7s)',
    iconTone: 'text-[#ff3b1f]',
    icon: Shuffle,
  },
  {
    id: 'freeze',
    label: 'Ice freeze',
    sub: 'Lock solid (3.5s)',
    iconTone: 'text-sky-300',
    icon: Snowflake,
  },
  {
    id: 'rocket_barrage',
    label: '3x rockets',
    sub: 'Air strike salvo',
    iconTone: 'text-[#ff3b1f]',
    icon: Crosshair,
  },
  {
    id: 'oil_rain',
    label: 'Oil ambush',
    sub: 'Instant spin-out',
    iconTone: 'text-amber-400',
    icon: Droplets,
  },
  {
    id: 'emp_storm',
    label: 'EMP storm',
    sub: 'Heavy slowdown',
    iconTone: 'text-[#a1a7b3]',
    icon: Zap,
  },
  {
    id: 'tiny',
    label: 'Mini car',
    sub: '0.45x shrink (10s)',
    iconTone: 'text-emerald-400',
    icon: Minimize2,
  },
  {
    id: 'giant',
    label: 'Giant car',
    sub: '2x scale (10s)',
    iconTone: 'text-sky-300',
    icon: Maximize2,
  },
  {
    id: 'hyper_chaos',
    label: 'Hyper chaos',
    sub: 'Uncontrolled speed',
    iconTone: 'text-amber-300',
    icon: Flame,
  },
];

const TrollMenuInner: React.FC<TrollMenuProps> = ({
  racers,
  moonGravity,
  unlocked,
  onUnlock,
  onLock,
  onTriggerTroll,
  onGrantGodShield,
  onClose,
}) => {
  const [targetId, setTargetId] = useState<string | 'opponents' | 'all'>('opponents');
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState(false);
  const errorTimerRef = useRef<number | null>(null);

  const clearErrorTimer = useCallback(() => {
    if (errorTimerRef.current !== null) {
      window.clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearErrorTimer();
    setCodeInput('');
    setCodeError(false);
    return () => clearErrorTimer();
  }, [unlocked, clearErrorTimer]);

  const appendDigit = useCallback(
    (digit: string) => {
      clearErrorTimer();
      soundFX.playUpgradeClick();
      setCodeError(false);

      setCodeInput((prev) => {
        // If previous entry was a full failed attempt, start fresh cleanly with the new digit
        const base = prev.length >= 4 ? '' : prev;
        const next = base + digit;
        if (next.length === 4) {
          if (next === TROLL_ACCESS_CODE) {
            window.setTimeout(() => onUnlock(), 0);
            return '';
          }
          setCodeError(true);
          errorTimerRef.current = window.setTimeout(() => {
            errorTimerRef.current = null;
            setCodeInput('');
            setCodeError(false);
          }, 360);
        }
        return next;
      });
    },
    [clearErrorTimer, onUnlock],
  );

  const handleBackspace = useCallback(() => {
    clearErrorTimer();
    soundFX.playUpgradeClick();
    setCodeError(false);
    setCodeInput((prev) => prev.slice(0, -1));
  }, [clearErrorTimer]);

  const handleClearCode = useCallback(() => {
    clearErrorTimer();
    soundFX.playUpgradeClick();
    setCodeError(false);
    setCodeInput('');
  }, [clearErrorTimer]);

  useEffect(() => {
    if (unlocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unlocked, appendDigit, handleBackspace, onClose]);

  const validTarget =
    targetId === 'opponents' ||
    targetId === 'all' ||
    racers.some((r) => r.id === targetId)
      ? targetId
      : 'opponents';

  if (!unlocked) {
    return (
      <div
        className="pointer-events-auto w-64 rounded-lg bg-[#0b0d14]/95 border border-[#eef0f5]/14 p-3.5 space-y-3 touch-manipulation select-none"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-2 border-b border-[#eef0f5]/10">
          <div className="flex items-center gap-1.5 font-display text-xs font-semibold text-[#eef0f5]">
            <Lock className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
            Access code
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close troll menu"
            className="p-1.5 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer touch-manipulation transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="space-y-2 text-center">
          <div className="text-[11px] text-[#a1a7b3]">Enter 4-digit PIN</div>

          <div
            className={`flex items-center justify-center gap-3 rounded-md bg-[#11141c] border py-2.5 transition-colors ${
              codeError ? 'border-[#ff3b1f]' : 'border-[#eef0f5]/12'
            }`}
          >
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  idx < codeInput.length
                    ? codeError
                      ? 'bg-[#ff3b1f]'
                      : 'bg-[#eef0f5]'
                    : 'bg-[#eef0f5]/15'
                }`}
              />
            ))}
          </div>

          {codeError && (
            <div className="text-[11px] font-medium text-[#ff3b1f]">Invalid PIN</div>
          )}
        </div>

        {/* Touch-Friendly Numeric Keypad */}
        <div className="grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              className="h-10 rounded-md bg-[#11141c] hover:bg-[#191d28] active:scale-95 border border-[#eef0f5]/10 font-mono text-sm font-semibold text-[#eef0f5] tabular-nums cursor-pointer transition-[background-color,transform] touch-manipulation"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClearCode}
            className="h-10 rounded-md bg-[#11141c] hover:bg-[#191d28] active:scale-95 border border-[#eef0f5]/8 text-[11px] font-medium text-[#a1a7b3] cursor-pointer transition-[background-color,transform] touch-manipulation"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="h-10 rounded-md bg-[#11141c] hover:bg-[#191d28] active:scale-95 border border-[#eef0f5]/10 font-mono text-sm font-semibold text-[#eef0f5] tabular-nums cursor-pointer transition-[background-color,transform] touch-manipulation"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="h-10 rounded-md bg-[#11141c] hover:bg-[#191d28] active:scale-95 border border-[#eef0f5]/8 text-[#a1a7b3] flex items-center justify-center cursor-pointer transition-[background-color,transform] touch-manipulation"
          >
            <Delete className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto w-72 sm:w-80 rounded-lg bg-[#0b0d14]/95 border border-[#eef0f5]/14 p-3.5 space-y-2.5 touch-manipulation select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-[#eef0f5]/10">
        <div className="flex items-center gap-1.5 font-display text-xs font-semibold text-[#eef0f5]">
          <Skull className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
          Troll menu
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onLock}
            title="Lock troll menu"
            className="p-1.5 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer touch-manipulation transition-colors"
          >
            <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close troll menu"
            className="p-1.5 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer touch-manipulation transition-colors"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Target Selector */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[#a1a7b3]">Target</div>
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => {
              soundFX.playUpgradeClick();
              setTargetId('opponents');
            }}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors touch-manipulation ${
              validTarget === 'opponents'
                ? 'bg-[#191d28] border-[#ff3b1f] text-[#eef0f5]'
                : 'bg-[#11141c] border-[#eef0f5]/10 text-[#a1a7b3] hover:bg-[#191d28]'
            }`}
          >
            All opponents
          </button>
          <button
            type="button"
            onClick={() => {
              soundFX.playUpgradeClick();
              setTargetId('all');
            }}
            className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors touch-manipulation ${
              validTarget === 'all'
                ? 'bg-[#191d28] border-amber-400/60 text-[#eef0f5]'
                : 'bg-[#11141c] border-[#eef0f5]/10 text-[#a1a7b3] hover:bg-[#191d28]'
            }`}
          >
            Everyone
          </button>
          {racers
            .filter((r) => !r.isPlayer)
            .map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  soundFX.playUpgradeClick();
                  setTargetId(r.id);
                }}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors touch-manipulation ${
                  validTarget === r.id
                    ? 'bg-[#191d28] border-[#eef0f5]/45 text-[#eef0f5]'
                    : 'bg-[#11141c] border-[#eef0f5]/10 text-[#a1a7b3] hover:bg-[#191d28]'
                }`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: r.color }}
                />
                <span className="truncate max-w-[78px]">{r.name}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Prank Actions Grid */}
      <div className="grid grid-cols-3 gap-1.5">
        {TROLL_ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTriggerTroll(item.id, validTarget)}
              className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/10 hover:border-[#eef0f5]/24 p-2 text-left flex flex-col gap-0.5 cursor-pointer active:scale-95 transition-[background-color,border-color,transform] touch-manipulation"
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${item.iconTone}`} strokeWidth={1.75} />
              <span className="text-[11px] font-semibold leading-tight text-[#eef0f5]">{item.label}</span>
              <span className="text-[9px] leading-tight text-[#646b78] truncate">{item.sub}</span>
            </button>
          );
        })}
      </div>

      {/* World & Self Chaos Row */}
      <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#eef0f5]/10">
        <button
          type="button"
          onClick={() => onTriggerTroll('moon_gravity', 'all')}
          className={`rounded-md border px-2.5 py-2 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-[background-color,border-color,transform] touch-manipulation ${
            moonGravity
              ? 'bg-[#191d28] border-[#eef0f5]/45 text-[#eef0f5]'
              : 'bg-[#11141c] border-[#eef0f5]/10 text-[#a1a7b3] hover:bg-[#191d28]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
          Moon grav {moonGravity ? 'on' : 'off'}
        </button>

        <button
          type="button"
          onClick={onGrantGodShield}
          className="rounded-md border border-[#eef0f5]/10 bg-[#11141c] hover:bg-[#191d28] px-2.5 py-2 text-[11px] font-medium text-[#eef0f5] flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-[background-color,border-color,transform] touch-manipulation"
        >
          <Shield className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
          Mega shield
        </button>
      </div>
    </div>
  );
};

export const TrollMenu = React.memo(TrollMenuInner);
