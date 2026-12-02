import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  CarModelId,
  DailyMissionState,
  LeaderboardEntry,
  LiveryPattern,
  LoginStreakState,
  PlayerCustomization,
  PlayerProfile,
  RimFinish,
  TrackMapId,
  TuningConfig,
} from '../shared/types';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_CUSTOMIZATION, DEFAULT_TUNING } from './catalog';
import { VALID_TRACK_MAP_IDS } from './maps';
import { ensureTodayMissions } from './missions';
import { sanitizeLoginStreakState, syncLoginStreak } from './streak';
import { createFreshDefaultProfile, isKingAdmin } from './storage';

export const SLEIGH_TOTAL_COPIES = 359;

const VALID_CARS: ReadonlySet<CarModelId> = new Set([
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

const VALID_LIVERIES: ReadonlySet<LiveryPattern> = new Set(['none', 'stripes', 'carbon_hood', 'two_tone']);
const VALID_RIMS: ReadonlySet<RimFinish> = new Set(['titanium', 'bronze', 'carbon', 'neon']);

function sanitizePaintHex(hex: string): string {
  const clean = (hex || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : '#ff2e55';
}

function sanitizeLevel(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 1;
  return Math.max(1, Math.min(5, Math.floor(val)));
}

function sanitizeTuneAxis(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 0;
  return Math.max(-5, Math.min(5, Math.round(val)));
}

function sanitizeTuning(raw: Partial<TuningConfig> | undefined): TuningConfig {
  return {
    gearRatio: sanitizeTuneAxis(raw?.gearRatio),
    suspension: sanitizeTuneAxis(raw?.suspension),
    downforce: sanitizeTuneAxis(raw?.downforce),
  };
}

function sanitizeCustomization(raw: Partial<PlayerCustomization> | undefined): PlayerCustomization {
  return {
    livery:
      typeof raw?.livery === 'string' && VALID_LIVERIES.has(raw.livery as LiveryPattern)
        ? (raw.livery as LiveryPattern)
        : DEFAULT_CUSTOMIZATION.livery,
    rimFinish:
      typeof raw?.rimFinish === 'string' && VALID_RIMS.has(raw.rimFinish as RimFinish)
        ? (raw.rimFinish as RimFinish)
        : DEFAULT_CUSTOMIZATION.rimFinish,
    underglowColor:
      typeof raw?.underglowColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.underglowColor.trim())
        ? raw.underglowColor.trim()
        : DEFAULT_CUSTOMIZATION.underglowColor,
  };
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

function mergeBestLapsByMap(
  a: Partial<Record<TrackMapId, number>> | undefined,
  b: Partial<Record<TrackMapId, number>> | undefined,
): Partial<Record<TrackMapId, number>> {
  const merged: Partial<Record<TrackMapId, number>> = { ...sanitizeBestLapsByMap(a) };
  const cleanB = sanitizeBestLapsByMap(b);
  for (const [k, v] of Object.entries(cleanB) as Array<[TrackMapId, number]>) {
    const cur = merged[k];
    if (cur === undefined || v < cur) {
      merged[k] = v;
    }
  }
  return merged;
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
  ).slice(0, 10);
  const carModel: CarModelId = VALID_CARS.has(profile.carModel) ? profile.carModel : unlockedCars[0];
  if (!unlockedCars.includes(carModel) && unlockedCars.length < 10) {
    unlockedCars.push(carModel);
  }
  const sleighSerial =
    typeof profile.sleighSerial === 'number' &&
    Number.isInteger(profile.sleighSerial) &&
    profile.sleighSerial >= 1 &&
    profile.sleighSerial <= SLEIGH_TOTAL_COPIES
      ? profile.sleighSerial
      : null;
  const lastFreeSpinDateKey =
    typeof profile.lastFreeSpinDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(profile.lastFreeSpinDateKey)
      ? profile.lastFreeSpinDateKey
      : '';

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
    tuning: sanitizeTuning(profile.tuning),
    customization: sanitizeCustomization(profile.customization),
    wins: safeNonNegInt(profile.wins, 0),
    racesPlayed: safeNonNegInt(profile.racesPlayed, 0),
    cupsWon: safeNonNegInt(profile.cupsWon, 0),
    knockoutWins: safeNonNegInt(profile.knockoutWins, 0),
    bestLapMs:
      typeof profile.bestLapMs === 'number' && Number.isFinite(profile.bestLapMs) && profile.bestLapMs >= 0
        ? Math.round(profile.bestLapMs)
        : null,
    bestLapsByMap: sanitizeBestLapsByMap(profile.bestLapsByMap),
    sleighSerial,
    lastFreeSpinDateKey,
    infiniteCoins: isKingAdmin(playerName, auth.currentUser?.email) ? Boolean(profile.infiniteCoins) : false,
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
    ? Array.from(
        new Set(
          data.unlockedCars.filter((c): c is CarModelId => typeof c === 'string' && VALID_CARS.has(c as CarModelId)),
        ),
      )
    : [];
  const unlockedCars: CarModelId[] = unlockedRaw.length > 0 ? unlockedRaw : ['viper'];
  const carModel: CarModelId =
    typeof data.carModel === 'string' && VALID_CARS.has(data.carModel as CarModelId)
      ? (data.carModel as CarModelId)
      : 'viper';
  const rawUp = (data.upgrades as Record<string, unknown> | undefined) ?? {};
  const sleighSerial =
    typeof data.sleighSerial === 'number' &&
    Number.isInteger(data.sleighSerial) &&
    data.sleighSerial >= 1 &&
    data.sleighSerial <= SLEIGH_TOTAL_COPIES
      ? data.sleighSerial
      : null;
  const lastFreeSpinDateKey =
    typeof data.lastFreeSpinDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.lastFreeSpinDateKey)
      ? data.lastFreeSpinDateKey
      : '';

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
    tuning: sanitizeTuning(data.tuning as Partial<TuningConfig> | undefined),
    customization: sanitizeCustomization(data.customization as Partial<PlayerCustomization> | undefined),
    wins: typeof data.wins === 'number' && data.wins >= 0 ? Math.floor(data.wins) : 0,
    racesPlayed: typeof data.racesPlayed === 'number' && data.racesPlayed >= 0 ? Math.floor(data.racesPlayed) : 0,
    cupsWon: typeof data.cupsWon === 'number' && data.cupsWon >= 0 ? Math.floor(data.cupsWon) : 0,
    knockoutWins:
      typeof data.knockoutWins === 'number' && data.knockoutWins >= 0 ? Math.floor(data.knockoutWins) : 0,
    bestLapMs: typeof data.bestLapMs === 'number' && data.bestLapMs >= 0 ? data.bestLapMs : null,
    bestLapsByMap: sanitizeBestLapsByMap(data.bestLapsByMap),
    sleighSerial,
    lastFreeSpinDateKey,
    infiniteCoins: isKingAdmin(playerName, auth.currentUser?.email) ? Boolean(data.infiniteCoins) : false,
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
    bestLapsByMap: sanitizeBestLapsByMap(profile.bestLapsByMap),
    wins: Math.max(0, Math.floor(Number(profile.wins) || 0)),
    cupsWon: Math.max(0, Math.floor(Number(profile.cupsWon) || 0)),
    racesPlayed: Math.max(0, Math.floor(Number(profile.racesPlayed) || 0)),
  };
}

