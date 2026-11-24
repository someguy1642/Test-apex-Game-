import type { CarModelId, PlayerProfile, UpgradeKey } from '../shared/types';
import { CAR_MODELS, getUpgradeCost } from './catalog';
import { ensureTodayMissions } from './missions';

const STORAGE_KEY = 'apex_overdrive_profile_v1';
const CASE_PAINTS_KEY = 'apex_overdrive_case_paints_v1';
const WELCOME_SEEN_KEY = 'apex_overdrive_welcome_v1';
let activeStorageScope = 'guest';

function normalizeScope(scope: string): string {
  const clean = scope.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return clean || 'guest';
}

export function setActiveStorageScope(scope: string): void {
  activeStorageScope = normalizeScope(scope);
}

function getProfileStorageKey(): string {
  return activeStorageScope === 'guest' ? STORAGE_KEY : `${STORAGE_KEY}_${activeStorageScope}`;
}

function getCasePaintsStorageKey(): string {
  return activeStorageScope === 'guest' ? CASE_PAINTS_KEY : `${CASE_PAINTS_KEY}_${activeStorageScope}`;
}

function getWelcomeSeenStorageKey(): string {
  return activeStorageScope === 'guest' ? WELCOME_SEEN_KEY : `${WELCOME_SEEN_KEY}_${activeStorageScope}`;
}

export function hasSeenWelcomeGuide(): boolean {
  try {
    return window.localStorage.getItem(getWelcomeSeenStorageKey()) === '1';
  } catch {
    return false;
  }
}

