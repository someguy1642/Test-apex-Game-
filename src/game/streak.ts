import { applyCreditEarnRate } from './catalog';
import type { LoginStreakState } from '../shared/types';
import { getTodayDateKey } from './missions';

export interface StreakMultiplierTier {
  day: number;
  multiplier: number;
  dailyBonusCoins: number;
  title: string;
}

export const STREAK_MULTIPLIER_TIERS: StreakMultiplierTier[] = [
  { day: 1, multiplier: 1.0, dailyBonusCoins: applyCreditEarnRate(250), title: 'Rookie Check-In' },
  { day: 2, multiplier: 1.2, dailyBonusCoins: applyCreditEarnRate(400), title: 'Warmup Boost' },
  { day: 3, multiplier: 1.4, dailyBonusCoins: applyCreditEarnRate(650), title: 'Grid Momentum' },
  { day: 4, multiplier: 1.6, dailyBonusCoins: applyCreditEarnRate(1000), title: 'Apex Surge' },
  { day: 5, multiplier: 1.85, dailyBonusCoins: applyCreditEarnRate(1500), title: 'Nitro Reserve' },
  { day: 6, multiplier: 2.15, dailyBonusCoins: applyCreditEarnRate(2200), title: 'Pole Elite' },
  { day: 7, multiplier: 2.75, dailyBonusCoins: applyCreditEarnRate(3500), title: 'Overdrive Vault' },
];

export function getStreakTier(streakDays: number): StreakMultiplierTier {
  const safeDays = Math.max(1, Math.floor(Number.isFinite(streakDays) ? streakDays : 1));
  let matched = STREAK_MULTIPLIER_TIERS[0];
  for (const tier of STREAK_MULTIPLIER_TIERS) {
    if (safeDays >= tier.day) {
      matched = tier;
    }
  }
  return matched;
}

export function getDailyLoginBonusCoins(streakDays: number): number {
  return getStreakTier(streakDays).dailyBonusCoins;
}

export const MAX_RECENT_LOGIN_DATES = 45;

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateKeyToDayIndex(dateKey: string): number | null {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  const dt = new Date(utcMs);
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return Math.floor(utcMs / 86400000);
}