export async function syncLeaderboardEntry(uid: string, profile: PlayerProfile): Promise<boolean> {
  const payload = buildSanitizedLeaderboardPayload(uid, profile);
  if (!payload) return false;

  const path = `leaderboard/${uid}`;
  const ref = doc(db, 'leaderboard', uid);

  let exists = leaderboardDocExistsByUid.get(uid);
  let mergedPayload = payload;
  if (exists === undefined) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      leaderboardDocExistsByUid.set(uid, exists);
      if (exists) {
        const d = snap.data() as Record<string, unknown>;
        const existingBest = typeof d.bestLapMs === 'number' && d.bestLapMs >= 4000 ? Math.round(d.bestLapMs) : Infinity;
        mergedPayload = {
          ...payload,
          bestLapMs: Math.min(payload.bestLapMs, existingBest),
          bestLapsByMap: mergeBestLapsByMap(
            d.bestLapsByMap as Partial<Record<TrackMapId, number>> | undefined,
            payload.bestLapsByMap,
          ),
          wins: Math.max(payload.wins, typeof d.wins === 'number' ? Math.floor(d.wins) : 0),
          cupsWon: Math.max(payload.cupsWon ?? 0, typeof d.cupsWon === 'number' ? Math.floor(d.cupsWon) : 0),
          racesPlayed: Math.max(
            payload.racesPlayed,
            typeof d.racesPlayed === 'number' ? Math.floor(d.racesPlayed) : 0,
          ),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const serialized = JSON.stringify(mergedPayload);
  if (lastSyncedLeaderboardJsonByUid.get(uid) === serialized) {
    return false;
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        playerName: mergedPayload.playerName,
        carModel: mergedPayload.carModel,
        paintColor: mergedPayload.paintColor,
        bestLapMs: mergedPayload.bestLapMs,
        bestLapsByMap: mergedPayload.bestLapsByMap ?? {},
        wins: mergedPayload.wins,
        cupsWon: mergedPayload.cupsWon ?? 0,
        racesPlayed: mergedPayload.racesPlayed,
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
        ...mergedPayload,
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
      limit(25),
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
          bestLapsByMap: sanitizeBestLapsByMap(d.bestLapsByMap),
          wins: typeof d.wins === 'number' && d.wins >= 0 ? Math.floor(d.wins) : 0,
          cupsWon: typeof d.cupsWon === 'number' && d.cupsWon >= 0 ? Math.floor(d.cupsWon) : 0,
          racesPlayed:
            typeof d.racesPlayed === 'number' && d.racesPlayed >= 0 ? Math.floor(d.racesPlayed) : 0,
        } as LeaderboardEntry;
      })
      .filter((entry): entry is LeaderboardEntry => entry !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface ChristmasSleighSupply {
  claimedCount: number;
  totalCopies: number;
  remaining: number;
  userSerial: number | null;
}

export async function fetchChristmasSleighSupply(uid?: string | null): Promise<ChristmasSleighSupply> {
  try {
    const eventSnap = await getDoc(doc(db, 'events', 'christmas_sleigh'));
    const claimedRaw = eventSnap.exists() ? Number(eventSnap.data()?.claimedCount ?? 0) : 0;
    const claimedCount = Number.isFinite(claimedRaw)
      ? Math.max(0, Math.min(SLEIGH_TOTAL_COPIES, Math.floor(claimedRaw)))
      : 0;

    let userSerial: number | null = null;
    if (uid) {
      const claimSnap = await getDoc(doc(db, 'events', 'christmas_sleigh', 'claims', uid));
      if (claimSnap.exists()) {
        const sn = Number(claimSnap.data()?.serialNumber ?? 0);
        if (Number.isInteger(sn) && sn >= 1 && sn <= SLEIGH_TOTAL_COPIES) {
          userSerial = sn;
        }
      }
    }

    return {
      claimedCount,
      totalCopies: SLEIGH_TOTAL_COPIES,
      remaining: Math.max(0, SLEIGH_TOTAL_COPIES - claimedCount),
      userSerial,
    };
  } catch {
    return {
      claimedCount: 0,
      totalCopies: SLEIGH_TOTAL_COPIES,
      remaining: SLEIGH_TOTAL_COPIES,
      userSerial: null,
    };
  }
}

export interface ClaimSleighResult {
  ok: boolean;
  serialNumber: number | null;
  remaining: number;
  nextProfile?: PlayerProfile;
  reason?: 'sold_out' | 'already_owned' | 'auth_required' | 'error';
}

export async function claimChristmasSleighAtomic(
  uid: string,
  currentProfile: PlayerProfile,
): Promise<ClaimSleighResult> {
  const path = 'events/christmas_sleigh';
  const cleanName =
    (currentProfile.playerName || 'APEX-01')
      .replace(/[\uD800-\uDFFF]/g, '')
      .trim()
      .slice(0, 14) || 'APEX-01';

  try {
    const result = await runTransaction(db, async (tx) => {
      const eventRef = doc(db, 'events', 'christmas_sleigh');
      const claimRef = doc(db, 'events', 'christmas_sleigh', 'claims', uid);
      const userRef = doc(db, 'users', uid);

      const eventSnap = await tx.get(eventRef);
      const claimSnap = await tx.get(claimRef);
      const userSnap = await tx.get(userRef);

      const prevCount = eventSnap.exists() ? Math.max(0, Math.floor(Number(eventSnap.data()?.claimedCount ?? 0))) : 0;

      if (claimSnap.exists()) {
        const existingSerial = Number(claimSnap.data()?.serialNumber ?? 1);
        const updatedCars = Array.from(new Set<CarModelId>([...currentProfile.unlockedCars, 'sleigh']));
        const syncedProfile: PlayerProfile = {
          ...currentProfile,
          carModel: 'sleigh',
          unlockedCars: updatedCars,
          sleighSerial: existingSerial,
        };
        if (userSnap.exists()) {
          tx.update(userRef, {
            ...buildSanitizedProfileFields(syncedProfile),
            updatedAt: serverTimestamp(),
          });
        }
        return {
          ok: true,
          serialNumber: existingSerial,
          remaining: Math.max(0, SLEIGH_TOTAL_COPIES - prevCount),
          nextProfile: syncedProfile,
          reason: 'already_owned' as const,
        };
      }

      if (prevCount >= SLEIGH_TOTAL_COPIES) {
        return {
          ok: false,
          serialNumber: null,
          remaining: 0,
          reason: 'sold_out' as const,
        };
      }

      const nextSerial = prevCount + 1;
      if (!eventSnap.exists()) {
        tx.set(eventRef, {
          totalCopies: SLEIGH_TOTAL_COPIES,
          claimedCount: nextSerial,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(eventRef, {
          claimedCount: nextSerial,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(claimRef, {
        uid,
        playerName: cleanName,
        serialNumber: nextSerial,
        claimedAt: serverTimestamp(),
      });

      const updatedCars = Array.from(new Set<CarModelId>([...currentProfile.unlockedCars, 'sleigh']));
      const nextProfile: PlayerProfile = {
        ...currentProfile,
        carModel: 'sleigh',
        unlockedCars: updatedCars,
        sleighSerial: nextSerial,
      };

      if (userSnap.exists()) {
        tx.update(userRef, {
          ...buildSanitizedProfileFields(nextProfile),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        ok: true,
        serialNumber: nextSerial,
        remaining: Math.max(0, SLEIGH_TOTAL_COPIES - nextSerial),
        nextProfile,
      };
    });

    if (result.ok && result.nextProfile) {
      lastSyncedJsonByUid.set(uid, JSON.stringify(buildSanitizedProfileFields(result.nextProfile)));
    }
    return result;
  } catch (error) {
    console.warn('Christmas sleigh claim error:', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
