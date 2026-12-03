import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Gift, Sparkles, X } from 'lucide-react';
import type { GiftWrapStyle, MoneyGiftRecord, PlayerProfile } from '../shared/types';
import { claimMoneyGiftAtomic } from '../game/accountSync';
import { soundFX } from '../game/audio';
import { PresentGift3DStage, type PresentAnimationStage } from './PresentGift3DStage';

interface PresentOpeningModalProps {
  gifts: MoneyGiftRecord[];
  authUid: string;
  profile: PlayerProfile;
  onClaimedProfile: (nextProfile: PlayerProfile, giftId: string, amount: number) => void;
  onClose: () => void;
}

const WRAP_LABEL: Record<GiftWrapStyle, string> = {
  crimson_gold: 'Crimson & Gold Edition',
  frost_emerald: 'Frost & Emerald Wrap',
  royal_obsidian: 'Royal Obsidian Foil',
  candy_stripe: 'Holiday Candy Stripe',
};

export const PresentOpeningModal: React.FC<PresentOpeningModalProps> = ({
  gifts,
  authUid,
  profile,
  onClaimedProfile,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [stage, setStage] = useState<PresentAnimationStage>('sealed');
  const [claiming, setClaiming] = useState(false);
  const [claimedGiftIds, setClaimedGiftIds] = useState<Set<string>>(() => new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const currentGift = gifts[activeIndex] ?? gifts[0] ?? null;

  useEffect(() => {
    setErrorMsg(null);
    if (!currentGift) return;
    if (claimedGiftIds.has(currentGift.id) || currentGift.status === 'claimed') {
      setStage('revealed');
    } else {
      setStage('sealed');
    }
  }, [currentGift?.id]);

  if (!currentGift) {
    return null;
  }

  const alreadyClaimedHere = claimedGiftIds.has(currentGift.id) || currentGift.status === 'claimed';

  const handleOpenPresent = async () => {
    if (claiming || stage !== 'sealed') return;
    soundFX.ensureUnlocked();
    setErrorMsg(null);
    setClaiming(true);
    setStage('untying');
    soundFX.playGiftUnwrapAnticipation();

    // Start claim transaction in parallel with 0.55s ribbon-untie anticipation
    const claimPromise = claimMoneyGiftAtomic(authUid, currentGift.id, profile);

    const burstTimer = window.setTimeout(async () => {
      try {
        const result = await claimPromise;
        if (!result.ok || !result.nextProfile) {
          setStage('sealed');
          setClaiming(false);
          setErrorMsg(result.errorMessage ?? 'Could not open this present right now.');
          return;
        }

        setStage('burst');
        soundFX.playGiftOpenBurst();
        setClaimedGiftIds((prev) => {
          const next = new Set(prev);
          next.add(currentGift.id);
          return next;
        });
        onClaimedProfile(result.nextProfile, currentGift.id, result.amount);

        const revealTimer = window.setTimeout(() => {
          setStage('revealed');
          setClaiming(false);
        }, 950);
        timersRef.current.push(revealTimer);
      } catch (err) {
        let friendly = 'Could not open this present right now.';
        if (err instanceof Error && err.message) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            friendly = parsed?.error || err.message;
          } catch {
            friendly = err.message;
          }
        }
        setStage('sealed');
        setClaiming(false);
        setErrorMsg(friendly);
      }
    }, 550);

    timersRef.current.push(burstTimer);
  };

  const remainingUnopened = gifts.filter((g) => !claimedGiftIds.has(g.id) && g.status === 'pending').length;

  const handleNextPresent = () => {
    clearTimers();
    const nextUnopenedIdx = gifts.findIndex((g, idx) => idx !== activeIndex && !claimedGiftIds.has(g.id) && g.status === 'pending');
    if (nextUnopenedIdx >= 0) {
      setActiveIndex(nextUnopenedIdx);
    } else if (activeIndex + 1 < gifts.length) {
      setActiveIndex(activeIndex + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060c]/88 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-[#0b101b] border border-amber-400/35 p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Clean Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
              <Gift className="w-3.5 h-3.5" />
              <span>Special Delivery</span>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-300">{WRAP_LABEL[currentGift.wrapStyle]}</span>
              {gifts.length > 1 && (
                <>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    Present {activeIndex + 1} of {gifts.length}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
              Present from {currentGift.senderName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Present Window"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3D Present Unboxing Stage */}
        <PresentGift3DStage
          wrapStyle={currentGift.wrapStyle}
          stage={stage}
          senderColor={currentGift.senderColor}
          onBoxClick={() => {
            if (stage === 'sealed' && !alreadyClaimedHere) {
              void handleOpenPresent();
            }
          }}
        />

        {/* Sender Note & Reward Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
          <div className="rounded-lg bg-white/[0.03] border border-white/10 p-3.5 flex flex-col justify-between">
            <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: currentGift.senderColor }}
              />
              <span>From {currentGift.senderName}</span>
            </div>
            <p className="text-sm text-slate-100 mt-1.5 leading-snug">
              {currentGift.message ? `"${currentGift.message}"` : 'Enjoy these racing credits on the track!'}
            </p>
          </div>

          <div className="rounded-lg bg-amber-500/10 border border-amber-400/35 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold text-amber-200/85">
                {alreadyClaimedHere ? 'Added to Balance' : 'Gift Inside'}
              </div>
              <div className="font-display text-2xl font-extrabold text-amber-300 tabular-nums mt-0.5">
                {stage === 'sealed' ? '??? CR' : `+${currentGift.amount.toLocaleString()} CR`}
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5 text-amber-300" />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md bg-rose-500/15 border border-rose-400/40 px-3.5 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-slate-400 tabular-nums">
            {remainingUnopened > 0
              ? `${remainingUnopened} unopened ${remainingUnopened === 1 ? 'present' : 'presents'} waiting`
              : 'All presents opened'}
          </span>

          <div className="flex items-center gap-2.5">
            {!alreadyClaimedHere ? (
              <button
                type="button"
                disabled={claiming}
                onClick={() => void handleOpenPresent()}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 px-5 py-2.5 text-sm font-extrabold flex items-center gap-2 cursor-pointer transition-colors shadow-[0_6px_22px_rgba(251,191,36,0.3)]"
              >
                <Sparkles className="w-4 h-4" />
                {claiming ? 'Unwrapping Present...' : 'Open Present'}
              </button>
            ) : remainingUnopened > 0 ? (
              <button
                type="button"
                onClick={handleNextPresent}
                className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-5 py-2.5 text-sm font-extrabold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Gift className="w-4 h-4" />
                Open Next Present ({remainingUnopened})
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-white/12 hover:bg-white/20 border border-white/15 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer transition-colors"
              >
                Collect &amp; Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
