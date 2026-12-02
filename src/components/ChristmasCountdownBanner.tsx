import React, { useEffect, useState } from 'react';
import { Clock, Gift, Sparkles } from 'lucide-react';
import { getChristmasCountdown, type ChristmasCountdownSnapshot } from '../game/christmasEvent';

interface ChristmasCountdownBannerProps {
  compact?: boolean;
  onOpenModal?: () => void;
}

export const ChristmasCountdownBanner: React.FC<ChristmasCountdownBannerProps> = ({
  compact = false,
  onOpenModal,
}) => {
  const [countdown, setCountdown] = useState<ChristmasCountdownSnapshot>(() => getChristmasCountdown());

  useEffect(() => {
    const sync = () => setCountdown(getChristmasCountdown());
    sync();
    const timer = window.setInterval(sync, 1000);
    window.addEventListener('apex:christmas_state', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('apex:christmas_state', sync);
    };
  }, []);

  const interactive = Boolean(onOpenModal);

  const content = (
    <div
      className={`rounded-lg border transition-colors flex items-center justify-between gap-3 shadow-[0_6px_22px_rgba(220,38,38,0.18)] ${
        countdown.released
          ? 'border-emerald-400/55 bg-gradient-to-r from-[#092419]/92 via-[#0f1f26]/92 to-[#2a0f18]/92'
          : 'border-amber-400/55 bg-gradient-to-r from-[#240d15]/92 via-[#0c2118]/92 to-[#241809]/92'
      } ${compact ? 'px-3 py-2' : 'p-3'} ${interactive ? 'hover:border-amber-300/80 cursor-pointer' : ''}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {countdown.released ? (
          <Gift className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-emerald-300 shrink-0`} />
        ) : (
          <Sparkles className={`${compact ? 'w-4 h-4' : 'w-5 h-5'} text-amber-300 shrink-0`} />
        )}
        <div className="min-w-0 text-left">
          <div className="font-display text-xs font-bold text-amber-200 uppercase tracking-wider truncate">
            {countdown.released ? 'Christmas Update Live!' : 'Christmas Update Countdown'}
          </div>
          {!compact && (
            <div className="text-[11px] text-slate-200/85 truncate">
              {countdown.released
                ? 'Crimson Noel Sleigh (359 copies) & New Power-Ups unlocked globally'
                : 'New Power-Ups & 359-copy Crimson Noel Sleigh Wheel unlock at 00:00:00'}
            </div>
          )}
        </div>
      </div>

      {countdown.released ? (
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-extrabold text-emerald-200 bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap">
          <span>{interactive ? 'Spin Wheel' : 'LIVE NOW'}</span>
        </div>
      ) : (
        <div className="flex items-center gap-1 font-mono text-xs font-extrabold text-amber-300 bg-black/55 border border-amber-400/40 px-2.5 py-1 rounded-md shadow-inner tabular-nums shrink-0 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{countdown.formatted}</span>
        </div>
      )}
    </div>
  );

  if (interactive) {
    return (
      <button type="button" onClick={onOpenModal} className="w-full text-left">
        {content}
      </button>
    );
  }

  return content;
};
