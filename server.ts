import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { applyCupStandingsSubmission } from './src/game/cupLogic.ts';
import type {
  AiDifficulty,
  ArenaParticipant,
  ArenaPhase,
  ArenaStatePayload,
  ChatMessage,
  CupStatePayload,
  GameMode,
  LobbyPlayer,
  LobbyRoomState,
  OnlinePlayerInfo,
  OnlineScreenState,
  PlayerCustomization,
  PodiumEntry,
  PublicOnlinePlayer,
  RacerNetState,
  TrackMapId,
  UpgradeLevels,
  CarModelId,
  TrollActionType,
  TrollEventPayload,
  TuningConfig,
  Vec3Tuple,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface RoomData {
  roomId: string;
  status: 'waiting' | 'racing' | 'finished';
  hostId: string | null;
  mapId: TrackMapId;
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  cupState: CupStatePayload | null;
  cupRoundSubmitted: number | null;
  players: Map<string, LobbyPlayer>;
  racers: Map<string, RacerNetState>;
  activeRoster: LobbyPlayer[];
  itemCooldowns: Map<string, number>;
  messages: ChatMessage[];
  raceStartTime: number;
  podium: PodiumEntry[];
}

// Admin rights are granted only to a verified Firebase account whose email
// is allow-listed here. Player names and client-sent uid/email fields are
// user-controlled and must never grant privileges.
const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || 'lukas.raganitsch@icloud.com')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);
const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID || 'project-c5cc5170-e71f-4131-b8a';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface VerifiedIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
}

let firebaseCertsCache: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function getFirebaseCerts(): Promise<Record<string, string>> {
  if (firebaseCertsCache && firebaseCertsCache.expiresAtMs > Date.now()) {
    return firebaseCertsCache.certs;
  }
  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) throw new Error(`Firebase cert fetch failed: ${response.status}`);
  const certs = (await response.json()) as Record<string, string>;
  const maxAgeMatch = /max-age=(\d+)/.exec(response.headers.get('cache-control') || '');
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 60 * 60 * 1000;
  firebaseCertsCache = { certs, expiresAtMs: Date.now() + maxAgeMs };
  return certs;
}

function decodeJwtPart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
}

/**
 * Verifies a Firebase Auth ID token (RS256 signature against Google's
 * published certs, plus issuer/audience/expiry claims) without needing the
 * firebase-admin SDK. Returns null for any invalid or expired token.
 */
async function verifyFirebaseIdToken(idToken: unknown): Promise<VerifiedIdentity | null> {
  if (typeof idToken !== 'string' || idToken.length > 8192) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = decodeJwtPart(parts[0]);
    const payload = decodeJwtPart(parts[1]);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) return null;

    const certs = await getFirebaseCerts();
    const cert = certs[header.kid];
    if (!cert) return null;
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    if (!verifier.verify(cert, Buffer.from(parts[2], 'base64url'))) return null;

    const email =
      typeof payload.email === 'string' && payload.email.trim()
        ? payload.email.trim().toLowerCase().slice(0, 120)
        : null;
    const emailVerified = payload.email_verified === true;
    return {
      uid: payload.sub.slice(0, 128),
      email,
      emailVerified,
      isAdmin: Boolean(email && emailVerified && ADMIN_EMAILS.has(email)),
    };
  } catch {
    return null;
  }
}

function handleSocketError(socketId: string, eventName: string, error: unknown): void {
  if (process.env.NODE_ENV === 'test') return;
  console.error(`[socket ${socketId}] ${eventName} handler failed:`, error);
}

const CHRISTMAS_TARGET_MS = Date.parse('2026-12-03T01:22:00-08:00');

function isChristmasReleasedServer(nowMs = Date.now()): boolean {
  return nowMs >= CHRISTMAS_TARGET_MS;
}

const VALID_TRACK_MAPS = new Set<TrackMapId>(['christmas', 'canyon', 'voxel', 'sakura', 'orbital', 'glacier', 'foundry']);
const VALID_MODES = new Set<GameMode>(['gp', 'knockout', 'time_trial', 'cup']);
const VALID_DIFFICULTIES = new Set<AiDifficulty>(['rookie', 'pro', 'ace']);
const MAX_ROOM_PLAYERS = 7;
const JOIN_WINDOW_DURATION_MS = 45_000;
const RACE_POST_FINISH_GRACE_MS = 20_000;
const MAX_RACE_DURATION_MS = 360_000;

interface ArenaInternalState {
  phase: ArenaPhase;
  activeRoomId: string | null;
  mapId: TrackMapId;
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  cupState: CupStatePayload | null;
  mapVotes: Map<string, TrackMapId>;
  activeHumanIds: Set<string>;
  finishedHumanIds: Set<string>;
  spectatorIds: Set<string>;
  raceStartedAt: number | null;
  joinWindowEndsAt: number | null;
  nextRaceRoster: Map<string, ArenaParticipant>;
  joinTimer: ReturnType<typeof setTimeout> | null;
  finishGraceTimer: ReturnType<typeof setTimeout> | null;
  safetyCapTimer: ReturnType<typeof setTimeout> | null;
}

const arena: ArenaInternalState = {
  phase: 'idle',
  activeRoomId: null,
  mapId: isChristmasReleasedServer() ? 'christmas' : 'canyon',
  mode: 'gp',
  aiDifficulty: 'pro',
  cupState: null,
  mapVotes: new Map(),
  activeHumanIds: new Set(),
  finishedHumanIds: new Set(),
  spectatorIds: new Set(),
  raceStartedAt: null,
  joinWindowEndsAt: null,
  nextRaceRoster: new Map(),
  joinTimer: null,
  finishGraceTimer: null,
  safetyCapTimer: null,
};

function sanitizeMapId(raw: unknown, allowEarly = false): TrackMapId {
  if (typeof raw === 'string' && VALID_TRACK_MAPS.has(raw as TrackMapId)) {
    if (raw === 'christmas' && !isChristmasReleasedServer() && !allowEarly) {
      return 'canyon';
    }
    return raw as TrackMapId;
  }
  return 'canyon';
}

function sanitizeCarModelServer(raw: unknown, allowEarly = false): CarModelId {
  const model = (typeof raw === 'string' && VALID_CAR_MODELS.has(raw as CarModelId) ? raw : 'viper') as CarModelId;
  if (model === 'sleigh' && !isChristmasReleasedServer() && !allowEarly) {
    return 'viper';
  }
  return model;
}

function sanitizeMode(raw: unknown): GameMode {
  if (typeof raw === 'string' && VALID_MODES.has(raw as GameMode)) {
    return raw as GameMode;
  }
  return 'gp';
}

const VALID_CAR_MODELS = new Set<CarModelId>([
  'viper','interceptor','titan','phantom','volt','valkyrie','kurogane','blockster','nebula','sleigh',
]);

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw);
}

function cleanShortString(raw: unknown, fallback: string, maxLen: number): string {
  return typeof raw === 'string' && raw.trim() ? raw.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen) : fallback;
}

function sanitizePaintColor(raw: unknown): string {
  return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : '#ff3b5c';
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.min(max, Math.max(min, Math.round(raw)))
    : fallback;
}

function sanitizeUpgrades(raw: unknown): UpgradeLevels {
  const u = isRecord(raw) ? raw : {};
  return {
    engine: clampInt(u.engine, 1, 5, 1),
    turbo: clampInt(u.turbo, 1, 5, 1),
    handling: clampInt(u.handling, 1, 5, 1),
    armor: clampInt(u.armor, 1, 5, 1),
  };
}

function sanitizeTuning(raw: unknown): TuningConfig | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    gearRatio: clampInt(raw.gearRatio, -5, 5, 0),
    suspension: clampInt(raw.suspension, -5, 5, 0),
    downforce: clampInt(raw.downforce, -5, 5, 0),
  };
}

function sanitizeCustomization(raw: unknown): PlayerCustomization | undefined {
  if (!isRecord(raw)) return undefined;
  const livery = ['none','stripes','carbon_hood','two_tone'].includes(raw.livery as string)
    ? (raw.livery as PlayerCustomization['livery']) : 'none';
  const rimFinish = ['titanium','bronze','carbon','neon'].includes(raw.rimFinish as string)
    ? (raw.rimFinish as PlayerCustomization['rimFinish']) : 'titanium';
  return { livery, rimFinish, underglowColor: sanitizePaintColor(raw.underglowColor) };
}

function isVec3(raw: unknown): raw is Vec3Tuple {
  return isRecord(raw)
    && typeof raw.x === 'number' && Number.isFinite(raw.x) && Math.abs(raw.x) < 10000
    && typeof raw.y === 'number' && Number.isFinite(raw.y) && Math.abs(raw.y) < 10000
    && typeof raw.z === 'number' && Number.isFinite(raw.z) && Math.abs(raw.z) < 10000;
}

function sanitizeDifficulty(raw: unknown): AiDifficulty {
  if (typeof raw === 'string' && VALID_DIFFICULTIES.has(raw as AiDifficulty)) {
    return raw as AiDifficulty;
  }
  return 'pro';
}

const ALL_MAP_IDS: TrackMapId[] = ['christmas', 'canyon', 'voxel', 'sakura', 'orbital', 'glacier', 'foundry'];

function getPlayableMapIds(): TrackMapId[] {
  return isChristmasReleasedServer() ? ALL_MAP_IDS : ALL_MAP_IDS.filter((id) => id !== 'christmas');
}

