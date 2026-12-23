import type { CarModelId, TrackMapId } from '../shared/types';

export const CREATOR_EMAIL = 'lukas.raganitsch@icloud.com';
export const CHRISTMAS_SLEIGH_TOTAL_COPIES = 359;

// Fixed synchronized global launch timestamp (2026-12-03 01:22:00 PST)
export const DEFAULT_CHRISTMAS_TARGET_MS = Date.parse('2026-12-03T01:22:00-08:00');
export const CHRISTMAS_TARGET_MS = DEFAULT_CHRISTMAS_TARGET_MS;

const VALID_PLAYABLE_MAP_IDS = new Set<string>([
  'christmas',
  'canyon',
  'voxel',
  'sakura',
  'orbital',
  'glacier',
  'foundry',
]);

const OVERRIDE_TARGET_KEY = 'apex_xmas_target_v2';
const FORCE_RELEASE_KEY = 'apex_xmas_force_released_v2';

export interface ChristmasCountdownSnapshot {
  released: boolean;
  hours: number;
  minutes: number;
  seconds: number;
  remainingMs: number;
  formatted: string;
}

function notifyChristmasStateChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('apex:christmas_state'));
  }
}

export function getChristmasTargetTime(): number {
  if (typeof window !== 'undefined') {
    try {
      const forced = window.localStorage.getItem(FORCE_RELEASE_KEY) === '1';
      if (forced) return 0;
      const rawOverride = window.localStorage.getItem(OVERRIDE_TARGET_KEY);
      if (rawOverride) {
        const parsed = Number(rawOverride);
        if (Number.isFinite(parsed) && parsed > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore storage restrictions
    }
  }
  return DEFAULT_CHRISTMAS_TARGET_MS;
}

export function isChristmasReleased(nowMs = Date.now()): boolean {
  return nowMs >= getChristmasTargetTime();
}

export function setChristmasForceReleased(released: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (released) {
      window.localStorage.setItem(FORCE_RELEASE_KEY, '1');
    } else {
      window.localStorage.removeItem(FORCE_RELEASE_KEY);
      window.localStorage.removeItem(OVERRIDE_TARGET_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
  notifyChristmasStateChange();
}

export function getChristmasCountdown(nowMs = Date.now()): ChristmasCountdownSnapshot {
  const target = getChristmasTargetTime();
  const remainingMs = Math.max(0, target - nowMs);
  const released = remainingMs <= 0;
  const totalSec = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const formatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return {
    released,
    hours,
    minutes,
    seconds,
    remainingMs,
    formatted,
  };
}

export function isCreatorEmail(userEmail?: string | null): boolean {
  return (userEmail ?? '').trim().toLowerCase() === CREATOR_EMAIL;
}

export function isChristmasEarlyAccess(
  userEmail?: string | null,
  _playerName?: string | null,
  verifiedAdminFlag?: boolean,
  emailVerified = false,
): boolean {
  // Player names are not proof of identity; verifiedAdminFlag must only be
  // computed from a verified Firebase account (see isKingAdmin).
  return Boolean(verifiedAdminFlag) || (emailVerified && isCreatorEmail(userEmail));
}

export function canAccessSleigh(
  userEmail?: string | null,
  playerName?: string | null,
  isAdminFlag?: boolean,
  emailVerified = false,
): boolean {
  return isChristmasReleased() || isChristmasEarlyAccess(userEmail, playerName, isAdminFlag, emailVerified);
}

export function areChristmasPowerupsUnlocked(
  userEmail?: string | null,
  playerName?: string | null,
  isAdminFlag?: boolean,
): boolean {
  return isChristmasReleased() || isChristmasEarlyAccess(userEmail, playerName, isAdminFlag);
}

export function isTrackMapUnlocked(
  mapId: string,
  nowMs = Date.now(),
  userEmail?: string | null,
  playerName?: string | null,
  isAdminFlag?: boolean,
): boolean {
  return mapId !== 'christmas' || isChristmasReleased(nowMs) || isChristmasEarlyAccess(userEmail, playerName, isAdminFlag);
}

export function sanitizePlayableMapId(
  mapId?: string | null,
  nowMs = Date.now(),
  userEmail?: string | null,
  playerName?: string | null,
  isAdminFlag?: boolean,
): TrackMapId {
  if (mapId && VALID_PLAYABLE_MAP_IDS.has(mapId) && isTrackMapUnlocked(mapId, nowMs, userEmail, playerName, isAdminFlag)) {
    return mapId as TrackMapId;
  }
  return 'canyon';
}

export function sanitizePlayableCarModel(
  carModel?: CarModelId | null,
  nowMs = Date.now(),
  userEmail?: string | null,
  playerName?: string | null,
  isAdminFlag?: boolean,
): CarModelId {
  if (carModel === 'sleigh' && !canAccessSleigh(userEmail, playerName, isAdminFlag) && !isChristmasReleased(nowMs)) {
    return 'viper';
  }
  return carModel ?? 'viper';
}

export interface AustrianAdventStatus {
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  maxUnlockedDay: number; // 0..24 based on Europe/Vienna calendar date
  viennaTimeFormatted: string;
  viennaDateFormatted: string;
  nextUnlockCountdown: string;
}

const viennaPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function getAustrianAdventStatus(nowMs = Date.now()): AustrianAdventStatus {
  const parts = viennaPartsFormatter.formatToParts(new Date(nowMs));
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const raw = parts.find((p) => p.type === type)?.value ?? '0';
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) ? n : 0;
  };

  const month = lookup('month');
  const day = lookup('day');
  const rawHour = lookup('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = lookup('minute');
  const second = lookup('second');

  const maxUnlockedDay = month === 12 ? Math.max(0, Math.min(24, day)) : 0;

  const pad = (v: number) => String(v).padStart(2, '0');
  const viennaTimeFormatted = `${pad(hour)}:${pad(minute)}:${pad(second)}`;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const viennaDateFormatted = `${monthNames[Math.max(0, Math.min(11, month - 1))]} ${day}`;

  // Seconds remaining until midnight (00:00:00 Europe/Vienna)
  const secToday = hour * 3600 + minute * 60 + second;
  const secToMidnight = Math.max(0, 86400 - secToday);
  const remH = Math.floor(secToMidnight / 3600);
  const remM = Math.floor((secToMidnight % 3600) / 60);
  const remS = secToMidnight % 60;
  const nextUnlockCountdown = `${pad(remH)}:${pad(remM)}:${pad(remS)}`;

  return {
    month,
    day,
    hour,
    minute,
    second,
    maxUnlockedDay,
    viennaTimeFormatted,
    viennaDateFormatted,
    nextUnlockCountdown,
  };
}

