import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Package,
  Coins,
  Trophy,
  RotateCcw,
  Paintbrush,
  Wrench,
  FastForward,
  Check,
  Repeat,
  Layers,
  Minus,
  Plus,
} from 'lucide-react';
import type { CarModelId, PlayerProfile, UpgradeKey } from '../shared/types';
import { CAR_MODELS, UPGRADE_META } from '../game/catalog';
import { hasInfiniteCoins, hasUnlockedCasePaint, unlockCasePaint } from '../game/storage';
import { soundFX } from '../game/audio';
import { CaseOpening3DStage, type CaseRarity } from './CaseOpening3DStage';

export type { CaseRarity };

export interface CaseItem {
  id: string;
  name: string;
  rarity: CaseRarity;
  type: 'coins' | 'car' | 'paint' | 'upgrade';
  value: number;
  duplicateCredits?: number;
  carModel?: CarModelId;
  paintHex?: string;
  upgradeKey?: UpgradeKey;
  description: string;
}

export interface LootCaseDefinition {
  id: string;
  name: string;
  price: number;
  description: string;
  tierLabel: string;
  weights: Record<CaseRarity, number>;
  items: CaseItem[];
}

export const RARITY_STYLES: Record<
  CaseRarity,
  {
    label: string;
    cardBorder: string;
    cardSurface: string;
    topStripe: string;
    badge: string;
    resultGlow: string;
    accentText: string;
  }
> = {
  common: {
    label: 'Common',
    cardBorder: 'border-cyan-500/20',
    cardSurface: 'bg-slate-950/80 backdrop-blur-md',
    topStripe: 'bg-slate-400',
    badge: 'bg-slate-800/80 text-slate-200 border-slate-700/50',
    resultGlow: 'border-cyan-500/40 bg-slate-950/90 shadow-lg shadow-cyan-500/10',
    accentText: 'text-slate-200',
  },
  rare: {
    label: 'Rare',
    cardBorder: 'border-cyan-400/50',
    cardSurface: 'bg-slate-950/80 backdrop-blur-md',
    topStripe: 'bg-cyan-400',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/40',
    resultGlow: 'border-cyan-400/70 bg-slate-950/90 shadow-xl shadow-cyan-500/20',
    accentText: 'text-cyan-300',
  },
  epic: {
    label: 'Epic',
    cardBorder: 'border-purple-400/60',
    cardSurface: 'bg-slate-950/80 backdrop-blur-md',
    topStripe: 'bg-purple-400',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-400/50',
    resultGlow: 'border-purple-400/80 bg-slate-950/90 shadow-xl shadow-purple-500/25',
    accentText: 'text-purple-300',
  },
  legendary: {
    label: 'Legendary',
    cardBorder: 'border-amber-400/80',
    cardSurface: 'bg-slate-950/80 backdrop-blur-md',
    topStripe: 'bg-amber-400',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/60',
    resultGlow: 'border-amber-400 bg-slate-950/90 shadow-2xl shadow-amber-500/35',
    accentText: 'text-amber-300',
  },
};