function computeMapVoteSummary(): {
  mapVotes: Record<TrackMapId, number>;
  playerMapVotes: Record<string, TrackMapId>;
  totalMapVotes: number;
} {
  const counts: Record<TrackMapId, number> = {
    christmas: 0,
    canyon: 0,
    voxel: 0,
    sakura: 0,
    orbital: 0,
    glacier: 0,
    foundry: 0,
  };
  const playerMapVotes: Record<string, TrackMapId> = {};
  let total = 0;
  for (const [sockId, vote] of arena.mapVotes.entries()) {
    if (vote === 'christmas' && !isChristmasReleasedServer()) continue;
    if (counts[vote] !== undefined) {
      counts[vote] += 1;
      playerMapVotes[sockId] = vote;
      total += 1;
    }
  }
  return { mapVotes: counts, playerMapVotes, totalMapVotes: total };
}

function resolveLeadingVotedMap(randomOnTie = false): TrackMapId {
  const { mapVotes, totalMapVotes } = computeMapVoteSummary();
  const playableMaps = getPlayableMapIds();
  const fallbackMap = sanitizeMapId(arena.mapId);
  if (totalMapVotes === 0) {
    return fallbackMap;
  }
  let maxVotes = 0;
  for (const id of playableMaps) {
    if (mapVotes[id] > maxVotes) maxVotes = mapVotes[id];
  }
  const topMaps = playableMaps.filter((id) => mapVotes[id] === maxVotes);
  if (topMaps.length === 1) {
    return topMaps[0];
  }
  if (randomOnTie) {
    return topMaps[Math.floor(Math.random() * topMaps.length)];
  }
  return topMaps.includes(fallbackMap) ? fallbackMap : (topMaps[0] ?? 'canyon');
}

const rooms = new Map<string, RoomData>();
const onlinePlayers = new Map<string, OnlinePlayerInfo>();
const socketRoomMap = new Map<string, string>();
const bannedUids = new Set<string>();
const mutedSockets = new Set<string>();
const mutedUids = new Set<string>();
const TRACK_WAIT_ROOM = '__track_wait__';
const trackWaiters = new Map<string, RacerNetState>();
const MAX_ROOM_MESSAGES = 50;

const VALID_SCREENS = new Set<OnlineScreenState>(['auth', 'title', 'garage', 'track_wait', 'playing', 'paused', 'podium']);
const ALLOWED_ADMIN_TROLL_ACTIONS = new Set<TrollActionType>([
  'freeze',
  'yeet',
  'reverse',
  'tiny',
  'giant',
  'emp_storm',
]);

function isMutedPlayer(socketId: string, uid: string | null): boolean {
  return mutedSockets.has(socketId) || (uid !== null && mutedUids.has(uid));
}

function getOnlineSnapshot(): OnlinePlayerInfo[] {
  const list: OnlinePlayerInfo[] = [];
  for (const p of onlinePlayers.values()) {
    const rid = socketRoomMap.get(p.socketId) ?? p.roomId;
    const room = rid ? rooms.get(rid) : undefined;
    const roomPlayer = room?.players.get(p.socketId);
    list.push({
      ...p,
      roomId: room ? room.roomId : null,
      roomStatus: room ? room.status : null,
      isHost: Boolean(roomPlayer?.isHost),
      isMuted: isMutedPlayer(p.socketId, p.uid),
    });
  }
  return list.sort((a, b) => {
    if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
    if ((a.screen === 'playing') !== (b.screen === 'playing')) return a.screen === 'playing' ? -1 : 1;
    return a.connectedAt - b.connectedAt;
  });
}

function toPublicSnapshot(snapshot: OnlinePlayerInfo[]): PublicOnlinePlayer[] {
  return snapshot.map((p) => ({
    socketId: p.socketId,
    playerName: p.playerName,
    roomId: p.roomId,
    roomStatus: p.roomStatus,
    screen: p.screen,
    carModel: p.carModel,
    paintColor: p.paintColor,
    wins: p.wins,
    isHost: p.isHost,
    isAdmin: p.isAdmin,
    connectedAt: p.connectedAt,
  }));
}

let directoryBroadcastTimer: ReturnType<typeof setTimeout> | null = null;

function flushDirectoryBroadcast(io: Server): void {
  if (directoryBroadcastTimer !== null) {
    clearTimeout(directoryBroadcastTimer);
    directoryBroadcastTimer = null;
  }
  const snapshot = getOnlineSnapshot();
  const publicPlayers = toPublicSnapshot(snapshot);
  io.emit('presence:directory', { players: publicPlayers });

  const adminPayload = {
    players: snapshot,
    bannedCount: bannedUids.size,
  };
  for (const [sockId, info] of onlinePlayers.entries()) {
    if (info.isAdmin) {
      io.to(sockId).emit('admin:players_list', adminPayload);
    }
  }
}

function broadcastAdminDirectory(io: Server, immediate = false): void {
  if (immediate) {
    flushDirectoryBroadcast(io);
    return;
  }
  if (directoryBroadcastTimer !== null) return;
  directoryBroadcastTimer = setTimeout(() => {
    flushDirectoryBroadcast(io);
  }, 60);
}

const BOT_NAMES = ['KAIRO-X', 'NOVA-7', 'VALKYRIE', 'APEX-BOT', 'PHANTOM-Z', 'VOLT-9', 'TITAN-V'];
const BOT_COLORS = ['#ff3b5c', '#00e5ff', '#ffb800', '#a855f7', '#10b981', '#facc15', '#38bdf8'];
const BOT_MODELS: CarModelId[] = ['interceptor', 'phantom', 'volt', 'valkyrie', 'titan', 'kurogane', 'blockster', 'nebula'];

function pushRoomMessage(room: RoomData, msg: ChatMessage): void {
  room.messages.push(msg);
  if (room.messages.length > MAX_ROOM_MESSAGES) {
    room.messages.splice(0, room.messages.length - MAX_ROOM_MESSAGES);
  }
}

function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getOrCreateRoom(roomId: string): RoomData {
  const cleanId = (roomId || 'APEX-1').toUpperCase().slice(0, 16);
  let room = rooms.get(cleanId);
  if (!room) {
    room = {
      roomId: cleanId,
      status: 'waiting',
      hostId: null,
      mapId: sanitizeMapId(arena.mapId),
      mode: arena.mode,
      aiDifficulty: arena.aiDifficulty,
      cupState: null,
      cupRoundSubmitted: null,
      players: new Map(),
      racers: new Map(),
      activeRoster: [],
      itemCooldowns: new Map(),
      messages: [],
      raceStartTime: 0,
      podium: [],
    };
    rooms.set(cleanId, room);
  }
  return room;
}

function serializeLobby(room: RoomData): LobbyRoomState {
  return {
    roomId: room.roomId,
    status: room.status,
    hostId: room.hostId,
    mapId: sanitizeMapId(room.mapId),
    mode: room.mode,
    aiDifficulty: room.aiDifficulty,
    cupState: room.cupState,
    players: Array.from(room.players.values()).sort((a, b) => a.gridSlot - b.gridSlot),
  };
}

function serializeArenaState(): ArenaStatePayload {
  const activeRoom = arena.activeRoomId ? rooms.get(arena.activeRoomId) : undefined;
  const { mapVotes, playerMapVotes, totalMapVotes } = computeMapVoteSummary();
  return {
    phase: arena.phase,
    activeRoomId: arena.activeRoomId,
    mapId: sanitizeMapId(arena.mapId),
    mode: arena.mode,
    aiDifficulty: arena.aiDifficulty,
    cupState: arena.cupState,
    activeRacersCount: activeRoom?.activeRoster.length ?? 0,
    activeHumanIds: Array.from(arena.activeHumanIds),
    raceStartedAt: arena.raceStartedAt,
    joinWindowEndsAt: arena.joinWindowEndsAt,
    joinWindowDurationMs: JOIN_WINDOW_DURATION_MS,
    serverNow: Date.now(),
    nextRaceRoster: Array.from(arena.nextRaceRoster.values()),
    mapVotes,
    playerMapVotes,
    totalMapVotes,
  };
}

function clearArenaTimers(): void {
  if (arena.joinTimer !== null) {
    clearTimeout(arena.joinTimer);
    arena.joinTimer = null;
  }
  if (arena.finishGraceTimer !== null) {
    clearTimeout(arena.finishGraceTimer);
    arena.finishGraceTimer = null;
  }
  if (arena.safetyCapTimer !== null) {
    clearTimeout(arena.safetyCapTimer);
    arena.safetyCapTimer = null;
  }
}

function broadcastArenaState(io: Server): void {
  io.emit('arena:state', serializeArenaState());
}

function reassignGridSlots(room: RoomData): void {
  let slot = 0;
  for (const player of room.players.values()) {
    player.gridSlot = slot++;
  }
}

function leaveTrackWait(io: Server, targetSocketId: string): void {
  const targetSocket = io.sockets.sockets.get(targetSocketId);
  targetSocket?.leave(TRACK_WAIT_ROOM);
  if (trackWaiters.delete(targetSocketId)) {
    io.to(TRACK_WAIT_ROOM).emit('wait:player_left', { id: targetSocketId });
  }
}

