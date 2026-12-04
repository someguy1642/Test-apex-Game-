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
          setErrorMsg(result.errorMessage ?? 'Could not open this present right now');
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
        let friendly = 'Could not open this present right now';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080d]/88 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Clean Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
              <Gift className="w-4 h-4" strokeWidth={1.75} />
              <span>Special delivery</span>
              <span className="text-[#646b78]" aria-hidden="true">·</span>
              <span className="text-[#a1a7b3]">{WRAP_LABEL[currentGift.wrapStyle]}</span>
              {gifts.length > 1 && (
                <>
                  <span className="text-[#646b78]" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#a1a7b3]">
                    Present {activeIndex + 1} of {gifts.length}
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#eef0f5] mt-0.5">
              Present from {currentGift.senderName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Present Window"
            className="p-2 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#11141c] cursor-pointer transition-colors duration-150"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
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
          <div className="rounded-lg bg-[#11141c] border border-[#eef0f5]/10 p-3.5 flex flex-col justify-between">
            <div className="flex items-center gap-2 text-[11px] font-medium text-[#a1a7b3]">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: currentGift.senderColor }}
              />
              <span>From {currentGift.senderName}</span>
            </div>
            <p className="text-sm text-[#eef0f5] mt-1.5 leading-snug">
              {currentGift.message ? `"${currentGift.message}"` : 'Credits for the next race'}
            </p>
          </div>

          <div className="rounded-lg bg-[#11141c] border border-amber-400/35 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium text-[#a1a7b3]">
                {alreadyClaimedHere ? 'Added to balance' : 'Gift inside'}
              </div>
              <div className="font-mono text-2xl font-semibold text-amber-300 tabular-nums mt-0.5">
                {stage === 'sealed' ? '??? CR' : `+${currentGift.amount.toLocaleString()} CR`}
              </div>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#0b0d14] border border-[#eef0f5]/12 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-md bg-rose-500/12 border border-rose-400/35 px-3.5 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#a1a7b3] tabular-nums">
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
                className="rounded-md bg-[#eef0f5] hover:bg-white disabled:opacity-60 text-[#07080d] px-5 py-2.5 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors duration-150"
              >
                <Sparkles className="w-4 h-4" strokeWidth={1.75} />
                {claiming ? 'Unwrapping present' : 'Open present'}
              </button>
            ) : remainingUnopened > 0 ? (
              <button
                type="button"
                onClick={handleNextPresent}
                className="rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#07080d] px-5 py-2.5 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors duration-150"
              >
                <Gift className="w-4 h-4" strokeWidth={1.75} />
                Open next ({remainingUnopened})
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] px-5 py-2.5 text-sm font-medium cursor-pointer transition-colors duration-150"
              >
                Collect and close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
