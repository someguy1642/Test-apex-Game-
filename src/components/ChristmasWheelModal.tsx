import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Gift, Lock, Layers, Sparkles, Coins, RotateCcw } from 'lucide-react';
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

interface WheelSpinRewardItem {
  segmentIndex: number;
  label: string;
  detail: string;
  accent: string;
  isGrandPrize?: boolean;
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
  const [spinCountInput, setSpinCountInput] = useState<string>('1');
  const [spinning, setSpinning] = useState(false);
  const [spinCommand, setSpinCommand] = useState<WheelSpinCommand | null>(null);
  const [lastWonSegment, setLastWonSegment] = useState<number | null>(null);
  const [resultNotice, setResultNotice] = useState<string | null>(null);
  const [batchResults, setBatchResults] = useState<WheelSpinRewardItem[] | null>(null);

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
  const parsedSpinCount = Math.max(1, Math.min(500, parseInt(spinCountInput, 10) || 1));
  const totalSpinCost = infiniteTokens ? 0 : (freeSpinUsed ? parsedSpinCount * spinCost : Math.max(0, (parsedSpinCount - 1) * spinCost));
  const canAfford = infiniteTokens || coins >= totalSpinCost;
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

  const simulateSegmentReward = (targetSegment: number, curProfile: PlayerProfile) => {
    const seg = CHRISTMAS_WHEEL_SEGMENTS[targetSegment] ?? CHRISTMAS_WHEEL_SEGMENTS[7];
    return { seg, nextProfile: curProfile };
  };

