import React from 'react';
import { CheckCircle2, Coins, Flame } from 'lucide-react';
import type { LoginStreakState } from '../shared/types';
import {
  STREAK_MULTIPLIER_TIERS,
  formatStreakMultiplier,
  getDailyLoginBonusCoins,
  getNextStreakTier,
  getStreakMultiplier,
} from '../game/streak';

interface LoginStreakCardProps {
  loginStreak?: LoginStreakState;
  dailyRewardClaimed?: boolean;
  onClaimDailyReward?: () => void;
  onOpenCalendar?: () => void;
}

export const LoginStreakCard: React.FC<LoginStreakCardProps> = ({
  loginStreak,
  dailyRewardClaimed = false,
  onClaimDailyReward,
  onOpenCalendar,
}) => {
  const currentStreak = Math.max(1, loginStreak?.currentStreak ?? 1);
  const longestStreak = Math.max(currentStreak, loginStreak?.longestStreak ?? currentStreak);
  const multiplier = getStreakMultiplier(currentStreak);
  const dailyBonus = getDailyLoginBonusCoins(currentStreak);
  const bonusPct = Math.round((multiplier - 1) * 100);
  const nextTier = getNextStreakTier(currentStreak);

  return (
    <div className="pointer-events-auto w-full rounded-lg bg-[#090b10]/78 border border-white/12 px-4 py-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-1.5 min-w-0">
          <Flame className={`w-3.5 h-3.5 shrink-0 ${multiplier > 1 ? 'text-amber-400' : 'text-slate-400'}`} />
          <span className="font-display text-xs font-bold tracking-wide text-white truncate">
            Daily Check-In · Day {currentStreak}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[10px] text-slate-400 tabular-nums">Best {longestStreak}d</span>
          <span
            className={`font-display text-xs font-extrabold tabular-nums ${
              multiplier > 1 ? 'text-amber-300' : 'text-slate-300'
            }`}
          >
            {formatStreakMultiplier(multiplier)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1" aria-label="7-day daily login reward tiers">
        {STREAK_MULTIPLIER_TIERS.map((tier) => {
          const reached = currentStreak >= tier.day;
          const isCurrent =
            tier.day === 7 ? currentStreak >= 7 : currentStreak === tier.day;
          const label = tier.day === 7 ? '7+' : `D${tier.day}`;
          const crLabel =
            tier.dailyBonusCoins >= 1000
              ? `${(tier.dailyBonusCoins / 1000).toFixed(tier.dailyBonusCoins % 1000 === 0 ? 0 : 1)}k`
              : `${tier.dailyBonusCoins}`;
          return (
            <div
              key={tier.day}
              title={`Day ${tier.day}${tier.day === 7 ? '+' : ''}: +${tier.dailyBonusCoins.toLocaleString()} CR & ${formatStreakMultiplier(tier.multiplier)} race coins`}
              className={`rounded border px-0.5 py-1 text-center transition-colors ${
                isCurrent
                  ? 'bg-amber-500/22 border-amber-400/75 text-amber-200'
                  : reached
                    ? 'bg-emerald-500/14 border-emerald-400/40 text-emerald-200'
                    : 'bg-white/[0.03] border-white/10 text-slate-500'
              }`}
            >
              <div className="font-mono text-[9px] leading-none">{label}</div>
              <div className="font-display text-[10px] font-bold leading-tight mt-0.5 tabular-nums">
                +{crLabel}
              </div>
              <div className="font-mono text-[8px] leading-none opacity-80 mt-0.5 tabular-nums">
                {tier.multiplier}x
              </div>
            </div>
          );
        })}
      </div>

      {onClaimDailyReward && (
        dailyRewardClaimed ? (
          <div className="flex items-center justify-between rounded-md bg-emerald-500/10 border border-emerald-400/30 px-2.5 py-1.5 text-[11px] text-emerald-200">
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Today&apos;s +{dailyBonus.toLocaleString()} CR Claimed
            </span>
            <span className="font-mono text-[10px] text-emerald-300/80">Next tomorrow</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClaimDailyReward}
            className="w-full rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 py-1.5 px-3 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-[0_4px_14px_rgba(245,158,11,0.28)]"
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            Claim Day {currentStreak} Bonus (+{dailyBonus.toLocaleString()} CR)
          </button>
        )
      )}

      <div className="flex items-center justify-between text-[10px] text-slate-400">
        <span>
          Race Coins:{' '}
          <span className={bonusPct > 0 ? 'font-semibold text-amber-300' : 'text-slate-200'}>
            {bonusPct > 0 ? `+${bonusPct}% Bonus` : 'Base 1.0x'}
          </span>
        </span>
        {onOpenCalendar ? (
          <button
            type="button"
            onClick={onOpenCalendar}
            className="font-mono text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
          >
            Calendar &amp; Tiers →
          </button>
        ) : (
          <span className="font-mono text-slate-300 tabular-nums">
            {nextTier ? `Next: +${nextTier.nextMultiplier}x` : 'Max Tier'}
          </span>
        )}
      </div>
    </div>
  );
};