export function markWelcomeGuideSeen(): void {
  try {
    window.localStorage.setItem(getWelcomeSeenStorageKey(), '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredProfile(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(CASE_PAINTS_KEY);
    window.localStorage.removeItem(WELCOME_SEEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_PROFILE: PlayerProfile = {
  playerName: 'APEX-01',
  nameChosen: false,
  coins: 500,
  carModel: 'viper',
  paintColor: '#ff2e55',
  unlockedCars: ['viper'],
  upgrades: {
    engine: 1,
    turbo: 1,
    handling: 1,
    armor: 1,
  },
  wins: 0,
  racesPlayed: 0,
  bestLapMs: null,
  infiniteCoins: false,
};

export function createFreshDefaultProfile(playerName = 'APEX-01'): PlayerProfile {
  return {
    ...DEFAULT_PROFILE,
    playerName: playerName.trim().slice(0, 14) || 'APEX-01',
    unlockedCars: [...DEFAULT_PROFILE.unlockedCars],
    upgrades: { ...DEFAULT_PROFILE.upgrades },
    dailyMissions: ensureTodayMissions(),
  };
}

export function isKingAdmin(playerName: string): boolean {
  return playerName.trim().toLowerCase() === 'king347';
}

export function hasInfiniteCoins(profile: PlayerProfile): boolean {
  return isKingAdmin(profile.playerName) && Boolean(profile.infiniteCoins);
}

const VALID_CAR_MODELS: ReadonlySet<string> = new Set<CarModelId>([
  'viper',
  'interceptor',
  'titan',
  'phantom',
  'volt',
  'valkyrie',
]);

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(getProfileStorageKey());
    if (!raw) {
      return {
        ...DEFAULT_PROFILE,
        unlockedCars: [...DEFAULT_PROFILE.unlockedCars],
        upgrades: { ...DEFAULT_PROFILE.upgrades },
        dailyMissions: ensureTodayMissions(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const parsedUnlocked = Array.isArray(parsed.unlockedCars)
      ? parsed.unlockedCars.filter((c): c is CarModelId => typeof c === 'string' && VALID_CAR_MODELS.has(c))
      : [];
    const carModel: CarModelId =
      typeof parsed.carModel === 'string' && VALID_CAR_MODELS.has(parsed.carModel)
        ? (parsed.carModel as CarModelId)
        : 'viper';
    const playerName =
      typeof parsed.playerName === 'string' && parsed.playerName.trim()
        ? parsed.playerName.slice(0, 14)
        : DEFAULT_PROFILE.playerName;
    return {
      playerName,
      nameChosen: Boolean(parsed.nameChosen),
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.floor(parsed.coins) : DEFAULT_PROFILE.coins,
      carModel,
      paintColor: typeof parsed.paintColor === 'string' ? parsed.paintColor : DEFAULT_PROFILE.paintColor,
      unlockedCars: parsedUnlocked.length > 0 ? parsedUnlocked : ['viper'],
      upgrades: {
        engine: clampLevel(parsed.upgrades?.engine),
        turbo: clampLevel(parsed.upgrades?.turbo),
        handling: clampLevel(parsed.upgrades?.handling),
        armor: clampLevel(parsed.upgrades?.armor),
      },
      wins: typeof parsed.wins === 'number' && parsed.wins >= 0 ? Math.floor(parsed.wins) : 0,
      racesPlayed:
        typeof parsed.racesPlayed === 'number' && parsed.racesPlayed >= 0 ? Math.floor(parsed.racesPlayed) : 0,
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      infiniteCoins: isKingAdmin(playerName) ? Boolean(parsed.infiniteCoins) : false,
      dailyMissions: ensureTodayMissions(parsed.dailyMissions),
    };
  } catch {
    return {
      ...DEFAULT_PROFILE,
      unlockedCars: [...DEFAULT_PROFILE.unlockedCars],
      upgrades: { ...DEFAULT_PROFILE.upgrades },
      dailyMissions: ensureTodayMissions(),
    };
  }
}

function clampLevel(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 1;
  return Math.max(1, Math.min(5, Math.floor(val)));
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(getProfileStorageKey(), JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function purchaseUpgrade(profile: PlayerProfile, key: UpgradeKey): PlayerProfile | null {
  const current = profile.upgrades[key];
  if (current >= 5) return null;
  const infinite = hasInfiniteCoins(profile);
  const cost = getUpgradeCost(key, current);
  if (!infinite && profile.coins < cost) return null;
  const next: PlayerProfile = {
    ...profile,
    coins: infinite ? profile.coins : profile.coins - cost,
    upgrades: {
      ...profile.upgrades,
      [key]: current + 1,
    },
  };
  saveProfile(next);
  return next;
}

export function purchaseOrSelectCar(profile: PlayerProfile, carId: CarModelId): PlayerProfile | null {
  if (profile.unlockedCars.includes(carId)) {
    const next = { ...profile, carModel: carId };
    saveProfile(next);
    return next;
  }
  const spec = CAR_MODELS.find((c) => c.id === carId);
  if (!spec) return null;
  const infinite = hasInfiniteCoins(profile);
  if (!infinite && profile.coins < spec.cost) return null;
  const next: PlayerProfile = {
    ...profile,
    coins: infinite ? profile.coins : profile.coins - spec.cost,
    carModel: carId,
    unlockedCars: [...profile.unlockedCars, carId],
  };
  saveProfile(next);
  return next;
}

export function setInfiniteCoins(profile: PlayerProfile, enabled: boolean): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName)) return null;
  const next: PlayerProfile = {
    ...profile,
    infiniteCoins: enabled,
    coins: enabled ? Math.max(profile.coins, 9999999) : profile.coins,
  };
  saveProfile(next);
  return next;
}

export function addAdminCoins(profile: PlayerProfile, amount: number): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName)) return null;
  const next: PlayerProfile = {
    ...profile,
    coins: Math.max(0, profile.coins + Math.floor(amount)),
  };
  saveProfile(next);
  return next;
}

export function grantAllUnlocks(profile: PlayerProfile, alsoEnableInfinite = false): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName)) return null;
  const allCars = CAR_MODELS.map((c) => c.id);
  const infiniteCoins = alsoEnableInfinite ? true : Boolean(profile.infiniteCoins);
  const next: PlayerProfile = {
    ...profile,
    unlockedCars: allCars,
    upgrades: {
      engine: 5,
      turbo: 5,
      handling: 5,
      armor: 5,
    },
    infiniteCoins,
    coins: infiniteCoins ? Math.max(profile.coins, 9999999) : profile.coins,
  };
  saveProfile(next);
  return next;
}

export interface UnlockedCasePaint {
  hex: string;
  name: string;
}

export function loadUnlockedCasePaints(): UnlockedCasePaint[] {
  try {
    const raw = window.localStorage.getItem(getCasePaintsStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is UnlockedCasePaint =>
        Boolean(item) &&
        typeof item.hex === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(item.hex) &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0,
    );
  } catch {
    return [];
  }
}

export function hasUnlockedCasePaint(hex: string): boolean {
  const target = hex.trim().toLowerCase();
  return loadUnlockedCasePaints().some((p) => p.hex.toLowerCase() === target);
}

export function unlockCasePaint(hex: string, name: string): boolean {
  const cleanHex = hex.trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(cleanHex)) return false;
  const existing = loadUnlockedCasePaints();
  if (existing.some((p) => p.hex.toLowerCase() === cleanHex.toLowerCase())) {
    return false;
  }
  const next = [...existing, { hex: cleanHex, name: name.trim().slice(0, 32) || 'Custom Paint' }];
  try {
    window.localStorage.setItem(getCasePaintsStorageKey(), JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return true;
}

