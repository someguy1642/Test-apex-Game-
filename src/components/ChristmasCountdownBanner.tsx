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
      className={`rounded-lg border border-[#eef0f5]/12 bg-[#0b0d14]/92 transition-colors duration-150 flex items-center justify-between gap-3 ${
        compact ? 'px-3 py-2' : 'p-3'
      } ${interactive ? 'hover:border-amber-400/45 cursor-pointer' : ''}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {countdown.released ? (
          <Gift className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
        ) : (
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
        )}
        <div className="min-w-0 text-left">
          <div className="font-display text-xs font-semibold text-[#eef0f5] truncate">
            {countdown.released ? 'Winter update live' : 'Winter update countdown'}
          </div>
          {!compact && (
            <div className="text-[11px] text-[#a1a7b3] truncate">
              {countdown.released
                ? 'Crimson Noel Sleigh (359 copies) and holiday power-ups unlocked'
                : 'New power-ups and 359-copy Crimson Noel Sleigh unlock at 00:00:00'}
            </div>
          )}
        </div>
      </div>

      {countdown.released ? (
        <div className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-300 bg-emerald-500/12 border border-emerald-400/35 px-2.5 py-1 rounded-md shrink-0 whitespace-nowrap">
          <span>{interactive ? 'Spin wheel' : 'Live'}</span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 font-mono text-xs font-medium text-amber-300 bg-[#11141c] border border-[#eef0f5]/10 px-2.5 py-1 rounded-md tabular-nums shrink-0 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
          <span>{countdown.formatted}</span>
        </div>
      )}
    </div>
  );

  if (interactive) {
    return (
      <button type="button" onClick={onOpenModal} className="w-full text-left cursor-pointer">
        {content}
      </button>
    );
  }

  return content;
};
