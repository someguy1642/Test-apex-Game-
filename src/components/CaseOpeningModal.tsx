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
    cardBorder: 'border-slate-400/60',
    cardSurface: 'bg-slate-900/75',
    topStripe: 'bg-slate-400',
    badge: 'bg-slate-400/15 text-slate-200 border-slate-400/40',
    resultGlow: 'border-slate-300 bg-slate-900/90 shadow-[0_0_26px_rgba(148,163,184,0.28)]',
    accentText: 'text-slate-200',
  },
  rare: {
    label: 'Rare',
    cardBorder: 'border-sky-400/80',
    cardSurface: 'bg-sky-950/45',
    topStripe: 'bg-sky-400',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-400/55',
    resultGlow: 'border-sky-400 bg-sky-950/60 shadow-[0_0_30px_rgba(56,189,248,0.42)]',
    accentText: 'text-sky-300',
  },
  epic: {
    label: 'Epic',
    cardBorder: 'border-purple-400/85',
    cardSurface: 'bg-purple-950/50',
    topStripe: 'bg-purple-400',
    badge: 'bg-purple-500/25 text-purple-200 border-purple-400/65',
    resultGlow: 'border-purple-400 bg-purple-950/65 shadow-[0_0_34px_rgba(168,85,247,0.48)]',
    accentText: 'text-purple-300',
  },
  legendary: {
    label: 'Legendary',
    cardBorder: 'border-amber-400',
    cardSurface: 'bg-amber-950/45',
    topStripe: 'bg-amber-400',
    badge: 'bg-amber-500/25 text-amber-200 border-amber-400/80',
    resultGlow: 'border-amber-400 bg-amber-950/65 shadow-[0_0_44px_rgba(245,158,11,0.58)]',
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
      {
        id: 'std-1',
        name: '+200 CR Stipend',
        rarity: 'common',
        type: 'coins',
        value: 200,
        description: 'Quick pit-lane payout.',
      },
      {
        id: 'std-2',
        name: '+300 CR Purse',
        rarity: 'common',
        type: 'coins',
        value: 300,
        description: 'Clean lap cash reward.',
      },
      {
        id: 'std-3',
        name: 'Cobalt Metallic Paint',
        rarity: 'common',
        type: 'paint',
        value: 0,
        duplicateCredits: 320,
        paintHex: '#1e40af',
        description: 'Deep oceanic metallic finish.',
      },
      {
        id: 'std-4',
        name: '+600 CR Podium Cash',
        rarity: 'rare',
        type: 'coins',
        value: 600,
        description: 'Solid podium race purse.',
      },
      {
        id: 'std-5',
        name: 'Turbo +1 Stage',
        rarity: 'rare',
        type: 'upgrade',
        value: 0,
        duplicateCredits: 550,
        upgradeKey: 'turbo',
        description: 'Upgrades Turbo by +1 level.',
      },
      {
        id: 'std-6',
        name: 'Titanium Silver Paint',
        rarity: 'epic',
        type: 'paint',
        value: 0,
        duplicateCredits: 900,
        paintHex: '#94a3b8',
        description: 'Brushed aerospace armor finish.',
      },
      {
        id: 'std-7',
        name: '+1,500 CR Circuit Bounty',
        rarity: 'epic',
        type: 'coins',
        value: 1500,
        description: 'High-stakes feature race purse.',
      },
      {
        id: 'std-8',
        name: 'Apex Interceptor',
        rarity: 'legendary',
        type: 'car',
        value: 0,
        duplicateCredits: 1800,
        carModel: 'interceptor',
        description: 'Unlocks the Apex Interceptor supercar.',
      },
      {
        id: 'std-9',
        name: '+8,000 CR Vault Jackpot',
        rarity: 'legendary',
        type: 'coins',
        value: 8000,
        description: 'Grand Prix vault payout.',
      },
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
      {
        id: 'neo-1',
        name: '+650 CR Plasma Cash',
        rarity: 'common',
        type: 'coins',
        value: 650,
        description: 'Grid battery stipend.',
      },
      {
        id: 'neo-2',
        name: 'Laser Cyan Paint',
        rarity: 'common',
        type: 'paint',
        value: 0,
        duplicateCredits: 750,
        paintHex: '#00f0ff',
        description: 'Electric cyan hyper-finish.',
      },
      {
        id: 'neo-3',
        name: '+1,500 CR Overclock Purse',
        rarity: 'rare',
        type: 'coins',
        value: 1500,
        description: 'Overclocked qualifier bonus.',
      },
      {
        id: 'neo-4',
        name: 'Acid Neon Paint',
        rarity: 'rare',
        type: 'paint',
        value: 0,
        duplicateCredits: 1400,
        paintHex: '#39ff14',
        description: 'Radioactive high-vis track coat.',
      },
      {
        id: 'neo-5',
        name: 'Engine +1 Stage',
        rarity: 'epic',
        type: 'upgrade',
        value: 0,
        duplicateCredits: 2200,
        upgradeKey: 'engine',
        description: 'Upgrades Engine by +1 level.',
      },
      {
        id: 'neo-6',
        name: 'Titan Striker',
        rarity: 'epic',
        type: 'car',
        value: 0,
        duplicateCredits: 2400,
        carModel: 'titan',
        description: 'Unlocks the Titan Striker bruiser.',
      },
      {
        id: 'neo-7',
        name: 'Volt Hyperion',
        rarity: 'legendary',
        type: 'car',
        value: 0,
        duplicateCredits: 4200,
        carModel: 'volt',
        description: 'Unlocks the Volt Hyperion hypercar.',
      },
      {
        id: 'neo-8',
        name: '+25,000 CR Apex Jackpot',
        rarity: 'legendary',
        type: 'coins',
        value: 25000,
        description: 'Maximum voltage championship vault.',
      },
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
      {
        id: 'sov-1',
        name: '+2,400 CR Elite Stipend',
        rarity: 'common',
        type: 'coins',
        value: 2400,
        description: 'Pro driver retainer payout.',
      },
      {
        id: 'sov-2',
        name: 'Handling +1 Stage',
        rarity: 'common',
        type: 'upgrade',
        value: 0,
        duplicateCredits: 2800,
        upgradeKey: 'handling',
        description: 'Upgrades Handling by +1 level.',
      },
      {
        id: 'sov-3',
        name: '+5,500 CR VIP Grant',
        rarity: 'rare',
        type: 'coins',
        value: 5500,
        description: 'VIP circuit championship purse.',
      },
      {
        id: 'sov-4',
        name: 'Sovereign Gold Paint',
        rarity: 'rare',
        type: 'paint',
        value: 0,
        duplicateCredits: 4800,
        paintHex: '#d97706',
        description: '24k metallic gold alloy coat.',
      },
      {
        id: 'sov-5',
        name: 'Phantom LMP',
        rarity: 'epic',
        type: 'car',
        value: 0,
        duplicateCredits: 6500,
        carModel: 'phantom',
        description: 'Unlocks the Phantom LMP prototype.',
      },
      {
        id: 'sov-6',
        name: '+14,000 CR High Roller Vault',
        rarity: 'epic',
        type: 'coins',
        value: 14000,
        description: 'High-stakes grand prix payout.',
      },
      {
        id: 'sov-7',
        name: 'Apex Valkyrie',
        rarity: 'legendary',
        type: 'car',
        value: 0,
        duplicateCredits: 12000,
        carModel: 'valkyrie',
        description: 'Unlocks the flagship Apex Valkyrie.',
      },
      {
        id: 'sov-8',
        name: '+75,000 CR Sovereign Jackpot',
        rarity: 'legendary',
        type: 'coins',
        value: 75000,
        description: 'Ultimate sovereign vault jackpot.',
      },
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
  onUpdateProfile: (updater: PlayerProfile | ((prev: PlayerProfile) => PlayerProfile)) => void;
  onClose: () => void;
}

