import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  CarModelId,
  DailyMissionState,
  GiftWrapStyle,
  LeaderboardEntry,
  LiveryPattern,
  LoginStreakState,
  MoneyGiftRecord,
  PlayerCustomization,
  PlayerProfile,
  RacerDirectoryEntry,
  RimFinish,
  TrackMapId,
  TrailEffectId,
  TuningConfig,
} from '../shared/types';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_CUSTOMIZATION, DEFAULT_TUNING } from './catalog';
import { VALID_TRACK_MAP_IDS } from './maps';
import { ensureTodayMissions } from './missions';
import { sanitizeLoginStreakState, syncLoginStreak } from './streak';
import { createFreshDefaultProfile, isCreatorEmail, isKingAdmin } from './storage';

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
const VALID_TRAILS: ReadonlySet<TrailEffectId> = new Set(['none', 'aurora_holiday']);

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
    trailEffect:
      typeof raw?.trailEffect === 'string' && VALID_TRAILS.has(raw.trailEffect as TrailEffectId)
        ? (raw.trailEffect as TrailEffectId)
        : 'none',
  };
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

function serializeAdventClaimsForCloud(claims: Record<number, boolean>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(claims)) {
    const day = Number(k);
    if (Number.isInteger(day) && day >= 1 && day <= 24 && Boolean(v)) {
      out[String(day)] = true;
    }
  }
  return out;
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
  return Array.from(set).slice(0, 4);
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

  const adventClaims = sanitizeAdventClaims(profile.adventClaims);
  const unlockedTrails = sanitizeUnlockedTrails(profile.unlockedTrails, adventClaims);
  const customization = sanitizeCustomization(profile.customization);
  if (customization.trailEffect && customization.trailEffect !== 'none' && !unlockedTrails.includes(customization.trailEffect)) {
    customization.trailEffect = 'none';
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
    tuning: sanitizeTuning(profile.tuning),
    customization,
    unlockedTrails,
    wins: safeNonNegInt(profile.wins, 0),
    racesPlayed: safeNonNegInt(profile.racesPlayed, 0),
    cupsWon: safeNonNegInt(profile.cupsWon, 0),
    knockoutWins: safeNonNegInt(profile.knockoutWins, 0),
    bestLapMs:
      typeof profile.bestLapMs === 'number' && Number.isFinite(profile.bestLapMs) && profile.bestLapMs >= 4000
        ? Math.round(profile.bestLapMs)
        : null,
    bestLapsByMap: sanitizeBestLapsByMap(profile.bestLapsByMap),
    sleighSerial,
    lastFreeSpinDateKey,
    infiniteCoins:
      isCreatorEmail(auth.currentUser?.email) && auth.currentUser?.emailVerified === true
        ? Boolean(profile.infiniteCoins)
        : false,
    adventClaims: serializeAdventClaimsForCloud(adventClaims),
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
  const adventClaims = sanitizeAdventClaims(data.adventClaims);
  const unlockedTrails = sanitizeUnlockedTrails(data.unlockedTrails, adventClaims);
  const customization = sanitizeCustomization(data.customization as Partial<PlayerCustomization> | undefined);
  if (customization.trailEffect && customization.trailEffect !== 'none' && !unlockedTrails.includes(customization.trailEffect)) {
    customization.trailEffect = 'none';
  }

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
    customization,
    unlockedTrails,
    wins: typeof data.wins === 'number' && data.wins >= 0 ? Math.floor(data.wins) : 0,
    racesPlayed: typeof data.racesPlayed === 'number' && data.racesPlayed >= 0 ? Math.floor(data.racesPlayed) : 0,
    cupsWon: typeof data.cupsWon === 'number' && data.cupsWon >= 0 ? Math.floor(data.cupsWon) : 0,
    knockoutWins:
      typeof data.knockoutWins === 'number' && data.knockoutWins >= 0 ? Math.floor(data.knockoutWins) : 0,
    bestLapMs: typeof data.bestLapMs === 'number' && data.bestLapMs >= 0 ? data.bestLapMs : null,
    bestLapsByMap: sanitizeBestLapsByMap(data.bestLapsByMap),
    sleighSerial,
    lastFreeSpinDateKey,
    infiniteCoins:
      isCreatorEmail(auth.currentUser?.email) && auth.currentUser?.emailVerified === true
        ? Boolean(data.infiniteCoins)
        : false,
    adventClaims,
    dailyMissions: ensureTodayMissions(data.dailyMissions as DailyMissionState | undefined),
    loginStreak: sanitizeLoginStreakState(data.loginStreak as Partial<LoginStreakState> | undefined),
  };
}

