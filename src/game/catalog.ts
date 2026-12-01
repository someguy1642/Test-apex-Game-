import type { CarModelId, CarModelSpec, PaintOption, UpgradeKey, UpgradeLevels } from '../shared/types';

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
    cost: 850,
    baseSpeedBonus: 3.5,
    baseHandlingBonus: 0.02,
    baseArmorBonus: -0.05,
  },
  {
    id: 'titan',
    name: 'Titan Striker',
    tagline: 'Armored heavy utility bruiser built for contact and durability.',
    cost: 1200,
    baseSpeedBonus: 1.5,
    baseHandlingBonus: -0.02,
    baseArmorBonus: 0.2,
  },
  {
    id: 'phantom',
    name: 'Phantom LMP',
    tagline: 'Wide-arch GT sportback tuned for razor-sharp apex grip.',
    cost: 1650,
    baseSpeedBonus: 4.5,
    baseHandlingBonus: 0.08,
    baseArmorBonus: 0.05,
  },
  {
    id: 'volt',
    name: 'Volt Hyperion',
    tagline: 'Futuristic streamlined hypercar built for sustained top-end velocity.',
    cost: 2100,
    baseSpeedBonus: 5.5,
    baseHandlingBonus: 0.1,
    baseArmorBonus: 0.0,
  },
  {
    id: 'valkyrie',
    name: 'Apex Valkyrie',
    tagline: 'Open-wheel formula racer engineered for peak downforce and precision.',
    cost: 2600,
    baseSpeedBonus: 6.8,
    baseHandlingBonus: 0.12,
    baseArmorBonus: 0.1,
  },
];

export const PAINT_OPTIONS: PaintOption[] = [
  { id: 'crimson', name: 'Crimson Flare', hex: '#ff2e55', accentHex: '#00e5ff' },
  { id: 'cyan', name: 'Cyber Cyan', hex: '#00d2ff', accentHex: '#ffb800' },
  { id: 'solar', name: 'Solar Amber', hex: '#ff8a00', accentHex: '#ffffff' },
  { id: 'violet', name: 'Plasma Violet', hex: '#9333ea', accentHex: '#22d3ee' },
  { id: 'emerald', name: 'Volt Emerald', hex: '#10b981', accentHex: '#facc15' },
  { id: 'obsidian', name: 'Stealth Carbon', hex: '#262b38', accentHex: '#ff3b5c' },
];

export const UPGRADE_META: Record<
  UpgradeKey,
  { label: string; statLabel: string; description: string; baseCost: number }
> = {
  engine: {
    label: 'Engine',
    statLabel: 'Top Speed',
    description: 'Increases maximum velocity on straights.',
    baseCost: 180,
  },
  turbo: {
    label: 'Turbo',
    statLabel: 'Accel & Boost',
    description: 'Improves launch acceleration and Nitro duration.',
    baseCost: 160,
  },
  handling: {
    label: 'Handling',
    statLabel: 'Grip & Drift',
    description: 'Tightens turn radius and charges drift boosts faster.',
    baseCost: 150,
  },
  armor: {
    label: 'Armor',
    statLabel: 'Shield & Stun',
    description: 'Extends Energy Shield duration and cuts spin-out stun.',
    baseCost: 140,
  },
};

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  if (currentLevel >= 5) return 0;
  const base = UPGRADE_META[key].baseCost;
  return Math.round(base * Math.pow(1.55, currentLevel - 1));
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

export function computeCarStats(carModel: CarModelId, upgrades: UpgradeLevels): ComputedCarStats {
  const spec = CAR_MODELS.find((c) => c.id === carModel) ?? CAR_MODELS[0];
  const eng = Math.max(1, Math.min(5, upgrades.engine)) - 1;
  const trb = Math.max(1, Math.min(5, upgrades.turbo)) - 1;
  const hnd = Math.max(1, Math.min(5, upgrades.handling)) - 1;
  const arm = Math.max(1, Math.min(5, upgrades.armor)) - 1;

  return {
    maxSpeed: 58 + spec.baseSpeedBonus + eng * 4.8,
    accel: 36 + trb * 4.2,
    turnRate: 2.02 + spec.baseHandlingBonus * 3.0 + hnd * 0.15,
    lateralGrip: 10.2 + hnd * 1.25,
    driftChargeRate: 0.78 + hnd * 0.14,
    nitroDuration: 2.6 + trb * 0.45,
    shieldDuration: 7.5 + spec.baseArmorBonus * 6 + arm * 1.3,
    stunDuration: Math.max(0.65, 1.65 - spec.baseArmorBonus * 0.8 - arm * 0.22),
  };
}

export const PODIUM_REWARDS = [500, 320, 200, 110];
