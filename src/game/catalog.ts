import type {
  CarModelId,
  CarModelSpec,
  LiveryPattern,
  PaintOption,
  PlayerCustomization,
  RimFinish,
  TrailEffectId,
  TuningConfig,
  UpgradeKey,
  UpgradeLevels,
} from '../shared/types';

export const CAR_MODELS: CarModelSpec[] = [
  {
    id: 'viper',
    name: 'Viper GT',
    tagline: 'Balanced sports coupe built for aggressive cornering.',
    cost: 0,
    baseSpeedBonus: 0,
    baseHandlingBonus: 0.04,
    baseArmorBonus: 0,
  },
  {
    id: 'interceptor',
    name: 'Apex Interceptor',
    tagline: 'Pursuit-spec interceptor with reinforced front ram bar and high-speed aero.',
    cost: 1450,
    baseSpeedBonus: 3.5,
    baseHandlingBonus: 0.02,
    baseArmorBonus: -0.05,
  },
  {
    id: 'titan',
    name: 'Titan Striker',
    tagline: 'Armored heavy utility bruiser built for contact and durability.',
    cost: 2050,
    baseSpeedBonus: 1.5,
    baseHandlingBonus: -0.02,
    baseArmorBonus: 0.2,
  },
  {
    id: 'kurogane',
    name: 'Kurogane GT-R',
    tagline: 'Widebody mountain touge coupe sculpted for deep drift chaining.',
    cost: 2400,
    baseSpeedBonus: 3.8,
    baseHandlingBonus: 0.11,
    baseArmorBonus: 0.05,
  },
  {
    id: 'phantom',
    name: 'Phantom LMP',
    tagline: 'Wide-arch GT sportback tuned for razor-sharp apex grip.',
    cost: 2850,
    baseSpeedBonus: 4.5,
    baseHandlingBonus: 0.08,
    baseArmorBonus: 0.05,
  },
  {
    id: 'blockster',
    name: 'Blockster Voxel',
    tagline: 'Voxel-forged arcade buggy with heavy roll-cage armor and punchy launch.',
    cost: 3200,
    baseSpeedBonus: 4.4,
    baseHandlingBonus: 0.07,
    baseArmorBonus: 0.18,
  },
  {
    id: 'volt',
    name: 'Volt Hyperion',
    tagline: 'Futuristic streamlined hypercar built for sustained top-end velocity.',
    cost: 3700,
    baseSpeedBonus: 5.5,
    baseHandlingBonus: 0.1,
    baseArmorBonus: 0.0,
  },
  {
    id: 'valkyrie',
    name: 'Apex Valkyrie',
    tagline: 'Open-wheel formula racer engineered for peak downforce and precision.',
    cost: 4600,
    baseSpeedBonus: 6.8,
    baseHandlingBonus: 0.12,
    baseArmorBonus: 0.1,
  },
  {
    id: 'nebula',
    name: 'Nebula Ion LM',
    tagline: 'Closed-canopy cosmic prototype with twin plasma exhausts and peak aero.',
    cost: 5500,
    baseSpeedBonus: 7.4,
    baseHandlingBonus: 0.13,
    baseArmorBonus: 0.12,
  },
  {
    id: 'sleigh',
    name: 'Crimson Noel Sleigh',
    tagline: 'Ultra-rare 0.01% Holiday Wheel Grand Prize (359 copies) with quad turbo rockets & gilded runners.',
    cost: 0,
    wheelOnly: true,
    limitedTotal: 359,
    baseSpeedBonus: 7.8,
    baseHandlingBonus: 0.14,
    baseArmorBonus: 0.16,
  },
];

export const PAINT_OPTIONS: PaintOption[] = [
  { id: 'crimson', name: 'Crimson Flare', hex: '#ff2e55', accentHex: '#00e5ff', cost: 0 },
  { id: 'cyan', name: 'Cyber Cyan', hex: '#00d2ff', accentHex: '#ffb800', cost: 450 },
  { id: 'solar', name: 'Solar Amber', hex: '#ff8a00', accentHex: '#ffffff', cost: 550 },
  { id: 'violet', name: 'Plasma Violet', hex: '#9333ea', accentHex: '#22d3ee', cost: 650 },
  { id: 'emerald', name: 'Volt Emerald', hex: '#10b981', accentHex: '#facc15', cost: 750 },
  { id: 'obsidian', name: 'Stealth Carbon', hex: '#262b38', accentHex: '#ff3b5c', cost: 900 },
];

export const DEFAULT_TUNING: TuningConfig = {
  gearRatio: 0,
  suspension: 0,
  downforce: 0,
};

export const DEFAULT_CUSTOMIZATION: PlayerCustomization = {
  livery: 'none',
  rimFinish: 'titanium',
  underglowColor: '#00f0ff',
  trailEffect: 'none',
};

export const TRAIL_OPTIONS: Array<{ id: TrailEffectId; label: string; desc: string; swatch: string }> = [
  { id: 'none', label: 'Factory Exhaust', desc: 'Clean standard boost flame', swatch: '#64748b' },
  {
    id: 'aurora_holiday',
    label: 'Christmas Snow & Trees',
    desc: 'Door 24 Advent Special — powdery winter snow wake with pop-up mini Christmas trees & festive gifts',
    swatch: '#fbbf24',
  },
];