export const LOOT_CASES: LootCaseDefinition[] = [
  {
    id: 'standard',
    name: 'Apex Standard Case',
    price: 350,
    description: 'Signature circuit crate with steady CR payouts, custom paints, tuning parts, and rare Interceptor drops.',
    tierLabel: 'Circuit Tier',
    weights: { common: 64, rare: 27, epic: 8.2, legendary: 0.8 },
    items: [
      { id: 'std-1', name: '+84 CR Stipend', rarity: 'common', type: 'coins', value: 84, description: 'Quick pit-lane payout.' },
      { id: 'std-2', name: '+126 CR Purse', rarity: 'common', type: 'coins', value: 126, description: 'Clean lap cash reward.' },
      { id: 'std-3', name: 'Cobalt Metallic Paint', rarity: 'common', type: 'paint', value: 0, duplicateCredits: 134, paintHex: '#1e40af', description: 'Deep oceanic metallic finish.' },
      { id: 'std-4', name: '+252 CR Podium Cash', rarity: 'rare', type: 'coins', value: 252, description: 'Solid podium race purse.' },
      { id: 'std-5', name: 'Turbo +1 Stage', rarity: 'rare', type: 'upgrade', value: 0, duplicateCredits: 231, upgradeKey: 'turbo', description: 'Upgrades Turbo by +1 level.' },
      { id: 'std-6', name: 'Titanium Silver Paint', rarity: 'epic', type: 'paint', value: 0, duplicateCredits: 378, paintHex: '#94a3b8', description: 'Brushed aerospace armor finish.' },
      { id: 'std-7', name: '+630 CR Circuit Bounty', rarity: 'epic', type: 'coins', value: 630, description: 'High-stakes feature race purse.' },
      { id: 'std-8', name: 'Apex Interceptor', rarity: 'legendary', type: 'car', value: 0, duplicateCredits: 756, carModel: 'interceptor', description: 'Unlocks the Apex Interceptor supercar.' },
      { id: 'std-9', name: '+3,360 CR Vault Jackpot', rarity: 'legendary', type: 'coins', value: 3360, description: 'Grand Prix vault payout.' },
    ],
  },
  {
    id: 'neon',
    name: 'Neon Overdrive Case',
    price: 1250,
    description: 'High-voltage crate packed with neon finishes, chassis upgrades, Titan Striker, and rare Volt Hyperion drops.',
    tierLabel: 'Overdrive Tier',
    weights: { common: 55, rare: 31.5, epic: 12, legendary: 1.5 },
    items: [
      { id: 'neo-1', name: '+273 CR Plasma Cash', rarity: 'common', type: 'coins', value: 273, description: 'Grid battery stipend.' },
      { id: 'neo-2', name: 'Laser Cyan Paint', rarity: 'common', type: 'paint', value: 0, duplicateCredits: 315, paintHex: '#00f0ff', description: 'Electric cyan hyper-finish.' },
      { id: 'neo-3', name: '+630 CR Overclock Purse', rarity: 'rare', type: 'coins', value: 630, description: 'Overclocked qualifier bonus.' },
      { id: 'neo-4', name: 'Acid Neon Paint', rarity: 'rare', type: 'paint', value: 0, duplicateCredits: 588, paintHex: '#39ff14', description: 'Radioactive high-vis track coat.' },
      { id: 'neo-5', name: 'Engine +1 Stage', rarity: 'epic', type: 'upgrade', value: 0, duplicateCredits: 924, upgradeKey: 'engine', description: 'Upgrades Engine by +1 level.' },
      { id: 'neo-6', name: 'Titan Striker', rarity: 'epic', type: 'car', value: 0, duplicateCredits: 1008, carModel: 'titan', description: 'Unlocks the Titan Striker bruiser.' },
      { id: 'neo-7', name: 'Volt Hyperion', rarity: 'legendary', type: 'car', value: 0, duplicateCredits: 1764, carModel: 'volt', description: 'Unlocks the Volt Hyperion hypercar.' },
      { id: 'neo-8', name: '+10,500 CR Apex Jackpot', rarity: 'legendary', type: 'coins', value: 10500, description: 'Maximum voltage championship vault.' },
    ],
  },
  {
    id: 'sovereign',
    name: 'Sovereign Elite Case',
    price: 4500,
    description: 'High-roller container with Phantom LMP, ultra-rare Apex Valkyrie drops, and massive bounties.',
    tierLabel: 'Elite Tier',
    weights: { common: 45, rare: 36, epic: 16.5, legendary: 2.5 },
    items: [
      { id: 'sov-1', name: '+1,008 CR Elite Stipend', rarity: 'common', type: 'coins', value: 1008, description: 'Pro driver retainer payout.' },
      { id: 'sov-2', name: 'Handling +1 Stage', rarity: 'common', type: 'upgrade', value: 0, duplicateCredits: 1176, upgradeKey: 'handling', description: 'Upgrades Handling by +1 level.' },
      { id: 'sov-3', name: '+2,310 CR VIP Grant', rarity: 'rare', type: 'coins', value: 2310, description: 'VIP circuit championship purse.' },
      { id: 'sov-4', name: 'Sovereign Gold Paint', rarity: 'rare', type: 'paint', value: 0, duplicateCredits: 2016, paintHex: '#d97706', description: '24k metallic gold alloy coat.' },
      { id: 'sov-5', name: 'Phantom LMP', rarity: 'epic', type: 'car', value: 0, duplicateCredits: 2730, carModel: 'phantom', description: 'Unlocks the Phantom LMP prototype.' },
      { id: 'sov-6', name: '+5,880 CR High Roller Vault', rarity: 'epic', type: 'coins', value: 5880, description: 'High-stakes grand prix payout.' },
      { id: 'sov-7', name: 'Apex Valkyrie', rarity: 'legendary', type: 'car', value: 0, duplicateCredits: 5040, carModel: 'valkyrie', description: 'Unlocks the flagship Apex Valkyrie.' },
      { id: 'sov-8', name: '+31,500 CR Sovereign Jackpot', rarity: 'legendary', type: 'coins', value: 31500, description: 'Ultimate sovereign vault jackpot.' },
    ],
  },
];

interface RewardOutcome {
  item: CaseItem;
  headline: string;
  detail: string;
  isDuplicate: boolean;
  creditsAwarded: number;
  unlockedCarId?: CarModelId;
  appliedPaintHex?: string;
}

interface CaseOpeningModalProps {
  profile: PlayerProfile;
  userEmail?: string | null;
  userEmailVerified?: boolean;
  onUpdateProfile: (updater: PlayerProfile | ((prev: PlayerProfile) => PlayerProfile)) => void;
  onClose: () => void;
}

const CARD_WIDTH = 176;
const CARD_GAP = 12;
const CARD_STRIDE = CARD_WIDTH + CARD_GAP;
const TOTAL_CARDS = 54;
const WIN_INDEX = 44;
const START_OFFSET_PX = 3 * CARD_STRIDE + CARD_WIDTH / 2;

function isItemCurrentlyOwned(item: CaseItem, profile: PlayerProfile): boolean {
  if (item.type === 'car' && item.carModel) {
    return profile.unlockedCars.includes(item.carModel);
  }
  if (item.type === 'paint' && item.paintHex) {
    return (
      profile.paintColor.toLowerCase() === item.paintHex.toLowerCase() ||
      hasUnlockedCasePaint(item.paintHex)
    );
  }
  if (item.type === 'upgrade' && item.upgradeKey) {
    return (profile.upgrades[item.upgradeKey] ?? 1) >= 5;
  }
  return false;
}

const MAX_CASE_OPEN = 500;