interface LeaderboardHighs {
  bestLapMs: number;
  bestLapsByMap: Partial<Record<TrackMapId, number>>;
  wins: number;
  cupsWon: number;
  racesPlayed: number;
}

const lastSyncedJsonByUid = new Map<string, string>();
const userDocExistsByUid = new Map<string, boolean>();
const userDocNeedsUidRepairByUid = new Map<string, boolean>();
const lastSyncedLeaderboardJsonByUid = new Map<string, string>();
const leaderboardDocExistsByUid = new Map<string, boolean>();
const leaderboardHighsByUid = new Map<string, LeaderboardHighs>();
const lastSyncedRacerJsonByUid = new Map<string, string>();
const racerDocExistsByUid = new Map<string, boolean>();

export function clearCloudSyncCache(uid?: string): void {
  if (uid) {
    lastSyncedJsonByUid.delete(uid);
    userDocExistsByUid.delete(uid);
    userDocNeedsUidRepairByUid.delete(uid);
    lastSyncedLeaderboardJsonByUid.delete(uid);
    leaderboardDocExistsByUid.delete(uid);
    leaderboardHighsByUid.delete(uid);
    lastSyncedRacerJsonByUid.delete(uid);
    racerDocExistsByUid.delete(uid);
  } else {
    lastSyncedJsonByUid.clear();
    userDocExistsByUid.clear();
    userDocNeedsUidRepairByUid.clear();
    lastSyncedLeaderboardJsonByUid.clear();
    leaderboardDocExistsByUid.clear();
    leaderboardHighsByUid.clear();
    lastSyncedRacerJsonByUid.clear();
    racerDocExistsByUid.clear();
  }
}

