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
    <div className="pointer-events-auto w-full rounded-lg bg-[#0b0d14]/88 border border-[#eef0f5]/10 px-4 py-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#eef0f5]/8">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className={`w-4 h-4 shrink-0 ${multiplier > 1 ? 'text-amber-400' : 'text-[#646b78]'}`} strokeWidth={1.75} />
          <span className="font-display text-xs font-semibold text-[#eef0f5] truncate">
            Daily check-in · Day {currentStreak}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[11px] text-[#646b78] tabular-nums">Best {longestStreak}d</span>
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              multiplier > 1 ? 'text-amber-300' : 'text-[#a1a7b3]'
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
              title={`Day ${tier.day}${tier.day === 7 ? '+' : ''}: +${tier.dailyBonusCoins.toLocaleString()} CR and ${formatStreakMultiplier(tier.multiplier)} race coins`}
              className={`rounded-md border px-0.5 py-1.5 text-center transition-colors duration-150 ${
                isCurrent
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                  : reached
                    ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                    : 'bg-[#11141c] border-[#eef0f5]/8 text-[#646b78]'
              }`}
            >
              <div className="font-mono text-[10px] leading-none">{label}</div>
              <div className="font-mono text-[10px] font-medium leading-tight mt-0.5 tabular-nums">
                +{crLabel}
              </div>
              <div className="font-mono text-[9px] leading-none opacity-80 mt-0.5 tabular-nums">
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
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.75} />
              Claimed +{dailyBonus.toLocaleString()} CR today
            </span>
            <span className="font-mono text-[10px] text-emerald-300/80">Next tomorrow</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClaimDailyReward}
            className="w-full rounded-md bg-[#eef0f5] hover:bg-white text-[#07080d] py-2 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
          >
            <Coins className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            Claim Day {currentStreak} (+{dailyBonus.toLocaleString()} CR)
          </button>
        )
      )}

      <div className="flex items-center justify-between text-[11px] text-[#a1a7b3]">
        <span>
          Race coins:{' '}
          <span className={bonusPct > 0 ? 'font-medium text-amber-300' : 'text-[#eef0f5]'}>
            {bonusPct > 0 ? `+${bonusPct}% bonus` : 'Base 1.0x'}
          </span>
        </span>
        {onOpenCalendar ? (
          <button
            type="button"
            onClick={onOpenCalendar}
            className="font-mono text-[#eef0f5] hover:text-white transition-colors duration-150 cursor-pointer"
          >
            Calendar →
          </button>
        ) : (
          <span className="font-mono text-[#eef0f5] tabular-nums">
            {nextTier ? `Next: ${nextTier.nextMultiplier}x` : 'Max tier'}
          </span>
        )}
      </div>
    </div>
  );
};