const CARD_WIDTH = 176;
const CARD_GAP = 12;
const CARD_STRIDE = CARD_WIDTH + CARD_GAP; // 188px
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

function resolveItemOutcome(prev: PlayerProfile, item: CaseItem): { nextProfile: PlayerProfile; outcome: RewardOutcome } {
  if (item.type === 'coins') {
    const amount = Math.max(0, Math.floor(item.value));
    return {
      nextProfile: {
        ...prev,
        coins: prev.coins + amount,
      },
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
      const dupCredits = item.duplicateCredits ?? Math.max(500, carSpec?.cost ?? 1000);
      return {
        nextProfile: {
          ...prev,
          coins: prev.coins + dupCredits,
        },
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
      nextProfile: {
        ...prev,
        unlockedCars: [...prev.unlockedCars, item.carModel],
      },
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
    const alreadyOwned =
      prev.paintColor.toLowerCase() === item.paintHex.toLowerCase() ||
      hasUnlockedCasePaint(item.paintHex);

    if (alreadyOwned) {
      const dupCredits = item.duplicateCredits ?? 500;
      return {
        nextProfile: {
          ...prev,
          coins: prev.coins + dupCredits,
        },
        outcome: {
          item,
          headline: `Already Owned — +${dupCredits.toLocaleString()} CR`,
          detail: `You already own ${item.name}, so it converted to ${dupCredits.toLocaleString()} CR.`,
          isDuplicate: true,
          creditsAwarded: dupCredits,
        },
      };
    }

    unlockCasePaint(item.paintHex, item.name);
    return {
      nextProfile: {
        ...prev,
        paintColor: item.paintHex,
      },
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
      const dupCredits = item.duplicateCredits ?? 900;
      return {
        nextProfile: {
          ...prev,
          coins: prev.coins + dupCredits,
        },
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
        upgrades: {
          ...prev.upgrades,
          [item.upgradeKey]: nextLv,
        },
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
    outcome: {
      item,
      headline: item.name,
      detail: item.description,
      isDuplicate: false,
      creditsAwarded: 0,
    },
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
  onUpdateProfile,
  onClose,
}) => {
  const [selectedCase, setSelectedCase] = useState<LootCaseDefinition>(LOOT_CASES[0]);
  const [phase, setPhase] = useState<'browse' | 'unboxing3d' | 'spinning' | 'locked' | 'result'>('browse');
  const [tickerItems, setTickerItems] = useState<CaseItem[]>([]);
  const [outcome, setOutcome] = useState<RewardOutcome | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lockTimerRef = useRef<number | null>(null);
  const activeWinnerRef = useRef<CaseItem | null>(null);
  const targetOffsetRef = useRef<number>(START_OFFSET_PX);
  const settledRef = useRef<boolean>(false);
  const latestProfileRef = useRef<PlayerProfile>(profile);
  latestProfileRef.current = profile;

  const infiniteTokens = hasInfiniteCoins(profile, userEmail);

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
    const isFree = hasInfiniteCoins(current, userEmail);

    if (!isFree && current.coins < selectedCase.price) {
      setErrorNotice(`Need ${selectedCase.price.toLocaleString()} CR to open ${selectedCase.name}.`);
      return;
    }

    soundFX.ensureUnlocked();
    setErrorNotice(null);
    setOutcome(null);
    settledRef.current = false;

    if (!isFree) {
      onUpdateProfile((prev) => ({
        ...prev,
        coins: Math.max(0, prev.coins - selectedCase.price),
      }));
    }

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

    // Random landing within [-38, +38] px inside the 176px card so the needle always locks strictly inside WIN_INDEX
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-xl bg-[#0b0e15] border border-white/15 p-6 shadow-2xl space-y-6 my-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#ff3b1f]/15 border border-[#ff3b1f]/40 flex items-center justify-center">
              <Package className="w-5 h-5 text-[#ff3b1f]" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-white">
                Circuit Loot Cases
              </h2>
              <p className="text-xs text-slate-400">
                Open cases for hypercars, exotic paints, upgrades, and CR. Duplicate items convert to CR automatically.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/12 text-amber-300 font-display text-sm font-bold tabular-nums">
              <Coins className="w-4 h-4 text-amber-400" />
              {infiniteTokens ? '∞ CR' : `${profile.coins.toLocaleString()} CR`}
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 disabled:cursor-not-allowed border border-white/12 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              title={isBusy ? 'Finish opening before closing' : 'Close'}
              aria-label="Close case shop"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Case Selection & Pool Browser */}
        {phase === 'browse' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {LOOT_CASES.map((c) => {
                const isSelected = selectedCase.id === c.id;
                const canAfford = infiniteTokens || profile.coins >= c.price;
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
                        ? 'border-[#ff3b1f] bg-[#ff3b1f]/10 shadow-[0_0_24px_rgba(255,59,31,0.2)]'
                        : 'border-white/10 bg-white/[0.025] hover:border-white/25 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-300">{c.tierLabel}</span>
                        <span className="font-mono text-xs text-amber-300 font-bold tabular-nums">
                          {c.price.toLocaleString()} CR
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-white">{c.name}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">{c.description}</p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">{c.items.length} possible drops</span>
                      <span className={`font-semibold ${canAfford ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {canAfford ? 'Ready' : 'Insufficient CR'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Rarity Drop Table */}
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  {selectedCase.name} Contents
                </h4>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium tabular-nums">
                  <span className="text-slate-300">Common {selectedCase.weights.common}%</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-sky-300">Rare {selectedCase.weights.rare}%</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-purple-300">Epic {selectedCase.weights.epic}%</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-amber-300">Legendary {selectedCase.weights.legendary}%</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {selectedCase.items.map((item) => {
                  const style = RARITY_STYLES[item.rarity];
                  const owned = isItemCurrentlyOwned(item, profile);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border-2 p-3 flex flex-col justify-between gap-2 relative overflow-hidden ${style.cardBorder} ${style.cardSurface}`}
                    >
                      <div className={`absolute top-0 left-0 right-0 h-1 ${style.topStripe}`} />
                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${style.badge}`}
                        >
                          {style.label}
                        </span>
                        {renderItemIcon(item)}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white leading-snug">{item.name}</div>
                        <p className="text-[11px] text-slate-300/80 leading-snug mt-0.5 line-clamp-2">
                          {owned && item.duplicateCredits
                            ? `Owned · Converts to +${item.duplicateCredits.toLocaleString()} CR`
                            : item.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {errorNotice && (
                <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 text-center">
                  {errorNotice}
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={startOpening}
                  disabled={!infiniteTokens && profile.coins < selectedCase.price}
                  className="rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-white/10 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-7 py-3 text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-[0_6px_24px_rgba(255,59,31,0.32)]"
                >
                  <Package className="w-4 h-4" />
                  Open {selectedCase.name} ({infiniteTokens ? 'Free' : `${selectedCase.price.toLocaleString()} CR`})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick 3D Crate Unboxing Phase */}
        {phase === 'unboxing3d' && activeWinnerRef.current && (
          <div className="py-4 flex flex-col items-center justify-center space-y-4">
            <div className="text-center space-y-1">
              <h3 className="font-display text-xl font-extrabold text-white">
                Unsealing {selectedCase.name}...
              </h3>
              <p className="text-xs text-slate-400">
                Popping titanium latches before the item reel locks in
              </p>
            </div>

            <CaseOpening3DStage
              caseId={selectedCase.id}
              rarity={activeWinnerRef.current.rarity}
              onAnimationComplete={beginReelSpin}
            />

            <button
              type="button"
              onClick={handleSkipAnimation}
              className="rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-slate-200 px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FastForward className="w-3.5 h-3.5" />
              Skip to Drop
            </button>
          </div>
        )}

        {/* CS2 Rolling Animation Viewport */}
        {(phase === 'spinning' || phase === 'locked') && (
          <div className="py-10 flex flex-col items-center justify-center space-y-6">
            <div className="text-center space-y-1">
              <h3 className="font-display text-xl font-extrabold text-white">
                {phase === 'locked' ? 'Drop Locked' : `Opening ${selectedCase.name}...`}
              </h3>
              <p className="text-xs text-slate-400">
                {phase === 'locked'
                  ? 'Confirming reward...'
                  : 'Rolling items across Common, Rare, Epic, and Legendary tiers'}
              </p>
            </div>

            {/* Viewport Container */}
            <div className="relative w-full h-44 bg-[#05070b] border-2 border-white/15 rounded-xl overflow-hidden shadow-[inset_0_0_32px_rgba(0,0,0,0.9)]">
              {/* Edge vignettes for depth */}
              <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-[#05070b] to-transparent z-20" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-[#05070b] to-transparent z-20" />

              {/* Exact Center Needle */}
              <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] bg-amber-400 z-30 shadow-[0_0_16px_rgba(245,158,11,0.95)]" />
              <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[7px] border-r-[7px] border-t-[9px] border-l-transparent border-r-transparent border-t-amber-400 z-30" />
              <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[7px] border-r-[7px] border-b-[9px] border-l-transparent border-r-transparent border-b-amber-400 z-30" />

              {/* Zero-width center anchor ensures card WIN_INDEX lands under the center needle on every screen width */}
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
                        className={`w-[176px] h-32 rounded-lg border-2 p-3 flex flex-col justify-between shrink-0 relative overflow-hidden transition-transform ${
                          isLockedWinner ? `${style.resultGlow} scale-105` : `${style.cardBorder} ${style.cardSurface}`
                        }`}
                      >
                        <div className={`absolute top-0 left-0 right-0 h-1.5 ${style.topStripe}`} />
                        <div className="flex items-center justify-between pt-1">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${style.badge}`}
                          >
                            {style.label}
                          </span>
                          {renderItemIcon(item)}
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-white line-clamp-2 leading-snug">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-300/80 line-clamp-1">{item.description}</div>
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
                className="rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-slate-200 px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <FastForward className="w-3.5 h-3.5" />
                Skip Spin
              </button>
            )}
          </div>
        )}

        {/* Result Celebration View */}
        {phase === 'result' && outcome && (() => {
          const style = RARITY_STYLES[outcome.item.rarity];
          const isCarEquipped = outcome.unlockedCarId ? profile.carModel === outcome.unlockedCarId : false;
          return (
            <div className="py-6 flex flex-col items-center justify-center space-y-5 text-center">
              <div className="space-y-1.5">
                <div className={`text-xs font-bold uppercase tracking-[0.2em] ${style.accentText}`}>
                  {style.label} Drop
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {outcome.headline}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto">
                  {outcome.detail}
                </p>
              </div>

              <div
                className={`w-80 rounded-xl border-2 p-6 flex flex-col items-center justify-center gap-4 relative overflow-hidden ${style.resultGlow}`}
              >
                <div className={`absolute top-0 left-0 right-0 h-1.5 ${style.topStripe}`} />
                <div className="w-16 h-16 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
                  {outcome.isDuplicate ? (
                    <Coins className="w-8 h-8 text-amber-400" />
                  ) : (
                    renderItemIcon(outcome.item, true)
                  )}
                </div>

                <div className="space-y-1.5">
                  <span
                    className={`inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded border ${style.badge}`}
                  >
                    {style.label}
                  </span>
                  <div className="font-display text-lg font-bold text-white">{outcome.item.name}</div>
                  {outcome.isDuplicate ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <Repeat className="w-3.5 h-3.5" />
                      Converted to +{outcome.creditsAwarded.toLocaleString()} CR
                    </div>
                  ) : outcome.appliedPaintHex ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <Paintbrush className="w-3.5 h-3.5" />
                      Applied to Vehicle
                    </div>
                  ) : (
                    <p className="text-xs text-slate-300">{outcome.item.description}</p>
                  )}
                </div>

                {outcome.unlockedCarId && !outcome.isDuplicate && (
                  <button
                    type="button"
                    disabled={isCarEquipped}
                    onClick={() => handleEquipUnlockedCar(outcome.unlockedCarId!)}
                    className={`w-full rounded-lg py-2 px-4 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                      isCarEquipped
                        ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 cursor-default'
                        : 'bg-white text-slate-950 hover:bg-slate-200 cursor-pointer'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isCarEquipped ? 'Equipped' : 'Equip Car Now'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPhase('browse')}
                  className="rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white px-5 py-2.5 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Back to Cases
                </button>
                <button
                  type="button"
                  onClick={startOpening}
                  disabled={!infiniteTokens && profile.coins < selectedCase.price}
                  className="rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-white/10 disabled:text-slate-400 disabled:cursor-not-allowed text-white px-7 py-2.5 text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-[0_6px_20px_rgba(255,59,31,0.35)]"
                >
                  <Package className="w-4 h-4" />
                  Open Another ({infiniteTokens ? 'Free' : `${selectedCase.price.toLocaleString()} CR`})
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
