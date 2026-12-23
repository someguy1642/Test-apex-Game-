import type {
  CarModelId,
  LiveryPattern,
  PlayerCustomization,
  PlayerProfile,
  RimFinish,
  TrackMapId,
  TrailEffectId,
  TuningConfig,
  UpgradeKey,
} from '../shared/types';
import { CAR_MODELS, DEFAULT_CUSTOMIZATION, DEFAULT_TUNING, getUpgradeCost } from './catalog';
import { DEFAULT_TRACK_MAP_ID, VALID_TRACK_MAP_IDS } from './maps';
import { canAccessSleigh, isTrackMapUnlocked, sanitizePlayableCarModel } from './christmasEvent';
import { ensureTodayMissions } from './missions';
import { syncLoginStreak } from './streak';

const STORAGE_KEY = 'apex_overdrive_profile_v1';
const CASE_PAINTS_KEY = 'apex_overdrive_case_paints_v1';
const WELCOME_SEEN_KEY = 'apex_overdrive_welcome_v1';
const STREAK_NOTICE_KEY = 'apex_overdrive_streak_notice_v1';
const DAILY_CLAIM_KEY = 'apex_overdrive_daily_claim_v1';
const SELECTED_MAP_KEY = 'apex_overdrive_selected_map_v1';
const GHOST_STORAGE_PREFIX = 'apex_overdrive_ghost_v1_';
let activeStorageScope = 'guest';

export interface StoredGhostSample {
  t: number;
  p: [number, number, number];
  q: [number, number, number, number];
}

export interface StoredTimeTrialGhost {
  lapMs: number;
  samples: StoredGhostSample[];
}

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

function getStreakNoticeStorageKey(): string {
  return activeStorageScope === 'guest' ? STREAK_NOTICE_KEY : `${STREAK_NOTICE_KEY}_${activeStorageScope}`;
}

function getDailyClaimStorageKey(): string {
  return activeStorageScope === 'guest' ? DAILY_CLAIM_KEY : `${DAILY_CLAIM_KEY}_${activeStorageScope}`;
}

function getShopPaintsStorageKey(): string {
  return activeStorageScope === 'guest' ? SHOP_PAINTS_KEY : `${SHOP_PAINTS_KEY}_${activeStorageScope}`;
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

export function hasAnnouncedStreakForDate(dateKey: string): boolean {
  try {
    return window.localStorage.getItem(getStreakNoticeStorageKey()) === dateKey;
  } catch {
    return false;
  }
}

export function markStreakAnnouncedForDate(dateKey: string): void {
  try {
    window.localStorage.setItem(getStreakNoticeStorageKey(), dateKey);
  } catch {
    // Ignore storage quota errors
  }
}

export function hasClaimedDailyLoginReward(dateKey: string): boolean {
  try {
    return window.localStorage.getItem(getDailyClaimStorageKey()) === dateKey;
  } catch {
    return false;
  }
}

export function markDailyLoginRewardClaimed(dateKey: string): void {
  try {
    window.localStorage.setItem(getDailyClaimStorageKey(), dateKey);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSelectedMapId(): TrackMapId {
  try {
    const raw = window.localStorage.getItem(SELECTED_MAP_KEY);
    if (raw && VALID_TRACK_MAP_IDS.has(raw) && isTrackMapUnlocked(raw)) {
      return raw as TrackMapId;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_TRACK_MAP_ID;
}

export function saveSelectedMapId(mapId: TrackMapId): void {
  try {
    window.localStorage.setItem(SELECTED_MAP_KEY, mapId);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredProfile(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(CASE_PAINTS_KEY);
    window.localStorage.removeItem(SHOP_PAINTS_KEY);
    window.localStorage.removeItem(WELCOME_SEEN_KEY);
    window.localStorage.removeItem(STREAK_NOTICE_KEY);
    window.localStorage.removeItem(DAILY_CLAIM_KEY);
  } catch {
    // Ignore storage errors
  }
}

const VALID_LIVERIES: ReadonlySet<LiveryPattern> = new Set(['none', 'stripes', 'carbon_hood', 'two_tone']);
const VALID_RIMS: ReadonlySet<RimFinish> = new Set(['titanium', 'bronze', 'carbon', 'neon']);
const VALID_TRAILS: ReadonlySet<TrailEffectId> = new Set(['none', 'aurora_holiday']);

function sanitizeTuneVal(v: unknown): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return 0;
  return Math.max(-5, Math.min(5, Math.round(v)));
}

export function sanitizeTuning(raw: Partial<TuningConfig> | undefined): TuningConfig {
  return {
    gearRatio: sanitizeTuneVal(raw?.gearRatio),
    suspension: sanitizeTuneVal(raw?.suspension),
    downforce: sanitizeTuneVal(raw?.downforce),
  };
}

export function sanitizeCustomization(raw: Partial<PlayerCustomization> | undefined): PlayerCustomization {
  const livery = typeof raw?.livery === 'string' && VALID_LIVERIES.has(raw.livery as LiveryPattern)
    ? (raw.livery as LiveryPattern)
    : DEFAULT_CUSTOMIZATION.livery;
  const rimFinish = typeof raw?.rimFinish === 'string' && VALID_RIMS.has(raw.rimFinish as RimFinish)
    ? (raw.rimFinish as RimFinish)
    : DEFAULT_CUSTOMIZATION.rimFinish;
  const underglowColor =
    typeof raw?.underglowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.underglowColor.trim())
      ? raw.underglowColor.trim()
      : DEFAULT_CUSTOMIZATION.underglowColor;
  const trailEffect =
    typeof raw?.trailEffect === 'string' && VALID_TRAILS.has(raw.trailEffect as TrailEffectId)
      ? (raw.trailEffect as TrailEffectId)
      : 'none';
  return { livery, rimFinish, underglowColor, trailEffect };
}

function sanitizeBestLapsByMap(raw: unknown): Partial<Record<TrackMapId, number>> {
  const clean: Partial<Record<TrackMapId, number>> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (VALID_TRACK_MAP_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v >= 4000 && v <= 3600000) {
      clean[k as TrackMapId] = Math.round(v);
    }
  }
  return clean;
}

function sanitizeAdventClaims(raw: unknown): Record<number, boolean> {
  const clean: Record<number, boolean> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const day = Number(k);
    if (Number.isInteger(day) && day >= 1 && day <= 24 && Boolean(v)) {
      clean[day] = true;
    }
  }
  return clean;
}

function sanitizeUnlockedTrails(raw: unknown, adventClaims?: Record<number, boolean>): TrailEffectId[] {
  const set = new Set<TrailEffectId>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_TRAILS.has(item as TrailEffectId) && item !== 'none') {
        set.add(item as TrailEffectId);
      }
    }
  }
  if (adventClaims?.[24]) {
    set.add('aurora_holiday');
  }
  return Array.from(set);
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
  tuning: { ...DEFAULT_TUNING },
  customization: { ...DEFAULT_CUSTOMIZATION },
  unlockedTrails: [],
  wins: 0,
  racesPlayed: 0,
  cupsWon: 0,
  knockoutWins: 0,
  bestLapMs: null,
  bestLapsByMap: {},
  sleighSerial: null,
  lastFreeSpinDateKey: '',
  infiniteCoins: false,
};

