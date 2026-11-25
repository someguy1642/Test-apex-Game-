import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import type {
  ChatMessage,
  DisconnectedPlayerInfo,
  LobbyPlayer,
  LobbyRoomState,
  OnlinePlayerInfo,
  OnlineScreenState,
  PodiumEntry,
  PublicOnlinePlayer,
  RacerNetState,
  UpgradeLevels,
  CarModelId,
  TrollActionType,
  TrollEventPayload,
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
  players: Map<string, LobbyPlayer>;
  racers: Map<string, RacerNetState>;
  activeRoster: LobbyPlayer[];
  itemCooldowns: Map<string, number>;
  messages: ChatMessage[];
  raceStartTime: number;
  podium: PodiumEntry[];
}

function isAdminName(name: string | undefined): boolean {
  return (name ?? '').trim().toLowerCase() === 'king347';
}

const rooms = new Map<string, RoomData>();
const onlinePlayers = new Map<string, OnlinePlayerInfo>();
const socketRoomMap = new Map<string, string>();
const socketClientKeyMap = new Map<string, string>();
const disconnectedByAdmin = new Map<string, DisconnectedPlayerInfo>();
const pendingReconnectBy = new Map<string, string>();
const bannedUids = new Set<string>();
const mutedSockets = new Set<string>();
const mutedUids = new Set<string>();
const MAX_ROOM_MESSAGES = 50;

const VALID_SCREENS = new Set<OnlineScreenState>(['auth', 'title', 'garage', 'playing', 'paused', 'podium']);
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

function getDisconnectedSnapshot(): DisconnectedPlayerInfo[] {
  return Array.from(disconnectedByAdmin.values()).sort(
    (a, b) => b.disconnectedAt - a.disconnectedAt,
  );
}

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
    disconnectedPlayers: getDisconnectedSnapshot(),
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

const BOT_NAMES = ['KAIRO-X', 'NOVA-7', 'VALKYRIE', 'APEX-BOT'];
const BOT_COLORS = ['#ff3b5c', '#00e5ff', '#ffb800', '#a855f7'];
const BOT_MODELS: CarModelId[] = ['interceptor', 'phantom', 'volt', 'valkyrie', 'titan'];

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
    players: Array.from(room.players.values()).sort((a, b) => a.gridSlot - b.gridSlot),
  };
}