function resolveItemOutcome(
  prev: PlayerProfile,
  item: CaseItem,
  sessionUnlockedPaints?: Set<string>,
  onNewPaint?: (hex: string, name: string) => void,
): { nextProfile: PlayerProfile; outcome: RewardOutcome } {
  if (item.type === 'coins') {
    const amount = Math.max(0, Math.floor(item.value));
    return {
      nextProfile: { ...prev, coins: prev.coins + amount },
      outcome: {
        item,
        headline: `+${amount.toLocaleString()} CR Credited`,
        detail: `Added ${amount.toLocaleString()} CR directly to your Circuit Cash balance.`,
        isDuplicate: false,
        creditsAwarded: amount,
      },
    };
  }

  if (item.type === 'car' && item.carModel) {
    const carSpec = CAR_MODELS.find((c) => c.id === item.carModel);
    const carLabel = carSpec?.name ?? item.name;
    if (prev.unlockedCars.includes(item.carModel)) {
      const dupCredits =
        item.duplicateCredits ?? Math.round(Math.max(500, carSpec?.cost ?? 1000) * 0.42);
      return {
        nextProfile: { ...prev, coins: prev.coins + dupCredits },
        outcome: {
          item,
          headline: `Already Owned — +${dupCredits.toLocaleString()} CR`,
          detail: `You already own ${carLabel} in your Garage, so it converted to ${dupCredits.toLocaleString()} CR.`,
          isDuplicate: true,
          creditsAwarded: dupCredits,
        },
      };
    }

    return {
      nextProfile: { ...prev, unlockedCars: [...prev.unlockedCars, item.carModel] },
      outcome: {
        item,
        headline: `${carLabel} Unlocked`,
        detail: `${carLabel} is now unlocked and ready in your Garage.`,
        isDuplicate: false,
        creditsAwarded: 0,
        unlockedCarId: item.carModel,
      },
    };
  }

  if (item.type === 'paint' && item.paintHex) {
    const lowerHex = item.paintHex.toLowerCase();
    const alreadyOwned =
      prev.paintColor.toLowerCase() === lowerHex ||
      hasUnlockedCasePaint(item.paintHex) ||
      Boolean(sessionUnlockedPaints?.has(lowerHex));

    if (alreadyOwned) {
      const dupCredits = item.duplicateCredits ?? 210;
      return {
        nextProfile: { ...prev, coins: prev.coins + dupCredits },
        outcome: {
          item,
          headline: `Already Owned — +${dupCredits.toLocaleString()} CR`,
          detail: `You already own ${item.name}, so it converted to ${dupCredits.toLocaleString()} CR.`,
          isDuplicate: true,
          creditsAwarded: dupCredits,
        },
      };
    }

    sessionUnlockedPaints?.add(lowerHex);
    if (onNewPaint) {
      onNewPaint(item.paintHex, item.name);
    } else {
      unlockCasePaint(item.paintHex, item.name);
    }
    return {
      nextProfile: { ...prev, paintColor: item.paintHex },
      outcome: {
        item,
        headline: `${item.name} Unlocked & Applied`,
        detail: 'Saved to your Garage paint bay and equipped on your car.',
        isDuplicate: false,
        creditsAwarded: 0,
        appliedPaintHex: item.paintHex,
      },
    };
  }

  if (item.type === 'upgrade' && item.upgradeKey) {
    const currentLv = prev.upgrades[item.upgradeKey] ?? 1;
    const upgradeLabel = UPGRADE_META[item.upgradeKey]?.label ?? item.upgradeKey;
    if (currentLv >= 5) {
      const dupCredits = item.duplicateCredits ?? 378;
      return {
        nextProfile: { ...prev, coins: prev.coins + dupCredits },
        outcome: {
          item,
          headline: `${upgradeLabel} Maxed — +${dupCredits.toLocaleString()} CR`,
          detail: `${upgradeLabel} is already Lv 5/5, so this drop converted to ${dupCredits.toLocaleString()} CR.`,
          isDuplicate: true,
          creditsAwarded: dupCredits,
        },
      };
    }

    const nextLv = currentLv + 1;
    return {
      nextProfile: {
        ...prev,
        upgrades: { ...prev.upgrades, [item.upgradeKey]: nextLv },
      },
      outcome: {
        item,
        headline: `${upgradeLabel} Upgraded to Lv ${nextLv}/5`,
        detail: `${upgradeLabel} permanently boosted from Lv ${currentLv} to Lv ${nextLv}.`,
        isDuplicate: false,
        creditsAwarded: 0,
      },
    };
  }

  return {
    nextProfile: prev,
    outcome: { item, headline: item.name, detail: item.description, isDuplicate: false, creditsAwarded: 0 },
  };
}

function rollWeightedWinner(lootCase: LootCaseDefinition): CaseItem {
  const presentRarities = (['common', 'rare', 'epic', 'legendary'] as CaseRarity[]).filter((r) =>
    lootCase.items.some((item) => item.rarity === r),
  );
  const totalWeight = presentRarities.reduce((sum, r) => sum + lootCase.weights[r], 0);
  let cursor = Math.random() * totalWeight;
  let chosenRarity = presentRarities[0] ?? 'common';

  for (const r of presentRarities) {
    cursor -= lootCase.weights[r];
    if (cursor <= 0) {
      chosenRarity = r;
      break;
    }
  }

  const pool = lootCase.items.filter((i) => i.rarity === chosenRarity);
  return pool[Math.floor(Math.random() * pool.length)] ?? lootCase.items[0];
}

