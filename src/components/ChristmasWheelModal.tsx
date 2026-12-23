import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Gift,
  Lock,
  Layers,
  Sparkles,
  Coins,
  FastForward,
  Minus,
  Plus,
} from 'lucide-react';
import type { PlayerProfile } from '../shared/types';
import { soundFX } from '../game/audio';
import { hasUnlockedCasePaint, unlockCasePaint } from '../game/storage';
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
  userEmailVerified?: boolean;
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
  creditsAwarded: number;
  isGrandPrize?: boolean;
}

interface BatchSpinSummary {
  spinCount: number;
  costPaid: number;
  totalCreditsWon: number;
  netCredits: number;
  headlineSegment: number;
  items: WheelSpinRewardItem[];
}

const MAX_WHEEL_SPINS = 200;
const SPIN_COST = 250;

const WHEEL_PAYOUT_CR = {
  seg1Jackpot: 126, // 300 * 0.42
  seg3Purse: 63, // 150 * 0.42
  seg5Stipend: 38, // 90 * 0.42
  seg7Cash: 19, // 45 * 0.42
  dupSleigh: 84, // 200 * 0.42
  soldOutSleigh: 105, // 250 * 0.42
  dupPaint: 25, // 60 * 0.42
  dupUnderglow: 21, // 50 * 0.42
} as const;