export const LIVERY_PATTERNS: Array<{ id: LiveryPattern; label: string; desc: string }> = [
  { id: 'none', label: 'Factory Gloss', desc: 'Clean metallic coat' },
  { id: 'stripes', label: 'Twin Le Mans', desc: 'Center racing stripes' },
  { id: 'carbon_hood', label: 'Carbon Hood', desc: 'Exposed aero weave' },
  { id: 'two_tone', label: 'Apex Two-Tone', desc: 'Contrasting upper split' },
];

export const RIM_FINISHES: Array<{ id: RimFinish; label: string; swatch: string }> = [
  { id: 'titanium', label: 'Brushed Titanium', swatch: '#cbd5e1' },
  { id: 'bronze', label: 'Forged Bronze', swatch: '#b47b38' },
  { id: 'carbon', label: 'Stealth Carbon', swatch: '#1e2430' },
  { id: 'neon', label: 'Neon Cyan Edge', swatch: '#00f0ff' },
];

export const UNDERGLOW_OPTIONS: Array<{ label: string; hex: string }> = [
  { label: 'Ice Cyan', hex: '#00f0ff' },
  { label: 'Hyper Magenta', hex: '#e879f9' },
  { label: 'Solar Amber', hex: '#fbbf24' },
  { label: 'Emerald Neon', hex: '#22c55e' },
  { label: 'Inferno Red', hex: '#ff3b1f' },
  { label: 'Pure White', hex: '#f8fafc' },
];

export const UPGRADE_META: Record<
  UpgradeKey,
  { label: string; statLabel: string; description: string; baseCost: number }
> = {
  engine: {
    label: 'Engine',
    statLabel: 'Top Speed',
    description: 'Increases maximum velocity on straights.',
    baseCost: 320,
  },
  turbo: {
    label: 'Turbo',
    statLabel: 'Accel & Boost',
    description: 'Improves launch acceleration and Nitro duration.',
    baseCost: 290,
  },
  handling: {
    label: 'Handling',
    statLabel: 'Grip & Drift',
    description: 'Tightens turn radius and charges drift boosts faster.',
    baseCost: 270,
  },
  armor: {
    label: 'Armor',
    statLabel: 'Shield & Stun',
    description: 'Extends Energy Shield duration and cuts spin-out stun.',
    baseCost: 250,
  },
};

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  if (currentLevel >= 5) return 0;
  const base = UPGRADE_META[key].baseCost;
  return Math.round(base * Math.pow(1.7, currentLevel - 1));
}

export interface ComputedCarStats {
  maxSpeed: number; // m/s (physics units)
  accel: number; // m/s^2
  turnRate: number; // rad/s
  lateralGrip: number;
  driftChargeRate: number;
  nitroDuration: number; // seconds
  shieldDuration: number; // seconds
  stunDuration: number; // seconds
}

function clampTune(v: number | undefined): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return 0;
  return Math.max(-5, Math.min(5, Math.round(v)));
}

export function computeCarStats(
  carModel: CarModelId,
  upgrades: UpgradeLevels,
  tuning?: Partial<TuningConfig>,
): ComputedCarStats {
  const spec = CAR_MODELS.find((c) => c.id === carModel) ?? CAR_MODELS[0];
  const eng = Math.max(1, Math.min(5, upgrades.engine)) - 1;
  const trb = Math.max(1, Math.min(5, upgrades.turbo)) - 1;
  const hnd = Math.max(1, Math.min(5, upgrades.handling)) - 1;
  const arm = Math.max(1, Math.min(5, upgrades.armor)) - 1;

  const gearRatio = clampTune(tuning?.gearRatio);
  const suspension = clampTune(tuning?.suspension);
  const downforce = clampTune(tuning?.downforce);

  return {
    maxSpeed: 36 + spec.baseSpeedBonus * 0.7 + eng * 3.0 + gearRatio * 0.55 - downforce * 0.3,
    accel: 22 + trb * 2.6 - gearRatio * 0.8,
    turnRate: 2.02 + spec.baseHandlingBonus * 3.0 + hnd * 0.15 + downforce * 0.045,
    lateralGrip: 10.2 + hnd * 1.25 + suspension * 0.48,
    driftChargeRate: Math.max(0.55, 0.78 + hnd * 0.14 - suspension * 0.045),
    nitroDuration: 2.6 + trb * 0.45,
    shieldDuration: 7.5 + spec.baseArmorBonus * 6 + arm * 1.3,
    stunDuration: Math.max(0.65, 1.65 - spec.baseArmorBonus * 0.8 - arm * 0.22),
  };
}

export const CREDIT_EARN_MULTIPLIER = 0.32;

export function applyCreditEarnRate(baseAmount: number): number {
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) return 0;
  return Math.max(1, Math.round(baseAmount * CREDIT_EARN_MULTIPLIER));
}

export const PODIUM_REWARDS = [500, 320, 200, 140, 100, 75, 50].map((v) => applyCreditEarnRate(v));