function removeSocketFromCurrentRoom(
  io: Server,
  targetSocketId: string,
  systemNotice?: (departingName: string, room: RoomData) => string | null,
): { roomId: string; departingName: string } | null {
  const roomId = socketRoomMap.get(targetSocketId);
  if (!roomId) return null;
  socketRoomMap.delete(targetSocketId);

  const targetSocket = io.sockets.sockets.get(targetSocketId);
  targetSocket?.leave(roomId);

  const onlineEntry = onlinePlayers.get(targetSocketId);
  if (onlineEntry) {
    onlineEntry.roomId = null;
    onlineEntry.roomStatus = null;
    onlineEntry.isHost = false;
  }

  const room = rooms.get(roomId);
  if (!room) return null;
  const departing = room.players.get(targetSocketId);
  room.players.delete(targetSocketId);
  room.racers.delete(targetSocketId);

  const wasHost = room.hostId === targetSocketId;
  if (wasHost) {
    const nextHost = room.players.keys().next().value ?? null;
    room.hostId = nextHost;
    if (nextHost) {
      const hp = room.players.get(nextHost);
      if (hp) hp.isHost = true;
    }
  }

  if (room.players.size === 0) {
    rooms.delete(roomId);
  } else {
    reassignGridSlots(room);
    io.to(roomId).emit('lobby:state', serializeLobby(room));
    io.to(roomId).emit('race:player_left', { id: targetSocketId });
    if (departing && systemNotice) {
      const text = systemNotice(departing.name, room);
      if (text) {
        const msg: ChatMessage = {
          id: makeMessageId(),
          roomId: room.roomId,
          senderId: 'system',
          senderName: 'System',
          senderColor: '#94a3b8',
          text,
          timestamp: Date.now(),
          isSystem: true,
        };
        pushRoomMessage(room, msg);
        io.to(roomId).emit('chat:message', msg);
      }
    }
    if (wasHost && room.hostId) {
      io.to(roomId).emit('race:host_changed', { hostId: room.hostId });
    }
  }

  return { roomId, departingName: departing?.name ?? 'RACER' };
}

function openJoinWindow(io: Server, reasonText?: string): void {
  if (arena.phase === 'joining') {
    broadcastArenaState(io);
    return;
  }
  clearArenaTimers();

  if (arena.activeRoomId) {
    const oldRoom = rooms.get(arena.activeRoomId);
    if (oldRoom) {
      oldRoom.status = 'finished';
      io.to(oldRoom.roomId).emit('lobby:state', serializeLobby(oldRoom));
      for (const pid of oldRoom.players.keys()) {
        const pInfo = onlinePlayers.get(pid);
        if (pInfo) pInfo.roomStatus = 'finished';
      }
    }
  }

  arena.phase = 'joining';
  arena.activeHumanIds.clear();
  arena.finishedHumanIds.clear();
  arena.spectatorIds.clear();
  arena.raceStartedAt = null;
  arena.joinWindowEndsAt = Date.now() + JOIN_WINDOW_DURATION_MS;
  arena.nextRaceRoster.clear();
  arena.mapVotes.clear();

  arena.joinTimer = setTimeout(() => {
    finalizeJoinWindow(io);
  }, JOIN_WINDOW_DURATION_MS);

  broadcastArenaState(io);
  broadcastAdminDirectory(io);
  io.emit('arena:notice', {
    text: reasonText || 'Race finished! Vote for the next map & join within 45 seconds.',
    tone: 'info',
  });
}

function startGlobalRoomRace(
  io: Server,
  room: RoomData,
  spectatorIds: string[] = [],
  mapIdOverride?: TrackMapId,
  cupContinuation?: CupStatePayload | null,
  skipWaiterIds?: Set<string>,
): boolean {
  if (arena.phase === 'racing') {
    return false;
  }

  clearArenaTimers();
  let chosenMap = mapIdOverride ? sanitizeMapId(mapIdOverride) : resolveLeadingVotedMap(true);
  if (room.mode === 'cup') {
    if (cupContinuation) {
      room.cupState = cupContinuation;
      chosenMap = sanitizeMapId(cupContinuation.mapOrder[cupContinuation.round - 1] ?? chosenMap);
    } else {
      const rest = getPlayableMapIds().filter((id) => id !== chosenMap);
      const mapOrder: TrackMapId[] = [chosenMap, rest[0] ?? 'glacier', rest[1] ?? 'foundry'];
      room.cupState = {
        active: true,
        round: 1,
        totalRounds: 3,
        mapOrder,
        standings: [],
      };
      room.cupRoundSubmitted = null;
    }
    arena.cupState = room.cupState;
  } else {
    room.cupState = null;
    room.cupRoundSubmitted = null;
    arena.cupState = null;
  }

  arena.mapId = chosenMap;
  room.mapId = chosenMap;
  arena.mapVotes.clear();

  const spectatorSet = new Set(spectatorIds);
  room.status = 'racing';
  room.racers.clear();
  room.itemCooldowns.clear();
  room.podium = [];
  const countdownMs = 3400;
  room.raceStartTime = Date.now() + countdownMs;

  const humanList = Array.from(room.players.values())
    .filter((p) => !spectatorSet.has(p.id) && !skipWaiterIds?.has(p.id))
    .slice(0, MAX_ROOM_PLAYERS);
  const roster: LobbyPlayer[] = humanList.map((p, idx) => ({
    ...p,
    carModel: sanitizeCarModelServer(p.carModel, Boolean(p.isAdmin)),
    gridSlot: idx,
  }));

  if (room.mode !== 'time_trial') {
    let botIndex = 0;
    while (roster.length < MAX_ROOM_PLAYERS) {
      const slot = roster.length;
      roster.push({
        id: `bot-${slot}`,
        name: BOT_NAMES[botIndex % BOT_NAMES.length],
        isBot: true,
        isHost: false,
        gridSlot: slot,
        carModel: BOT_MODELS[botIndex % BOT_MODELS.length],
        paintColor: BOT_COLORS[(botIndex + 1) % BOT_COLORS.length],
        upgrades: {
          engine: room.aiDifficulty === 'ace' ? 4 : room.aiDifficulty === 'pro' ? 2 + (botIndex % 2) : 1,
          turbo: room.aiDifficulty === 'ace' ? 4 : 1 + ((botIndex + 1) % 3),
          handling: room.aiDifficulty === 'ace' ? 4 : 2,
          armor: 1 + (botIndex % 2),
        },
      });
      botIndex++;
    }
  }

  room.activeRoster = roster;

  arena.phase = 'racing';
  arena.activeRoomId = room.roomId;
  arena.activeHumanIds = new Set(humanList.map((p) => p.id));
  arena.finishedHumanIds.clear();
  arena.spectatorIds = new Set(spectatorIds);
  arena.raceStartedAt = Date.now();
  arena.joinWindowEndsAt = null;
  arena.nextRaceRoster.clear();

  const notifiedPlayerIds: string[] = [];
  for (const pid of Array.from(room.players.keys())) {
    if (skipWaiterIds?.has(pid)) {
      continue;
    }
    leaveTrackWait(io, pid);
    const pInfo = onlinePlayers.get(pid);
    if (pInfo) pInfo.roomStatus = 'racing';
    notifiedPlayerIds.push(pid);
  }

  arena.safetyCapTimer = setTimeout(() => {
    if (arena.phase === 'racing') {
      if (arena.activeRoomId) {
        io.to(arena.activeRoomId).emit('race:force_ended', { byName: 'Race Control' });
      }
      openJoinWindow(io, 'Time limit reached! 45-second join window is open for the next race.');
    }
  }, MAX_RACE_DURATION_MS);

  const raceStartPayload = {
    roomId: room.roomId,
    hostId: room.hostId,
    mapId: chosenMap,
    mode: room.mode,
    aiDifficulty: room.aiDifficulty,
    cupState: room.cupState,
    startTime: room.raceStartTime,
    countdownMs,
    racers: roster,
    spectatorIds,
  };
  if (skipWaiterIds && skipWaiterIds.size > 0) {
    for (const pid of notifiedPlayerIds) {
      io.to(pid).emit('race:started', raceStartPayload);
    }
  } else {
    io.to(room.roomId).emit('race:started', raceStartPayload);
  }
  io.to(room.roomId).emit('lobby:state', serializeLobby(room));
  broadcastArenaState(io);
  broadcastAdminDirectory(io);
  return true;
}

function finalizeJoinWindow(io: Server): void {
  arena.joinTimer = null;
  arena.joinWindowEndsAt = null;

  const winningMap = resolveLeadingVotedMap(true);
  arena.mapId = winningMap;
  arena.mapVotes.clear();

  const enrolled = Array.from(arena.nextRaceRoster.values()).filter((p) =>
    io.sockets.sockets.has(p.socketId),
  );
  arena.nextRaceRoster.clear();

  if (enrolled.length === 0) {
    if (arena.activeRoomId) {
      const oldRoom = rooms.get(arena.activeRoomId);
      if (oldRoom && oldRoom.status !== 'waiting') {
        oldRoom.status = 'waiting';
        io.to(oldRoom.roomId).emit('lobby:state', serializeLobby(oldRoom));
      }
    }
    arena.phase = 'idle';
    arena.activeRoomId = null;
    arena.raceStartedAt = null;
    broadcastArenaState(io);
    broadcastAdminDirectory(io);
    return;
  }

  const targetRoomId = arena.activeRoomId && rooms.has(arena.activeRoomId) ? arena.activeRoomId : 'APEX-1';
  const targetRoom = getOrCreateRoom(targetRoomId);
  targetRoom.mapId = winningMap;
  targetRoom.mode = arena.mode;
  targetRoom.aiDifficulty = arena.aiDifficulty;

  // Move any enrolled sockets from other rooms into the shared race room so they race together
  for (const participant of enrolled.slice(0, MAX_ROOM_PLAYERS)) {
    const existingRoomId = socketRoomMap.get(participant.socketId);
    if (existingRoomId && existingRoomId !== targetRoom.roomId) {
      removeSocketFromCurrentRoom(io, participant.socketId);
    }
    const targetSocket = io.sockets.sockets.get(participant.socketId);
    if (!targetSocket) continue;
    socketRoomMap.set(participant.socketId, targetRoom.roomId);
    targetSocket.join(targetRoom.roomId);

    const existingPlayer = targetRoom.players.get(participant.socketId);
    const isHost = targetRoom.hostId === participant.socketId || targetRoom.players.size === 0;
    if (isHost) targetRoom.hostId = participant.socketId;

    const lobbyPlayer: LobbyPlayer = {
      id: participant.socketId,
      name: participant.playerName,
      isBot: false,
      isHost,
      isAdmin: participant.isAdmin ?? existingPlayer?.isAdmin,
      gridSlot: targetRoom.players.size,
      carModel: participant.carModel,
      paintColor: participant.paintColor,
      upgrades: participant.upgrades,
      tuning: participant.tuning,
      customization: participant.customization,
    };
    targetRoom.players.set(participant.socketId, lobbyPlayer);
    const onlineEntry = onlinePlayers.get(participant.socketId);
    if (onlineEntry) {
      onlineEntry.roomId = targetRoom.roomId;
      onlineEntry.roomStatus = targetRoom.status;
      onlineEntry.isHost = isHost;
    }
  }

  // Keep enrolled players first on the grid; leave players driving in Track Wait undisturbed
  const enrolledIds = enrolled.slice(0, MAX_ROOM_PLAYERS).map((e) => e.socketId);
  const skipWaiterIds = new Set(
    Array.from(targetRoom.players.keys()).filter(
      (pid) =>
        !enrolledIds.includes(pid) &&
        (trackWaiters.has(pid) || onlinePlayers.get(pid)?.screen === 'track_wait'),
    ),
  );
  const spectatorIds = Array.from(targetRoom.players.keys()).filter(
    (pid) => !enrolledIds.includes(pid) && !skipWaiterIds.has(pid),
  );
  reassignGridSlots(targetRoom);

  arena.phase = 'idle';
  startGlobalRoomRace(io, targetRoom, spectatorIds, winningMap, null, skipWaiterIds);
}