export function createFreshDefaultProfile(playerName = 'APEX-01'): PlayerProfile {
  return {
    ...DEFAULT_PROFILE,
    playerName: playerName.trim().slice(0, 14) || 'APEX-01',
    unlockedCars: [...DEFAULT_PROFILE.unlockedCars],
    upgrades: { ...DEFAULT_PROFILE.upgrades },
    tuning: { ...DEFAULT_TUNING },
    customization: { ...DEFAULT_CUSTOMIZATION },
    unlockedTrails: [],
    bestLapsByMap: {},
    adventClaims: {},
    dailyMissions: ensureTodayMissions(),
    loginStreak: syncLoginStreak().streak,
  };
}

export const CREATOR_EMAIL = 'lukas.raganitsch@icloud.com';

export function isCreatorEmail(userEmail?: string | null): boolean {
  return (userEmail ?? '').trim().toLowerCase() === CREATOR_EMAIL;
}

export function isKingAdmin(
  _playerName: string,
  userEmail?: string | null,
  emailVerified = false,
): boolean {
  // A player name is user-controlled and must never grant privileges.
  return emailVerified && isCreatorEmail(userEmail);
}

export function hasInfiniteCoins(
  profile: PlayerProfile,
  userEmail?: string | null,
  emailVerified = false,
): boolean {
  return isKingAdmin(profile.playerName, userEmail, emailVerified) && Boolean(profile.infiniteCoins);
}

const VALID_CAR_MODELS: ReadonlySet<string> = new Set<CarModelId>([
  'viper',
  'interceptor',
  'titan',
  'phantom',
  'volt',
  'valkyrie',
  'kurogane',
  'blockster',
  'nebula',
  'sleigh',
]);