export function dayIndexToDateKey(dayIndex: number): string {
  const dt = new Date(dayIndex * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDateKey(dateKey: string, deltaDays: number): string | null {
  const idx = parseDateKeyToDayIndex(dateKey);
  if (idx === null) return null;
  return dayIndexToDateKey(idx + deltaDays);
}

function buildConsecutiveWindowDates(
  lastLoginDateKey: string,
  currentStreak: number,
  maxDays = MAX_RECENT_LOGIN_DATES,
): string[] {
  const endIdx = parseDateKeyToDayIndex(lastLoginDateKey);
  if (endIdx === null) return [];
  const count = Math.max(1, Math.min(maxDays, Math.floor(currentStreak)));
  const out: string[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    out.push(dayIndexToDateKey(endIdx - offset));
  }
  return out;
}

function mergeRecentLoginDates(
  rawDates: unknown,
  lastLoginDateKey: string,
  currentStreak: number,
  extraDates: string[] = [],
): string[] {
  const merged = new Set<string>();
  if (Array.isArray(rawDates)) {
    for (const item of rawDates) {
      if (typeof item === 'string' && parseDateKeyToDayIndex(item) !== null) {
        merged.add(item);
      }
    }
  }
  for (const d of buildConsecutiveWindowDates(lastLoginDateKey, currentStreak)) {
    merged.add(d);
  }
  for (const d of extraDates) {
    if (parseDateKeyToDayIndex(d) !== null) {
      merged.add(d);
    }
  }
  const sorted = Array.from(merged).sort();
  if (sorted.length > MAX_RECENT_LOGIN_DATES) {
    return sorted.slice(sorted.length - MAX_RECENT_LOGIN_DATES);
  }
  return sorted;
}

export function getActiveStreakDateSet(streak?: LoginStreakState | null): Set<string> {
  const clean = sanitizeLoginStreakState(streak);
  if (!clean) {
    return new Set([getTodayDateKey()]);
  }
  return new Set(buildConsecutiveWindowDates(clean.lastLoginDateKey, clean.currentStreak, 365));
}

export function getAllRecordedLoginDateSet(streak?: LoginStreakState | null): Set<string> {
  const clean = sanitizeLoginStreakState(streak);
  if (!clean) {
    return new Set([getTodayDateKey()]);
  }
  const combined = new Set<string>(clean.recentLoginDates ?? []);
  for (const d of buildConsecutiveWindowDates(clean.lastLoginDateKey, clean.currentStreak, 365)) {
    combined.add(d);
  }
  return combined;
}

export function getStreakMultiplier(streakDays: number): number {
  const safeDays = Math.max(1, Math.floor(Number.isFinite(streakDays) ? streakDays : 1));
  let matched = 1.0;
  for (const tier of STREAK_MULTIPLIER_TIERS) {
    if (safeDays >= tier.day) {
      matched = tier.multiplier;
    }
  }
  return matched;
}

export function formatStreakMultiplier(multiplier: number): string {
  const rounded = Math.round(multiplier * 100) / 100;
  if (Number.isInteger(rounded)) return `${rounded}.0x`;
  return `${rounded}x`;
}

export function getNextStreakTier(streakDays: number): { nextDay: number; nextMultiplier: number } | null {
  const safeDays = Math.max(1, Math.floor(Number.isFinite(streakDays) ? streakDays : 1));
  for (const tier of STREAK_MULTIPLIER_TIERS) {
    if (tier.day > safeDays) {
      return { nextDay: tier.day, nextMultiplier: tier.multiplier };
    }
  }
  return null;
}

export function sanitizeLoginStreakState(raw?: Partial<LoginStreakState> | null): LoginStreakState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const lastLoginDateKey =
    typeof raw.lastLoginDateKey === 'string' && parseDateKeyToDayIndex(raw.lastLoginDateKey) !== null
      ? raw.lastLoginDateKey
      : '';
  if (!lastLoginDateKey) return undefined;

  const currentStreak =
    typeof raw.currentStreak === 'number' && Number.isFinite(raw.currentStreak) && raw.currentStreak >= 1
      ? Math.min(10000, Math.floor(raw.currentStreak))
      : 1;
  const longestStreak =
    typeof raw.longestStreak === 'number' && Number.isFinite(raw.longestStreak) && raw.longestStreak >= currentStreak
      ? Math.min(10000, Math.floor(raw.longestStreak))
      : currentStreak;

  const recentLoginDates = mergeRecentLoginDates(raw.recentLoginDates, lastLoginDateKey, currentStreak);

  return {
    currentStreak,
    longestStreak,
    lastLoginDateKey,
    recentLoginDates,
  };
}

export function syncLoginStreak(
  existing?: LoginStreakState | null,
  todayKey = getTodayDateKey(),
): {
  streak: LoginStreakState;
  changed: boolean;
  extendedToday: boolean;
  streakBroken: boolean;
} {
  const cleanToday = parseDateKeyToDayIndex(todayKey) !== null ? todayKey : getTodayDateKey();
  const cleanExisting = sanitizeLoginStreakState(existing);

  if (!cleanExisting) {
    return {
      streak: {
        currentStreak: 1,
        longestStreak: 1,
        lastLoginDateKey: cleanToday,
        recentLoginDates: [cleanToday],
      },
      changed: true,
      extendedToday: true,
      streakBroken: false,
    };
  }

  if (cleanExisting.lastLoginDateKey === cleanToday) {
    const needsHistoryBackfill =
      !Array.isArray(existing?.recentLoginDates) || existing.recentLoginDates.length === 0;
    return {
      streak: cleanExisting,
      changed: needsHistoryBackfill,
      extendedToday: false,
      streakBroken: false,
    };
  }

  const prevDayIdx = parseDateKeyToDayIndex(cleanExisting.lastLoginDateKey);
  const todayIdx = parseDateKeyToDayIndex(cleanToday);

  if (prevDayIdx === null || todayIdx === null) {
    return {
      streak: {
        currentStreak: 1,
        longestStreak: Math.max(1, cleanExisting.longestStreak),
        lastLoginDateKey: cleanToday,
        recentLoginDates: mergeRecentLoginDates(cleanExisting.recentLoginDates, cleanToday, 1, [cleanToday]),
      },
      changed: true,
      extendedToday: true,
      streakBroken: false,
    };
  }

  const diffDays = todayIdx - prevDayIdx;
  if (diffDays < 0) {
    // System clock / timezone moved backwards slightly — keep existing streak intact
    return {
      streak: cleanExisting,
      changed: false,
      extendedToday: false,
      streakBroken: false,
    };
  }

  if (diffDays === 1) {
    const nextCurrent = Math.min(10000, cleanExisting.currentStreak + 1);
    const nextLongest = Math.max(cleanExisting.longestStreak, nextCurrent);
    return {
      streak: {
        currentStreak: nextCurrent,
        longestStreak: nextLongest,
        lastLoginDateKey: cleanToday,
        recentLoginDates: mergeRecentLoginDates(
          cleanExisting.recentLoginDates,
          cleanToday,
          nextCurrent,
          [cleanToday],
        ),
      },
      changed: true,
      extendedToday: true,
      streakBroken: false,
    };
  }

  // Missed at least one full day -> reset streak to Day 1, preserve longestStreak & past login history
  return {
    streak: {
      currentStreak: 1,
      longestStreak: Math.max(1, cleanExisting.longestStreak),
      lastLoginDateKey: cleanToday,
      recentLoginDates: mergeRecentLoginDates(cleanExisting.recentLoginDates, cleanToday, 1, [cleanToday]),
    },
    changed: true,
    extendedToday: true,
    streakBroken: cleanExisting.currentStreak >= 2,
  };
}

export function calculateRaceCoinStreakBonus(
  baseRaceCoins: number,
  streakDays: number,
): {
  multiplier: number;
  bonusCoins: number;
  totalCoins: number;
} {
  const safeBase = Math.max(0, Math.floor(Number.isFinite(baseRaceCoins) ? baseRaceCoins : 0));
  const multiplier = getStreakMultiplier(streakDays);
  const bonusCoins = multiplier > 1 && safeBase > 0 ? Math.max(1, Math.round(safeBase * (multiplier - 1))) : 0;
  return {
    multiplier,
    bonusCoins,
    totalCoins: safeBase + bonusCoins,
  };
}