function handleActiveRacePlayerDeparture(io: Server, departedSocketId: string): void {
  const removedVote = arena.mapVotes.delete(departedSocketId);
  arena.nextRaceRoster.delete(departedSocketId);
  const hadActive = arena.activeHumanIds.delete(departedSocketId);
  arena.finishedHumanIds.delete(departedSocketId);
  const hadSpectator = arena.spectatorIds.delete(departedSocketId);

  if (arena.phase !== 'racing') {
    if (removedVote) {
      arena.mapId = resolveLeadingVotedMap(false);
    }
    if (arena.phase === 'joining' || removedVote) {
      broadcastArenaState(io);
    }
    return;
  }

  if (!hadActive && !hadSpectator) return;

  if (arena.activeHumanIds.size === 0 && arena.spectatorIds.size === 0) {
    openJoinWindow(io, 'Active race ended! 45-second join window is open for the next race.');
    return;
  }

  if (arena.activeHumanIds.size > 0 && arena.finishedHumanIds.size >= arena.activeHumanIds.size) {
    openJoinWindow(io);
    return;
  }

  broadcastArenaState(io);
}

export async function startServer(options: { port?: number; serveFrontend?: boolean } = {}) {
  const port = options.port ?? PORT;
  const serveFrontend = options.serveFrontend ?? true;
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      roomId: r.roomId,
      status: r.status,
      playerCount: r.players.size,
    }));
    res.json({ rooms: list });
  });

  app.get('/api/network-info', (_req, res) => {
    const lanIps: string[] = [];
    const nets = os.networkInterfaces();
    for (const addrs of Object.values(nets)) {
      for (const addr of addrs ?? []) {
        if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
          lanIps.push(addr.address);
        }
      }
    }
    res.json({ port, lanIps });
  });

  app.get('/api/connection-status', (_req, res) => {
    res.json({
      allowed: true,
      byName: null,
    });
  });

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'],
    allowUpgrades: true,
    pingTimeout: 25000,
    pingInterval: 10000,
    maxHttpBufferSize: 16384,
  });

  io.on('connection', (socket) => {
    let lastChatAt = 0;
    let lastRaceStateAt = 0;
    const weaponCooldowns = new Map<string, number>();
    const weaponAllowed = (kind: string, cooldownMs: number): boolean => {
      const now = Date.now();
      if (now - (weaponCooldowns.get(kind) ?? 0) < cooldownMs) return false;
      weaponCooldowns.set(kind, now);
      return true;
    };
    const racingRoom = (): RoomData | null => {
      const rid = socketRoomMap.get(socket.id);
      if (!rid) return null;
      const room = rooms.get(rid);
      if (!room || room.status !== 'racing') return null;
      if (!arena.activeHumanIds.has(socket.id) && room.hostId !== socket.id) return null;
      return room;
    };
    const chatQueue: Array<{ roomId: string; playerName: string; playerColor: string; text: string }> = [];
    let chatFlushTimer: ReturnType<typeof setTimeout> | null = null;
    let lastChatSentAt = 0;

    const flushChatQueue = () => {
      chatFlushTimer = null;
      const next = chatQueue.shift();
      if (next) {
        const room = rooms.get(next.roomId);
        if (room) {
          const msg: ChatMessage = {
            id: makeMessageId(),
            roomId: room.roomId,
            senderId: socket.id,
            senderName: next.playerName,
            senderColor: next.playerColor,
            text: next.text,
            timestamp: Date.now(),
          };
          pushRoomMessage(room, msg);
          io.to(room.roomId).emit('chat:message', msg);
        }
        lastChatSentAt = Date.now();
      }
      if (chatQueue.length > 0) {
        const wait = Math.max(0, 320 - (Date.now() - lastChatSentAt));
        chatFlushTimer = setTimeout(flushChatQueue, wait);
      }
    };

    const clearChatQueue = () => {
      if (chatFlushTimer !== null) {
        clearTimeout(chatFlushTimer);
        chatFlushTimer = null;
      }
      chatQueue.length = 0;
    };

    // Every socket handler goes through this guard. A malformed payload is
    // replaced with an empty object, and sync or async handler errors are
    // caught so a bad packet cannot crash the server process.
    const on = (event: string, handler: (...args: any[]) => unknown): void => {
      socket.on(event, (...args: unknown[]) => {
        let callArgs = args;
        if (event !== 'disconnect') {
          const first = args.length > 0 ? args[0] : {};
          callArgs = [isRecord(first) ? first : {}, ...args.slice(1)];
        }
        try {
          const result = handler(...callArgs);
          if (result && typeof (result as Promise<unknown>).then === 'function') {
            (result as Promise<unknown>).then(undefined, (error) => {
              handleSocketError(socket.id, event, error);
            });
          }
        } catch (error) {
          handleSocketError(socket.id, event, error);
        }
      });
    };

    onlinePlayers.set(socket.id, {
      socketId: socket.id,
      uid: null,
      email: null,
      playerName: 'CONNECTING',
      roomId: null,
      roomStatus: null,
      screen: 'auth',
      carModel: 'viper',
      paintColor: '#ff3b5c',
      coins: 0,
      wins: 0,
      isHost: false,
      isAdmin: false,
      isMuted: mutedSockets.has(socket.id),
      connectedAt: Date.now(),
    });
    socket.emit('arena:state', serializeArenaState());
    broadcastAdminDirectory(io, true);

    on('presence:request_directory', () => {
      const snapshot = getOnlineSnapshot();
      socket.emit('presence:directory', { players: toPublicSnapshot(snapshot) });
    });

    const isSenderAdmin = (): boolean => {
      if (onlinePlayers.get(socket.id)?.isAdmin) return true;
      const rid = socketRoomMap.get(socket.id);
      if (!rid) return false;
      return Boolean(rooms.get(rid)?.players.get(socket.id)?.isAdmin);
    };

    const getSenderName = (): string => {
      const rid = socketRoomMap.get(socket.id);
      const roomPlayer = rid ? rooms.get(rid)?.players.get(socket.id) : undefined;
      return roomPlayer?.name ?? onlinePlayers.get(socket.id)?.playerName ?? 'Admin';
    };

    let presenceSyncSeq = 0;
    on(
      'presence:sync',
      async (payload: {
        idToken?: string | null;
        playerName?: string;
        screen?: OnlineScreenState;
        carModel?: CarModelId;
        paintColor?: string;
        coins?: number;
        wins?: number;
      }) => {
        const entry = onlinePlayers.get(socket.id);
        if (!entry) return;
        const syncSeq = ++presenceSyncSeq;
        const identity = await verifyFirebaseIdToken(payload?.idToken);
        // A newer sync superseded this one while the token was verifying.
        if (syncSeq !== presenceSyncSeq || !onlinePlayers.has(socket.id)) return;

        const cleanUid = identity?.uid ?? null;
        if (cleanUid && bannedUids.has(cleanUid)) {
          socket.emit('admin:banned', { byName: 'Admin' });
          socket.disconnect(true);
          return;
        }

        const cleanName = (typeof payload?.playerName === 'string' && payload.playerName ? payload.playerName : entry.playerName || 'RACER')
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 14) || 'RACER';
        const nextScreen: OnlineScreenState =
          payload?.screen && VALID_SCREENS.has(payload.screen) ? payload.screen : entry.screen;

        entry.uid = cleanUid;
        entry.email = identity?.email ?? null;
        entry.playerName = cleanName;
        entry.screen = nextScreen;
        if (payload?.carModel) entry.carModel = sanitizeCarModelServer(payload.carModel, identity?.isAdmin === true);
        if (typeof payload?.paintColor === 'string') entry.paintColor = payload.paintColor.slice(0, 16);
        if (typeof payload?.coins === 'number' && Number.isFinite(payload.coins)) {
          entry.coins = Math.min(100_000_000, Math.max(0, Math.floor(payload.coins)));
        }
        if (typeof payload?.wins === 'number' && Number.isFinite(payload.wins)) {
          entry.wins = Math.min(1_000_000, Math.max(0, Math.floor(payload.wins)));
        }
        entry.isAdmin = identity?.isAdmin === true;
        entry.isMuted = isMutedPlayer(socket.id, cleanUid);

        const rid = socketRoomMap.get(socket.id);
        if (rid) {
          const room = rooms.get(rid);
          const roomPlayer = room?.players.get(socket.id);
          if (roomPlayer && room) {
            roomPlayer.name = cleanName;
            roomPlayer.isAdmin = entry.isAdmin;
            io.to(room.roomId).emit('lobby:state', serializeLobby(room));
          }
        }

        broadcastAdminDirectory(io);
      },
    );

    on(
      'lobby:join',
      (payload: {
        roomId?: string;
        playerName?: string;
        carModel?: CarModelId;
        paintColor?: string;
        upgrades?: UpgradeLevels;
        tuning?: TuningConfig;
        customization?: PlayerCustomization;
      }) => {
        if (!isRecord(payload)) return;
        const entry = onlinePlayers.get(socket.id);
        if (entry?.uid && bannedUids.has(entry.uid)) {
          socket.emit('admin:banned', { byName: 'Admin' });
          socket.disconnect(true);
          return;
        }

        removeSocketFromCurrentRoom(io, socket.id);

        let targetRoomId = cleanShortString(payload.roomId, 'APEX-1', 16).toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'APEX-1';
        let room = getOrCreateRoom(targetRoomId);
        // Never disrupt a full 7-player room; route overflow joiners into a separate room
        if (room.players.size >= MAX_ROOM_PLAYERS) {
          let suffix = 2;
          while (
            rooms.has(`${targetRoomId.slice(0, 12)}-${suffix}`) &&
            (rooms.get(`${targetRoomId.slice(0, 12)}-${suffix}`)?.players.size ?? 0) >= MAX_ROOM_PLAYERS
          ) {
            suffix++;
          }
          targetRoomId = `${targetRoomId.slice(0, 12)}-${suffix}`;
          room = getOrCreateRoom(targetRoomId);
        }

        socketRoomMap.set(socket.id, room.roomId);
        socket.join(room.roomId);

        const isHost = room.players.size === 0 || room.hostId === null;
        if (isHost) room.hostId = socket.id;

        const cleanName = cleanShortString(payload.playerName, 'RACER', 14);
        const playerIsAdmin = entry?.isAdmin === true;
        const player: LobbyPlayer = {
          id: socket.id,
          name: cleanName,
          isBot: false,
          isHost,
          isAdmin: playerIsAdmin,
          gridSlot: room.players.size,
          carModel: sanitizeCarModelServer(payload.carModel, playerIsAdmin),
          paintColor: sanitizePaintColor(payload.paintColor),
          upgrades: sanitizeUpgrades(payload.upgrades),
          tuning: sanitizeTuning(payload.tuning),
          customization: sanitizeCustomization(payload.customization),
        };

        room.players.set(socket.id, player);
        if (entry) {
          entry.playerName = cleanName;
          entry.isAdmin = Boolean(player.isAdmin);
          entry.carModel = player.carModel;
          entry.paintColor = player.paintColor;
          entry.roomId = room.roomId;
          entry.roomStatus = room.status;
          entry.isHost = isHost;
        }

        reassignGridSlots(room);
        io.to(room.roomId).emit('lobby:state', serializeLobby(room));
        broadcastAdminDirectory(io);

        const joinMsg: ChatMessage = {
          id: makeMessageId(),
          roomId: room.roomId,
          senderId: 'system',
          senderName: 'System',
          senderColor: '#38bdf8',
          text: `${player.name} joined ${room.roomId}`,
          timestamp: Date.now(),
          isSystem: true,
        };
        pushRoomMessage(room, joinMsg);
        socket.emit('chat:history', { roomId: room.roomId, messages: room.messages });
        socket.to(room.roomId).emit('chat:message', joinMsg);
      },
    );

    on('chat:send', (payload: { text?: string }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      const player = room.players.get(socket.id);
      if (!player) return;

      const onlineEntry = onlinePlayers.get(socket.id);
      if (isMutedPlayer(socket.id, onlineEntry?.uid ?? null)) {
        socket.emit('chat:message', {
          id: makeMessageId(),
          roomId: room.roomId,
          senderId: 'system',
          senderName: 'Admin',
          senderColor: '#f59e0b',
          text: 'Your chat privileges are currently muted by an admin.',
          timestamp: Date.now(),
          isSystem: true,
        });
        return;
      }

      const cleanText = String(payload?.text ?? '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 160);
      if (!cleanText) return;
      // Queue rapid messages and flush one every 320 ms instead of dropping
      // anything sent inside the throttle window. Cap the queue against spam.
      if (chatQueue.length >= 10) return;
      chatQueue.push({
        roomId: room.roomId,
        playerName: player.name,
        playerColor: player.paintColor,
        text: cleanText,
      });
      if (chatFlushTimer === null) {
        const wait = Math.max(0, 320 - (Date.now() - lastChatSentAt));
        if (wait > 0) {
          chatFlushTimer = setTimeout(flushChatQueue, wait);
        } else {
          flushChatQueue();
        }
      }
    });

    on(
      'lobby:update_car',
      (payload: {
        carModel: CarModelId;
        paintColor: string;
        upgrades: UpgradeLevels;
        tuning?: TuningConfig;
        customization?: PlayerCustomization;
        playerName?: string;
      }) => {
        if (!isRecord(payload)) return;
        const entry = onlinePlayers.get(socket.id);
        const senderName = typeof payload.playerName === 'string' && payload.playerName ? payload.playerName.slice(0, 14) : entry?.playerName;
        const senderIsAdmin = entry?.isAdmin === true;
        const safeCarModel = sanitizeCarModelServer(payload.carModel, senderIsAdmin);
        const safePaint = sanitizePaintColor(payload.paintColor);
        const safeUpgrades = sanitizeUpgrades(payload.upgrades);
        if (entry) {
          entry.carModel = safeCarModel;
          entry.paintColor = sanitizePaintColor(payload.paintColor);
          if (payload.playerName) {
            entry.playerName = cleanShortString(payload.playerName, entry.playerName, 14);
            entry.isAdmin = senderIsAdmin;
          }
        }

        const queued = arena.nextRaceRoster.get(socket.id);
        if (queued) {
          queued.carModel = safeCarModel;
          queued.paintColor = sanitizePaintColor(payload.paintColor);
          queued.upgrades = sanitizeUpgrades(payload.upgrades);
          if (payload.tuning) queued.tuning = sanitizeTuning(payload.tuning);
          if (payload.customization) queued.customization = sanitizeCustomization(payload.customization);
          if (payload.playerName) {
            queued.playerName = cleanShortString(payload.playerName, queued.playerName, 14);
            queued.isAdmin = entry?.isAdmin === true;
          }
          broadcastArenaState(io);
        }

        const joinedRoomId = socketRoomMap.get(socket.id);
        if (!joinedRoomId) {
          broadcastAdminDirectory(io);
          return;
        }
        const room = rooms.get(joinedRoomId);
        if (!room) return;
        const player = room.players.get(socket.id);
        if (!player) return;
        player.carModel = safeCarModel;
        player.paintColor = sanitizePaintColor(payload.paintColor);
        player.upgrades = sanitizeUpgrades(payload.upgrades);
        if (payload.tuning) player.tuning = sanitizeTuning(payload.tuning);
        if (payload.customization) player.customization = sanitizeCustomization(payload.customization);
        if (payload.playerName) {
          player.name = cleanShortString(payload.playerName, player.name, 14);
          player.isAdmin = entry?.isAdmin === true;
        }
        io.to(room.roomId).emit('lobby:state', serializeLobby(room));
        broadcastAdminDirectory(io);
      },
    );

    const launchRoomRace = (room: RoomData, spectatorIds: string[] = [], mapIdOverride?: TrackMapId) => {
      if (arena.phase === 'racing') {
        socket.emit('arena:notice', {
          text: 'Only 1 race can run at a time. Wait for the active race to finish.',
          tone: 'warning',
        });
        return;
      }
      startGlobalRoomRace(io, room, spectatorIds, mapIdOverride);
    };

    const handleMapVote = (payload?: { mapId?: string }) => {
      if (arena.phase === 'racing') {
        socket.emit('arena:notice', {
          text: 'Map voting is locked while a race is active. Vote once the race finishes!',
          tone: 'warning',
        });
        return;
      }
      if (payload?.mapId === 'christmas' && !isChristmasReleasedServer() && !isSenderAdmin()) {
        socket.emit('arena:notice', {
          text: 'North Pole Express GP unlocks when the Christmas countdown hits 00:00:00!',
          tone: 'warning',
        });
        return;
      }
      const votedMap = sanitizeMapId(payload?.mapId, isSenderAdmin());
      arena.mapVotes.set(socket.id, votedMap);
      const leadingMap = resolveLeadingVotedMap(false);
      arena.mapId = leadingMap;
      for (const room of rooms.values()) {
        if (room.status !== 'racing') {
          room.mapId = leadingMap;
        }
      }
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (joinedRoomId) {
        const room = rooms.get(joinedRoomId);
        if (room) {
          io.to(room.roomId).emit('lobby:state', serializeLobby(room));
        }
      }
      broadcastArenaState(io);
    };

    on('arena:vote_map', handleMapVote);
    on('arena:set_map', handleMapVote);

    on('arena:set_mode', (payload?: { mode?: string; aiDifficulty?: string }) => {
      if (arena.phase === 'racing') return;
      const modeRoomId = socketRoomMap.get(socket.id);
      const modeRoom = modeRoomId ? rooms.get(modeRoomId) : undefined;
      if (!isSenderAdmin() && (!modeRoom || modeRoom.hostId !== socket.id)) return;
      if (payload?.mode) {
        arena.mode = sanitizeMode(payload.mode);
      }
      if (payload?.aiDifficulty) {
        arena.aiDifficulty = sanitizeDifficulty(payload.aiDifficulty);
      }
      for (const room of rooms.values()) {
        if (room.status !== 'racing') {
          room.mode = arena.mode;
          room.aiDifficulty = arena.aiDifficulty;
          io.to(room.roomId).emit('lobby:state', serializeLobby(room));
        }
      }
      broadcastArenaState(io);
    });

    on(
      'arena:join_next',
      (payload?: {
        playerName?: string;
        carModel?: CarModelId;
        paintColor?: string;
        upgrades?: UpgradeLevels;
        tuning?: TuningConfig;
        customization?: PlayerCustomization;
      }) => {
        if (arena.phase === 'racing') {
          socket.emit('arena:notice', {
            text: 'A race is still running. Wait until it finishes, then you have 45 seconds to join.',
            tone: 'warning',
          });
          return;
        }
        if (arena.phase !== 'joining') {
          socket.emit('arena:notice', {
            text: 'No post-race join window is active right now — vote for a map & launch a race!',
            tone: 'info',
          });
          return;
        }
        if (!arena.nextRaceRoster.has(socket.id) && arena.nextRaceRoster.size >= MAX_ROOM_PLAYERS) {
          socket.emit('arena:notice', {
            text: `Next race grid is full (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS} human racers).`,
            tone: 'warning',
          });
          return;
        }

        const entry = onlinePlayers.get(socket.id);
        const joinedRoomId = socketRoomMap.get(socket.id);
        const roomPlayer = joinedRoomId ? rooms.get(joinedRoomId)?.players.get(socket.id) : undefined;
        const cleanName = cleanShortString(payload?.playerName, roomPlayer?.name || entry?.playerName || 'RACER', 14);
        const racerIsAdmin = entry?.isAdmin === true;

        arena.nextRaceRoster.set(socket.id, {
          socketId: socket.id,
          playerName: cleanName,
          carModel: sanitizeCarModelServer(payload?.carModel || roomPlayer?.carModel || entry?.carModel, racerIsAdmin),
          paintColor: sanitizePaintColor(payload?.paintColor || roomPlayer?.paintColor || entry?.paintColor),
          upgrades: sanitizeUpgrades(payload?.upgrades || roomPlayer?.upgrades),
          tuning: sanitizeTuning(payload?.tuning || roomPlayer?.tuning),
          customization: sanitizeCustomization(payload?.customization || roomPlayer?.customization),
          isAdmin: racerIsAdmin,
        });
        broadcastArenaState(io);
      },
    );

    on('arena:leave_next', () => {
      if (arena.nextRaceRoster.delete(socket.id)) {
        broadcastArenaState(io);
      }
    });

    on('race:start', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (arena.phase === 'racing') {
        socket.emit('arena:notice', {
          text: 'Only 1 race can be started at a time. Wait for the current race to finish!',
          tone: 'warning',
        });
        return;
      }
      if (arena.phase === 'joining') {
        socket.emit('arena:notice', {
          text: '45-second join window active! Vote for the map & click "Join Next Race".',
          tone: 'info',
        });
        return;
      }
      if (arena.mapVotes.size === 0) {
        socket.emit('arena:notice', {
          text: 'Vote for a circuit map first before launching the race!',
          tone: 'warning',
        });
        return;
      }
      const sender = room.players.get(socket.id);
      const allowed = room.hostId === socket.id || room.players.size <= 1 || Boolean(sender?.isAdmin);
      if (!allowed) {
        socket.emit('arena:notice', {
          text: 'Only the room host can start the race. Wait for the host to launch the race.',
          tone: 'warning',
        });
        return;
      }
      const winningMap = resolveLeadingVotedMap(true);
      launchRoomRace(room, [], winningMap);
    });

    on('race:finished', (_payload: { racerId?: string; roomId?: string }) => {
      if (arena.phase !== 'racing') return;
      // Only the racer's own socket can report its finish. Accepting a
      // claimed racerId from a reconnected socket (old PR #11) is spoofable
      // without a uid-bound roster; departure handling already opens the
      // join window when the last active human drops.
      const activeId = socket.id;
      const wasHuman = arena.activeHumanIds.has(activeId);
      const wasSpectatorOnly = arena.spectatorIds.has(socket.id) && arena.activeHumanIds.size === 0;
      if (!wasHuman && !wasSpectatorOnly) return;

      if (wasHuman) {
        arena.finishedHumanIds.add(activeId);
      }

      if (wasSpectatorOnly || arena.finishedHumanIds.size >= arena.activeHumanIds.size) {
        openJoinWindow(io);
        return;
      }

      if (arena.finishGraceTimer === null) {
        arena.finishGraceTimer = setTimeout(() => {
          arena.finishGraceTimer = null;
          if (arena.phase === 'racing') {
            if (arena.activeRoomId) {
              io.to(arena.activeRoomId).emit('race:force_ended', { byName: 'Race Control' });
            }
            openJoinWindow(io);
          }
        }, RACE_POST_FINISH_GRACE_MS);
        io.emit('arena:notice', {
          text: 'Leader finished! Remaining racers have 20s before the 45s next-race join window opens.',
          tone: 'info',
        });
      }
    });

    on('admin:request_players', () => {
      if (!isSenderAdmin()) return;
      socket.emit('admin:players_list', {
        players: getOnlineSnapshot(),
        bannedCount: bannedUids.size,
      });
    });

    on('admin:start_race', (payload?: { spectatorOnly?: boolean; mapId?: TrackMapId }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      if (arena.phase === 'racing') {
        socket.emit('arena:notice', {
          text: 'Only 1 race can run at a time. End the current race first.',
          tone: 'warning',
        });
        return;
      }
      const spectatorIds = payload?.spectatorOnly ? [socket.id] : [];
      const mapChoice = arena.mapVotes.size > 0
        ? resolveLeadingVotedMap(true)
        : payload?.mapId
          ? sanitizeMapId(payload.mapId, true)
          : arena.mapId;
      launchRoomRace(room, spectatorIds, mapChoice);
    });

    on('admin:spectate_live', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      if (room.status === 'racing' && room.activeRoster.length > 0) {
        leaveTrackWait(io, socket.id);
        arena.spectatorIds.add(socket.id);
        socket.emit('race:started', {
          roomId: room.roomId,
          hostId: room.hostId,
          mapId: room.mapId,
          startTime: room.raceStartTime,
          countdownMs: Math.max(0, room.raceStartTime - Date.now()),
          racers: room.activeRoster,
          spectatorIds: [socket.id],
        });
      } else if (arena.phase === 'racing' && arena.activeRoomId && rooms.has(arena.activeRoomId)) {
        const liveRoom = rooms.get(arena.activeRoomId)!;
        leaveTrackWait(io, socket.id);
        arena.spectatorIds.add(socket.id);
        socket.emit('race:started', {
          roomId: liveRoom.roomId,
          hostId: liveRoom.hostId,
          mapId: liveRoom.mapId,
          startTime: liveRoom.raceStartTime,
          countdownMs: Math.max(0, liveRoom.raceStartTime - Date.now()),
          racers: liveRoom.activeRoster,
          spectatorIds: [socket.id],
        });
      } else {
        launchRoomRace(room, [socket.id]);
      }
    });

    on('admin:end_race', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      const byName = getSenderName();
      const targetRoom = arena.activeRoomId ? rooms.get(arena.activeRoomId) ?? room : room;
      targetRoom.status = 'finished';
      io.to(targetRoom.roomId).emit('race:force_ended', { byName });
      io.to(targetRoom.roomId).emit('lobby:state', serializeLobby(targetRoom));
      const msg: ChatMessage = {
        id: makeMessageId(),
        roomId: targetRoom.roomId,
        senderId: 'system',
        senderName: 'Admin',
        senderColor: '#f59e0b',
        text: `${byName} ended the race.`,
        timestamp: Date.now(),
        isSystem: true,
      };
      pushRoomMessage(targetRoom, msg);
      io.to(targetRoom.roomId).emit('chat:message', msg);
      if (arena.phase === 'racing') {
        openJoinWindow(io, `Race ended by ${byName}! 45-second join window is open for the next race.`);
      } else {
        broadcastAdminDirectory(io);
      }
    });

    on('admin:reset_room', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      const byName = getSenderName();
      clearArenaTimers();
      arena.phase = 'idle';
      arena.activeRoomId = null;
      arena.mapVotes.clear();
      arena.activeHumanIds.clear();
      arena.finishedHumanIds.clear();
      arena.spectatorIds.clear();
      arena.raceStartedAt = null;
      arena.joinWindowEndsAt = null;
      arena.nextRaceRoster.clear();

      room.status = 'waiting';
      room.racers.clear();
      room.activeRoster = [];
      room.podium = [];
      room.cupRoundSubmitted = null;
      io.to(room.roomId).emit('race:returned_to_lobby', { byName });
      io.to(room.roomId).emit('lobby:state', serializeLobby(room));
      const msg: ChatMessage = {
        id: makeMessageId(),
        roomId: room.roomId,
        senderId: 'system',
        senderName: 'Admin',
        senderColor: '#f59e0b',
        text: `${byName} returned the room to lobby.`,
        timestamp: Date.now(),
        isSystem: true,
      };
      pushRoomMessage(room, msg);
      io.to(room.roomId).emit('chat:message', msg);
      broadcastArenaState(io);
      broadcastAdminDirectory(io);
    });

    on('admin:kick_player', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetSocket = io.sockets.sockets.get(targetId);
      const targetName = onlinePlayers.get(targetId)?.playerName ?? 'RACER';

      const removed = removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was removed by ${byName}.`);
      handleActiveRacePlayerDeparture(io, targetId);
      if (targetSocket && removed) {
        targetSocket.emit('room:kicked', { byName, roomId: removed.roomId });
      } else if (targetSocket) {
        targetSocket.emit('room:kicked', { byName, roomId: 'LOBBY' });
      }
      if (targetSocket && !removed) {
        targetSocket.emit('admin:direct_notice', {
          byName,
          text: `${targetName} removed from active session by ${byName}.`,
          tone: 'warning',
        });
      }
      broadcastAdminDirectory(io);
    });

    on('admin:disconnect_player', () => {
      // Feature disabled: keep all players online
    });

    on('admin:force_logout', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetSocket = io.sockets.sockets.get(targetId);
      removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was signed out by ${byName}.`);
      handleActiveRacePlayerDeparture(io, targetId);
      const targetOnline = onlinePlayers.get(targetId);
      if (targetOnline) {
        targetOnline.uid = null;
        targetOnline.email = null;
        targetOnline.screen = 'auth';
        targetOnline.isAdmin = false;
      }
      if (targetSocket) {
        targetSocket.emit('admin:forced_logout', {
          byName,
          reason: `Signed out by admin (${byName}).`,
        });
      }
      broadcastAdminDirectory(io);
    });

    on('admin:toggle_mute', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const targetEntry = onlinePlayers.get(targetId);
      const targetUid = targetEntry?.uid ?? null;
      const currentlyMuted = isMutedPlayer(targetId, targetUid);
      const byName = getSenderName();

      if (currentlyMuted) {
        mutedSockets.delete(targetId);
        if (targetUid) mutedUids.delete(targetUid);
      } else {
        mutedSockets.add(targetId);
        if (targetUid) mutedUids.add(targetUid);
      }
      if (targetEntry) targetEntry.isMuted = !currentlyMuted;

      const targetSocket = io.sockets.sockets.get(targetId);
      if (targetSocket) {
        targetSocket.emit('admin:direct_notice', {
          byName,
          text: !currentlyMuted ? `Your chat was muted by ${byName}.` : `Your chat was unmuted by ${byName}.`,
          tone: !currentlyMuted ? 'warning' : 'info',
        });
      }
      broadcastAdminDirectory(io);
    });

    on('admin:warn_player', (payload: { targetId?: string; text?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId) return;
      const cleanText = String(payload.text ?? '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 120);
      if (!cleanText) return;
      const targetSocket = io.sockets.sockets.get(payload.targetId);
      if (!targetSocket) return;
      targetSocket.emit('admin:direct_notice', {
        byName: getSenderName(),
        text: cleanText,
        tone: 'warning',
      });
    });

    on('admin:gift_coins', (payload: { targetId?: string; amount?: number }) => {
      if (!isSenderAdmin() || !payload?.targetId) return;
      const amount = Math.min(100000, Math.max(1, Math.floor(Number(payload.amount) || 0)));
      const targetSocket = io.sockets.sockets.get(payload.targetId);
      if (!targetSocket) return;
      const entry = onlinePlayers.get(payload.targetId);
      if (entry) {
        entry.coins += amount;
      }
      targetSocket.emit('admin:grant_coins', {
        amount,
        byName: getSenderName(),
      });
      broadcastAdminDirectory(io);
    });

    on('admin:troll_target', (payload: { targetId?: string; action?: TrollActionType }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      if (!payload.action || !ALLOWED_ADMIN_TROLL_ACTIONS.has(payload.action)) return;
      const targetRoomId = socketRoomMap.get(payload.targetId);
      if (!targetRoomId) return;
      const trollPayload: TrollEventPayload = {
        action: payload.action,
        senderId: socket.id,
        senderName: getSenderName(),
        targetId: payload.targetId,
        enabled: true,
      };
      io.to(targetRoomId).emit('race:troll_effect', trollPayload);
    });

    on('admin:spectate_player_room', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetRoomId = socketRoomMap.get(payload.targetId);
      if (!targetRoomId) return;
      const targetRoom = rooms.get(targetRoomId);
      if (!targetRoom) return;

      const currentRoomId = socketRoomMap.get(socket.id);
      if (currentRoomId !== targetRoomId) {
        removeSocketFromCurrentRoom(io, socket.id);
        socketRoomMap.set(socket.id, targetRoom.roomId);
        socket.join(targetRoom.roomId);

        const adminEntry = onlinePlayers.get(socket.id);
        const cleanName = adminEntry?.playerName || 'Admin';
        const adminPlayer: LobbyPlayer = {
          id: socket.id,
          name: cleanName,
          isBot: false,
          isHost: false,
          isAdmin: true,
          gridSlot: targetRoom.players.size,
          carModel: adminEntry?.carModel || 'viper',
          paintColor: adminEntry?.paintColor || '#ff3b5c',
          upgrades: { engine: 5, turbo: 5, handling: 5, armor: 5 },
        };
        targetRoom.players.set(socket.id, adminPlayer);
        if (adminEntry) {
          adminEntry.roomId = targetRoom.roomId;
          adminEntry.roomStatus = targetRoom.status;
          adminEntry.isHost = targetRoom.hostId === socket.id;
        }
        reassignGridSlots(targetRoom);
        io.to(targetRoom.roomId).emit('lobby:state', serializeLobby(targetRoom));
        socket.emit('chat:history', { roomId: targetRoom.roomId, messages: targetRoom.messages });
      }

      if (targetRoom.status === 'racing' && targetRoom.activeRoster.length > 0) {
        arena.spectatorIds.add(socket.id);
        socket.emit('race:started', {
          roomId: targetRoom.roomId,
          hostId: targetRoom.hostId,
          mapId: targetRoom.mapId,
          startTime: targetRoom.raceStartTime,
          countdownMs: Math.max(0, targetRoom.raceStartTime - Date.now()),
          racers: targetRoom.activeRoster,
          spectatorIds: [socket.id],
        });
      } else {
        launchRoomRace(targetRoom, [socket.id]);
      }
      broadcastAdminDirectory(io);
    });

    on('admin:ban_player', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetEntry = onlinePlayers.get(targetId);
      if (targetEntry?.uid) {
        bannedUids.add(targetEntry.uid);
      }
      removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was banned by ${byName}.`);
      handleActiveRacePlayerDeparture(io, targetId);
      const targetSocket = io.sockets.sockets.get(targetId);
      if (targetSocket) {
        targetSocket.emit('admin:banned', { byName });
        targetSocket.disconnect(true);
      }
      broadcastAdminDirectory(io);
    });

    on('admin:unban_all', () => {
      if (!isSenderAdmin()) return;
      bannedUids.clear();
      mutedSockets.clear();
      mutedUids.clear();
      for (const p of onlinePlayers.values()) {
        p.isMuted = false;
      }
      broadcastAdminDirectory(io);
    });

    on('admin:announce', (payload: { text?: string }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      const byName = getSenderName();
      const cleanText = String(payload?.text ?? '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 120);
      if (!cleanText) return;
      io.to(room.roomId).emit('admin:announcement', { text: cleanText, byName });
      const msg: ChatMessage = {
        id: makeMessageId(),
        roomId: room.roomId,
        senderId: 'system',
        senderName: `ADMIN ${byName}`,
        senderColor: '#f59e0b',
        text: cleanText,
        timestamp: Date.now(),
        isSystem: true,
      };
      pushRoomMessage(room, msg);
      io.to(room.roomId).emit('chat:message', msg);
    });

    on('race:state', (state: RacerNetState) => {
      if (!isRecord(state) || typeof state.id !== 'string') return;
      const nowMs = Date.now();
      if (nowMs - lastRaceStateAt < 25) return;
      lastRaceStateAt = nowMs;
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      if (typeof state.id !== 'string' || !state.id) return;
      const room = rooms.get(joinedRoomId);
      if (!room || room.status !== 'racing') return;
      // Host is authoritative for bot states; human clients send their own state
      if (state.isBot && room.hostId !== socket.id) return;
      if (!state.isBot && state.id !== socket.id) return;
      // Only roster racers may occupy the map (no fake bot-id flooding)
      if (!room.activeRoster.some((r) => r.id === state.id)) return;
      if (!isVec3(state.pos)) return;
      room.racers.set(state.id, state);
      socket.to(room.roomId).emit('race:racer_update', state);
    });

    on(
      'race:fire_missile',
      (payload: {
        missileId: string;
        ownerId: string;
        position: Vec3Tuple;
        direction: Vec3Tuple;
        targetId: string | null;
      }) => {
        const room = racingRoom();
        if (!room || !isRecord(payload) || !isVec3(payload.position) || !isVec3(payload.direction)) return;
        if (!weaponAllowed('missile', 400)) return;
        socket.to(room.roomId).emit('race:missile_spawned', {
          missileId: cleanShortString(payload.missileId, `m-${socket.id}-${Date.now()}`, 64),
          ownerId: socket.id,
          position: payload.position,
          direction: payload.direction,
          targetId: typeof payload.targetId === 'string' ? payload.targetId.slice(0, 64) : null,
        });
      },
    );

    on('race:emp_pulse', (payload: { ownerId: string; position: Vec3Tuple }) => {
      const room = racingRoom();
      if (!room || !isRecord(payload) || !isVec3(payload.position)) return;
      if (!weaponAllowed('emp', 800)) return;
      socket.to(room.roomId).emit('race:emp_triggered', { ownerId: socket.id, position: payload.position });
    });

    on('race:cryo_mine', (payload: { mineId: string; ownerId: string; position: Vec3Tuple }) => {
      const room = racingRoom();
      if (!room || !isRecord(payload) || !isVec3(payload.position)) return;
      if (!weaponAllowed('cryo', 800)) return;
      socket.to(room.roomId).emit('race:cryo_mine_spawned', {
        mineId: cleanShortString(payload.mineId, `c-${socket.id}-${Date.now()}`, 64),
        ownerId: socket.id,
        position: payload.position,
      });
    });

    on(
      'race:ion_strike',
      (payload: { strikeId: string; ownerId: string; targetId: string | null; position: Vec3Tuple }) => {
        const room = racingRoom();
        if (!room || !isRecord(payload) || !isVec3(payload.position)) return;
        if (!weaponAllowed('ion', 800)) return;
        socket.to(room.roomId).emit('race:ion_strike_spawned', {
          strikeId: cleanShortString(payload.strikeId, `i-${socket.id}-${Date.now()}`, 64),
          ownerId: socket.id,
          targetId: typeof payload.targetId === 'string' ? payload.targetId.slice(0, 64) : null,
          position: payload.position,
        });
      },
    );

    on(
      'race:hit_player',
      (payload: { targetId: string; attackerId: string; sourceType: 'missile' | 'emp' | 'cryo' | 'ion' }) => {
        const room = racingRoom();
        if (!room || !isRecord(payload) || typeof payload.targetId !== 'string') return;
        if (!room.activeRoster.some((r) => r.id === payload.targetId)) return;
        if (!['missile', 'emp', 'cryo', 'ion'].includes(payload.sourceType)) return;
        if (!weaponAllowed(`hit:${payload.targetId}`, 350)) return;
        io.to(room.roomId).emit('race:player_hit', {
          targetId: payload.targetId,
          attackerId: socket.id,
          sourceType: payload.sourceType,
        });
      },
    );

    on('race:cup_submit_standings', (payload: { standings?: PodiumEntry[] }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId || !isRecord(payload) || !Array.isArray(payload.standings)) return;
      const room = rooms.get(joinedRoomId);
      if (!room || !room.cupState || !room.cupState.active) return;
      if (room.hostId !== socket.id && !isSenderAdmin()) return;
      const round = room.cupState.round;
      const result = applyCupStandingsSubmission(
        room.cupState.standings,
        payload.standings,
        room.cupRoundSubmitted,
        round,
      );
      if (!result.changed) return;
      room.cupRoundSubmitted = round;
      room.cupState = { ...room.cupState, standings: result.standings };
      arena.cupState = room.cupState;
      io.to(room.roomId).emit('cup:state', room.cupState);
      broadcastArenaState(io);
    });

    on('race:advance_cup', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room || !room.cupState || !room.cupState.active) return;
      if (room.hostId !== socket.id && !isSenderAdmin()) return;
      if (room.cupState.round >= room.cupState.totalRounds) return;
      const nextCup: CupStatePayload = {
        ...room.cupState,
        round: room.cupState.round + 1,
      };
      arena.phase = 'idle';
      startGlobalRoomRace(io, room, [], nextCup.mapOrder[nextCup.round - 1], nextCup);
    });

    on('race:troll_action', (payload: TrollEventPayload) => {
      const room = racingRoom();
      if (!room || !isRecord(payload)) return;
      if (!isSenderAdmin()) return;
      if (!weaponAllowed('troll', 500)) return;
      socket.to(room.roomId).emit('race:troll_effect', payload);
    });

    on('race:item_pickup', (payload: { boxId: string }) => {
      const room = racingRoom();
      if (!room || !isRecord(payload) || typeof payload.boxId !== 'string') return;
      if (!/^[A-Za-z0-9_-]{1,48}$/.test(payload.boxId)) return;
      const now = Date.now();
      for (const [id, until] of room.itemCooldowns) {
        if (until <= now) room.itemCooldowns.delete(id);
      }
      if (room.itemCooldowns.size > 128) return;
      const cooldownUntil = room.itemCooldowns.get(payload.boxId) ?? 0;
      if (now < cooldownUntil) return;
      const respawnInMs = 3000;
      const respawnAt = now + respawnInMs;
      room.itemCooldowns.set(payload.boxId, respawnAt);
      io.to(room.roomId).emit('race:item_consumed', { boxId: payload.boxId, respawnAt, respawnInMs });
    });

    on('race:return_lobby', () => {
      handleActiveRacePlayerDeparture(io, socket.id);
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      const hasOtherActiveRacer = Array.from(room.players.keys()).some((pid) => {
        if (pid === socket.id) return false;
        const pInfo = onlinePlayers.get(pid);
        return pInfo?.screen === 'playing' || pInfo?.screen === 'paused';
      });
      if (!hasOtherActiveRacer) {
        room.status = 'waiting';
        room.racers.clear();
        room.activeRoster = [];
        room.podium = [];
        io.to(room.roomId).emit('lobby:state', serializeLobby(room));
      }
      broadcastAdminDirectory(io);
    });

    on('wait:enter', () => {
      socket.join(TRACK_WAIT_ROOM);
      const entry = onlinePlayers.get(socket.id);
      if (entry) {
        entry.screen = 'track_wait';
        broadcastAdminDirectory(io);
      }
      socket.emit('wait:roster', {
        waiters: Array.from(trackWaiters.values()).filter((w) => w.id !== socket.id),
      });
    });

    on('wait:state', (state: RacerNetState) => {
      if (!socket.rooms.has(TRACK_WAIT_ROOM)) return;
      if (!state || typeof state !== 'object') return;
      const cleanState: RacerNetState = {
        ...state,
        id: socket.id,
        isBot: false,
      };
      trackWaiters.set(socket.id, cleanState);
      socket.to(TRACK_WAIT_ROOM).emit('wait:racer_update', cleanState);
    });

    on('wait:leave', () => {
      leaveTrackWait(io, socket.id);
      const entry = onlinePlayers.get(socket.id);
      if (entry && entry.screen === 'track_wait') {
        entry.screen = 'title';
        broadcastAdminDirectory(io);
      }
    });

    const handleLeaveRoom = () => {
      removeSocketFromCurrentRoom(io, socket.id, (departingName) => `${departingName} left the room`);
      handleActiveRacePlayerDeparture(io, socket.id);
      broadcastAdminDirectory(io, true);
    };

    const handleDisconnect = () => {
      clearChatQueue();
      leaveTrackWait(io, socket.id);
      removeSocketFromCurrentRoom(io, socket.id, (departingName) => `${departingName} left the room`);
      onlinePlayers.delete(socket.id);
      mutedSockets.delete(socket.id);
      handleActiveRacePlayerDeparture(io, socket.id);
      broadcastAdminDirectory(io, true);
    };

    on('lobby:leave', handleLeaveRoom);
    on('disconnect', handleDisconnect);
  });

  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');

  if (serveFrontend) {
    if (IS_PROD && fs.existsSync(distIndex)) {
      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            if (/[\\/]assets[\\/][^\\/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(filePath)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (/\.(?:glb|gltf|png|jpe?g|webp|svg|woff2?)$/i.test(filePath)) {
              res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
            } else if (filePath.endsWith('index.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        }),
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(distIndex);
      });
    } else {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: false,
          ws: false,
        },
        appType: 'spa',
      });
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const code = result.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */',
          );
          res.type('application/javascript').send(code);
        } catch (err) {
          next(err);
        }
      });
      app.use(vite.middlewares);
    }
  }

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    httpServer.once('error', onError);
    httpServer.listen(port, '0.0.0.0', () => {
      httpServer.off('error', onError);
      const address = httpServer.address();
      const boundPort = typeof address === 'object' && address ? address.port : port;
      if (process.env.NODE_ENV !== 'test') {
        console.log(`\nApex Overdrive server running!`);
        console.log(`  Local (this computer): http://localhost:${boundPort}`);
        const nets = os.networkInterfaces();
        for (const addrs of Object.values(nets)) {
          for (const addr of addrs ?? []) {
            if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
              console.log(`  Network (iPad/phone):  http://${addr.address}:${boundPort}`);
            }
          }
        }
      }
      resolve();
    });
  });

  const address = httpServer.address();
  const boundPort = typeof address === 'object' && address ? address.port : port;
  return {
    httpServer,
    io,
    port: boundPort,
    close: async () => {
      clearArenaTimers();
      if (directoryBroadcastTimer !== null) {
        clearTimeout(directoryBroadcastTimer);
        directoryBroadcastTimer = null;
      }
      for (const client of io.sockets.sockets.values()) {
        client.disconnect(true);
      }
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
    },
  };
}