export function loadProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(getProfileStorageKey());
    if (!raw) {
      const fresh: PlayerProfile = {
        ...DEFAULT_PROFILE,
        unlockedCars: [...DEFAULT_PROFILE.unlockedCars],
        upgrades: { ...DEFAULT_PROFILE.upgrades },
        tuning: { ...DEFAULT_TUNING },
        customization: { ...DEFAULT_CUSTOMIZATION },
        bestLapsByMap: {},
        dailyMissions: ensureTodayMissions(),
        loginStreak: syncLoginStreak().streak,
      };
      saveProfile(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const parsedUnlocked = Array.isArray(parsed.unlockedCars)
      ? Array.from(
          new Set(
            parsed.unlockedCars.filter(
              (c): c is CarModelId => typeof c === 'string' && VALID_CAR_MODELS.has(c),
            ),
          ),
        )
      : [];
    const rawCarModel: CarModelId =
      typeof parsed.carModel === 'string' && VALID_CAR_MODELS.has(parsed.carModel)
        ? (parsed.carModel as CarModelId)
        : 'viper';
    const playerName =
      typeof parsed.playerName === 'string' && parsed.playerName.trim()
        ? parsed.playerName.slice(0, 14)
        : DEFAULT_PROFILE.playerName;
    const carModel: CarModelId = sanitizePlayableCarModel(rawCarModel, Date.now(), null, playerName);
    const syncedStreak = syncLoginStreak(parsed.loginStreak);
    const sleighSerial =
      typeof parsed.sleighSerial === 'number' &&
      Number.isInteger(parsed.sleighSerial) &&
      parsed.sleighSerial >= 1 &&
      parsed.sleighSerial <= 359
        ? parsed.sleighSerial
        : null;
    const lastFreeSpinDateKey =
      typeof parsed.lastFreeSpinDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastFreeSpinDateKey)
        ? parsed.lastFreeSpinDateKey
        : '';
    const adventClaims = sanitizeAdventClaims(parsed.adventClaims);
    const unlockedTrails = sanitizeUnlockedTrails(parsed.unlockedTrails, adventClaims);
    const custom = sanitizeCustomization(parsed.customization);
    if (custom.trailEffect && custom.trailEffect !== 'none' && !unlockedTrails.includes(custom.trailEffect)) {
      custom.trailEffect = 'none';
    }

    const result: PlayerProfile = {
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
      tuning: sanitizeTuning(parsed.tuning),
      customization: custom,
      unlockedTrails,
      wins: typeof parsed.wins === 'number' && parsed.wins >= 0 ? Math.floor(parsed.wins) : 0,
      racesPlayed:
        typeof parsed.racesPlayed === 'number' && parsed.racesPlayed >= 0 ? Math.floor(parsed.racesPlayed) : 0,
      cupsWon: typeof parsed.cupsWon === 'number' && parsed.cupsWon >= 0 ? Math.floor(parsed.cupsWon) : 0,
      knockoutWins:
        typeof parsed.knockoutWins === 'number' && parsed.knockoutWins >= 0 ? Math.floor(parsed.knockoutWins) : 0,
      bestLapMs: typeof parsed.bestLapMs === 'number' ? parsed.bestLapMs : null,
      bestLapsByMap: sanitizeBestLapsByMap(parsed.bestLapsByMap),
      sleighSerial,
      lastFreeSpinDateKey,
      infiniteCoins: false,
      adventClaims,
      dailyMissions: ensureTodayMissions(parsed.dailyMissions),
      loginStreak: syncedStreak.streak,
    };
    if (syncedStreak.changed) {
      saveProfile(result);
    }
    return result;
  } catch {
    return {
      ...DEFAULT_PROFILE,
      unlockedCars: [...DEFAULT_PROFILE.unlockedCars],
      upgrades: { ...DEFAULT_PROFILE.upgrades },
      tuning: { ...DEFAULT_TUNING },
      customization: { ...DEFAULT_CUSTOMIZATION },
      bestLapsByMap: {},
      dailyMissions: ensureTodayMissions(),
      loginStreak: syncLoginStreak().streak,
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

export function purchaseUpgrade(
  profile: PlayerProfile,
  key: UpgradeKey,
  userEmail?: string | null,
): PlayerProfile | null {
  const current = profile.upgrades[key];
  if (current >= 5) return null;
  const infinite = hasInfiniteCoins(profile, userEmail);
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

export function purchaseOrSelectCar(
  profile: PlayerProfile,
  carId: CarModelId,
  _allowEarlySleigh = false,
  userEmail?: string | null,
): PlayerProfile | null {
  if (carId === 'sleigh' && !canAccessSleigh(userEmail, profile.playerName, _allowEarlySleigh)) {
    return null;
  }
  if (profile.unlockedCars.includes(carId)) {
    const next = { ...profile, carModel: carId };
    saveProfile(next);
    return next;
  }
  const spec = CAR_MODELS.find((c) => c.id === carId);
  if (!spec) return null;
  if (spec.wheelOnly) {
    return null;
  }
  const infinite = hasInfiniteCoins(profile, userEmail);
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

export function equipAdminSleigh(
  profile: PlayerProfile,
  userEmail?: string | null,
  emailVerified = false,
): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName, userEmail, emailVerified)) return null;
  if (!canAccessSleigh(userEmail, profile.playerName, false, emailVerified)) return null;
  const unlockedCars = profile.unlockedCars.includes('sleigh')
    ? profile.unlockedCars
    : ([...profile.unlockedCars, 'sleigh'] as CarModelId[]);
  const next: PlayerProfile = {
    ...profile,
    unlockedCars,
    carModel: 'sleigh',
    sleighSerial: profile.sleighSerial ?? 1,
  };
  saveProfile(next);
  return next;
}

export function updateTuning(profile: PlayerProfile, patch: Partial<TuningConfig>): PlayerProfile {
  const next: PlayerProfile = {
    ...profile,
    tuning: sanitizeTuning({ ...(profile.tuning ?? DEFAULT_TUNING), ...patch }),
  };
  saveProfile(next);
  return next;
}

export function updateCustomization(
  profile: PlayerProfile,
  patch: Partial<PlayerCustomization>,
): PlayerProfile {
  const next: PlayerProfile = {
    ...profile,
    customization: sanitizeCustomization({ ...(profile.customization ?? DEFAULT_CUSTOMIZATION), ...patch }),
  };
  saveProfile(next);
  return next;
}

export function setInfiniteCoins(
  profile: PlayerProfile,
  enabled: boolean,
  userEmail?: string | null,
  emailVerified = false,
): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName, userEmail, emailVerified)) return null;
  const next: PlayerProfile = {
    ...profile,
    infiniteCoins: enabled,
    coins: enabled ? Math.max(profile.coins, 9999999) : profile.coins,
  };
  saveProfile(next);
  return next;
}