function reassignGridSlots(room: RoomData): void {
  let slot = 0;
  for (const player of room.players.values()) {
    player.gridSlot = slot++;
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

async function startServer() {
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
    res.json({ port: PORT, lanIps });
  });

  app.get('/api/connection-status', (req, res) => {
    const rawKey = typeof req.query.clientKey === 'string' ? req.query.clientKey : '';
    const cleanKey = rawKey.trim().slice(0, 64);
    const heldEntry = cleanKey ? disconnectedByAdmin.get(cleanKey) : undefined;
    res.json({
      allowed: !heldEntry,
      byName: heldEntry?.byName ?? null,
    });
  });

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling'],
    allowUpgrades: true,
    pingTimeout: 25000,
    pingInterval: 10000,
  });

  io.on('connection', (socket) => {
    let lastChatAt = 0;
    const rawClientKey =
      typeof socket.handshake.auth?.clientKey === 'string'
        ? socket.handshake.auth.clientKey.trim().slice(0, 64)
        : '';
    const clientKey = rawClientKey || socket.id;

    const heldEntry = disconnectedByAdmin.get(clientKey);
    if (heldEntry) {
      socket.emit('admin:disconnected', { byName: heldEntry.byName, held: true });
      socket.disconnect(true);
      return;
    }

    socketClientKeyMap.set(socket.id, clientKey);
    const reconnectedBy = pendingReconnectBy.get(clientKey);
    if (reconnectedBy) {
      pendingReconnectBy.delete(clientKey);
      socket.emit('admin:reconnected', { byName: reconnectedBy });
    }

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
    broadcastAdminDirectory(io, true);

    socket.on('presence:request_directory', () => {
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
      return roomPlayer?.name ?? onlinePlayers.get(socket.id)?.playerName ?? 'king347';
    };

    socket.on(
      'presence:sync',
      (payload: {
        uid?: string | null;
        email?: string | null;
        playerName?: string;
        screen?: OnlineScreenState;
        carModel?: CarModelId;
        paintColor?: string;
        coins?: number;
        wins?: number;
      }) => {
        const entry = onlinePlayers.get(socket.id);
        if (!entry) return;

        const cleanUid = typeof payload?.uid === 'string' && payload.uid.trim() ? payload.uid.trim().slice(0, 128) : null;
        if (cleanUid && bannedUids.has(cleanUid)) {
          socket.emit('admin:banned', { byName: 'Admin' });
          socket.disconnect(true);
          return;
        }

        const cleanName = (payload?.playerName || entry.playerName || 'RACER')
          .replace(/[\r\n]+/g, ' ')
          .trim()
          .slice(0, 14) || 'RACER';
        const nextScreen: OnlineScreenState =
          payload?.screen && VALID_SCREENS.has(payload.screen) ? payload.screen : entry.screen;

        entry.uid = cleanUid;
        entry.email =
          typeof payload?.email === 'string' && payload.email.trim()
            ? payload.email.trim().slice(0, 120)
            : null;
        entry.playerName = cleanName;
        entry.screen = nextScreen;
        if (payload?.carModel) entry.carModel = payload.carModel;
        if (typeof payload?.paintColor === 'string') entry.paintColor = payload.paintColor.slice(0, 16);
        if (typeof payload?.coins === 'number' && Number.isFinite(payload.coins)) {
          entry.coins = Math.max(0, Math.floor(payload.coins));
        }
        if (typeof payload?.wins === 'number' && Number.isFinite(payload.wins)) {
          entry.wins = Math.max(0, Math.floor(payload.wins));
        }
        entry.isAdmin = isAdminName(cleanName);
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

    socket.on(
      'lobby:join',
      (payload: {
        roomId?: string;
        playerName?: string;
        carModel?: CarModelId;
        paintColor?: string;
        upgrades?: UpgradeLevels;
      }) => {
        const entry = onlinePlayers.get(socket.id);
        if (entry?.uid && bannedUids.has(entry.uid)) {
          socket.emit('admin:banned', { byName: 'Admin' });
          socket.disconnect(true);
          return;
        }

        removeSocketFromCurrentRoom(io, socket.id);

        let targetRoomId = (payload.roomId || 'APEX-1').toUpperCase().slice(0, 16);
        let room = getOrCreateRoom(targetRoomId);
        // Never disrupt an active 4-player race; route overflow joiners into a separate room
        if (room.players.size >= 4) {
          let suffix = 2;
          while (rooms.has(`${targetRoomId.slice(0, 12)}-${suffix}`) && (rooms.get(`${targetRoomId.slice(0, 12)}-${suffix}`)?.players.size ?? 0) >= 4) {
            suffix++;
          }
          targetRoomId = `${targetRoomId.slice(0, 12)}-${suffix}`;
          room = getOrCreateRoom(targetRoomId);
        }

        socketRoomMap.set(socket.id, room.roomId);
        socket.join(room.roomId);

        const isHost = room.players.size === 0 || room.hostId === null;
        if (isHost) room.hostId = socket.id;

        const cleanName = (payload.playerName || 'RACER').slice(0, 14);
        const player: LobbyPlayer = {
          id: socket.id,
          name: cleanName,
          isBot: false,
          isHost,
          isAdmin: isAdminName(cleanName),
          gridSlot: room.players.size,
          carModel: payload.carModel || 'viper',
          paintColor: payload.paintColor || '#ff3b5c',
          upgrades: payload.upgrades || { engine: 1, turbo: 1, handling: 1, armor: 1 },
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

    socket.on('chat:send', (payload: { text?: string }) => {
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

      const now = Date.now();
      if (now - lastChatAt < 320) return;

      const cleanText = String(payload?.text ?? '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .slice(0, 160);
      if (!cleanText) return;

      lastChatAt = now;
      const msg: ChatMessage = {
        id: makeMessageId(),
        roomId: room.roomId,
        senderId: socket.id,
        senderName: player.name,
        senderColor: player.paintColor,
        text: cleanText,
        timestamp: now,
      };
      pushRoomMessage(room, msg);
      io.to(room.roomId).emit('chat:message', msg);
    });

    socket.on(
      'lobby:update_car',
      (payload: { carModel: CarModelId; paintColor: string; upgrades: UpgradeLevels; playerName?: string }) => {
        const entry = onlinePlayers.get(socket.id);
        if (entry) {
          entry.carModel = payload.carModel;
          entry.paintColor = payload.paintColor;
          if (payload.playerName) {
            entry.playerName = payload.playerName.slice(0, 14);
            entry.isAdmin = isAdminName(entry.playerName);
          }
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
        player.carModel = payload.carModel;
        player.paintColor = payload.paintColor;
        player.upgrades = payload.upgrades;
        if (payload.playerName) {
          player.name = payload.playerName.slice(0, 14);
          player.isAdmin = isAdminName(player.name);
        }
        io.to(room.roomId).emit('lobby:state', serializeLobby(room));
        broadcastAdminDirectory(io);
      },
    );

    const launchRoomRace = (room: RoomData, spectatorIds: string[] = []) => {
      const spectatorSet = new Set(spectatorIds);
      room.status = 'racing';
      room.racers.clear();
      room.itemCooldowns.clear();
      room.podium = [];
      const countdownMs = 3400;
      room.raceStartTime = Date.now() + countdownMs; // synchronized 3-2-1-GO countdown

      const humanList = Array.from(room.players.values())
        .filter((p) => !spectatorSet.has(p.id))
        .slice(0, 4);
      const roster: LobbyPlayer[] = humanList.map((p, idx) => ({ ...p, gridSlot: idx }));

      // Fill remaining grid slots up to 4 racers with AI bots
      let botIndex = 0;
      while (roster.length < 4) {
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
            engine: 1 + (botIndex % 3),
            turbo: 1 + ((botIndex + 1) % 3),
            handling: 2,
            armor: 1 + (botIndex % 2),
          },
        });
        botIndex++;
      }

      room.activeRoster = roster;

      io.to(room.roomId).emit('race:started', {
        roomId: room.roomId,
        hostId: room.hostId,
        startTime: room.raceStartTime,
        countdownMs,
        racers: roster,
        spectatorIds,
      });
      io.to(room.roomId).emit('lobby:state', serializeLobby(room));
      broadcastAdminDirectory(io);
    };

    socket.on('race:start', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      const sender = room.players.get(socket.id);
      const allowed = room.hostId === socket.id || room.players.size <= 1 || Boolean(sender?.isAdmin);
      if (!allowed) return;
      launchRoomRace(room);
    });

    socket.on('admin:request_players', () => {
      if (!isSenderAdmin()) return;
      socket.emit('admin:players_list', {
        players: getOnlineSnapshot(),
        bannedCount: bannedUids.size,
        disconnectedPlayers: getDisconnectedSnapshot(),
      });
    });

    socket.on('admin:start_race', (payload?: { spectatorOnly?: boolean }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      const spectatorIds = payload?.spectatorOnly ? [socket.id] : [];
      launchRoomRace(room, spectatorIds);
    });

    socket.on('admin:spectate_live', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      if (room.status === 'racing' && room.activeRoster.length > 0) {
        socket.emit('race:started', {
          roomId: room.roomId,
          hostId: room.hostId,
          startTime: room.raceStartTime,
          countdownMs: Math.max(0, room.raceStartTime - Date.now()),
          racers: room.activeRoster,
          spectatorIds: [socket.id],
        });
      } else {
        launchRoomRace(room, [socket.id]);
      }
    });

    socket.on('admin:end_race', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      const byName = getSenderName();
      room.status = 'finished';
      io.to(room.roomId).emit('race:force_ended', { byName });
      io.to(room.roomId).emit('lobby:state', serializeLobby(room));
      const msg: ChatMessage = {
        id: makeMessageId(),
        roomId: room.roomId,
        senderId: 'system',
        senderName: 'Admin',
        senderColor: '#f59e0b',
        text: `${byName} ended the race.`,
        timestamp: Date.now(),
        isSystem: true,
      };
      pushRoomMessage(room, msg);
      io.to(room.roomId).emit('chat:message', msg);
      broadcastAdminDirectory(io);
    });

    socket.on('admin:reset_room', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      if (!isSenderAdmin()) return;
      const byName = getSenderName();
      room.status = 'waiting';
      room.racers.clear();
      room.activeRoster = [];
      room.podium = [];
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
      broadcastAdminDirectory(io);
    });

    socket.on('admin:kick_player', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetSocket = io.sockets.sockets.get(targetId);
      const targetName = onlinePlayers.get(targetId)?.playerName ?? 'RACER';

      const removed = removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was removed by ${byName}.`);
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

    socket.on('admin:disconnect_player', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetSocket = io.sockets.sockets.get(targetId);
      const targetOnline = onlinePlayers.get(targetId);
      const targetClientKey = socketClientKeyMap.get(targetId) ?? targetId;
      const priorRoomId = socketRoomMap.get(targetId) ?? targetOnline?.roomId ?? null;

      disconnectedByAdmin.set(targetClientKey, {
        clientKey: targetClientKey,
        playerName: targetOnline?.playerName || 'RACER',
        email: targetOnline?.email ?? null,
        carModel: targetOnline?.carModel || 'viper',
        paintColor: targetOnline?.paintColor || '#ff3b5c',
        roomId: priorRoomId,
        disconnectedAt: Date.now(),
        byName,
      });
      pendingReconnectBy.delete(targetClientKey);

      removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was disconnected by ${byName}.`);
      if (targetSocket) {
        targetSocket.emit('admin:disconnected', { byName, held: true });
        targetSocket.disconnect(true);
      }
      broadcastAdminDirectory(io, true);
    });

    socket.on('admin:reconnect_player', (payload: { clientKey?: string }) => {
      if (!isSenderAdmin()) return;
      const cleanKey = typeof payload?.clientKey === 'string' ? payload.clientKey.trim().slice(0, 64) : '';
      if (!cleanKey || !disconnectedByAdmin.has(cleanKey)) return;
      const byName = getSenderName();
      disconnectedByAdmin.delete(cleanKey);
      pendingReconnectBy.set(cleanKey, byName);
      broadcastAdminDirectory(io, true);
    });

    socket.on('admin:reconnect_all', () => {
      if (!isSenderAdmin() || disconnectedByAdmin.size === 0) return;
      const byName = getSenderName();
      for (const key of disconnectedByAdmin.keys()) {
        pendingReconnectBy.set(key, byName);
      }
      disconnectedByAdmin.clear();
      broadcastAdminDirectory(io, true);
    });

    socket.on('admin:force_logout', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetSocket = io.sockets.sockets.get(targetId);
      removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was signed out by ${byName}.`);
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

    socket.on('admin:toggle_mute', (payload: { targetId?: string }) => {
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

    socket.on('admin:warn_player', (payload: { targetId?: string; text?: string }) => {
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

    socket.on('admin:gift_coins', (payload: { targetId?: string; amount?: number }) => {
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

    socket.on('admin:troll_target', (payload: { targetId?: string; action?: TrollActionType }) => {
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

    socket.on('admin:spectate_player_room', (payload: { targetId?: string }) => {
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
        const cleanName = adminEntry?.playerName || 'king347';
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
        socket.emit('race:started', {
          roomId: targetRoom.roomId,
          hostId: targetRoom.hostId,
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

    socket.on('admin:ban_player', (payload: { targetId?: string }) => {
      if (!isSenderAdmin() || !payload?.targetId || payload.targetId === socket.id) return;
      const targetId = payload.targetId;
      const byName = getSenderName();
      const targetEntry = onlinePlayers.get(targetId);
      if (targetEntry?.uid) {
        bannedUids.add(targetEntry.uid);
      }
      removeSocketFromCurrentRoom(io, targetId, (departingName) => `${departingName} was banned by ${byName}.`);
      const targetSocket = io.sockets.sockets.get(targetId);
      if (targetSocket) {
        targetSocket.emit('admin:banned', { byName });
        targetSocket.disconnect(true);
      }
      broadcastAdminDirectory(io);
    });

    socket.on('admin:unban_all', () => {
      if (!isSenderAdmin()) return;
      bannedUids.clear();
      mutedSockets.clear();
      mutedUids.clear();
      for (const p of onlinePlayers.values()) {
        p.isMuted = false;
      }
      broadcastAdminDirectory(io);
    });

    socket.on('admin:announce', (payload: { text?: string }) => {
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

    socket.on('race:state', (state: RacerNetState) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room || room.status !== 'racing') return;
      // Host is authoritative for bot states; human clients send their own state
      if (state.isBot && room.hostId !== socket.id) return;
      if (!state.isBot && state.id !== socket.id) return;
      room.racers.set(state.id, state);
      socket.to(room.roomId).emit('race:racer_update', state);
    });

    socket.on(
      'race:fire_missile',
      (payload: {
        missileId: string;
        ownerId: string;
        position: Vec3Tuple;
        direction: Vec3Tuple;
        targetId: string | null;
      }) => {
        const joinedRoomId = socketRoomMap.get(socket.id);
        if (!joinedRoomId) return;
        socket.to(joinedRoomId).emit('race:missile_spawned', payload);
      },
    );

    socket.on('race:emp_pulse', (payload: { ownerId: string; position: Vec3Tuple }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      socket.to(joinedRoomId).emit('race:emp_triggered', payload);
    });

    socket.on('race:hit_player', (payload: { targetId: string; attackerId: string; sourceType: 'missile' | 'emp' }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room || room.status !== 'racing') return;
      io.to(joinedRoomId).emit('race:player_hit', payload);
    });

    socket.on('race:troll_action', (payload: TrollEventPayload) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      socket.to(joinedRoomId).emit('race:troll_effect', payload);
    });

    socket.on('race:item_pickup', (payload: { boxId: string }) => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      const now = Date.now();
      const cooldownUntil = room.itemCooldowns.get(payload.boxId) ?? 0;
      if (now < cooldownUntil) return;
      const respawnInMs = 3000;
      const respawnAt = now + respawnInMs;
      room.itemCooldowns.set(payload.boxId, respawnAt);
      io.to(room.roomId).emit('race:item_consumed', { boxId: payload.boxId, respawnAt, respawnInMs });
    });

    socket.on('race:return_lobby', () => {
      const joinedRoomId = socketRoomMap.get(socket.id);
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      // Only return the shared room to 'waiting' once no other human member is still actively racing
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

    const handleLeaveRoom = () => {
      removeSocketFromCurrentRoom(io, socket.id, (departingName) => `${departingName} left the room`);
      broadcastAdminDirectory(io, true);
    };

    const handleDisconnect = () => {
      removeSocketFromCurrentRoom(io, socket.id, (departingName) => `${departingName} left the room`);
      onlinePlayers.delete(socket.id);
      socketClientKeyMap.delete(socket.id);
      mutedSockets.delete(socket.id);
      broadcastAdminDirectory(io, true);
    };

    socket.on('lobby:leave', handleLeaveRoom);
    socket.on('disconnect', handleDisconnect);
  });

  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');

  if (IS_PROD && fs.existsSync(distIndex)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`\nApex Overdrive server running!`);
    console.log(`  Local (this computer): http://localhost:${PORT}`);
    const nets = os.networkInterfaces();
    for (const addrs of Object.values(nets)) {
      for (const addr of addrs ?? []) {
        if (addr.family === 'IPv4' && !addr.internal && !addr.address.startsWith('169.254.')) {
          console.log(`  Network (iPad/phone):  http://${addr.address}:${PORT}`);
        }
      }
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