export const CaseOpeningModal: React.FC<CaseOpeningModalProps> = ({
  profile,
  userEmail = null,
  userEmailVerified = false,
  onUpdateProfile,
  onClose,
}) => {
  const [selectedCase, setSelectedCase] = useState<LootCaseDefinition>(LOOT_CASES[0]);
  const [openCountInput, setOpenCountInput] = useState<string>('1');
  const [phase, setPhase] = useState<'browse' | 'unboxing3d' | 'spinning' | 'locked' | 'result' | 'clusterResult'>('browse');
  const [tickerItems, setTickerItems] = useState<CaseItem[]>([]);
  const [outcome, setOutcome] = useState<RewardOutcome | null>(null);
  const [clusterOutcomes, setClusterOutcomes] = useState<RewardOutcome[]>([]);
  const [clusterCostPaid, setClusterCostPaid] = useState<number>(0);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lockTimerRef = useRef<number | null>(null);
  const activeWinnerRef = useRef<CaseItem | null>(null);
  const targetOffsetRef = useRef<number>(START_OFFSET_PX);
  const settledRef = useRef<boolean>(false);
  const latestProfileRef = useRef<PlayerProfile>(profile);
  latestProfileRef.current = profile;

  const infiniteTokens = hasInfiniteCoins(profile, userEmail, userEmailVerified);

  const rawParsed = Number.parseInt(openCountInput, 10);
  const parsedOpenCount = Number.isFinite(rawParsed)
    ? Math.max(1, Math.min(MAX_CASE_OPEN, rawParsed))
    : 1;
  const totalCost = selectedCase.price * parsedOpenCount;
  const canAfford = infiniteTokens || profile.coins >= totalCost;
  const maxAffordableCases = infiniteTokens
    ? MAX_CASE_OPEN
    : Math.max(1, Math.min(MAX_CASE_OPEN, Math.floor(profile.coins / selectedCase.price)));

  // One entry point for every way to set the amount (buttons, keyboard, presets).
  const setOpenCount = (value: number) => {
    const safe = Number.isFinite(value) ? Math.floor(value) : 1;
    setOpenCountInput(String(Math.max(1, Math.min(MAX_CASE_OPEN, safe))));
    setErrorNotice(null);
  };

  const stopTimers = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTimers();
    };
  }, []);

  const settleWinner = (winner: CaseItem) => {
    if (settledRef.current) return;
    settledRef.current = true;

    let resolvedOutcome: RewardOutcome | null = null;
    onUpdateProfile((prev) => {
      const { nextProfile, outcome: nextOutcome } = resolveItemOutcome(prev, winner);
      resolvedOutcome = nextOutcome;
      return nextProfile;
    });

    if (!resolvedOutcome) {
      resolvedOutcome = resolveItemOutcome(latestProfileRef.current, winner).outcome;
    }

    setOutcome(resolvedOutcome);
    setPhase('result');
    soundFX.playCaseWin(winner.rarity);
  };

  const finishSpinAndLock = (winner: CaseItem, endPx: number) => {
    stopTimers();
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(-${endPx}px, 0, 0)`;
    }
    setPhase('locked');
    soundFX.playCaseTick();

    lockTimerRef.current = window.setTimeout(() => {
      settleWinner(winner);
    }, 520);
  };

  const beginReelSpin = () => {
    const winner = activeWinnerRef.current;
    if (!winner) return;
    const endPx = targetOffsetRef.current;
    setPhase('spinning');

    const prefersReducedMotion =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReducedMotion ? 300 : 2300;
    const startTime = performance.now();
    let lastCardIndexPassed = Math.floor(START_OFFSET_PX / CARD_STRIDE);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 4.1);
      const currentPx = START_OFFSET_PX + (endPx - START_OFFSET_PX) * eased;

      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(-${currentPx}px, 0, 0)`;
      }

      const cardIndex = Math.floor(currentPx / CARD_STRIDE);
      if (cardIndex > lastCardIndexPassed) {
        lastCardIndexPassed = cardIndex;
        soundFX.playCaseTick();
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        finishSpinAndLock(winner, endPx);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
  };

  const startOpening = () => {
    if (phase === 'unboxing3d' || phase === 'spinning' || phase === 'locked') return;
    const current = latestProfileRef.current;
    const isFree = hasInfiniteCoins(current, userEmail, userEmailVerified);

    if (!isFree && current.coins < totalCost) {
      setErrorNotice(`Need ${totalCost.toLocaleString()} CR to open ${parsedOpenCount}x ${selectedCase.name}.`);
      return;
    }

    soundFX.ensureUnlocked();
    setErrorNotice(null);
    setOpenCountInput(String(parsedOpenCount));

    // Cluster opening (parsedOpenCount > 1): compute cost deduction + all rewards inside ONE atomic profile update
    if (parsedOpenCount > 1) {
      let insufficient = false;
      const results: RewardOutcome[] = [];
      let bestRarity: CaseRarity = 'common';
      const rarityRank: Record<CaseRarity, number> = { common: 1, rare: 2, epic: 3, legendary: 4 };
      const batchNewPaints: Array<{ hex: string; name: string }> = [];
      const paidAmount = isFree ? 0 : totalCost;

      onUpdateProfile((prev) => {
        const freeAccount = hasInfiniteCoins(prev, userEmail, userEmailVerified);
        if (!freeAccount && prev.coins < totalCost) {
          insufficient = true;
          return prev;
        }

        let cur: PlayerProfile = freeAccount
          ? { ...prev }
          : { ...prev, coins: Math.max(0, prev.coins - totalCost) };
        const batchPaintSet = new Set<string>([cur.paintColor.toLowerCase()]);

        for (let i = 0; i < parsedOpenCount; i++) {
          const winner = rollWeightedWinner(selectedCase);
          const { nextProfile, outcome: resOutcome } = resolveItemOutcome(
            cur,
            winner,
            batchPaintSet,
            (hex, name) => batchNewPaints.push({ hex, name }),
          );
          cur = nextProfile;
          results.push(resOutcome);
          if (rarityRank[winner.rarity] > rarityRank[bestRarity]) {
            bestRarity = winner.rarity;
          }
        }

        return cur;
      });

      if (insufficient) {
        setErrorNotice(`Need ${totalCost.toLocaleString()} CR to open ${parsedOpenCount}x ${selectedCase.name}.`);
        return;
      }

      for (const p of batchNewPaints) {
        unlockCasePaint(p.hex, p.name);
      }

      setClusterCostPaid(paidAmount);
      setClusterOutcomes(results);
      setPhase('clusterResult');
      soundFX.playCaseWin(bestRarity);
      return;
    }

    // Single case opening with 3D animation
    if (!isFree) {
      onUpdateProfile((prev) => ({
        ...prev,
        coins: Math.max(0, prev.coins - selectedCase.price),
      }));
    }

    setOutcome(null);
    settledRef.current = false;

    const winner = rollWeightedWinner(selectedCase);
    activeWinnerRef.current = winner;

    const sequence: CaseItem[] = [];
    for (let i = 0; i < TOTAL_CARDS; i++) {
      if (i === WIN_INDEX) {
        sequence.push(winner);
      } else {
        const randomItem = selectedCase.items[Math.floor(Math.random() * selectedCase.items.length)];
        sequence.push(randomItem);
      }
    }
    setTickerItems(sequence);

    const jitter = Math.round((Math.random() - 0.5) * 76);
    const endPx = WIN_INDEX * CARD_STRIDE + CARD_WIDTH / 2 + jitter;
    targetOffsetRef.current = endPx;

    soundFX.playCaseTick();
    setPhase('unboxing3d');
  };

  const handleSkipAnimation = () => {
    if ((phase !== 'spinning' && phase !== 'unboxing3d') || !activeWinnerRef.current) return;
    finishSpinAndLock(activeWinnerRef.current, targetOffsetRef.current);
  };

  const handleEquipUnlockedCar = (carId: CarModelId) => {
    soundFX.playUpgradeClick();
    onUpdateProfile((prev) => {
      if (!prev.unlockedCars.includes(carId)) return prev;
      return { ...prev, carModel: carId };
    });
  };

  const renderItemIcon = (item: CaseItem, large = false) => {
    const size = large ? 'w-8 h-8' : 'w-4 h-4';
    if (item.type === 'paint' && item.paintHex) {
      return (
        <span
          className={`${large ? 'w-10 h-10 rounded-lg' : 'w-5 h-5 rounded'} inline-block border border-white/35 shrink-0`}
          style={{ backgroundColor: item.paintHex }}
        />
      );
    }
    if (item.type === 'car') {
      return <Trophy className={`${size} ${RARITY_STYLES[item.rarity].accentText}`} />;
    }
    if (item.type === 'upgrade') {
      return <Wrench className={`${size} ${RARITY_STYLES[item.rarity].accentText}`} />;
    }
    return <Coins className={`${size} text-amber-400`} />;
  };

  const isBusy = phase === 'unboxing3d' || phase === 'spinning' || phase === 'locked';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-slate-900/95 border border-cyan-500/30 p-6 shadow-2xl shadow-cyan-500/10 space-y-6 my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <Package className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="font-display italic text-xl font-bold text-white tracking-wider">
                CIRCUIT LOOT CASES
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Open single or custom cluster quantities of cases instantly.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-cyan-500/30 text-amber-300 font-mono text-sm font-semibold tabular-nums">
              <Coins className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
              {infiniteTokens ? '∞ CR' : `${profile.coins.toLocaleString()} CR`}
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800/80 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              title={isBusy ? 'Finish opening before closing' : 'Close'}
              aria-label="Close case shop"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Case Selection & Pool Browser */}
        {phase === 'browse' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {LOOT_CASES.map((c) => {
                const isSelected = selectedCase.id === c.id;
                const caseAfford = infiniteTokens || profile.coins >= c.price * parsedOpenCount;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCase(c);
                      setErrorNotice(null);
                    }}
                    className={`text-left rounded-xl border p-4 cursor-pointer transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-500/20'
                        : 'border-white/10 bg-slate-950/60 hover:border-cyan-500/40 hover:bg-slate-950/90'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-cyan-300 tracking-wide">{c.tierLabel}</span>
                        <span className="font-mono text-xs text-amber-300 font-bold tabular-nums">
                          {c.price.toLocaleString()} CR / ea
                        </span>
                      </div>
                      <h3 className="font-display italic text-base font-bold text-white">{c.name}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">{c.description}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 tabular-nums">{c.items.length} items in pool</span>
                      <span className={`font-semibold ${caseAfford ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {caseAfford ? 'Ready' : 'Need CR'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Quantity Selector & Drop Table */}
            <div className="rounded-xl bg-slate-950/85 border border-white/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-display italic text-sm font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-cyan-400" strokeWidth={1.75} />
                    Custom Quantity Open
                  </h4>
                  <p className="text-xs text-slate-400">
                    Select preset or enter custom case amount (1–{MAX_CASE_OPEN})
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {[1, 5, 10, 25, 50].map((cnt) => {
                    const active = parsedOpenCount === cnt;
                    return (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          setOpenCountInput(String(cnt));
                          setErrorNotice(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                            : 'bg-slate-800/90 text-slate-300 hover:text-white hover:bg-slate-700 border border-white/10'
                        }`}
                      >
                        {cnt}x
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenCountInput(String(maxAffordableCases));
                      setErrorNotice(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      parsedOpenCount === maxAffordableCases && maxAffordableCases > 1
                        ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                        : 'bg-slate-800/90 text-cyan-300 hover:bg-slate-700 border border-cyan-500/25'
                    }`}
                  >
                    MAX
                  </button>

                  {/* Game-styled quantity stepper: big number, clear + / − buttons */}
                  <div className="group flex items-stretch gap-1.5 rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 p-1.5 transition-all duration-200 hover:border-cyan-400/40 focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/25 focus-within:shadow-[0_0_26px_-8px_rgba(34,211,238,0.7)]">
                    <button
                      type="button"
                      disabled={parsedOpenCount <= 1}
                      onClick={() => setOpenCount(parsedOpenCount - 1)}
                      aria-label="Decrease case quantity"
                      className="flex h-12 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-800/80 text-slate-200 transition-all cursor-pointer hover:border-cyan-400/50 hover:bg-cyan-500/15 hover:text-cyan-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-white/10 disabled:hover:bg-slate-800/80 disabled:hover:text-slate-200"
                    >
                      <Minus className="w-4 h-4" strokeWidth={2.5} />
                    </button>
                    <div className="flex min-w-[5.5rem] flex-col items-center justify-center rounded-xl bg-slate-950/70 px-3">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        enterKeyHint="done"
                        role="spinbutton"
                        aria-valuemin={1}
                        aria-valuemax={MAX_CASE_OPEN}
                        aria-valuenow={parsedOpenCount}
                        aria-label="Custom case open quantity"
                        value={openCountInput}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 3);
                          setOpenCountInput(digits);
                          setErrorNotice(null);
                        }}
                        onFocus={(e) => e.currentTarget.select()}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setOpenCount(parsedOpenCount + 1);
                          } else if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setOpenCount(parsedOpenCount - 1);
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        onBlur={() => setOpenCountInput(String(parsedOpenCount))}
                        placeholder="1"
                        className="w-full bg-transparent text-center font-display italic text-2xl font-bold leading-none text-cyan-200 tabular-nums caret-cyan-300 outline-none placeholder:text-slate-600 selection:bg-cyan-500/40"
                      />
                      <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-slate-500 transition-colors group-focus-within:text-cyan-400/80">
                        cases
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={parsedOpenCount >= MAX_CASE_OPEN}
                      onClick={() => setOpenCount(parsedOpenCount + 1)}
                      aria-label="Increase case quantity"
                      className="flex h-12 w-10 items-center justify-center rounded-xl border border-white/10 bg-slate-800/80 text-slate-200 transition-all cursor-pointer hover:border-cyan-400/50 hover:bg-cyan-500/15 hover:text-cyan-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:border-white/10 disabled:hover:bg-slate-800/80 disabled:hover:text-slate-200"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Rarity Drop Table */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                    Drop Probabilities
                  </span>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium tabular-nums">
                    <span className="text-slate-300">Common {selectedCase.weights.common}%</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-cyan-300">Rare {selectedCase.weights.rare}%</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-purple-300">Epic {selectedCase.weights.epic}%</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-amber-300">Legendary {selectedCase.weights.legendary}%</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {selectedCase.items.map((item) => {
                    const style = RARITY_STYLES[item.rarity];
                    const owned = isItemCurrentlyOwned(item, profile);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-2.5 flex flex-col justify-between gap-1.5 relative overflow-hidden ${style.cardBorder} ${style.cardSurface}`}
                      >
                        <div className={`absolute top-0 left-0 right-0 h-1 ${style.topStripe}`} />
                        <div className="flex items-center justify-between gap-1 pt-0.5">
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${style.badge}`}>
                            {style.label}
                          </span>
                          {renderItemIcon(item)}
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-white leading-snug">{item.name}</div>
                          <p className="text-[10px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                            {owned && item.duplicateCredits
                              ? `Owned (+${item.duplicateCredits.toLocaleString()} CR)`
                              : item.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {errorNotice && (
                <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 text-center">
                  {errorNotice}
                </div>
              )}

              <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
                <div className="text-xs text-slate-400 font-mono">
                  Total cost ({parsedOpenCount}x): <span className="text-amber-300 font-bold">{totalCost.toLocaleString()} CR</span>
                </div>
                <button
                  type="button"
                  onClick={startOpening}
                  disabled={!canAfford}
                  className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:from-slate-800 disabled:to-slate-900 disabled:text-slate-600 disabled:cursor-not-allowed text-slate-950 font-bold px-8 py-3 text-sm flex items-center gap-2 cursor-pointer transition-all shadow-lg shadow-cyan-500/25 tabular-nums"
                >
                  <Package className="w-4 h-4" strokeWidth={2} />
                  Open {parsedOpenCount}x {selectedCase.name} ({infiniteTokens ? 'Free' : `${totalCost.toLocaleString()} CR`})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick 3D Crate Unboxing Phase (for 1x) */}
        {phase === 'unboxing3d' && activeWinnerRef.current && (
          <div className="py-4 flex flex-col items-center justify-center space-y-4">
            <div className="text-center space-y-1">
              <h3 className="font-display italic text-xl font-bold text-white tracking-wide">
                Unsealing {selectedCase.name}
              </h3>
              <p className="text-xs text-slate-400">Popping titanium latches before the reel locks in</p>
            </div>

            <CaseOpening3DStage
              caseId={selectedCase.id}
              rarity={activeWinnerRef.current.rarity}
              onAnimationComplete={beginReelSpin}
            />

            <button
              type="button"
              onClick={handleSkipAnimation}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FastForward className="w-3.5 h-3.5" strokeWidth={1.75} />
              Skip to drop
            </button>
          </div>
        )}

        {/* CS2 Rolling Animation Viewport (for 1x) */}
        {(phase === 'spinning' || phase === 'locked') && (
          <div className="py-10 flex flex-col items-center justify-center space-y-6">
            <div className="text-center space-y-1">
              <h3 className="font-display italic text-xl font-bold text-white tracking-wide">
                {phase === 'locked' ? 'Drop Locked' : `Opening ${selectedCase.name}`}
              </h3>
              <p className="text-xs text-slate-400">
                {phase === 'locked' ? 'Confirming reward' : 'Rolling items across Rarity tiers'}
              </p>
            </div>

            <div className="relative w-full h-44 bg-slate-950 border border-cyan-500/30 rounded-xl overflow-hidden shadow-inner">
              <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-slate-950 to-transparent z-20" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-slate-950 to-transparent z-20" />

              <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] bg-amber-400 z-30 shadow-lg shadow-amber-400/50" />
              <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[7px] border-r-[7px] border-t-[9px] border-l-transparent border-r-transparent border-t-amber-400 z-30" />
              <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[7px] border-r-[7px] border-b-[9px] border-l-transparent border-r-transparent border-b-amber-400 z-30" />

              <div className="absolute left-1/2 top-0 bottom-0 w-0">
                <div
                  ref={trackRef}
                  className="h-full flex items-center gap-3 will-change-transform"
                  style={{ transform: `translate3d(-${START_OFFSET_PX}px, 0, 0)` }}
                >
                  {tickerItems.map((item, idx) => {
                    const style = RARITY_STYLES[item.rarity];
                    const isLockedWinner = phase === 'locked' && idx === WIN_INDEX;
                    return (
                      <div
                        key={`${item.id}-${idx}`}
                        className={`w-[176px] h-32 rounded-xl border-2 p-3 flex flex-col justify-between shrink-0 relative overflow-hidden transition-transform ${
                          isLockedWinner ? `${style.resultGlow} scale-105` : `${style.cardBorder} ${style.cardSurface}`
                        }`}
                      >
                        <div className={`absolute top-0 left-0 right-0 h-1.5 ${style.topStripe}`} />
                        <div className="flex items-center justify-between pt-1">
                          <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${style.badge}`}>
                            {style.label}
                          </span>
                          {renderItemIcon(item)}
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-white line-clamp-2 leading-snug">{item.name}</div>
                          <div className="text-[10px] text-slate-400 line-clamp-1">{item.description}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {phase === 'spinning' && (
              <button
                type="button"
                onClick={handleSkipAnimation}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <FastForward className="w-3.5 h-3.5" strokeWidth={1.75} />
                Skip spin
              </button>
            )}
          </div>
        )}

        {/* Single Result View (for 1x) */}
        {phase === 'result' && outcome && (() => {
          const style = RARITY_STYLES[outcome.item.rarity];
          const isCarEquipped = outcome.unlockedCarId ? profile.carModel === outcome.unlockedCarId : false;
          return (
            <div className="py-6 flex flex-col items-center justify-center space-y-5 text-center">
              <div className="space-y-1.5">
                <div className={`text-xs font-bold tracking-wider ${style.accentText}`}>
                  {style.label.toUpperCase()} DROP
                </div>
                <h3 className="font-display italic text-2xl sm:text-3xl font-bold text-white">
                  {outcome.headline}
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">{outcome.detail}</p>
              </div>

              <div className={`w-80 rounded-2xl border-2 p-6 flex flex-col items-center justify-center gap-4 relative overflow-hidden ${style.resultGlow}`}>
                <div className={`absolute top-0 left-0 right-0 h-1.5 ${style.topStripe}`} />
                <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-white/20 flex items-center justify-center shadow-lg">
                  {outcome.isDuplicate ? (
                    <Coins className="w-7 h-7 text-amber-400" strokeWidth={1.75} />
                  ) : (
                    renderItemIcon(outcome.item, true)
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded border ${style.badge}`}>
                    {style.label}
                  </span>
                  <div className="font-display italic text-lg font-bold text-white">{outcome.item.name}</div>
                  {outcome.isDuplicate ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 tabular-nums">
                      <Repeat className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Converted to +{outcome.creditsAwarded.toLocaleString()} CR
                    </div>
                  ) : outcome.appliedPaintHex ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                      <Paintbrush className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Applied to Vehicle
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">{outcome.item.description}</p>
                  )}
                </div>

                {outcome.unlockedCarId && !outcome.isDuplicate && (
                  <button
                    type="button"
                    disabled={isCarEquipped}
                    onClick={() => handleEquipUnlockedCar(outcome.unlockedCarId!)}
                    className={`w-full rounded-xl py-2.5 px-4 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      isCarEquipped
                        ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 cursor-default'
                        : 'bg-white text-slate-950 hover:bg-slate-200 cursor-pointer shadow-md'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2} />
                    {isCarEquipped ? 'Equipped' : 'Equip Car Now'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPhase('browse')}
                  className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white px-5 py-2.5 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                  Back to Cases
                </button>
                <button
                  type="button"
                  onClick={startOpening}
                  disabled={!infiniteTokens && profile.coins < selectedCase.price}
                  className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold px-7 py-2.5 text-sm flex items-center gap-2 cursor-pointer transition-all shadow-lg shadow-cyan-500/25 tabular-nums"
                >
                  <Package className="w-4 h-4" strokeWidth={2} />
                  Open Another ({infiniteTokens ? 'Free' : `${selectedCase.price.toLocaleString()} CR`})
                </button>
              </div>
            </div>
          );
        })()}

        {/* Cluster Results View (for parsedOpenCount > 1) */}
        {phase === 'clusterResult' && clusterOutcomes.length > 0 && (() => {
          const totalCreditsWon = clusterOutcomes.reduce((acc, r) => acc + r.creditsAwarded, 0);
          const netCredits = totalCreditsWon - clusterCostPaid;
          const newlyUnlockedCars = Array.from(
            new Set(
              clusterOutcomes
                .filter((r) => Boolean(r.unlockedCarId) && !r.isDuplicate)
                .map((r) => r.unlockedCarId!),
            ),
          );
          const nonCoinUnlocks = clusterOutcomes.filter(
            (r) => !r.isDuplicate && r.item.type !== 'coins',
          ).length;

          return (
            <div className="py-3 space-y-4">
              <div className="text-center space-y-1">
                <div className="text-xs font-bold tracking-wider text-cyan-400">
                  CLUSTER OPENING COMPLETE · {clusterOutcomes.length}X CASES
                </div>
                <h3 className="font-display italic text-2xl font-bold text-white">
                  Batch Rewards Unsealed
                </h3>
                <p className="text-xs text-slate-400">
                  All CR payouts, vehicle unlocks, and duplicate conversions applied to your account.
                </p>
              </div>

              {/* 4-Card Summary KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-xl bg-slate-950/90 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">Opened</div>
                  <div className="font-mono text-base font-bold text-white tabular-nums">
                    {clusterOutcomes.length}x
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/90 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">Total CR Won</div>
                  <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
                    +{totalCreditsWon.toLocaleString()} CR
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/90 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">Net CR</div>
                  <div
                    className={`font-mono text-base font-bold tabular-nums ${
                      netCredits >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {netCredits >= 0 ? '+' : ''}
                    {netCredits.toLocaleString()} CR
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/90 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">New Unlocks</div>
                  <div className="font-mono text-base font-bold text-cyan-300 tabular-nums">
                    {nonCoinUnlocks}
                  </div>
                </div>
              </div>

              {newlyUnlockedCars.length > 0 && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-200">
                    Unlocked New Vehicle{newlyUnlockedCars.length > 1 ? 's' : ''}!
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {newlyUnlockedCars.map((carId) => {
                      const carName = CAR_MODELS.find((c) => c.id === carId)?.name ?? carId;
                      const isEquipped = profile.carModel === carId;
                      return (
                        <button
                          key={carId}
                          type="button"
                          disabled={isEquipped}
                          onClick={() => handleEquipUnlockedCar(carId)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            isEquipped
                              ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 cursor-default'
                              : 'bg-white text-slate-950 hover:bg-slate-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={2} />
                          {isEquipped ? `${carName} Equipped` : `Equip ${carName}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Grid of pulled items */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 max-h-72 overflow-y-auto p-1">
                {clusterOutcomes.map((res, idx) => {
                  const style = RARITY_STYLES[res.item.rarity];
                  return (
                    <div
                      key={`${res.item.id}-${idx}`}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 relative overflow-hidden ${style.cardBorder} ${style.cardSurface}`}
                    >
                      <div className={`absolute top-0 left-0 right-0 h-1 ${style.topStripe}`} />
                      <div className="flex items-center justify-between pt-0.5">
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${style.badge}`}>
                          {style.label}
                        </span>
                        {renderItemIcon(res.item)}
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-white leading-snug line-clamp-2">{res.item.name}</div>
                        {res.isDuplicate ? (
                          <div className="text-[10px] text-amber-300 font-mono font-bold tabular-nums">
                            Dup · +{res.creditsAwarded.toLocaleString()} CR
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 line-clamp-1">{res.headline}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
                <div className="text-xs text-slate-300 font-mono tabular-nums">
                  {clusterCostPaid > 0
                    ? `Spent ${clusterCostPaid.toLocaleString()} CR · Won ${totalCreditsWon.toLocaleString()} CR`
                    : `Free Admin Open · Won ${totalCreditsWon.toLocaleString()} CR`}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPhase('browse')}
                    className="rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white px-5 py-2.5 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
                    Back to Cases
                  </button>
                  <button
                    type="button"
                    onClick={startOpening}
                    disabled={!canAfford}
                    className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 text-slate-950 font-bold px-7 py-2.5 text-sm flex items-center gap-2 cursor-pointer transition-all shadow-lg shadow-cyan-500/25 tabular-nums"
                  >
                    <Package className="w-4 h-4" strokeWidth={2} />
                    Open Another {parsedOpenCount}x ({infiniteTokens ? 'Free' : `${totalCost.toLocaleString()} CR`})
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
