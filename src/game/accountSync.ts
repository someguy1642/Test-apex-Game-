import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { CarModelId, DailyMissionState, LeaderboardEntry, LoginStreakState, PlayerProfile } from '../shared/types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ensureTodayMissions } from './missions';
import { sanitizeLoginStreakState, syncLoginStreak } from './streak';
import { createFreshDefaultProfile, isKingAdmin } from './storage';

const VALID_CARS: ReadonlySet<CarModelId> = new Set([
  'viper',
  'interceptor',
  'titan',
  'phantom',
  'volt',
  'valkyrie',
]);

function sanitizePaintHex(hex: string): string {
  const clean = (hex || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : '#ff2e55';
}

function sanitizeLevel(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 1;
  return Math.max(1, Math.min(5, Math.floor(val)));
}

function sanitizeDailyMissions(raw: DailyMissionState | undefined): DailyMissionState {
  const today = ensureTodayMissions(raw);
  const safeDateKey = /^\d{4}-\d{2}-\d{2}$/.test(today.dateKey)
    ? today.dateKey
    : new Date().toISOString().slice(0, 10);
  return {
    dateKey: safeDateKey,
    missions: today.missions.slice(0, 5).map((m) => ({
      id: String(m.id).slice(0, 48),
      metric: m.metric,
      title: String(m.title).slice(0, 64),
      description: String(m.description).slice(0, 140),
      target: Number.isFinite(Number(m.target)) ? Math.max(1, Math.floor(Number(m.target))) : 1,
      progress: Number.isFinite(Number(m.progress)) ? Math.max(0, Math.floor(Number(m.progress))) : 0,
      rewardCoins: Number.isFinite(Number(m.rewardCoins)) ? Math.max(0, Math.floor(Number(m.rewardCoins))) : 0,
      claimed: Boolean(m.claimed),
    })),
  };
}

function safeNonNegInt(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : fallback;
}

function buildSanitizedProfileFields(profile: PlayerProfile) {
  const playerName =
    (profile.playerName || 'APEX-01')
      .replace(/[\uD800-\uDFFF]/g, '')
      .trim()
      .slice(0, 14) || 'APEX-01';
  const unlockedRaw = Array.isArray(profile.unlockedCars)
    ? profile.unlockedCars.filter((c): c is CarModelId => VALID_CARS.has(c))
    : [];
  const unlockedCars: CarModelId[] = Array.from(
    new Set<CarModelId>(unlockedRaw.length > 0 ? unlockedRaw : ['viper']),
  ).slice(0, 6);
  const carModel: CarModelId = VALID_CARS.has(profile.carModel) ? profile.carModel : unlockedCars[0];
  if (!unlockedCars.includes(carModel) && unlockedCars.length < 6) {
    unlockedCars.push(carModel);
  }

  return {
    playerName,
    nameChosen: true,
    coins: safeNonNegInt(profile.coins, 500),
    carModel,
    paintColor: sanitizePaintHex(profile.paintColor),
    unlockedCars,
    upgrades: {
      engine: sanitizeLevel(profile.upgrades?.engine),
      turbo: sanitizeLevel(profile.upgrades?.turbo),
      handling: sanitizeLevel(profile.upgrades?.handling),
      armor: sanitizeLevel(profile.upgrades?.armor),
    },
    wins: safeNonNegInt(profile.wins, 0),
    racesPlayed: safeNonNegInt(profile.racesPlayed, 0),
    bestLapMs:
      typeof profile.bestLapMs === 'number' && Number.isFinite(profile.bestLapMs) && profile.bestLapMs >= 0
        ? Math.round(profile.bestLapMs)
        : null,
    infiniteCoins: isKingAdmin(playerName) ? Boolean(profile.infiniteCoins) : false,
    dailyMissions: sanitizeDailyMissions(profile.dailyMissions),
    loginStreak: sanitizeLoginStreakState(profile.loginStreak) ?? syncLoginStreak().streak,
  };
}

function parseCloudDoc(data: Record<string, unknown>): PlayerProfile {
  const base = createFreshDefaultProfile();
  const playerName =
    typeof data.playerName === 'string' && data.playerName.trim()
      ? data.playerName.trim().slice(0, 14)
      : base.playerName;
  const unlockedRaw = Array.isArray(data.unlockedCars)
    ? data.unlockedCars.filter((c): c is CarModelId => typeof c === 'string' && VALID_CARS.has(c as CarModelId))
    : [];
  const unlockedCars: CarModelId[] = unlockedRaw.length > 0 ? unlockedRaw : ['viper'];
  const carModel: CarModelId =
    typeof data.carModel === 'string' && VALID_CARS.has(data.carModel as CarModelId)
      ? (data.carModel as CarModelId)
      : 'viper';
  const rawUp = (data.upgrades as Record<string, unknown> | undefined) ?? {};

  return {
    playerName,
    nameChosen: true,
    coins: typeof data.coins === 'number' && data.coins >= 0 ? Math.floor(data.coins) : base.coins,
    carModel,
    paintColor: typeof data.paintColor === 'string' ? sanitizePaintHex(data.paintColor) : base.paintColor,
    unlockedCars,
    upgrades: {
      engine: sanitizeLevel(rawUp.engine),
      turbo: sanitizeLevel(rawUp.turbo),
      handling: sanitizeLevel(rawUp.handling),
      armor: sanitizeLevel(rawUp.armor),
    },
    wins: typeof data.wins === 'number' && data.wins >= 0 ? Math.floor(data.wins) : 0,
    racesPlayed: typeof data.racesPlayed === 'number' && data.racesPlayed >= 0 ? Math.floor(data.racesPlayed) : 0,
    bestLapMs: typeof data.bestLapMs === 'number' && data.bestLapMs >= 0 ? data.bestLapMs : null,
    infiniteCoins: isKingAdmin(playerName) ? Boolean(data.infiniteCoins) : false,
    dailyMissions: ensureTodayMissions(data.dailyMissions as DailyMissionState | undefined),
    loginStreak: sanitizeLoginStreakState(data.loginStreak as Partial<LoginStreakState> | undefined),
  };
}

const lastSyncedJsonByUid = new Map<string, string>();
const lastSyncedLeaderboardJsonByUid = new Map<string, string>();
const leaderboardDocExistsByUid = new Map<string, boolean>();

export function clearCloudSyncCache(uid?: string): void {
  if (uid) {
    lastSyncedJsonByUid.delete(uid);
    lastSyncedLeaderboardJsonByUid.delete(uid);
    leaderboardDocExistsByUid.delete(uid);
  } else {
    lastSyncedJsonByUid.clear();
    lastSyncedLeaderboardJsonByUid.clear();
    leaderboardDocExistsByUid.clear();
  }
}

export async function loadCloudProfile(uid: string): Promise<PlayerProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const rawData = snap.data() as Record<string, unknown>;
    const parsed = parseCloudDoc(rawData);
    const rawStreak = rawData.loginStreak as Record<string, unknown> | undefined;
    const hasCloudHistory = Boolean(rawStreak && Array.isArray(rawStreak.recentLoginDates));
    if (parsed.loginStreak && hasCloudHistory) {
      lastSyncedJsonByUid.set(uid, JSON.stringify(buildSanitizedProfileFields(parsed)));
    } else {
      lastSyncedJsonByUid.delete(uid);
    }
    return parsed;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCloudProfile(uid: string, initialProfile: PlayerProfile): Promise<PlayerProfile> {
  const path = `users/${uid}`;
  const cleanFields = buildSanitizedProfileFields(initialProfile);
  const ref = doc(db, 'users', uid);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        ...cleanFields,
        updatedAt: serverTimestamp(),
      });
      lastSyncedJsonByUid.set(uid, JSON.stringify(cleanFields));
      return cleanFields;
    }
    await setDoc(ref, {
      uid,
      ...cleanFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    lastSyncedJsonByUid.set(uid, JSON.stringify(cleanFields));
    return cleanFields;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCloudProfile(uid: string, profile: PlayerProfile): Promise<void> {
  const path = `users/${uid}`;
  const cleanFields = buildSanitizedProfileFields(profile);
  const serialized = JSON.stringify(cleanFields);
  if (lastSyncedJsonByUid.get(uid) === serialized) {
    return;
  }
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...cleanFields,
      updatedAt: serverTimestamp(),
    });
    lastSyncedJsonByUid.set(uid, serialized);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function buildSanitizedLeaderboardPayload(uid: string, profile: PlayerProfile): LeaderboardEntry | null {
  if (
    typeof profile.bestLapMs !== 'number' ||
    !Number.isFinite(profile.bestLapMs) ||
    profile.bestLapMs < 4000 ||
    profile.bestLapMs > 3600000
  ) {
    return null;
  }

  const playerName = (profile.playerName || 'APEX-01').trim().slice(0, 14) || 'APEX-01';
  const carModel: CarModelId = VALID_CARS.has(profile.carModel) ? profile.carModel : 'viper';

  return {
    uid,
    playerName,
    carModel,
    paintColor: sanitizePaintHex(profile.paintColor),
    bestLapMs: Math.round(profile.bestLapMs),
    wins: Math.max(0, Math.floor(Number(profile.wins) || 0)),
    racesPlayed: Math.max(0, Math.floor(Number(profile.racesPlayed) || 0)),
  };
}

export async function syncLeaderboardEntry(uid: string, profile: PlayerProfile): Promise<boolean> {
  const payload = buildSanitizedLeaderboardPayload(uid, profile);
  if (!payload) return false;

  const serialized = JSON.stringify(payload);
  if (lastSyncedLeaderboardJsonByUid.get(uid) === serialized) {
    return false;
  }

  const path = `leaderboard/${uid}`;
  const ref = doc(db, 'leaderboard', uid);

  let exists = leaderboardDocExistsByUid.get(uid);
  if (exists === undefined) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      leaderboardDocExistsByUid.set(uid, exists);
      if (exists) {
        const d = snap.data() as Record<string, unknown>;
        const existingNormalized: LeaderboardEntry = {
          uid,
          playerName: typeof d.playerName === 'string' ? d.playerName.trim().slice(0, 14) : '',
          carModel: VALID_CARS.has(d.carModel as CarModelId) ? (d.carModel as CarModelId) : 'viper',
          paintColor: typeof d.paintColor === 'string' ? sanitizePaintHex(d.paintColor) : '#ff2e55',
          bestLapMs: typeof d.bestLapMs === 'number' ? Math.round(d.bestLapMs) : 0,
          wins: typeof d.wins === 'number' ? Math.floor(d.wins) : 0,
          racesPlayed: typeof d.racesPlayed === 'number' ? Math.floor(d.racesPlayed) : 0,
        };
        if (JSON.stringify(existingNormalized) === serialized) {
          lastSyncedLeaderboardJsonByUid.set(uid, serialized);
          return false;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        playerName: payload.playerName,
        carModel: payload.carModel,
        paintColor: payload.paintColor,
        bestLapMs: payload.bestLapMs,
        wins: payload.wins,
        racesPlayed: payload.racesPlayed,
        updatedAt: serverTimestamp(),
      });
      lastSyncedLeaderboardJsonByUid.set(uid, serialized);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      leaderboardDocExistsByUid.set(uid, true);
      lastSyncedLeaderboardJsonByUid.set(uid, serialized);
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function fetchGlobalTop10(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('bestLapMs', '>=', 4000),
      orderBy('bestLapMs', 'asc'),
      limit(10),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const bestLapMs = typeof d.bestLapMs === 'number' ? d.bestLapMs : 0;
        if (!Number.isFinite(bestLapMs) || bestLapMs < 4000) return null;
        return {
          uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
          playerName:
            typeof d.playerName === 'string' && d.playerName.trim()
              ? d.playerName.trim().slice(0, 14)
              : 'RACER',
          carModel:
            typeof d.carModel === 'string' && VALID_CARS.has(d.carModel as CarModelId)
              ? (d.carModel as CarModelId)
              : 'viper',
          paintColor:
            typeof d.paintColor === 'string' ? sanitizePaintHex(d.paintColor) : '#ff2e55',
          bestLapMs,
          wins: typeof d.wins === 'number' && d.wins >= 0 ? Math.floor(d.wins) : 0,
          racesPlayed:
            typeof d.racesPlayed === 'number' && d.racesPlayed >= 0 ? Math.floor(d.racesPlayed) : 0,
        } satisfies LeaderboardEntry;
      })
      .filter((entry): entry is LeaderboardEntry => entry !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