export interface ApexServerHandle {
  httpServer: http.Server;
  io: Server;
  port: number;
  close: () => Promise<void>;
}

export function resetServerStateForTests(): void {
  clearArenaTimers();
  if (directoryBroadcastTimer !== null) {
    clearTimeout(directoryBroadcastTimer);
    directoryBroadcastTimer = null;
  }
  for (const room of rooms.values()) {
    room.itemCooldowns.clear();
    room.messages.length = 0;
  }
  rooms.clear();
  onlinePlayers.clear();
  socketRoomMap.clear();
  bannedUids.clear();
  mutedSockets.clear();
  mutedUids.clear();
  trackWaiters.clear();
  arena.phase = 'idle';
  arena.activeRoomId = null;
  arena.mode = 'gp';
  arena.aiDifficulty = 'pro';
  arena.cupState = null;
  arena.mapVotes.clear();
  arena.activeHumanIds.clear();
  arena.finishedHumanIds.clear();
  arena.spectatorIds.clear();
  arena.raceStartedAt = null;
  arena.joinWindowEndsAt = null;
  arena.nextRaceRoster.clear();
  arena.mapId = isChristmasReleasedServer() ? 'christmas' : 'canyon';
}

const isMainModule = process.argv[1] ? path.resolve(process.argv[1]) === __filename : false;
if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
