import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Gift, Lock } from 'lucide-react';
import type { CarModelId, PlayerProfile } from '../shared/types';
import { soundFX } from '../game/audio';
import {
  claimChristmasSleighAtomic,
  fetchChristmasSleighSupply,
  type ChristmasSleighSupply,
} from '../game/accountSync';
import {
  canAccessSleigh,
  getChristmasCountdown,
  isChristmasReleased,
  type ChristmasCountdownSnapshot,
} from '../game/christmasEvent';
import { ChristmasCountdownBanner } from './ChristmasCountdownBanner';
import {
  CHRISTMAS_WHEEL_SEGMENTS,
  ChristmasWheel3DStage,
  type WheelSpinCommand,
} from './ChristmasWheel3DStage';

interface ChristmasWheelModalProps {
  profile: PlayerProfile;
  authUserUid: string | null;
  userEmail?: string | null;
  isAdmin?: boolean;
  coins: number;
  infiniteTokens: boolean;
  onUpdateProfile: (updater: PlayerProfile | ((prev: PlayerProfile) => PlayerProfile)) => void;
  onOpenSignIn?: () => void;
  onClose: () => void;
}

export const ChristmasWheelModal: React.FC<ChristmasWheelModalProps> = ({
  profile,
  authUserUid,
  userEmail = null,
  isAdmin = false,
  coins,
  infiniteTokens,
  onUpdateProfile,
  onOpenSignIn,
  onClose,
}) => {
  const [supply, setSupply] = useState<ChristmasSleighSupply>({
    claimedCount: 0,
    totalCopies: 359,
    remaining: 359,
    userSerial: null,
  });
  const [countdown, setCountdown] = useState<ChristmasCountdownSnapshot>(() => getChristmasCountdown());
  const [spinning, setSpinning] = useState(false);
  const [spinCommand, setSpinCommand] = useState<WheelSpinCommand | null>(null);
  const [lastWonSegment, setLastWonSegment] = useState<number | null>(null);
  const [resultNotice, setResultNotice] = useState<string | null>(null);

  const spinIdCounterRef = useRef(0);
  const pendingSpinRef = useRef<{ spinId: number; targetSegment: number } | null>(null);
  const latestProfileRef = useRef(profile);
  latestProfileRef.current = profile;
  const authUidRef = useRef(authUserUid);
  authUidRef.current = authUserUid;
  const onUpdateProfileRef = useRef(onUpdateProfile);
  onUpdateProfileRef.current = onUpdateProfile;

  const todayKey = new Date().toISOString().slice(0, 10);
  const freeSpinUsed = profile.lastFreeSpinDateKey === todayKey;
  const spinCost = 250;
  const canAfford = infiniteTokens || coins >= spinCost;
  const released = countdown.released || isChristmasReleased();
  const wheelUnlocked = released || canAccessSleigh(userEmail, profile.playerName, isAdmin);

  const loadSupply = useCallback(async () => {
    const res = await fetchChristmasSleighSupply(authUidRef.current);
    setSupply(res);
  }, []);

  useEffect(() => {
    void loadSupply();
  }, [authUserUid, loadSupply]);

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

  const handlePegTick = useCallback(() => {
    soundFX.playCaseTick();
  }, []);

  const handleSpinComplete = useCallback(
    async (finishedSpinId: number) => {
      const pending = pendingSpinRef.current;
      if (!pending || pending.spinId !== finishedSpinId) return;
      pendingSpinRef.current = null;

      const { targetSegment } = pending;
      setSpinning(false);
      setLastWonSegment(targetSegment);

      const uid = authUidRef.current;
      const updateProf = onUpdateProfileRef.current;

      const grantSleighLocally = (serialOverride?: number | null) => {
        let assignedSerial = serialOverride ?? null;
        updateProf((prev) => {
          const nextCars = prev.unlockedCars.includes('sleigh')
            ? prev.unlockedCars
            : ([...prev.unlockedCars, 'sleigh'] as CarModelId[]);
          assignedSerial =
            serialOverride ??
            prev.sleighSerial ??
            Math.min(359, Math.max(1, supply.claimedCount + 1));
          return {
            ...prev,
            unlockedCars: nextCars,
            carModel: 'sleigh',
            sleighSerial: assignedSerial,
          };
        });
        return assignedSerial;
      };

      if (targetSegment === 0) {
        const alreadyOwnedSleigh = latestProfileRef.current.unlockedCars.includes('sleigh');
        if (alreadyOwnedSleigh) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 200 }));
          setResultNotice('Duplicate Crimson Noel Sleigh — awarded +200 CR bonus');
          soundFX.playCaseWin('epic');
        } else if (!uid) {
          const serial = grantSleighLocally();
          setResultNotice(
            `Grand prize (0.01%) — Won & equipped Crimson Noel Sleigh #${String(serial ?? 1).padStart(3, '0')} / 359`,
          );
          soundFX.playChristmasJackpot();
        } else {
          try {
            const claimRes = await claimChristmasSleighAtomic(uid, latestProfileRef.current);
            if (claimRes.ok) {
              grantSleighLocally(claimRes.serialNumber);
              setResultNotice(
                `Grand prize (0.01%) — Won & equipped Crimson Noel Sleigh #${String(claimRes.serialNumber ?? 1).padStart(3, '0')} / 359`,
              );
              soundFX.playChristmasJackpot();
            } else if (claimRes.reason === 'sold_out') {
              updateProf((prev) => ({
                ...prev,
                coins: prev.coins + 250,
              }));
              setResultNotice('All 359 Sleigh copies claimed — consolation prize +250 CR awarded');
              soundFX.playCaseWin('epic');
            } else {
              const fallbackSerial = grantSleighLocally();
              setResultNotice(
                `Grand prize (0.01%) — Won & equipped Crimson Noel Sleigh #${String(fallbackSerial ?? 1).padStart(3, '0')} / 359`,
              );
              soundFX.playChristmasJackpot();
            }
          } catch {
            const fallbackSerial = grantSleighLocally();
            setResultNotice(
              `Grand prize (0.01%) — Won & equipped Crimson Noel Sleigh #${String(fallbackSerial ?? 1).padStart(3, '0')} / 359`,
            );
            soundFX.playChristmasJackpot();
          }
        }
      } else if (targetSegment === 1) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 300 }));
        setResultNotice('Won +300 CR Festive Jackpot');
        soundFX.playCaseWin('legendary');
      } else if (targetSegment === 2) {
        const dupPaint = latestProfileRef.current.paintColor.toLowerCase() === '#ef4444';
        if (dupPaint) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 60 }));
          setResultNotice('Duplicate Candy Cane Paint — awarded +60 CR');
        } else {
          updateProf((prev) => ({ ...prev, paintColor: '#ef4444' }));
          setResultNotice('Won Candy Cane Flare (#ef4444) paint coat');
        }
        soundFX.playCaseWin('epic');
      } else if (targetSegment === 3) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 150 }));
        setResultNotice('Won +150 CR Holiday Purse');
        soundFX.playCaseWin('rare');
      } else if (targetSegment === 4) {
        const dupMint = latestProfileRef.current.paintColor.toLowerCase() === '#2dd4bf';
        if (dupMint) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 60 }));
          setResultNotice('Duplicate Frostbite Mint Paint — awarded +60 CR');
        } else {
          updateProf((prev) => ({ ...prev, paintColor: '#2dd4bf' }));
          setResultNotice('Won Frostbite Mint (#2dd4bf) paint coat');
        }
        soundFX.playCaseWin('epic');
      } else if (targetSegment === 5) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 90 }));
        setResultNotice('Won +90 CR Pit Stipend');
        soundFX.playCaseWin('rare');
      } else if (targetSegment === 6) {
        const dupGlow = (latestProfileRef.current.customization?.underglowColor ?? '').toLowerCase() === '#fbbf24';
        if (dupGlow) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 50 }));
          setResultNotice('Duplicate Noel Gold Underglow — awarded +50 CR');
        } else {
          updateProf((prev) => ({
            ...prev,
            customization: {
              ...(prev.customization ?? { livery: 'none', rimFinish: 'titanium', underglowColor: '#00f0ff', trailEffect: 'none' }),
              underglowColor: '#fbbf24',
            },
          }));
          setResultNotice('Won Noel Gold (#fbbf24) underglow kit');
        }
        soundFX.playCaseWin('rare');
      } else {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 45 }));
        setResultNotice('Won +45 CR Holiday Cash');
        soundFX.playCaseWin('common');
      }

      void loadSupply();
    },
    [loadSupply, supply.claimedCount],
  );

  const handleSpin = (isFree: boolean) => {
    if (spinning) return;
    if (!wheelUnlocked) {
      setResultNotice(`Holiday Wheel unlocks when the countdown ends (${countdown.formatted})`);
      return;
    }
    if (isFree && freeSpinUsed) {
      setResultNotice('Free daily spin used today. Further spins cost 250 CR');
      return;
    }
    if (!isFree && !canAfford) {
      setResultNotice('Not enough CR for a spin (250 CR required)');
      return;
    }

    soundFX.ensureUnlocked();
    setSpinning(true);
    setResultNotice(null);
    soundFX.playCaseTick();

    if (isFree) {
      onUpdateProfile((prev) => ({
        ...prev,
        lastFreeSpinDateKey: todayKey,
      }));
    } else if (!infiniteTokens) {
      onUpdateProfile((prev) => ({
        ...prev,
        coins: Math.max(0, prev.coins - spinCost),
      }));
    }

    // 8 segments: Sleigh (0.01% ultra-rare), +300 CR, Candy Cane Paint, +150 CR, Mint Paint, +90 CR, Gold Underglow, +45 CR
    const rand = Math.random();
    let targetSegment = 7;
    if (supply.remaining > 0 && rand < 0.0001) {
      targetSegment = 0;
    } else if (rand < 0.12) {
      targetSegment = 1;
    } else if (rand < 0.28) {
      targetSegment = 2;
    } else if (rand < 0.46) {
      targetSegment = 3;
    } else if (rand < 0.62) {
      targetSegment = 4;
    } else if (rand < 0.78) {
      targetSegment = 5;
    } else if (rand < 0.90) {
      targetSegment = 6;
    } else {
      targetSegment = 7;
    }

    spinIdCounterRef.current += 1;
    const nextSpinId = spinIdCounterRef.current;
    pendingSpinRef.current = { spinId: nextSpinId, targetSegment };
    setSpinCommand({ spinId: nextSpinId, targetSegment });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080d]/86 p-4">
      <div className="w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-5 sm:p-6 shadow-2xl space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Gift className="w-5 h-5 text-amber-400 shrink-0" strokeWidth={1.75} />
            <div>
              <span className="text-xs font-medium text-amber-300">
                Christmas update
              </span>
              <h2 className="font-display text-xl font-semibold text-[#eef0f5]">3D holiday wheel spin</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close holiday wheel"
            className="p-2 rounded-lg text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <ChristmasCountdownBanner compact />

        {/* Live Edition Counter Banner */}
        <div className="rounded-lg border border-[#eef0f5]/12 bg-[#11141c] px-3.5 py-2.5 flex items-center justify-between text-xs">
          <div>
            <div className="font-display font-semibold text-[#eef0f5]">Crimson Noel Sleigh</div>
            <div className="text-[11px] text-[#a1a7b3] tabular-nums">
              {supply.remaining} / {supply.totalCopies} copies left
            </div>
          </div>
          {profile.sleighSerial ? (
            <span className="rounded-md bg-[#191d28] border border-amber-400/40 px-2.5 py-1 text-[11px] font-mono font-semibold text-amber-300 tabular-nums">
              Owned #{String(profile.sleighSerial).padStart(3, '0')} / 359
            </span>
          ) : (
            <span className="font-mono text-[11px] font-semibold text-amber-300">Grand prize</span>
          )}
        </div>

        {/* 3D Wheel & Pre-built 3D Sleigh Showcase Stage */}
        <div className="relative">
          <ChristmasWheel3DStage
            spinCommand={spinCommand}
            wheelUnlocked={wheelUnlocked}
            lastWonSegment={lastWonSegment}
            onPegTick={handlePegTick}
            onSpinComplete={handleSpinComplete}
          />
          {!wheelUnlocked && (
            <div className="pointer-events-none absolute bottom-2.5 right-3 rounded-md bg-[#0b0d14]/92 border border-[#eef0f5]/15 px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-mono font-semibold text-amber-300 tabular-nums">
              <Lock className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.75} />
              <span>{countdown.formatted}</span>
            </div>
          )}
        </div>

        {/* Compact Prize Legend */}
        <div className="grid grid-cols-4 gap-1.5 text-[11px]">
          {CHRISTMAS_WHEEL_SEGMENTS.map((seg) => {
            const isWinner = lastWonSegment === seg.index && !spinning;
            return (
              <div
                key={seg.index}
                className={`rounded-md border px-2 py-1.5 text-center truncate font-medium transition-colors ${
                  isWinner
                    ? 'border-[#ff3b1f] bg-[#191d28] text-[#eef0f5]'
                    : 'border-[#eef0f5]/10 bg-[#11141c] text-[#a1a7b3]'
                }`}
                title={seg.label}
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-xs mr-1.5 align-middle"
                  style={{ backgroundColor: seg.accent }}
                />
                {seg.shortLabel}
              </div>
            );
          })}
        </div>

        {!wheelUnlocked && (
          <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] p-3 text-xs text-[#a1a7b3] text-center leading-relaxed">
            The Holiday Wheel, Cryo/Warp/Ion power-ups, and 359-copy Crimson Noel Sleigh unlock automatically at <span className="font-mono font-semibold text-amber-300">00:00:00</span>
          </div>
        )}

        {resultNotice && (
          <div className="rounded-lg border border-[#eef0f5]/16 bg-[#11141c] p-3 text-xs text-[#eef0f5] text-center font-medium leading-relaxed">
            {resultNotice}
          </div>
        )}

        {!authUserUid && wheelUnlocked && (
          <div className="flex items-center justify-between text-xs text-[#a1a7b3] bg-[#11141c] border border-[#eef0f5]/10 rounded-lg p-2.5">
            <span>Guest mode (Sleigh unlocks locally · sign in for #/359 cloud serial)</span>
            {onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="text-[#eef0f5] hover:text-[#ff3b1f] font-semibold cursor-pointer transition-colors"
              >
                Sign in
              </button>
            )}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={spinning || freeSpinUsed || !wheelUnlocked}
            onClick={() => handleSpin(true)}
            className={`flex-1 rounded-lg py-2.5 text-xs font-semibold transition-colors ${
              !wheelUnlocked || freeSpinUsed || spinning
                ? 'bg-[#11141c] text-[#646b78] cursor-not-allowed border border-[#eef0f5]/8'
                : 'bg-[#eef0f5] hover:bg-white text-[#07080d] cursor-pointer'
            }`}
          >
            {!wheelUnlocked
              ? 'Locked'
              : spinning
                ? 'Spinning'
                : freeSpinUsed
                  ? 'Free spin used today'
                  : 'Free daily spin'}
          </button>
          <button
            type="button"
            disabled={spinning || !canAfford || !wheelUnlocked}
            onClick={() => handleSpin(false)}
            className={`flex-1 rounded-lg py-2.5 text-xs font-semibold transition-colors tabular-nums ${
              !wheelUnlocked || !canAfford || spinning
                ? 'bg-[#11141c] text-[#646b78] cursor-not-allowed border border-[#eef0f5]/8'
                : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] cursor-pointer'
            }`}
          >
            {!wheelUnlocked
              ? `Unlocks in ${countdown.formatted}`
              : spinning
                ? 'Spinning 3D wheel'
                : 'Spin · 250 CR'}
          </button>
        </div>
      </div>
    </div>
  );
};