export function addAdminCoins(
  profile: PlayerProfile,
  amount: number,
  userEmail?: string | null,
  emailVerified = false,
): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName, userEmail, emailVerified)) return null;
  const next: PlayerProfile = {
    ...profile,
    coins: Math.max(0, profile.coins + Math.floor(amount)),
  };
  saveProfile(next);
  return next;
}

export function grantAllUnlocks(
  profile: PlayerProfile,
  alsoEnableInfinite = false,
  userEmail?: string | null,
  emailVerified = false,
): PlayerProfile | null {
  if (!isKingAdmin(profile.playerName, userEmail, emailVerified)) return null;
  const storeCars = CAR_MODELS.filter((c) => !c.wheelOnly).map((c) => c.id);
  const preservedSleigh: CarModelId[] = profile.unlockedCars.includes('sleigh') ? ['sleigh'] : [];
  const infiniteCoins = alsoEnableInfinite ? true : Boolean(profile.infiniteCoins);
  const next: PlayerProfile = {
    ...profile,
    unlockedCars: Array.from(new Set<CarModelId>([...storeCars, ...preservedSleigh])),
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

export function loadTimeTrialGhost(mapId: TrackMapId): StoredTimeTrialGhost | null {
  try {
    const raw = window.localStorage.getItem(`${GHOST_STORAGE_PREFIX}${activeStorageScope}_${mapId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTimeTrialGhost>;
    if (typeof parsed.lapMs !== 'number' || !Array.isArray(parsed.samples) || parsed.samples.length < 2) {
      return null;
    }
    return {
      lapMs: parsed.lapMs,
      samples: parsed.samples.slice(0, 1400),
    };
  } catch {
    return null;
  }
}

export function saveTimeTrialGhost(
  mapId: TrackMapId,
  lapMs: number,
  samples: StoredGhostSample[],
): boolean {
  if (!Number.isFinite(lapMs) || lapMs < 4000 || !Array.isArray(samples) || samples.length < 2) {
    return false;
  }
  const existing = loadTimeTrialGhost(mapId);
  if (existing && existing.lapMs <= lapMs) {
    return false;
  }
  try {
    window.localStorage.setItem(
      `${GHOST_STORAGE_PREFIX}${activeStorageScope}_${mapId}`,
      JSON.stringify({ lapMs: Math.round(lapMs), samples: samples.slice(0, 1400) }),
    );
    return true;
  } catch {
    return false;
  }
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


const SHOP_PAINTS_KEY = 'apex_overdrive_unlocked_shop_paints_v1';

export function loadUnlockedShopPaints(currentPaintHex?: string): string[] {
  const base = new Set<string>(['#ff2e55']);
  if (currentPaintHex) base.add(currentPaintHex.toLowerCase());
  try {
    const raw = window.localStorage.getItem(getShopPaintsStorageKey());
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const h of arr) {
          if (typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h)) {
            base.add(h.toLowerCase());
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return Array.from(base);
}

export function unlockShopPaint(hex: string): string[] {
  const list = loadUnlockedShopPaints(hex);
  try {
    window.localStorage.setItem(getShopPaintsStorageKey(), JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
  return list;
}
