import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  Bot,
  Play,
  X,
  Wifi,
  WifiOff,
  Link2,
  Copy,
  Check,
  Shuffle,
  Crown,
  Eye,
  Flag,
  RotateCcw,
  UserX,
  Megaphone,
  Globe,
  RefreshCw,
  ArrowRight,
  Search,
  Server,
  MapPin,
  Clock,
  Lock,
  Car,
  Gift,
} from 'lucide-react';
import type {
  ArenaStatePayload,
  ChatMessage,
  LobbyRoomState,
  OnlineScreenState,
  PublicOnlinePlayer,
  TrackMapId,
} from '../shared/types';
import { TRACK_MAPS, getTrackMapConfig } from '../game/maps';
import { getChristmasCountdown, isTrackMapUnlocked, type ChristmasCountdownSnapshot } from '../game/christmasEvent';
import { RoomChatInline } from './ChatPanel';
import { ChristmasCountdownBanner } from './ChristmasCountdownBanner';

const ONLINE_SCREEN_TEXT: Record<OnlineScreenState, string> = {
  auth: 'Signing In',
  title: 'Title Menu',
  garage: 'In Garage',
  playing: 'Racing',
  track_wait: 'Waiting on Track',
  paused: 'Paused',
  podium: 'Podium',
};

interface LobbyModalProps {
  connected: boolean;
  multiplayerAvailable?: boolean;
  serverUrl?: string;
  isCustomServerUrl?: boolean;
  connectionError?: string | null;
  roomState: LobbyRoomState | null;
  arenaState?: ArenaStatePayload | null;
  arenaCountdownSec?: number;
  selectedMapId: TrackMapId;
  onSelectMap: (mapId: TrackMapId) => void;
  onJoinNextRace?: () => void;
  onLeaveNextRace?: () => void;
  localSocketId: string | null;
  playerName: string;
  isAdmin?: boolean;
  onlinePlayers?: PublicOnlinePlayer[];
  chatMessages: ChatMessage[];
  onSendChat: (text: string) => void;
  onJoinRoom: (roomId: string, playerName: string) => void;
  onConfigureServerUrl?: (url: string) => void;
  onRefreshOnline?: () => void;
  onStartMultiplayerRace: () => void;
  onStartSoloBotRace: () => void;
  onEnterTrackWait?: () => void;
  onStartSpectateSolo?: () => void;
  onAdminStartSpectate?: () => void;
  onAdminSpectateLive?: () => void;
  onAdminEndRace?: () => void;
  onAdminResetRoom?: () => void;
  onAdminKickPlayer?: (targetId: string) => void;
  onAdminAnnounce?: (text: string) => void;
  onOpenChristmasWheel?: () => void;
  onOpenSendMoney?: (recipientName?: string) => void;
  onClose: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  connected,
  multiplayerAvailable = true,
  serverUrl = '',
  isCustomServerUrl = false,
  connectionError = null,
  roomState,
  arenaState = null,
  arenaCountdownSec = 0,
  selectedMapId,
  onSelectMap,
  onJoinNextRace,
  onLeaveNextRace,
  localSocketId,
  playerName,
  isAdmin = false,
  onlinePlayers = [],
  chatMessages,
  onSendChat,
  onJoinRoom,
  onConfigureServerUrl,
  onRefreshOnline,
  onStartMultiplayerRace,
  onStartSoloBotRace,
  onEnterTrackWait,
  onStartSpectateSolo,
  onAdminStartSpectate,
  onAdminSpectateLive,
  onAdminEndRace,
  onAdminResetRoom,
  onAdminKickPlayer,
  onAdminAnnounce,
  onOpenChristmasWheel,
  onOpenSendMoney,
  onClose,
}) => {
  const [roomInput, setRoomInput] = useState(roomState?.roomId ?? 'APEX-1');
  const [nameInput, setNameInput] = useState(playerName);
  const [announceInput, setAnnounceInput] = useState('');
  const [onlineFilter, setOnlineFilter] = useState('');
  const [serverInput, setServerInput] = useState(serverUrl);
  const [editingServer, setEditingServer] = useState(false);
  const [lanIp, setLanIp] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [christmasCountdown, setChristmasCountdown] = useState<ChristmasCountdownSnapshot>(() => getChristmasCountdown());
  const christmasReleased = christmasCountdown.released;
  const linkInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = () => setChristmasCountdown(getChristmasCountdown());
    sync();
    const timer = window.setInterval(sync, 1000);
    window.addEventListener('apex:christmas_state', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('apex:christmas_state', sync);
    };
  }, []);

  useEffect(() => {
    if (roomState?.roomId) {
      setRoomInput(roomState.roomId);
    }
  }, [roomState?.roomId]);

  useEffect(() => {
    setNameInput(playerName);
  }, [playerName]);

  useEffect(() => {
    setServerInput(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      fetch('/api/network-info')
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { port?: number; lanIps?: string[] } | null) => {
          if (data?.lanIps && data.lanIps.length > 0) {
            setLanIp(data.lanIps[0]);
          }
        })
        .catch(() => {
          // ignore if unavailable
        });
    }
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const activeRoomId = (roomState?.roomId || roomInput || 'APEX-1').toUpperCase();

  const inviteUrl = useMemo(() => {
    try {
      const url = new URL(window.location.href);
      if ((url.hostname === 'localhost' || url.hostname === '127.0.0.1') && lanIp) {
        url.hostname = lanIp;
      }
      url.searchParams.set('room', activeRoomId);
      if (isCustomServerUrl && serverUrl) {
        url.searchParams.set('server', serverUrl);
      }
      return url.toString();
    } catch {
      return `${window.location.origin}/?room=${encodeURIComponent(activeRoomId)}`;
    }
  }, [activeRoomId, isCustomServerUrl, lanIp, serverUrl]);

  const handleCopyInvite = async () => {
    let success = false;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      success = true;
    } catch {
      if (linkInputRef.current) {
        linkInputRef.current.focus();
        linkInputRef.current.select();
        try {
          success = document.execCommand('copy');
        } catch {
          success = false;
        }
      }
    }
    if (success) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  const handleCreatePrivateRoom = () => {
    const code = `APEX-${Math.floor(100 + Math.random() * 900)}`;
    setRoomInput(code);
    onJoinRoom(code, nameInput || 'APEX-01');
  };

  const isHost = !roomState || roomState.hostId === localSocketId || roomState.players.length <= 1;
  const canLaunchRace = isHost || isAdmin;
  const arenaPhase = connected && arenaState ? arenaState.phase : 'idle';
  const arenaIsRacing = arenaPhase === 'racing';
  const arenaIsJoining = arenaPhase === 'joining';
  const roomIsRacing = roomState?.status === 'racing' || arenaIsRacing;
  const effectiveMapId = connected && arenaState ? arenaState.mapId : selectedMapId;
  const activeMapConfig = getTrackMapConfig(effectiveMapId);
  const totalMapVotes = connected && arenaState ? arenaState.totalMapVotes : 0;
  const myVotedMapId =
    connected && localSocketId && arenaState ? (arenaState.playerMapVotes[localSocketId] ?? null) : null;
  const noVotesYet = connected && arenaPhase === 'idle' && totalMapVotes === 0;
  const inNextQueue = Boolean(
    localSocketId && arenaState?.nextRaceRoster.some((p) => p.socketId === localSocketId),
  );
  const nextRosterFull = Boolean(arenaState && arenaState.nextRaceRoster.length >= 7 && !inNextQueue);
  const humanCount = roomState?.players.length ?? 0;
  const botFillCount = Math.max(0, 7 - humanCount);

  const visibleOnlinePlayers = useMemo(() => {
    const q = onlineFilter.trim().toLowerCase();
    const list = onlinePlayers.filter((p) => {
      if (!q) return true;
      return (
        p.playerName.toLowerCase().includes(q) ||
        (p.roomId ?? '').toLowerCase().includes(q) ||
        p.carModel.toLowerCase().includes(q)
      );
    });
    // Sort players in other rooms or racing near the top so cross-room drivers are immediately visible
    return [...list].sort((a, b) => {
      const aSelf = a.socketId === localSocketId;
      const bSelf = b.socketId === localSocketId;
      if (aSelf !== bSelf) return aSelf ? 1 : -1;
      const aOtherRoom = Boolean(a.roomId && a.roomId !== activeRoomId);
      const bOtherRoom = Boolean(b.roomId && b.roomId !== activeRoomId);
      if (aOtherRoom !== bOtherRoom) return aOtherRoom ? -1 : 1;
      if ((a.screen === 'playing') !== (b.screen === 'playing')) return a.screen === 'playing' ? -1 : 1;
      return a.connectedAt - b.connectedAt;
    });
  }, [onlinePlayers, onlineFilter, localSocketId, activeRoomId]);

  const otherRoomPlayersCount = useMemo(
    () => onlinePlayers.filter((p) => p.socketId !== localSocketId && p.roomId !== activeRoomId).length,
    [onlinePlayers, localSocketId, activeRoomId],
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/82 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg bg-[#0b0e15] border border-white/12 p-5 sm:p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Multiplayer Arena</div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white">Race Lobby</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <span
                className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-400'}`}
                aria-hidden="true"
              />
              {connected ? <Wifi className="w-3.5 h-3.5 text-emerald-400" /> : <WifiOff className="w-3.5 h-3.5 text-rose-400" />}
              {connected ? 'Connected' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Race Lobby"
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <ChristmasCountdownBanner onOpenModal={onOpenChristmasWheel} />

        {/* Global Single-Race Lock & 45s Post-Race Join Window */}
        {connected && arenaIsRacing && (
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/[0.08] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-amber-200">
                <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                Race In Progress ({arenaState?.activeRoomId ?? 'LIVE'})
              </span>
              <span className="font-mono text-[10px] text-amber-200/90">
                {getTrackMapConfig(arenaState?.mapId).shortName}
              </span>
            </div>
            <p className="text-[11px] text-amber-100/85 leading-relaxed">
              Only 1 race can run at a time. Wait for this race to finish — once it ends, everyone has 45 seconds to join the next race.
            </p>
            {onEnterTrackWait && (
              <button
                type="button"
                onClick={onEnterTrackWait}
                className="w-full rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Car className="w-3.5 h-3.5 text-sky-300" />
                Drive on Track While Waiting
              </button>
            )}
          </div>
        )}

        {connected && arenaIsJoining && arenaState && (
          <div className="rounded-lg border border-sky-400/45 bg-sky-500/[0.09] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-sky-100">
                <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                Next Race Join Window Open
              </span>
              <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums">
                {arenaCountdownSec}s
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, (arenaCountdownSec / 45) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
              <span>
                {arenaState.nextRaceRoster.length}/7 joined ·{' '}
                {totalMapVotes > 0
                  ? `Leading: ${getTrackMapConfig(arenaState.mapId).shortName} (${totalMapVotes} ${totalMapVotes === 1 ? 'vote' : 'votes'})`
                  : 'Vote below for next map'}
              </span>
              {inNextQueue ? (
                <button
                  type="button"
                  onClick={onLeaveNextRace}
                  className="rounded bg-white/10 hover:bg-white/18 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-200 cursor-pointer transition-colors"
                >
                  Leave Queue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nextRosterFull}
                  onClick={onJoinNextRace}
                  className="rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 px-3 py-1 text-[11px] font-extrabold cursor-pointer transition-colors"
                >
                  {nextRosterFull ? 'Grid Full (7/7)' : `Join Next Race (${arenaCountdownSec}s)`}
                </button>
              )}
            </div>
            {arenaState.nextRaceRoster.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {arenaState.nextRaceRoster.map((p) => (
                  <span
                    key={p.socketId}
                    className="inline-flex items-center gap-1.5 rounded bg-white/[0.06] border border-white/12 px-2 py-0.5 text-[10px] font-medium text-white"
                  >
                    <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: p.paintColor }} />
                    {p.playerName}
                    {p.socketId === localSocketId ? ' (You)' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Circuit / Map Voting */}
        <div className="border-t border-white/10 pt-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className={`flex items-center gap-1.5 font-semibold ${christmasReleased ? 'text-amber-200' : 'text-slate-200'}`}>
              <MapPin className={`w-3.5 h-3.5 ${christmasReleased ? 'text-rose-400' : 'text-[#ff3b1f]'}`} />
              {connected ? 'Vote Circuit' : 'Select Circuit'}
            </span>
            <span className="text-[11px] text-slate-400">
              {arenaIsRacing
                ? `Locked · ${activeMapConfig.shortName}`
                : connected
                  ? totalMapVotes === 0
                    ? 'Vote required to launch'
                    : `Leading: ${activeMapConfig.shortName} (${totalMapVotes} ${totalMapVotes === 1 ? 'vote' : 'votes'})`
                  : activeMapConfig.name}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {TRACK_MAPS.map((map) => {
              const mapUnlocked = isTrackMapUnlocked(map.id) || christmasReleased;
              const tileDisabled = arenaIsRacing || !mapUnlocked;
              const voteCount = connected && arenaState ? (arenaState.mapVotes[map.id] ?? 0) : 0;
              const votePct = totalMapVotes > 0 ? Math.round((voteCount / totalMapVotes) * 100) : 0;
              const isMyVote = connected ? myVotedMapId === map.id : false;
              const isLeading = connected ? totalMapVotes > 0 && effectiveMapId === map.id : effectiveMapId === map.id;
              return (
                <button
                  key={map.id}
                  type="button"
                  disabled={tileDisabled}
                  onClick={() => onSelectMap(map.id)}
                  title={!mapUnlocked ? `Unlocks in ${christmasCountdown.formatted}` : map.name}
                  className={`rounded-md border px-3 py-2 text-left transition-colors ${
                    tileDisabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    !mapUnlocked
                      ? 'bg-white/[0.02] border-amber-400/20 text-slate-400'
                      : isMyVote
                        ? 'bg-sky-500/[0.15] border-sky-400/75 text-white'
                        : isLeading
                          ? christmasReleased
                            ? 'bg-[#0d1f29]/90 border-amber-400/55 text-white'
                            : 'bg-white/[0.1] border-white/45 text-white'
                          : 'bg-white/[0.03] hover:bg-white/[0.06] border-white/10 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-semibold truncate">
                      {!mapUnlocked ? (
                        <Lock className="w-3 h-3 text-amber-300 shrink-0" />
                      ) : (
                        <span
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{ backgroundColor: map.accentHex }}
                        />
                      )}
                      <span className="truncate">{map.shortName}</span>
                    </span>
                    {!mapUnlocked ? (
                      <span className="font-mono text-[10px] text-amber-300 tabular-nums shrink-0">
                        {christmasCountdown.formatted}
                      </span>
                    ) : connected ? (
                      <span className="font-mono text-[10px] font-bold text-slate-200 tabular-nums shrink-0">
                        {voteCount} {voteCount === 1 ? 'vote' : 'votes'}
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">{map.lengthLabel}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1.5 text-[10px] text-slate-400 mt-0.5">
                    <span className="truncate">{!mapUnlocked ? 'Christmas Release' : map.difficulty}</span>
                    {mapUnlocked && connected && (isMyVote || isLeading) && (
                      <span className={`font-semibold shrink-0 ${isMyVote ? 'text-sky-300' : 'text-amber-300'}`}>
                        {isMyVote && isLeading ? 'Voted · Lead' : isMyVote ? 'Your Vote' : 'Leading'}
                      </span>
                    )}
                  </div>
                  {mapUnlocked && connected && (
                    <div className="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full transition-all duration-200"
                        style={{ width: `${votePct}%`, backgroundColor: map.accentHex }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Room & Callsign Form */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">Callsign</label>
            <input
              type="text"
              maxLength={14}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onJoinRoom(roomInput || 'APEX-1', nameInput || 'APEX-01');
                }
              }}
              className="w-full rounded-md bg-white/[0.04] border border-white/12 px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-white/40"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">Room Code</label>
            <div className="flex gap-1.5">
              <input
                type="text"
                maxLength={12}
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onJoinRoom(roomInput || 'APEX-1', nameInput || 'APEX-01');
                  }
                }}
                className="w-full rounded-md bg-white/[0.04] border border-white/12 px-3 py-2 font-mono text-xs font-semibold text-white uppercase focus:outline-none focus:border-white/40"
              />
              <button
                type="button"
                onClick={handleCreatePrivateRoom}
                title="Create random room"
                className="px-2.5 rounded-md bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 text-slate-300 hover:text-white cursor-pointer transition-colors shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => onJoinRoom(roomInput || 'APEX-1', nameInput || 'APEX-01')}
              className="w-full rounded-md bg-white/10 hover:bg-white/18 border border-white/12 py-2 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              Join / Sync
            </button>
          </div>
        </div>

        {/* Live Shareable Room Link (Flat Hairline Section) */}
        <div className="border-t border-white/10 pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Link2 className="w-3.5 h-3.5 text-sky-400" />
              Invite Link
            </span>
            <span className="text-[11px] text-slate-400">
              {lanIp ? `Wi-Fi LAN · ${lanIp}` : 'Instant Cloud Room URL'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={linkInputRef}
              type="text"
              readOnly
              value={inviteUrl}
              onClick={(e) => e.currentTarget.select()}
              aria-label="Live invite link"
              className="flex-1 min-w-0 rounded-md bg-white/[0.03] border border-white/10 px-2.5 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-white/35 select-all"
            />
            <button
              type="button"
              onClick={handleCopyInvite}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0 ${
                copied
                  ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-300'
                  : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-white'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>

        {/* Starting Grid (Flat Hairline Table) */}
        <div className="border-t border-white/10 pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Users className="w-3.5 h-3.5 text-sky-400" />
              Starting Grid (7 Racers)
            </span>
            <span className="text-[11px] text-slate-400">Bots fill open slots</span>
          </div>

          <div className="divide-y divide-white/8 border-y border-white/8">
            {roomState?.players.map((p) => {
              const isSelf = p.id === localSocketId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between py-2.5 px-1.5 gap-2 ${
                    isSelf ? 'bg-white/[0.03]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: p.paintColor }} />
                    {p.isAdmin && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    <span className="text-xs font-semibold text-white truncate">
                      {p.name}
                      {isSelf && <span className="text-sky-300 font-normal"> · You</span>}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-400 capitalize">
                      {p.isHost ? 'Host' : 'Ready'} · {p.carModel}
                    </span>
                    {isAdmin && !isSelf && onAdminKickPlayer && (
                      <button
                        type="button"
                        onClick={() => onAdminKickPlayer(p.id)}
                        title={`Remove ${p.name} from room`}
                        className="rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 px-1.5 py-0.5 text-[10px] font-semibold text-rose-200 flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <UserX className="w-3 h-3" />
                        Kick
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {Array.from({ length: botFillCount }).map((_, idx) => (
              <div
                key={`bot-slot-${idx}`}
                className="flex items-center justify-between py-2.5 px-1.5 text-slate-400"
              >
                <div className="flex items-center gap-2.5">
                  <Bot className="w-3.5 h-3.5 text-amber-400/80" />
                  <span className="text-xs font-medium">AI Combat Bot #{idx + 1}</span>
                </div>
                <span className="text-[11px] text-slate-500">Auto-fill</span>
              </div>
            ))}
          </div>
        </div>

        {/* All Online Players Across Rooms & Menus */}
        <div className="border-t border-white/10 pt-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              Online Players ({onlinePlayers.length})
              {otherRoomPlayersCount > 0 && (
                <span className="font-mono text-[10px] text-sky-300 font-normal">
                  · {otherRoomPlayersCount} outside room
                </span>
              )}
            </span>
            <div className="flex items-center gap-1.5">
              {onlinePlayers.length > 4 && (
                <div className="relative">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={onlineFilter}
                    onChange={(e) => setOnlineFilter(e.target.value)}
                    placeholder="Filter..."
                    className="w-28 rounded bg-white/[0.04] border border-white/12 pl-6 pr-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-white/35"
                  />
                </div>
              )}
              {onRefreshOnline && (
                <button
                  type="button"
                  onClick={onRefreshOnline}
                  disabled={!connected}
                  title="Refresh online players"
                  className="rounded bg-white/[0.05] hover:bg-white/[0.12] disabled:opacity-45 border border-white/12 px-2 py-1 text-[11px] text-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3 h-3 text-sky-300" />
                  Refresh
                </button>
              )}
            </div>
          </div>

          {!connected ? (
            <div className="rounded-md border border-white/10 bg-white/[0.02] px-3 py-3 text-xs text-slate-300 space-y-2.5">
              {multiplayerAvailable ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">
                      {connectionError
                        ? 'Waking up / connecting to multiplayer server...'
                        : 'Connecting to multiplayer directory...'}
                    </span>
                    {onConfigureServerUrl && (
                      <button
                        type="button"
                        onClick={() => setEditingServer((v) => !v)}
                        className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer shrink-0"
                      >
                        {editingServer ? 'Hide' : 'Server URL'}
                      </button>
                    )}
                  </div>
                  {connectionError && (
                    <p className="text-[11px] text-amber-300/90 leading-snug">
                      {connectionError} (Free Render servers can take ~30–50s on first wake-up.)
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <Server className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Static Frontend Detected (No Backend Server Connected)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Vercel hosts the game UI only. Paste your Render backend URL below to connect right now, or set <span className="font-mono text-slate-200">VITE_MULTIPLAYER_URL</span> in Vercel and redeploy. Solo AI races work below anytime.
                  </p>
                  {connectionError && (
                    <p className="text-[11px] text-rose-300 leading-snug">{connectionError}</p>
                  )}
                </div>
              )}

              {onConfigureServerUrl && (!multiplayerAvailable || editingServer) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onConfigureServerUrl(serverInput);
                    setEditingServer(false);
                  }}
                  className="flex flex-col sm:flex-row gap-2 pt-0.5"
                >
                  <input
                    type="text"
                    value={serverInput}
                    onChange={(e) => setServerInput(e.target.value)}
                    placeholder="https://your-service.onrender.com"
                    aria-label="Multiplayer server URL"
                    className="flex-1 min-w-0 rounded-md bg-white/[0.04] border border-white/12 px-2.5 py-1.5 font-mono text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="submit"
                      className="rounded-md bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/45 px-3 py-1.5 text-[11px] font-semibold text-sky-100 cursor-pointer transition-colors"
                    >
                      Connect
                    </button>
                    {isCustomServerUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setServerInput('');
                          onConfigureServerUrl('');
                          setEditingServer(false);
                        }}
                        className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 cursor-pointer transition-colors"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          ) : visibleOnlinePlayers.length === 0 ? (
            <div className="rounded-md border border-white/10 bg-white/[0.02] px-3 py-3 text-xs text-slate-400">
              No online players match your filter.
            </div>
          ) : (
            <div className="max-h-44 overflow-y-auto divide-y divide-white/8 border-y border-white/8">
              {visibleOnlinePlayers.map((p) => {
                const isSelf = p.socketId === localSocketId;
                const sameRoom = Boolean(p.roomId && p.roomId === activeRoomId);
                const canJoinTargetRoom = Boolean(p.roomId && !sameRoom && !isSelf);
                return (
                  <div
                    key={p.socketId}
                    className={`flex items-center justify-between gap-2 py-2 px-1.5 ${
                      isSelf ? 'bg-white/[0.03]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: p.paintColor || '#ff3b5c' }}
                      />
                      {p.isAdmin && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {p.playerName}
                          {isSelf && <span className="text-sky-300 font-normal"> · You</span>}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {ONLINE_SCREEN_TEXT[p.screen]} · {p.carModel}
                          {p.wins > 0 ? ` · ${p.wins}W` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {p.roomId ? (
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${
                            sameRoom
                              ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200'
                              : 'border-white/15 bg-white/[0.04] text-slate-200'
                          }`}
                        >
                          {p.roomId}
                          {p.roomStatus === 'racing' ? ' · Live' : ''}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-slate-500">No room</span>
                      )}

                      {!isSelf && onOpenSendMoney && (
                        <button
                          type="button"
                          onClick={() => onOpenSendMoney(p.playerName)}
                          className="rounded bg-amber-500/18 hover:bg-amber-500/32 border border-amber-400/45 px-2 py-1 text-[10px] font-semibold text-amber-200 flex items-center gap-1 cursor-pointer transition-colors"
                          title={`Send CR gift to ${p.playerName}`}
                        >
                          <Gift className="w-3 h-3" />
                          Send CR
                        </button>
                      )}

                      {canJoinTargetRoom && p.roomId && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetRoom = p.roomId!;
                            setRoomInput(targetRoom);
                            onJoinRoom(targetRoom, nameInput || playerName || 'APEX-01');
                          }}
                          className="rounded bg-sky-500/20 hover:bg-sky-500/32 border border-sky-400/45 px-2 py-1 text-[10px] font-semibold text-sky-100 flex items-center gap-1 cursor-pointer transition-colors"
                          title={`Join ${p.playerName}'s room (${p.roomId})`}
                        >
                          Join
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Room Chat */}
        <RoomChatInline
          messages={chatMessages}
          connected={connected}
          roomId={roomState?.roomId ?? 'APEX-1'}
          onSend={onSendChat}
        />

        {/* Admin Room Controls */}
        {isAdmin && (
          <div className="border-t border-amber-400/20 pt-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                <Crown className="w-3.5 h-3.5" />
                Admin Room Controls
              </span>
              {roomState && (
                <span className="font-mono text-[10px] text-slate-400 uppercase">
                  Status: {roomState.status}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (connected) {
                    if (roomIsRacing) {
                      onAdminSpectateLive?.();
                    } else {
                      onAdminStartSpectate?.();
                    }
                  } else {
                    onStartSpectateSolo?.();
                  }
                }}
                className="rounded-md bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 py-2 px-2.5 text-[11px] font-semibold text-sky-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Eye className="w-3.5 h-3.5 text-sky-300" />
                {roomIsRacing ? 'Spectate Live' : 'Spectate Race'}
              </button>

              {connected && roomIsRacing && onAdminEndRace && (
                <button
                  type="button"
                  onClick={onAdminEndRace}
                  className="rounded-md bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/45 py-2 px-2.5 text-[11px] font-semibold text-rose-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Flag className="w-3.5 h-3.5 text-rose-300" />
                  End Race
                </button>
              )}

              {connected && roomState && roomState.status !== 'waiting' && onAdminResetRoom && (
                <button
                  type="button"
                  onClick={onAdminResetRoom}
                  className="rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 py-2 px-2.5 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                  Reset Lobby
                </button>
              )}
            </div>

            {connected && onAdminAnnounce && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = announceInput.trim();
                  if (!clean) return;
                  onAdminAnnounce(clean);
                  setAnnounceInput('');
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Megaphone className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={120}
                    value={announceInput}
                    onChange={(e) => setAnnounceInput(e.target.value)}
                    placeholder="Admin announcement..."
                    className="w-full rounded-md bg-white/[0.04] border border-white/12 pl-8 pr-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!announceInput.trim()}
                  className="rounded-md bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-45 border border-amber-400/45 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 cursor-pointer transition-colors"
                >
                  Broadcast
                </button>
              </form>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          {connected ? (
            arenaIsRacing ? (
              <div className="flex-1 rounded-md py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 bg-white/6 border border-amber-400/25 text-amber-200/85">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Race In Progress — Wait for 45s Join Window</span>
              </div>
            ) : arenaIsJoining ? (
              inNextQueue ? (
                <button
                  type="button"
                  onClick={onLeaveNextRace}
                  className="flex-1 rounded-md py-3 text-xs font-semibold flex items-center justify-center gap-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 cursor-pointer transition-colors"
                >
                  <Clock className="w-4 h-4 text-emerald-300" />
                  Joined Next Race — Starting in {arenaCountdownSec}s (Click to Leave)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nextRosterFull}
                  onClick={onJoinNextRace}
                  className="flex-1 rounded-md py-3 text-xs font-bold flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/6 disabled:text-slate-400 text-slate-950 cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {nextRosterFull
                    ? 'Next Race Grid Full (7/7)'
                    : `Join Next Race (${arenaCountdownSec}s left)`}
                </button>
              )
            ) : (
              <button
                type="button"
                disabled={!canLaunchRace || noVotesYet}
                onClick={onStartMultiplayerRace}
                className={`flex-1 rounded-md py-3 text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  canLaunchRace && !noVotesYet
                    ? 'bg-[#ff3b1f] hover:bg-[#ff5138] text-white cursor-pointer'
                    : 'bg-white/6 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                {noVotesYet
                  ? canLaunchRace
                    ? 'Vote for a Map First'
                    : 'Waiting for Map Vote...'
                  : isHost
                    ? `Launch Race · ${activeMapConfig.shortName}`
                    : isAdmin
                      ? `Force Launch · ${activeMapConfig.shortName}`
                      : 'Waiting for Host...'}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onStartSoloBotRace}
              className="flex-1 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Solo Race · {activeMapConfig.shortName}
            </button>
          )}
          {onEnterTrackWait && (
            <button
              type="button"
              onClick={onEnterTrackWait}
              className="rounded-md bg-sky-500/18 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 px-4 py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Car className="w-4 h-4 text-sky-300" />
              {connected ? 'Wait in Track' : 'Free Drive'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