  const executeSpinOutcomeLocally = (targetSegment: number, updateProf: typeof onUpdateProfile) => {
    const seg = CHRISTMAS_WHEEL_SEGMENTS[targetSegment] ?? CHRISTMAS_WHEEL_SEGMENTS[7];
    let desc = '';
    let isGrand = false;

    if (targetSegment === 0) {
      isGrand = true;
      const alreadyOwned = latestProfileRef.current.unlockedCars.includes('sleigh');
      if (alreadyOwned) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 200 }));
        desc = 'Duplicate Crimson Noel Sleigh (+200 CR)';
      } else {
        updateProf((prev) => ({
          ...prev,
          unlockedCars: prev.unlockedCars.includes('sleigh') ? prev.unlockedCars : [...prev.unlockedCars, 'sleigh'],
          carModel: 'sleigh',
          sleighSerial: prev.sleighSerial ?? Math.min(359, Math.max(1, supply.claimedCount + 1)),
        }));
        desc = 'Won Crimson Noel Sleigh Grand Prize (#/359)';
      }
    } else if (targetSegment === 1) {
      updateProf((prev) => ({ ...prev, coins: prev.coins + 300 }));
      desc = '+300 CR Festive Jackpot';
    } else if (targetSegment === 2) {
      const dup = latestProfileRef.current.paintColor.toLowerCase() === '#ef4444';
      if (dup) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 60 }));
        desc = 'Duplicate Candy Cane Paint (+60 CR)';
      } else {
        updateProf((prev) => ({ ...prev, paintColor: '#ef4444' }));
        desc = 'Candy Cane Flare Paint (#ef4444)';
      }
    } else if (targetSegment === 3) {
      updateProf((prev) => ({ ...prev, coins: prev.coins + 150 }));
      desc = '+150 CR Holiday Purse';
    } else if (targetSegment === 4) {
      const dup = latestProfileRef.current.paintColor.toLowerCase() === '#2dd4bf';
      if (dup) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 60 }));
        desc = 'Duplicate Frostbite Mint Paint (+60 CR)';
      } else {
        updateProf((prev) => ({ ...prev, paintColor: '#2dd4bf' }));
        desc = 'Frostbite Mint Paint (#2dd4bf)';
      }
    } else if (targetSegment === 5) {
      updateProf((prev) => ({ ...prev, coins: prev.coins + 90 }));
      desc = '+90 CR Pit Stipend';
    } else if (targetSegment === 6) {
      const dup = (latestProfileRef.current.customization?.underglowColor ?? '').toLowerCase() === '#fbbf24';
      if (dup) {
        updateProf((prev) => ({ ...prev, coins: prev.coins + 50 }));
        desc = 'Duplicate Noel Gold Underglow (+50 CR)';
      } else {
        updateProf((prev) => ({
          ...prev,
          customization: {
            ...(prev.customization ?? { livery: 'none', rimFinish: 'titanium', underglowColor: '#00f0ff', trailEffect: 'none' }),
            underglowColor: '#fbbf24',
          },
        }));
        desc = 'Noel Gold Underglow (#fbbf24)';
      }
    } else {
      updateProf((prev) => ({ ...prev, coins: prev.coins + 45 }));
      desc = '+45 CR Holiday Cash';
    }

    return {
      segmentIndex: targetSegment,
      label: seg.label,
      detail: desc,
      accent: seg.accent,
      isGrandPrize: isGrand,
    };
  };

  const rollRandomSegment = () => {
    const rand = Math.random();
    if (supply.remaining > 0 && rand < 0.0001) return 0;
    if (rand < 0.12) return 1;
    if (rand < 0.28) return 2;
    if (rand < 0.46) return 3;
    if (rand < 0.62) return 4;
    if (rand < 0.78) return 5;
    if (rand < 0.90) return 6;
    return 7;
  };

  const handleSpinComplete = useCallback(
    async (finishedSpinId: number) => {
      const pending = pendingSpinRef.current;
      if (!pending || pending.spinId !== finishedSpinId) return;
      pendingSpinRef.current = null;

      const { targetSegment } = pending;
      setSpinning(false);
      setLastWonSegment(targetSegment);

      const resItem = executeSpinOutcomeLocally(targetSegment, onUpdateProfileRef.current);
      setResultNotice(resItem.detail);
      soundFX.playCaseWin(targetSegment === 0 ? 'legendary' : targetSegment <= 2 ? 'epic' : 'rare');
      void loadSupply();
    },
    [loadSupply],
  );

  const handleSpin = () => {
    if (spinning) return;
    if (!wheelUnlocked) {
      setResultNotice(`Holiday Wheel unlocks when countdown ends (${countdown.formatted})`);
      return;
    }
    if (!canAfford) {
      setResultNotice(`Not enough CR for ${parsedSpinCount}x spins (${totalSpinCost.toLocaleString()} CR required)`);
      return;
    }

    soundFX.ensureUnlocked();
    setResultNotice(null);
    setBatchResults(null);

    // If batch spinning (parsedSpinCount > 1), run all spins instantly and show batch results summary
    if (parsedSpinCount > 1) {
      setSpinning(true);
      if (!infiniteTokens) {
        onUpdateProfile((prev) => ({
          ...prev,
          lastFreeSpinDateKey: freeSpinUsed ? prev.lastFreeSpinDateKey : todayKey,
          coins: Math.max(0, prev.coins - totalSpinCost),
        }));
      }

      const results: WheelSpinRewardItem[] = [];
      for (let i = 0; i < parsedSpinCount; i++) {
        const segIdx = rollRandomSegment();
        const item = executeSpinOutcomeLocally(segIdx, onUpdateProfileRef.current);
        results.push(item);
      }

      setSpinning(false);
      setBatchResults(results);
      soundFX.playCaseWin('epic');
      void loadSupply();
      return;
    }

    // Single spin with 3D wheel stage
    setSpinning(true);
    const isFree = !freeSpinUsed;
    if (isFree) {
      onUpdateProfile((prev) => ({ ...prev, lastFreeSpinDateKey: todayKey }));
    } else if (!infiniteTokens) {
      onUpdateProfile((prev) => ({ ...prev, coins: Math.max(0, prev.coins - spinCost) }));
    }

    const targetSegment = rollRandomSegment();
    spinIdCounterRef.current += 1;
    const nextSpinId = spinIdCounterRef.current;
    pendingSpinRef.current = { spinId: nextSpinId, targetSegment };
    setSpinCommand({ spinId: nextSpinId, targetSegment });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-xl max-h-[96vh] overflow-y-auto rounded-2xl bg-slate-900/95 border border-amber-500/30 p-5 sm:p-6 shadow-2xl shadow-amber-500/10 space-y-4 my-auto">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Gift className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <span className="text-[11px] font-bold text-amber-300 tracking-wider">CHRISTMAS EVENT</span>
              <h2 className="font-display italic text-xl font-bold text-white tracking-wide">3D Holiday Wheel & Sleigh</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close holiday wheel"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <ChristmasCountdownBanner compact />

        {/* Live Edition Counter Banner */}
        <div className="rounded-xl border border-white/10 bg-slate-950/80 px-4 py-3 flex items-center justify-between text-xs">
          <div>
            <div className="font-display italic font-bold text-white">Crimson Noel Sleigh Edition</div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {supply.remaining} / {supply.totalCopies} copies remaining globally
            </div>
          </div>
          {profile.sleighSerial ? (
            <span className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1 font-mono font-bold text-amber-300 tabular-nums text-xs">
              Owned #{String(profile.sleighSerial).padStart(3, '0')} / 359
            </span>
          ) : (
            <span className="font-mono text-xs font-bold text-amber-300">Grand Prize 0.01%</span>
          )}
        </div>

        {/* Batch Results View (if batchResults != null) */}
        {batchResults ? (
          <div className="py-4 space-y-4">
            <div className="text-center space-y-1">
              <div className="text-xs font-bold text-amber-400 tracking-wider">
                BATCH WHEEL SPINS COMPLETE · {batchResults.length}X SPINS
              </div>
              <h3 className="font-display italic text-2xl font-bold text-white">All Prizes Claimed</h3>
              <p className="text-xs text-slate-400">All spun rewards added to your garage and account balance.</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto p-1">
              {batchResults.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-white/15 bg-slate-950/90 p-3 space-y-1 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: item.accent }} />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] font-bold text-slate-300">{item.label}</span>
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.accent }} />
                  </div>
                  <div className="text-xs font-bold text-white line-clamp-2">{item.detail}</div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setBatchResults(null)}
                className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white px-5 py-2.5 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                Spin Again
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-slate-950 font-bold px-6 py-2.5 text-sm cursor-pointer shadow-lg shadow-amber-500/25"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 3D Wheel Stage */}
            <div className="relative">
              <ChristmasWheel3DStage
                spinCommand={spinCommand}
                wheelUnlocked={wheelUnlocked}
                lastWonSegment={lastWonSegment}
                onPegTick={handlePegTick}
                onSpinComplete={handleSpinComplete}
              />
              {!wheelUnlocked && (
                <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-slate-950/90 border border-white/20 px-3 py-1.5 flex items-center gap-2 text-xs font-mono font-bold text-amber-300 tabular-nums shadow-lg">
                  <Lock className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                  <span>{countdown.formatted}</span>
                </div>
              )}
            </div>

            {/* Custom Spin Quantity Selector */}
            <div className="rounded-xl bg-slate-950/80 border border-white/10 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                  <span className="text-xs font-bold text-white">Custom Spin Quantity</span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {[1, 3, 5, 10, 25].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setSpinCountInput(String(cnt))}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors ${
                        parsedSpinCount === cnt
                          ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30'
                          : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                      }`}
                    >
                      {cnt}x
                    </button>
                  ))}
                  <div className="flex items-center gap-1.5 bg-slate-900 border border-amber-500/40 rounded-lg px-2.5 py-1">
                    <span className="text-[11px] text-slate-400 font-mono">Custom:</span>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={spinCountInput}
                      onChange={(e) => setSpinCountInput(e.target.value)}
                      className="w-14 bg-slate-950 text-amber-300 font-mono text-xs font-bold text-center rounded px-1 py-0.5 outline-none focus:ring-1 focus:ring-amber-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Prize Legend */}
            <div className="grid grid-cols-4 gap-2 text-[11px]">
              {CHRISTMAS_WHEEL_SEGMENTS.map((seg) => {
                const isWinner = lastWonSegment === seg.index && !spinning;
                return (
                  <div
                    key={seg.index}
                    className={`rounded-lg border px-2 py-2 text-center truncate font-medium transition-colors ${
                      isWinner
                        ? 'border-amber-400 bg-amber-500/20 text-white shadow-md'
                        : 'border-white/10 bg-slate-950 text-slate-400'
                    }`}
                    title={seg.label}
                  >
                    <span
                      className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle shadow-sm"
                      style={{ backgroundColor: seg.accent }}
                    />
                    {seg.shortLabel}
                  </div>
                );
              })}
            </div>

            {resultNotice && (
              <div className="rounded-xl border border-white/20 bg-slate-950 p-3 text-xs text-white text-center font-semibold leading-relaxed shadow-inner">
                {resultNotice}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={spinning || !wheelUnlocked || !canAfford}
                onClick={handleSpin}
                className={`w-full rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg ${
                  !wheelUnlocked || !canAfford || spinning
                    ? 'bg-slate-800 text-slate-600 cursor-not-allowed border border-white/5'
                    : 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-amber-500/25'
                }`}
              >
                <Sparkles className="w-4 h-4" strokeWidth={2} />
                {!wheelUnlocked
                  ? `Unlocks in ${countdown.formatted}`
                  : spinning
                  ? 'Spinning Wheel...'
                  : parsedSpinCount === 1 && !freeSpinUsed
                  ? 'Spin Free Daily Wheel'
                  : `Spin ${parsedSpinCount}x Wheel (${infiniteTokens ? 'Free' : `${totalSpinCost.toLocaleString()} CR`})`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
