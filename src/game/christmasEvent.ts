export const CREATOR_EMAIL = 'lukas.raganitsch@icloud.com';
export const CHRISTMAS_SLEIGH_TOTAL_COPIES = 359;

// Fixed synchronized global launch timestamp (24h from update preparation: 2026-12-03 01:22:00 PST)
export const DEFAULT_CHRISTMAS_TARGET_MS = Date.parse('2026-12-03T01:22:00-08:00');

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
  playerName?: string | null,
  isAdminFlag?: boolean,
): boolean {
  if (isAdminFlag) return true;
  if (isCreatorEmail(userEmail)) return true;
  return (playerName ?? '').trim().toLowerCase() === 'king347';
}

export function canAccessSleigh(
  userEmail?: string | null,
  playerName?: string | null,
  isAdminFlag?: boolean,
): boolean {
  return isChristmasReleased() || isChristmasEarlyAccess(userEmail, playerName, isAdminFlag);
}

export function areChristmasPowerupsUnlocked(): boolean {
  return isChristmasReleased();
}