export const ChristmasWheelModal: React.FC<ChristmasWheelModalProps> = ({
  profile,
  authUserUid,
  userEmail = null,
  userEmailVerified = false,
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
  const [skipSignal, setSkipSignal] = useState(0);
  const [lastWonSegment, setLastWonSegment] = useState<number | null>(null);
  const [resultNotice, setResultNotice] = useState<string | null>(null);
  const [batchSummary, setBatchSummary] = useState<BatchSpinSummary | null>(null);

  const spinIdCounterRef = useRef(0);
  const pendingSpinRef = useRef<{
    spinId: number;
    rolledSegments: number[];
    targetSegment: number;
    costPaid: number;
  } | null>(null);

  const authUidRef = useRef(authUserUid);
  authUidRef.current = authUserUid;
  const onUpdateProfileRef = useRef(onUpdateProfile);
  onUpdateProfileRef.current = onUpdateProfile;
  const supplyRef = useRef(supply);
  supplyRef.current = supply;

  const todayKey = new Date().toISOString().slice(0, 10);
  const freeSpinUsed = profile.lastFreeSpinDateKey === todayKey;

  const rawParsed = Number.parseInt(spinCountInput, 10);
  const parsedSpinCount = Number.isFinite(rawParsed)
    ? Math.max(1, Math.min(MAX_WHEEL_SPINS, rawParsed))
    : 1;

  const totalSpinCost = infiniteTokens
    ? 0
    : freeSpinUsed
    ? parsedSpinCount * SPIN_COST
    : Math.max(0, (parsedSpinCount - 1) * SPIN_COST);
  const canAfford = infiniteTokens || coins >= totalSpinCost;
  const released = countdown.released || isChristmasReleased();
  const wheelUnlocked = released || canAccessSleigh(userEmail, profile.playerName, isAdmin);

  const maxAffordableSpins = infiniteTokens
    ? MAX_WHEEL_SPINS
    : Math.max(
        1,
        Math.min(
          MAX_WHEEL_SPINS,
          Math.floor(coins / SPIN_COST) + (freeSpinUsed ? 0 : 1),
        ),
      );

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

  const rollRandomSegment = (): number => {
    const rand = Math.random();
    if (supplyRef.current.remaining > 0 && rand < 0.0001) return 0;
    if (rand < 0.12) return 1;
    if (rand < 0.28) return 2;
    if (rand < 0.46) return 3;
    if (rand < 0.62) return 4;
    if (rand < 0.78) return 5;
    if (rand < 0.90) return 6;
    return 7;
  };

  const applyWheelBatchAtomically = (
    rolledSegments: number[],
    deferCloudSleighClaim: boolean,
  ): {
    items: WheelSpinRewardItem[];
    totalCreditsWon: number;
    wonFreshSleigh: boolean;
    sleighItemIndex: number;
    profileSnapshot: PlayerProfile | null;
  } => {
    let resolvedItems: WheelSpinRewardItem[] = [];
    let resolvedCredits = 0;
    let wonFreshSleigh = false;
    let sleighItemIndex = -1;
    let profileSnapshot: PlayerProfile | null = null;
    const newlyUnlockedPaints: Array<{ hex: string; name: string }> = [];

    onUpdateProfileRef.current((prev) => {
      let cur: PlayerProfile = {
        ...prev,
        unlockedCars: [...prev.unlockedCars],
        customization: {
          ...(prev.customization ?? {
            livery: 'none',
            rimFinish: 'titanium',
            underglowColor: '#00f0ff',
            trailEffect: 'none',
          }),
        },
      };
      const items: WheelSpinRewardItem[] = [];
      let totalCr = 0;
      const ownedPaints = new Set<string>([cur.paintColor.toLowerCase()]);

      for (let i = 0; i < rolledSegments.length; i++) {
        const segIdx = rolledSegments[i];
        const seg = CHRISTMAS_WHEEL_SEGMENTS[segIdx] ?? CHRISTMAS_WHEEL_SEGMENTS[7];

        if (segIdx === 0) {
          const alreadyOwned = cur.unlockedCars.includes('sleigh');
          if (alreadyOwned) {
            const cr = WHEEL_PAYOUT_CR.dupSleigh;
            cur = { ...cur, coins: cur.coins + cr };
            totalCr += cr;
            items.push({
              segmentIndex: 0,
              label: seg.label,
              detail: `Duplicate Crimson Noel Sleigh (+${cr} CR)`,
              accent: seg.accent,
              creditsAwarded: cr,
              isGrandPrize: true,
            });
          } else if (supplyRef.current.remaining <= 0) {
            const cr = WHEEL_PAYOUT_CR.soldOutSleigh;
            cur = { ...cur, coins: cur.coins + cr };
            totalCr += cr;
            items.push({
              segmentIndex: 0,
              label: seg.label,
              detail: `All 359 Sleighs Claimed — Consolation (+${cr} CR)`,
              accent: seg.accent,
              creditsAwarded: cr,
              isGrandPrize: true,
            });
          } else {
            wonFreshSleigh = true;
            sleighItemIndex = items.length;
            if (!deferCloudSleighClaim) {
              const fallbackSerial = Math.min(
                359,
                Math.max(1, supplyRef.current.claimedCount + 1),
              );
              cur = {
                ...cur,
                unlockedCars: [...cur.unlockedCars, 'sleigh'],
                carModel: 'sleigh',
                sleighSerial: cur.sleighSerial ?? fallbackSerial,
              };
            } else {
              // Mark in local array so a second Sleigh hit in the same batch converts cleanly
              cur = {
                ...cur,
                unlockedCars: [...cur.unlockedCars, 'sleigh'],
              };
            }
            items.push({
              segmentIndex: 0,
              label: seg.label,
              detail: 'Won Crimson Noel Sleigh Grand Prize (#/359)',
              accent: seg.accent,
              creditsAwarded: 0,
              isGrandPrize: true,
            });
          }
        } else if (segIdx === 1) {
          const cr = WHEEL_PAYOUT_CR.seg1Jackpot;
          cur = { ...cur, coins: cur.coins + cr };
          totalCr += cr;
          items.push({
            segmentIndex: 1,
            label: seg.label,
            detail: `+${cr} CR Festive Jackpot`,
            accent: seg.accent,
            creditsAwarded: cr,
          });
        } else if (segIdx === 2) {
          const hex = '#ef4444';
          const dup = ownedPaints.has(hex) || hasUnlockedCasePaint(hex);
          if (dup) {
            const cr = WHEEL_PAYOUT_CR.dupPaint;
            cur = { ...cur, coins: cur.coins + cr };
            totalCr += cr;
            items.push({
              segmentIndex: 2,
              label: seg.label,
              detail: `Duplicate Candy Cane Paint (+${cr} CR)`,
              accent: seg.accent,
              creditsAwarded: cr,
            });
          } else {
            ownedPaints.add(hex);
            newlyUnlockedPaints.push({ hex, name: 'Candy Cane Paint' });
            cur = { ...cur, paintColor: hex };
            items.push({
              segmentIndex: 2,
              label: seg.label,
              detail: 'Candy Cane Paint Unlocked & Equipped',
              accent: seg.accent,
              creditsAwarded: 0,
            });
          }
        } else if (segIdx === 3) {
          const cr = WHEEL_PAYOUT_CR.seg3Purse;
          cur = { ...cur, coins: cur.coins + cr };
          totalCr += cr;
          items.push({
            segmentIndex: 3,
            label: seg.label,
            detail: `+${cr} CR Holiday Purse`,
            accent: seg.accent,
            creditsAwarded: cr,
          });
        } else if (segIdx === 4) {
          const hex = '#2dd4bf';
          const dup = ownedPaints.has(hex) || hasUnlockedCasePaint(hex);
          if (dup) {
            const cr = WHEEL_PAYOUT_CR.dupPaint;
            cur = { ...cur, coins: cur.coins + cr };
            totalCr += cr;
            items.push({
              segmentIndex: 4,
              label: seg.label,
              detail: `Duplicate Frostbite Mint Paint (+${cr} CR)`,
              accent: seg.accent,
              creditsAwarded: cr,
            });
          } else {
            ownedPaints.add(hex);
            newlyUnlockedPaints.push({ hex, name: 'Frostbite Mint Paint' });
            cur = { ...cur, paintColor: hex };
            items.push({
              segmentIndex: 4,
              label: seg.label,
              detail: 'Frostbite Mint Paint Unlocked & Equipped',
              accent: seg.accent,
              creditsAwarded: 0,
            });
          }
        } else if (segIdx === 5) {
          const cr = WHEEL_PAYOUT_CR.seg5Stipend;
          cur = { ...cur, coins: cur.coins + cr };
          totalCr += cr;
          items.push({
            segmentIndex: 5,
            label: seg.label,
            detail: `+${cr} CR Pit Stipend`,
            accent: seg.accent,
            creditsAwarded: cr,
          });
        } else if (segIdx === 6) {
          const hex = '#fbbf24';
          const dup = (cur.customization?.underglowColor ?? '').toLowerCase() === hex;
          if (dup) {
            const cr = WHEEL_PAYOUT_CR.dupUnderglow;
            cur = { ...cur, coins: cur.coins + cr };
            totalCr += cr;
            items.push({
              segmentIndex: 6,
              label: seg.label,
              detail: `Duplicate Noel Gold Underglow (+${cr} CR)`,
              accent: seg.accent,
              creditsAwarded: cr,
            });
          } else {
            cur = {
              ...cur,
              customization: {
                ...(cur.customization ?? {
                  livery: 'none',
                  rimFinish: 'titanium',
                  underglowColor: '#00f0ff',
                  trailEffect: 'none',
                }),
                underglowColor: hex,
              },
            };
            items.push({
              segmentIndex: 6,
              label: seg.label,
              detail: 'Noel Gold Underglow Unlocked & Equipped',
              accent: seg.accent,
              creditsAwarded: 0,
            });
          }
        } else {
          const cr = WHEEL_PAYOUT_CR.seg7Cash;
          cur = { ...cur, coins: cur.coins + cr };
          totalCr += cr;
          items.push({
            segmentIndex: 7,
            label: seg.label,
            detail: `+${cr} CR Holiday Cash`,
            accent: seg.accent,
            creditsAwarded: cr,
          });
        }
      }

      resolvedItems = items;
      resolvedCredits = totalCr;
      profileSnapshot = cur;
      return cur;
    });

    for (const p of newlyUnlockedPaints) {
      unlockCasePaint(p.hex, p.name);
    }

    return {
      items: resolvedItems,
      totalCreditsWon: resolvedCredits,
      wonFreshSleigh,
      sleighItemIndex,
      profileSnapshot,
    };
  };

  const handleSpinComplete = useCallback(
    async (finishedSpinId: number) => {
      const pending = pendingSpinRef.current;
      if (!pending || pending.spinId !== finishedSpinId) return;
      pendingSpinRef.current = null;

      const { rolledSegments, targetSegment, costPaid } = pending;
      setSpinning(false);
      setLastWonSegment(targetSegment);

      const uid = authUidRef.current;
      const shouldClaimInCloud = Boolean(uid);
      const outcome = applyWheelBatchAtomically(rolledSegments, shouldClaimInCloud);

      // If Segment 0 (Crimson Noel Sleigh) was won fresh while signed in, reserve an atomic #/359 serial in Firestore
      if (outcome.wonFreshSleigh && uid && outcome.profileSnapshot) {
        const profileForClaim: PlayerProfile = {
          ...outcome.profileSnapshot,
          unlockedCars: outcome.profileSnapshot.unlockedCars.filter((c) => c !== 'sleigh'),
        };
        const claimRes = await claimChristmasSleighAtomic(uid, profileForClaim);
        if (claimRes.ok && claimRes.nextProfile) {
          onUpdateProfileRef.current(() => claimRes.nextProfile!);
          if (outcome.sleighItemIndex >= 0 && claimRes.serialNumber) {
            const serialTag = `#${String(claimRes.serialNumber).padStart(3, '0')}/359`;
            outcome.items[outcome.sleighItemIndex] = {
              ...outcome.items[outcome.sleighItemIndex],
              detail: `Won Crimson Noel Sleigh ${serialTag}`,
            };
          }
          setSupply((prev) => ({
            ...prev,
            claimedCount: 359 - claimRes.remaining,
            remaining: claimRes.remaining,
            userSerial: claimRes.serialNumber,
          }));
        } else if (claimRes.reason === 'sold_out') {
          const consolation = WHEEL_PAYOUT_CR.soldOutSleigh;
          onUpdateProfileRef.current((prev) => ({
            ...prev,
            unlockedCars: prev.unlockedCars.filter((c) => c !== 'sleigh'),
            carModel: prev.carModel === 'sleigh' ? 'viper' : prev.carModel,
            coins: prev.coins + consolation,
          }));
          outcome.totalCreditsWon += consolation;
          if (outcome.sleighItemIndex >= 0) {
            outcome.items[outcome.sleighItemIndex] = {
              ...outcome.items[outcome.sleighItemIndex],
              detail: `All 359 Sleighs Claimed — Consolation (+${consolation} CR)`,
              creditsAwarded: consolation,
            };
          }
        } else {
          // Transient cloud failure: grant locally so user keeps their rolled Sleigh
          onUpdateProfileRef.current((prev) => ({
            ...prev,
            unlockedCars: prev.unlockedCars.includes('sleigh')
              ? prev.unlockedCars
              : [...prev.unlockedCars, 'sleigh'],
            carModel: 'sleigh',
            sleighSerial:
              prev.sleighSerial ?? Math.min(359, Math.max(1, supplyRef.current.claimedCount + 1)),
          }));
        }
      }

      if (rolledSegments.length === 1) {
        const single = outcome.items[0];
        setResultNotice(single?.detail ?? 'Spin complete.');
        setBatchSummary(null);
      } else {
        setResultNotice(
          `Spun ${rolledSegments.length}x · Won +${outcome.totalCreditsWon.toLocaleString()} CR`,
        );
        setBatchSummary({
          spinCount: rolledSegments.length,
          costPaid,
          totalCreditsWon: outcome.totalCreditsWon,
          netCredits: outcome.totalCreditsWon - costPaid,
          headlineSegment: targetSegment,
          items: outcome.items,
        });
      }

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
      setResultNotice(
        `Not enough CR for ${parsedSpinCount}x spins (${totalSpinCost.toLocaleString()} CR required)`,
      );
      return;
    }

    soundFX.ensureUnlocked();
    setResultNotice(null);
    setBatchSummary(null);
    setSpinCountInput(String(parsedSpinCount));

    const isUsingFreeSpin = !freeSpinUsed;
    const costPaid = totalSpinCost;

    // Atomically mark free spin / deduct CR upfront
    onUpdateProfile((prev) => ({
      ...prev,
      lastFreeSpinDateKey: isUsingFreeSpin ? todayKey : prev.lastFreeSpinDateKey,
      coins: infiniteTokens ? prev.coins : Math.max(0, prev.coins - costPaid),
    }));

    // Roll all requested spins; land the 3D wheel on the rarest rolled segment (lowest index)
    const rolledSegments = Array.from({ length: parsedSpinCount }, () => rollRandomSegment());
    const headlineSegment = Math.min(...rolledSegments);

    setSpinning(true);
    spinIdCounterRef.current += 1;
    const nextSpinId = spinIdCounterRef.current;
    pendingSpinRef.current = {
      spinId: nextSpinId,
      rolledSegments,
      targetSegment: headlineSegment,
      costPaid,
    };
    setSpinCommand({
      spinId: nextSpinId,
      targetSegment: headlineSegment,
      fast: parsedSpinCount > 1,
    });
  };

  const handleSkipSpin = () => {
    if (!spinning) return;
    setSkipSignal((s) => s + 1);
  };

  const adjustSpinCount = (delta: number) => {
    if (spinning) return;
    const next = Math.max(1, Math.min(MAX_WHEEL_SPINS, parsedSpinCount + delta));
    setSpinCountInput(String(next));
  };

  const handleInputBlur = () => {
    if (!spinCountInput.trim()) {
      setSpinCountInput('1');
      return;
    }
    setSpinCountInput(String(parsedSpinCount));
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-2xl max-h-[96vh] overflow-y-auto rounded-2xl bg-slate-900/95 border border-amber-500/30 p-5 sm:p-6 shadow-2xl shadow-amber-500/10 space-y-4 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Gift className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <span className="text-[11px] font-bold text-amber-300 tracking-wider">CHRISTMAS EVENT</span>
              <h2 className="font-display italic text-xl font-bold text-white tracking-wide">
                3D Holiday Wheel & Sleigh
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/90 border border-amber-500/25 text-amber-300 font-mono text-xs font-semibold tabular-nums">
              <Coins className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
              {infiniteTokens ? '∞ CR' : `${coins.toLocaleString()} CR`}
            </div>
            <button
              type="button"
              disabled={spinning}
              onClick={onClose}
              aria-label="Close holiday wheel"
              title={spinning ? 'Finish or skip spin before closing' : 'Close'}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <ChristmasCountdownBanner compact />

        {/* Live Edition Counter Banner */}
        <div className="rounded-xl border border-white/10 bg-slate-950/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <div className="font-display italic font-bold text-white">Crimson Noel Sleigh Edition</div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              {supply.remaining} / {supply.totalCopies} copies remaining globally
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!authUserUid && onOpenSignIn && (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-200 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                Sign in for cloud serial
              </button>
            )}
            {profile.sleighSerial ? (
              <span className="rounded-lg bg-amber-500/15 border border-amber-400/40 px-3 py-1 font-mono font-bold text-amber-300 tabular-nums text-xs">
                Owned #{String(profile.sleighSerial).padStart(3, '0')} / 359
              </span>
            ) : (
              <span className="font-mono text-xs font-bold text-amber-300">Grand Prize 0.01%</span>
            )}
          </div>
        </div>

        {/* Always-mounted 3D Wheel Stage (no WebGL context teardown between spins) */}
        <div className="relative">
          <ChristmasWheel3DStage
            spinCommand={spinCommand}
            skipSignal={skipSignal}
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

        {/* Custom Spin Amount Bar */}
        <div className="rounded-xl bg-slate-950/85 border border-white/10 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
              <span className="text-xs font-bold text-white">Spin Amount</span>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                (1–{MAX_WHEEL_SPINS})
              </span>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-300">
              Cost:{' '}
              <span className={canAfford ? 'text-amber-300 font-bold' : 'text-rose-400 font-bold'}>
                {totalSpinCost === 0 ? 'Free' : `${totalSpinCost.toLocaleString()} CR`}
              </span>
              {!freeSpinUsed && !infiniteTokens && parsedSpinCount > 1 && (
                <span className="text-emerald-400 ml-1.5">(includes 1 Free Daily Spin)</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Quick presets */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[1, 3, 5, 10, 25].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  disabled={spinning}
                  onClick={() => setSpinCountInput(String(cnt))}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                    parsedSpinCount === cnt
                      ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                      : 'bg-slate-800/90 text-slate-300 hover:text-white hover:bg-slate-700 border border-white/10'
                  }`}
                >
                  {cnt}x
                </button>
              ))}
              <button
                type="button"
                disabled={spinning}
                onClick={() => setSpinCountInput(String(maxAffordableSpins))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                  parsedSpinCount === maxAffordableSpins && maxAffordableSpins > 1
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                    : 'bg-slate-800/90 text-amber-300 hover:bg-slate-700 border border-amber-500/25'
                }`}
              >
                MAX
              </button>
            </div>

            {/* Sleek Stepper + Numeric Input */}
            <div className="flex items-center rounded-xl bg-slate-900 border border-amber-500/35 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-400/20 overflow-hidden transition-all">
              <button
                type="button"
                disabled={spinning || parsedSpinCount <= 1}
                onClick={() => adjustSpinCount(-1)}
                aria-label="Decrease spin amount"
                className="w-8 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Minus className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
              <div className="flex items-center border-x border-white/10 bg-slate-950/90 px-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_WHEEL_SPINS}
                  disabled={spinning}
                  value={spinCountInput}
                  aria-label="Custom spin amount"
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === '' || /^\d{1,3}$/.test(v)) {
                      setSpinCountInput(v);
                    }
                  }}
                  onBlur={handleInputBlur}
                  className="w-12 h-9 bg-transparent text-amber-300 font-mono text-sm font-bold text-center tabular-nums outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[11px] font-mono text-slate-500 pr-0.5">x</span>
              </div>
              <button
                type="button"
                disabled={spinning || parsedSpinCount >= MAX_WHEEL_SPINS}
                onClick={() => adjustSpinCount(1)}
                aria-label="Increase spin amount"
                className="w-8 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>

        {/* Prize Legend */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          {CHRISTMAS_WHEEL_SEGMENTS.map((seg) => {
            const isWinner = lastWonSegment === seg.index && !spinning;
            return (
              <div
                key={seg.index}
                className={`rounded-lg border px-2.5 py-2 flex items-center justify-center gap-1.5 truncate font-medium transition-colors ${
                  isWinner
                    ? 'border-amber-400 bg-amber-500/20 text-white shadow-md'
                    : 'border-white/10 bg-slate-950 text-slate-300'
                }`}
                title={seg.label}
              >
                <span
                  className="inline-block w-2 h-2 rounded-sm shrink-0"
                  style={{ backgroundColor: seg.accent }}
                />
                <span className="truncate">{seg.shortLabel}</span>
              </div>
            );
          })}
        </div>

        {/* Single / Headline Result Banner */}
        {resultNotice && (
          <div className="rounded-xl border border-amber-400/30 bg-slate-950/90 px-4 py-3 text-xs text-white text-center font-semibold leading-relaxed tabular-nums">
            {resultNotice}
          </div>
        )}

        {/* Batch Spin Summary Breakdown */}
        {batchSummary && (
          <div className="rounded-xl border border-white/12 bg-slate-950/90 p-3.5 space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                <div className="text-[10px] text-slate-400 uppercase tracking-wide">Spins</div>
                <div className="font-mono text-sm font-bold text-white tabular-nums">
                  {batchSummary.spinCount}x
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                <div className="text-[10px] text-slate-400 uppercase tracking-wide">Total CR Won</div>
                <div className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                  +{batchSummary.totalCreditsWon.toLocaleString()} CR
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/90 border border-white/10 p-2">
                <div className="text-[10px] text-slate-400 uppercase tracking-wide">Net CR</div>
                <div
                  className={`font-mono text-sm font-bold tabular-nums ${
                    batchSummary.netCredits >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {batchSummary.netCredits >= 0 ? '+' : ''}
                  {batchSummary.netCredits.toLocaleString()} CR
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
              {batchSummary.items.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-white/10 bg-slate-900/80 p-2.5 space-y-1 relative overflow-hidden"
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-1"
                    style={{ backgroundColor: item.accent }}
                  />
                  <div className="text-[10px] font-semibold text-slate-400 pt-0.5 truncate">
                    #{idx + 1} · {CHRISTMAS_WHEEL_SEGMENTS[item.segmentIndex]?.shortLabel}
                  </div>
                  <div className="text-xs font-bold text-white line-clamp-2">{item.detail}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="flex items-center gap-3 pt-1">
          {spinning && (
            <button
              type="button"
              onClick={handleSkipSpin}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white px-4 py-3 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <FastForward className="w-4 h-4" strokeWidth={1.75} />
              Skip
            </button>
          )}
          <button
            type="button"
            disabled={spinning || !wheelUnlocked || !canAfford}
            onClick={handleSpin}
            className={`w-full rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg tabular-nums ${
              !wheelUnlocked || !canAfford || spinning
                ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-white/5'
                : 'bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 shadow-amber-500/25'
            }`}
          >
            <Sparkles className="w-4 h-4" strokeWidth={2} />
            {!wheelUnlocked
              ? `Unlocks in ${countdown.formatted}`
              : spinning
              ? `Spinning ${pendingSpinRef.current?.rolledSegments.length ?? parsedSpinCount}x Wheel...`
              : parsedSpinCount === 1 && !freeSpinUsed
              ? 'Spin Free Daily Wheel'
              : `Spin ${parsedSpinCount}x Wheel (${infiniteTokens ? 'Free' : `${totalSpinCost.toLocaleString()} CR`})`}
          </button>
        </div>
      </div>
    </div>
  );
};
