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
          setResultNotice('Duplicate Crimson Noel Sleigh! Awarded +200 CR bonus.');
          soundFX.playCaseWin('epic');
        } else if (!uid) {
          const serial = grantSleighLocally();
          setResultNotice(
            `GRAND PRIZE (0.01%)! Won & Equipped Crimson Noel Sleigh #${String(serial ?? 1).padStart(3, '0')} / 359!`,
          );
          soundFX.playChristmasJackpot();
        } else {
          try {
            const claimRes = await claimChristmasSleighAtomic(uid, latestProfileRef.current);
            if (claimRes.ok) {
              grantSleighLocally(claimRes.serialNumber);
              setResultNotice(
                `GRAND PRIZE (0.01%)! Won & Equipped Crimson Noel Sleigh #${String(claimRes.serialNumber ?? 1).padStart(3, '0')} / 359!`,
              );
              soundFX.playChristmasJackpot();
            } else if (claimRes.reason === 'sold_out') {
              updateProf((prev) => ({
                ...prev,
                coins: prev.coins + 250,
              }));
              setResultNotice('All 359 Sleigh copies are claimed! Consolation prize: +250 CR awarded.');
              soundFX.playCaseWin('epic');
            } else {
              const fallbackSerial = grantSleighLocally();
              setResultNotice(
                `GRAND PRIZE (0.01%)! Won & Equipped Crimson Noel Sleigh #${String(fallbackSerial ?? 1).padStart(3, '0')} / 359!`,
              );
              soundFX.playChristmasJackpot();
            }
          } catch {
            const fallbackSerial = grantSleighLocally();
            setResultNotice(
              `GRAND PRIZE (0.01%)! Won & Equipped Crimson Noel Sleigh #${String(fallbackSerial ?? 1).padStart(3, '0')} / 359!`,
            );
            soundFX.playChristmasJackpot();
          }
        }
      } else if (targetSegment === 1) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 300 }));
        setResultNotice('Won +300 CR Festive Jackpot!');
        soundFX.playCaseWin('legendary');
      } else if (targetSegment === 2) {
        const dupPaint = latestProfileRef.current.paintColor.toLowerCase() === '#ef4444';
        if (dupPaint) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 60 }));
          setResultNotice('Duplicate Candy Cane Paint! Awarded +60 CR.');
        } else {
          updateProf((prev) => ({ ...prev, paintColor: '#ef4444' }));
          setResultNotice('Won Candy Cane Flare (#ef4444) Paint Coat!');
        }
        soundFX.playCaseWin('epic');
      } else if (targetSegment === 3) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 150 }));
        setResultNotice('Won +150 CR Holiday Purse!');
        soundFX.playCaseWin('rare');
      } else if (targetSegment === 4) {
        const dupMint = latestProfileRef.current.paintColor.toLowerCase() === '#2dd4bf';
        if (dupMint) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 60 }));
          setResultNotice('Duplicate Frostbite Mint Paint! Awarded +60 CR.');
        } else {
          updateProf((prev) => ({ ...prev, paintColor: '#2dd4bf' }));
          setResultNotice('Won Frostbite Mint (#2dd4bf) Paint Coat!');
        }
        soundFX.playCaseWin('epic');
      } else if (targetSegment === 5) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 90 }));
        setResultNotice('Won +90 CR Pit Stipend.');
        soundFX.playCaseWin('rare');
      } else if (targetSegment === 6) {
        const dupGlow = (latestProfileRef.current.customization?.underglowColor ?? '').toLowerCase() === '#fbbf24';
        if (dupGlow) {
          updateProf((prev) => ({ ...prev, coins: prev.coins + 50 }));
          setResultNotice('Duplicate Noel Gold Underglow! Awarded +50 CR.');
        } else {
          updateProf((prev) => ({
            ...prev,
            customization: {
              ...(prev.customization ?? { livery: 'none', rimFinish: 'titanium', underglowColor: '#00f0ff', trailEffect: 'none' }),
              underglowColor: '#fbbf24',
            },
          }));
          setResultNotice('Won Noel Gold (#fbbf24) Underglow Kit!');
        }
        soundFX.playCaseWin('rare');
      } else {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 45 }));
        setResultNotice('Won +45 CR Holiday Cash.');
        soundFX.playCaseWin('common');
      }

      void loadSupply();
    },
    [loadSupply, supply.claimedCount],
  );

  const handleSpin = (isFree: boolean) => {
    if (spinning) return;
    if (!wheelUnlocked) {
      setResultNotice(`Holiday Wheel is locked until the countdown ends (${countdown.formatted}).`);
      return;
    }
    if (isFree && freeSpinUsed) {
      setResultNotice('Free daily spin already used today! Further spins cost 250 CR.');
      return;
    }
    if (!isFree && !canAfford) {
      setResultNotice('Not enough CR for a spin (250 CR required).');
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#05070b]/88 p-4">
      <div className="w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-lg bg-[#0b0e15] border border-amber-400/40 p-5 sm:p-6 shadow-2xl space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gift className="w-6 h-6 text-amber-400 shrink-0" />
            <div>
              <span className="text-[11px] font-semibold text-amber-300/90 uppercase tracking-wider">
                Christmas Update
              </span>
              <h2 className="font-display text-xl font-bold tracking-tight text-white">3D Holiday Wheel Spin</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ChristmasCountdownBanner compact />

        {/* Live Edition Counter Banner */}
        <div className="rounded-md border border-amber-400/35 bg-amber-500/[0.08] px-3.5 py-2 flex items-center justify-between text-xs">
          <div>
            <div className="font-display font-bold text-amber-200">Crimson Noel Sleigh</div>
            <div className="text-[10px] text-amber-100/80">
              {supply.remaining} / {supply.totalCopies} Copies Left
            </div>
          </div>
          {profile.sleighSerial ? (
            <span className="rounded bg-amber-400/20 border border-amber-400/50 px-2.5 py-1 text-[11px] font-mono font-extrabold text-amber-300">
              Owned #{String(profile.sleighSerial).padStart(3, '0')} / 359
            </span>
          ) : (
            <span className="font-mono text-[11px] font-bold text-amber-300">Grand Prize</span>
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
            <div className="pointer-events-none absolute bottom-2.5 right-3 rounded bg-[#070a12]/90 border border-amber-400/45 px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-mono font-bold text-amber-200">
              <Lock className="w-3.5 h-3.5 text-amber-300" />
              <span>{countdown.formatted}</span>
            </div>
          )}
        </div>

        {/* Compact Prize Legend */}
        <div className="grid grid-cols-4 gap-1.5 text-[10px]">
          {CHRISTMAS_WHEEL_SEGMENTS.map((seg) => {
            const isWinner = lastWonSegment === seg.index && !spinning;
            return (
              <div
                key={seg.index}
                className={`rounded border px-2 py-1 text-center truncate font-semibold transition-colors ${
                  isWinner
                    ? 'border-amber-300 bg-amber-400/20 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                    : 'border-white/10 bg-white/[0.03] text-slate-300'
                }`}
                title={seg.label}
              >
                <span
                  className="inline-block w-1.5 h-1.5 rounded-xs mr-1 align-middle"
                  style={{ backgroundColor: seg.accent }}
                />
                {seg.shortLabel}
              </div>
            );
          })}
        </div>

        {!wheelUnlocked && (
          <div className="rounded-md border border-amber-400/40 bg-amber-500/[0.08] p-2.5 text-xs text-amber-100 text-center leading-relaxed">
            The Holiday Wheel, Cryo/Warp/Ion power-ups, and 359-copy Crimson Noel Sleigh unlock automatically when the countdown hits <span className="font-mono font-bold text-amber-300">00:00:00</span>.
          </div>
        )}

        {resultNotice && (
          <div className="rounded-md border border-sky-400/45 bg-sky-500/[0.09] p-3 text-xs text-sky-100 text-center font-semibold leading-relaxed">
            {resultNotice}
          </div>
        )}

        {!authUserUid && wheelUnlocked && (
          <div className="flex items-center justify-between text-xs text-slate-300 bg-white/5 border border-white/10 rounded-md p-2.5">
            <span>Guest mode (Sleigh unlocks locally · sign in for #/359 cloud serial)</span>
            {onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="text-sky-300 hover:text-sky-200 font-semibold cursor-pointer underline"
              >
                Sign In
              </button>
            )}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            disabled={spinning || freeSpinUsed || !wheelUnlocked}
            onClick={() => handleSpin(true)}
            className={`flex-1 rounded-md py-2.5 text-xs font-bold transition-colors ${
              !wheelUnlocked || freeSpinUsed || spinning
                ? 'bg-white/10 text-slate-400 cursor-not-allowed'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
            }`}
          >
            {!wheelUnlocked
              ? 'Locked'
              : spinning
                ? 'Spinning...'
                : freeSpinUsed
                  ? 'Free Spin Used Today'
                  : 'Free Daily Spin'}
          </button>
          <button
            type="button"
            disabled={spinning || !canAfford || !wheelUnlocked}
            onClick={() => handleSpin(false)}
            className={`flex-1 rounded-md py-2.5 text-xs font-bold transition-colors ${
              !wheelUnlocked || !canAfford || spinning
                ? 'bg-white/6 text-slate-500 cursor-not-allowed'
                : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-white cursor-pointer'
            }`}
          >
            {!wheelUnlocked
              ? `Unlocks in ${countdown.formatted}`
              : spinning
                ? 'Spinning 3D Wheel...'
                : 'Spin · 250 CR'}
          </button>
        </div>
      </div>
    </div>
  );
};