export async function loadCloudProfile(uid: string): Promise<PlayerProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      userDocExistsByUid.set(uid, false);
      userDocNeedsUidRepairByUid.delete(uid);
      return null;
    }
    userDocExistsByUid.set(uid, true);
    const rawData = snap.data() as Record<string, unknown>;
    userDocNeedsUidRepairByUid.set(uid, rawData.uid !== uid);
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
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Your sign-in session expired. Please sign in again.');
  }
  await auth.currentUser.getIdToken();
  const path = `users/${uid}`;
  const cleanFields = buildSanitizedProfileFields(initialProfile);
  const ref = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    userDocExistsByUid.set(uid, true);
    const rawExisting = existingSnap.data() as Record<string, unknown>;
    const existingParsed = parseCloudDoc(rawExisting);
    const mergedFields = buildSanitizedProfileFields({
      ...existingParsed,
      playerName: cleanFields.playerName,
      nameChosen: true,
      loginStreak: syncLoginStreak(existingParsed.loginStreak).streak,
    });
    const needsUidRepair = rawExisting.uid !== uid;
    try {
      await updateDoc(ref, {
        ...(needsUidRepair ? { uid } : {}),
        ...mergedFields,
        updatedAt: serverTimestamp(),
      });
      userDocNeedsUidRepairByUid.set(uid, false);
      lastSyncedJsonByUid.set(uid, JSON.stringify(mergedFields));
      return mergedFields;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  try {
    await setDoc(ref, {
      uid,
      ...cleanFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    userDocExistsByUid.set(uid, true);
    userDocNeedsUidRepairByUid.set(uid, false);
    lastSyncedJsonByUid.set(uid, JSON.stringify(cleanFields));
    return cleanFields;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCloudProfile(uid: string, profile: PlayerProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }
  const path = `users/${uid}`;
  const cleanFields = buildSanitizedProfileFields(profile);
  const serialized = JSON.stringify(cleanFields);
  if (lastSyncedJsonByUid.get(uid) === serialized && !userDocNeedsUidRepairByUid.get(uid)) {
    return;
  }
  const ref = doc(db, 'users', uid);

  let exists = userDocExistsByUid.get(uid);
  if (exists !== true) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      userDocExistsByUid.set(uid, exists);
      if (exists) {
        const rawData = snap.data() as Record<string, unknown>;
        userDocNeedsUidRepairByUid.set(uid, rawData.uid !== uid);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (!exists) {
    if (!(isCreatorEmail(auth.currentUser?.email) && auth.currentUser?.emailVerified === true)) {
      return;
    }
    try {
      await setDoc(ref, {
        uid,
        ...cleanFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      userDocExistsByUid.set(uid, true);
      userDocNeedsUidRepairByUid.set(uid, false);
      lastSyncedJsonByUid.set(uid, serialized);
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  const needsUidRepair = Boolean(userDocNeedsUidRepairByUid.get(uid));
  try {
    await updateDoc(ref, {
      ...(needsUidRepair ? { uid } : {}),
      ...cleanFields,
      updatedAt: serverTimestamp(),
    });
    userDocNeedsUidRepairByUid.set(uid, false);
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

function mergeLeaderboardHighs(
  payload: LeaderboardEntry,
  prev?: LeaderboardHighs,
): LeaderboardEntry {
  if (!prev) return payload;
  return {
    ...payload,
    bestLapMs: Math.min(payload.bestLapMs, prev.bestLapMs),
    bestLapsByMap: mergeBestLapsByMap(prev.bestLapsByMap, payload.bestLapsByMap),
    wins: Math.max(payload.wins, prev.wins),
    cupsWon: Math.max(payload.cupsWon ?? 0, prev.cupsWon),
    racesPlayed: Math.max(payload.racesPlayed, prev.racesPlayed),
  };
}

function recordLeaderboardHighs(uid: string, entry: LeaderboardEntry): void {
  leaderboardHighsByUid.set(uid, {
    bestLapMs: entry.bestLapMs,
    bestLapsByMap: entry.bestLapsByMap ?? {},
    wins: entry.wins,
    cupsWon: entry.cupsWon ?? 0,
    racesPlayed: entry.racesPlayed,
  });
}

export async function syncLeaderboardEntry(uid: string, profile: PlayerProfile): Promise<boolean> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return false;
  const payload = buildSanitizedLeaderboardPayload(uid, profile);
  if (!payload) return false;

  // Never attempt to create a leaderboard entry before the backing users/{uid} document exists
  let userExists = userDocExistsByUid.get(uid);
  if (userExists !== true) {
    try {
      const userSnap = await getDoc(doc(db, 'users', uid));
      userExists = userSnap.exists();
      userDocExistsByUid.set(uid, userExists);
    } catch {
      return false;
    }
  }
  if (!userExists) return false;

  const path = `leaderboard/${uid}`;
  const ref = doc(db, 'leaderboard', uid);

  const readAndMergeCloudLeaderboard = async (): Promise<{
    exists: boolean;
    merged: LeaderboardEntry;
  }> => {
    const snap = await getDoc(ref);
    const exists = snap.exists();
    leaderboardDocExistsByUid.set(uid, exists);
    if (!exists) {
      return { exists: false, merged: mergeLeaderboardHighs(payload, leaderboardHighsByUid.get(uid)) };
    }
    const d = snap.data() as Record<string, unknown>;
    const existingBest = typeof d.bestLapMs === 'number' && d.bestLapMs >= 4000 ? Math.round(d.bestLapMs) : Infinity;
    const cloudHighs: LeaderboardHighs = {
      bestLapMs: existingBest,
      bestLapsByMap: d.bestLapsByMap as Partial<Record<TrackMapId, number>>,
      wins: typeof d.wins === 'number' && d.wins >= 0 ? Math.floor(d.wins) : 0,
      cupsWon: typeof d.cupsWon === 'number' && d.cupsWon >= 0 ? Math.floor(d.cupsWon) : 0,
      racesPlayed: typeof d.racesPlayed === 'number' && d.racesPlayed >= 0 ? Math.floor(d.racesPlayed) : 0,
    };
    const merged = mergeLeaderboardHighs(
      mergeLeaderboardHighs(payload, leaderboardHighsByUid.get(uid)),
      cloudHighs,
    );
    recordLeaderboardHighs(uid, merged);
    return { exists: true, merged };
  };

  let exists = leaderboardDocExistsByUid.get(uid);
  let mergedPayload = mergeLeaderboardHighs(payload, leaderboardHighsByUid.get(uid));
  if (exists === undefined) {
    try {
      const res = await readAndMergeCloudLeaderboard();
      exists = res.exists;
      mergedPayload = res.merged;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  const serialized = JSON.stringify(mergedPayload);
  if (lastSyncedLeaderboardJsonByUid.get(uid) === serialized) {
    return false;
  }

  const writeMerged = async (docExists: boolean, entry: LeaderboardEntry) => {
    const entryJson = JSON.stringify(entry);
    if (docExists) {
      await updateDoc(ref, {
        uid,
        playerName: entry.playerName,
        carModel: entry.carModel,
        paintColor: entry.paintColor,
        bestLapMs: entry.bestLapMs,
        bestLapsByMap: entry.bestLapsByMap ?? {},
        wins: entry.wins,
        cupsWon: entry.cupsWon ?? 0,
        racesPlayed: entry.racesPlayed,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...entry,
        updatedAt: serverTimestamp(),
      });
      leaderboardDocExistsByUid.set(uid, true);
    }
    recordLeaderboardHighs(uid, entry);
    lastSyncedLeaderboardJsonByUid.set(uid, entryJson);
  };

  try {
    await writeMerged(Boolean(exists), mergedPayload);
    return true;
  } catch (firstError) {
    // Re-read cloud leaderboard state once in case another tab/device recorded a faster lap or higher wins
    try {
      const refreshed = await readAndMergeCloudLeaderboard();
      await writeMerged(refreshed.exists, refreshed.merged);
      return true;
    } catch {
      handleFirestoreError(firstError, exists ? OperationType.UPDATE : OperationType.CREATE, path);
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
    console.warn(`Christmas sleigh claim error on ${path}:`, error);
    return {
      ok: false,
      serialNumber: null,
      remaining: SLEIGH_TOTAL_COPIES,
      reason: 'error',
    };
  }
}

const VALID_GIFT_WRAPS: ReadonlySet<GiftWrapStyle> = new Set([
  'crimson_gold',
  'frost_emerald',
  'royal_obsidian',
  'candy_stripe',
]);

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function parseGiftDoc(id: string, d: Record<string, unknown>): MoneyGiftRecord | null {
  const senderUid = typeof d.senderUid === 'string' ? d.senderUid : '';
  const recipientUid = typeof d.recipientUid === 'string' ? d.recipientUid : '';
  const amount = typeof d.amount === 'number' && Number.isFinite(d.amount) ? Math.floor(d.amount) : 0;
  if (!senderUid || !recipientUid || amount < 10) return null;
  const wrapRaw = typeof d.wrapStyle === 'string' ? (d.wrapStyle as GiftWrapStyle) : 'crimson_gold';
  const wrapStyle: GiftWrapStyle = VALID_GIFT_WRAPS.has(wrapRaw) ? wrapRaw : 'crimson_gold';
  const status = d.status === 'claimed' ? 'claimed' : 'pending';
  return {
    id: typeof d.id === 'string' && d.id ? d.id : id,
    senderUid,
    senderName:
      typeof d.senderName === 'string' && d.senderName.trim() ? d.senderName.trim().slice(0, 14) : 'RACER',
    senderColor: typeof d.senderColor === 'string' ? sanitizePaintHex(d.senderColor) : '#ff3b1f',
    recipientUid,
    recipientName:
      typeof d.recipientName === 'string' && d.recipientName.trim() ? d.recipientName.trim().slice(0, 14) : 'RACER',
    amount,
    wrapStyle,
    message: typeof d.message === 'string' ? d.message.slice(0, 80) : '',
    status,
    createdAtMs: timestampToMs(d.createdAt),
    claimedAtMs: d.claimedAt ? timestampToMs(d.claimedAt) : null,
  };
}

export async function syncRacerDirectoryEntry(uid: string, profile: PlayerProfile): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    return;
  }
  const playerName =
    (profile.playerName || 'APEX-01')
      .replace(/[\uD800-\uDFFF]/g, '')
      .trim()
      .slice(0, 14) || 'APEX-01';
  const carModel: CarModelId = VALID_CARS.has(profile.carModel) ? profile.carModel : 'viper';
  const paintColor = sanitizePaintHex(profile.paintColor);
  const payload = {
    uid,
    playerName,
    carModel,
    paintColor,
  };
  const serialized = JSON.stringify(payload);
  if (lastSyncedRacerJsonByUid.get(uid) === serialized) {
    return;
  }

  const path = `racers/${uid}`;
  const ref = doc(db, 'racers', uid);
  let exists = racerDocExistsByUid.get(uid);
  if (exists === undefined) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      racerDocExistsByUid.set(uid, exists);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  try {
    if (exists) {
      await updateDoc(ref, {
        uid,
        playerName,
        carModel,
        paintColor,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      racerDocExistsByUid.set(uid, true);
    }
    lastSyncedRacerJsonByUid.set(uid, serialized);
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function fetchRacerDirectory(limitCount = 50): Promise<RacerDirectoryEntry[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limitCount)));
  const path = 'racers';
  try {
    const q = query(
      collection(db, 'racers'),
      where('updatedAt', '>=', Timestamp.fromMillis(Date.UTC(2020, 0, 1))),
      orderBy('updatedAt', 'desc'),
      limit(safeLimit),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        const uid = typeof d.uid === 'string' && d.uid ? d.uid : docSnap.id;
        const playerName =
          typeof d.playerName === 'string' && d.playerName.trim() ? d.playerName.trim().slice(0, 14) : '';
        if (!uid || !playerName) return null;
        return {
          uid,
          playerName,
          carModel:
            typeof d.carModel === 'string' && VALID_CARS.has(d.carModel as CarModelId)
              ? (d.carModel as CarModelId)
              : 'viper',
          paintColor: typeof d.paintColor === 'string' ? sanitizePaintHex(d.paintColor) : '#ff2e55',
          updatedAtMs: timestampToMs(d.updatedAt),
        } as RacerDirectoryEntry;
      })
      .filter((entry): entry is RacerDirectoryEntry => entry !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export interface SendGiftResult {
  ok: boolean;
  giftId?: string;
  nextProfile?: PlayerProfile;
  errorMessage?: string;
}

export async function sendMoneyGiftAtomic(params: {
  senderUid: string;
  senderProfile: PlayerProfile;
  recipientUid: string;
  recipientName: string;
  amount: number;
  wrapStyle: GiftWrapStyle;
  message: string;
}): Promise<SendGiftResult> {
  const { senderUid, senderProfile, recipientUid, recipientName, wrapStyle } = params;
  const cleanAmount = Math.floor(Number(params.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 10 || cleanAmount > 100000) {
    return { ok: false, errorMessage: 'Gift amount must be between 10 CR and 100,000 CR.' };
  }
  if (!senderUid || !recipientUid || senderUid === recipientUid) {
    return { ok: false, errorMessage: 'Select another player to send a gift to.' };
  }
  const cleanWrap: GiftWrapStyle = VALID_GIFT_WRAPS.has(wrapStyle) ? wrapStyle : 'crimson_gold';
  const cleanMsg = (params.message || '').replace(/[\uD800-\uDFFF]/g, '').trim().slice(0, 80);
  const cleanSenderName =
    (senderProfile.playerName || 'APEX-01').replace(/[\uD800-\uDFFF]/g, '').trim().slice(0, 14) || 'APEX-01';
  const cleanRecipientName =
    (recipientName || 'RACER').replace(/[\uD800-\uDFFF]/g, '').trim().slice(0, 14) || 'RACER';
  const cleanSenderColor = sanitizePaintHex(senderProfile.paintColor);
  const giftId = `gift_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const path = `gifts/${giftId}`;

  try {
    const nextCoinsResult = await runTransaction(db, async (tx) => {
      const senderRef = doc(db, 'users', senderUid);
      const giftRef = doc(db, 'gifts', giftId);

      const senderSnap = await tx.get(senderRef);
      if (!senderSnap.exists()) {
        throw new Error('Your cloud driver profile must exist before sending gifts.');
      }

      const senderData = senderSnap.data() as Record<string, unknown>;
      const prevCoins =
        typeof senderData.coins === 'number' && Number.isFinite(senderData.coins)
          ? Math.max(0, Math.floor(senderData.coins))
          : 0;
      const isAdminInfinite =
        Boolean(senderData.infiniteCoins) &&
        isKingAdmin(cleanSenderName, auth.currentUser?.email, auth.currentUser?.emailVerified === true);

      if (!isAdminInfinite && prevCoins < cleanAmount) {
        throw new Error(`Not enough CR (you have ${prevCoins.toLocaleString()} CR).`);
      }

      const nextCoins = isAdminInfinite ? prevCoins : prevCoins - cleanAmount;
      if (!isAdminInfinite) {
        tx.update(senderRef, {
          coins: nextCoins,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(giftRef, {
        id: giftId,
        senderUid,
        senderName: cleanSenderName,
        senderColor: cleanSenderColor,
        recipientUid,
        recipientName: cleanRecipientName,
        amount: cleanAmount,
        wrapStyle: cleanWrap,
        message: cleanMsg,
        status: 'pending',
        createdAt: serverTimestamp(),
        claimedAt: null,
      });

      return nextCoins;
    });

    const nextProfile: PlayerProfile = {
      ...senderProfile,
      coins: nextCoinsResult,
    };
    lastSyncedJsonByUid.set(senderUid, JSON.stringify(buildSanitizedProfileFields(nextProfile)));
    return {
      ok: true,
      giftId,
      nextProfile,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return { ok: false, errorMessage: msg };
  }
}

export interface ClaimGiftResult {
  ok: boolean;
  amount: number;
  alreadyClaimed?: boolean;
  nextProfile?: PlayerProfile;
  errorMessage?: string;
}

export async function claimMoneyGiftAtomic(
  uid: string,
  giftId: string,
  currentProfile: PlayerProfile,
): Promise<ClaimGiftResult> {
  const path = `gifts/${giftId}`;
  try {
    const outcome = await runTransaction(db, async (tx) => {
      const giftRef = doc(db, 'gifts', giftId);
      const userRef = doc(db, 'users', uid);

      const giftSnap = await tx.get(giftRef);
      const userSnap = await tx.get(userRef);
      if (!giftSnap.exists()) {
        return { ok: false, amount: 0, errorMessage: 'Present was not found.' };
      }
      const gd = giftSnap.data() as Record<string, unknown>;
      const parsed = parseGiftDoc(giftId, gd);
      if (!parsed || parsed.recipientUid !== uid) {
        return { ok: false, amount: 0, errorMessage: 'This present does not belong to your account.' };
      }
      if (parsed.status === 'claimed') {
        const existingCoins = userSnap.exists()
          ? Math.max(0, Math.floor(Number(userSnap.data()?.coins ?? currentProfile.coins)))
          : currentProfile.coins;
        return {
          ok: true,
          amount: parsed.amount,
          alreadyClaimed: true,
          nextCoins: existingCoins,
        };
      }
      if (!userSnap.exists()) {
        return { ok: false, amount: 0, errorMessage: 'Cloud profile not ready.' };
      }

      const prevCoins = Math.max(0, Math.floor(Number(userSnap.data()?.coins ?? 0)));
      const nextCoins = prevCoins + parsed.amount;

      tx.update(userRef, {
        coins: nextCoins,
        updatedAt: serverTimestamp(),
      });
      tx.update(giftRef, {
        status: 'claimed',
        claimedAt: serverTimestamp(),
      });

      return {
        ok: true,
        amount: parsed.amount,
        alreadyClaimed: false,
        nextCoins,
      };
    });

    if (!outcome.ok) {
      return {
        ok: false,
        amount: 0,
        errorMessage: outcome.errorMessage ?? 'Unable to open present.',
      };
    }

    const nextProfile: PlayerProfile = {
      ...currentProfile,
      coins: typeof outcome.nextCoins === 'number' ? outcome.nextCoins : currentProfile.coins,
    };
    lastSyncedJsonByUid.set(uid, JSON.stringify(buildSanitizedProfileFields(nextProfile)));
    return {
      ok: true,
      amount: outcome.amount,
      alreadyClaimed: outcome.alreadyClaimed,
      nextProfile,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return { ok: false, amount: 0, errorMessage: msg };
  }
}

export function subscribeIncomingGifts(
  uid: string,
  onGifts: (gifts: MoneyGiftRecord[]) => void,
): () => void {
  const path = 'gifts';
  const q = query(collection(db, 'gifts'), where('recipientUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((docSnap) => parseGiftDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
        .filter((g): g is MoneyGiftRecord => g !== null)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onGifts(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function fetchSentGifts(uid: string): Promise<MoneyGiftRecord[]> {
  const path = 'gifts';
  try {
    const q = query(collection(db, 'gifts'), where('senderUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => parseGiftDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
      .filter((g): g is MoneyGiftRecord => g !== null)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}
