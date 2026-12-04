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
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#07080d]/85 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-lg bg-[#0b0d14] border border-[#eef0f5]/12 p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-[#a1a7b3]">Multiplayer arena</div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#eef0f5]">Race lobby</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#a1a7b3]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-400'}`}
                aria-hidden="true"
              />
              {connected ? <Wifi className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} /> : <WifiOff className="w-3.5 h-3.5 text-rose-400" strokeWidth={1.75} />}
              {connected ? 'Connected' : 'Offline'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close race lobby"
              className="p-1.5 rounded-md text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28] cursor-pointer transition-colors duration-150"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <ChristmasCountdownBanner onOpenModal={onOpenChristmasWheel} />

        {/* Global Single-Race Lock & 45s Post-Race Join Window */}
        {connected && arenaIsRacing && (
          <div className="rounded-lg border border-amber-400/35 bg-[#11141c] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" strokeWidth={1.75} />
                Race in progress ({arenaState?.activeRoomId ?? 'Live'})
              </span>
              <span className="font-mono text-[11px] text-amber-200/90">
                {getTrackMapConfig(arenaState?.mapId).shortName}
              </span>
            </div>
            <p className="text-[11px] text-[#a1a7b3] leading-relaxed">
              Only 1 race runs at a time. Wait for this race to finish — once it ends, everyone has 45 seconds to join the next race.
            </p>
            {onEnterTrackWait && (
              <button
                type="button"
                onClick={onEnterTrackWait}
                className="w-full rounded-md bg-[#191d28] hover:bg-[#191d28]/80 border border-[#eef0f5]/14 text-[#eef0f5] py-2 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
              >
                <Car className="w-3.5 h-3.5 text-sky-300" strokeWidth={1.75} />
                Drive on track while waiting
              </button>
            )}
          </div>
        )}

        {connected && arenaIsJoining && arenaState && (
          <div className="rounded-lg border border-sky-400/35 bg-[#11141c] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#eef0f5]">
                <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" strokeWidth={1.75} />
                Next race join window open
              </span>
              <span className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
                {arenaCountdownSec}s
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#eef0f5]/10 overflow-hidden">
              <div
                className="h-full bg-[#ff3b1f] transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, (arenaCountdownSec / 45) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#a1a7b3]">
              <span className="tabular-nums">
                {arenaState.nextRaceRoster.length}/7 joined ·{' '}
                {totalMapVotes > 0
                  ? `Leading: ${getTrackMapConfig(arenaState.mapId).shortName} (${totalMapVotes} ${totalMapVotes === 1 ? 'vote' : 'votes'})`
                  : 'Vote below for next map'}
              </span>
              {inNextQueue ? (
                <button
                  type="button"
                  onClick={onLeaveNextRace}
                  className="rounded bg-[#191d28] hover:bg-[#191d28]/80 border border-[#eef0f5]/12 px-2.5 py-1 text-[11px] font-medium text-[#eef0f5] cursor-pointer transition-colors duration-150"
                >
                  Leave queue
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nextRosterFull}
                  onClick={onJoinNextRace}
                  className="rounded bg-[#eef0f5] hover:bg-[#eef0f5]/90 disabled:opacity-45 text-[#07080d] px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors duration-150"
                >
                  {nextRosterFull ? 'Grid full (7/7)' : `Join next race (${arenaCountdownSec}s)`}
                </button>
              )}
            </div>
            {arenaState.nextRaceRoster.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {arenaState.nextRaceRoster.map((p) => (
                  <span
                    key={p.socketId}
                    className="inline-flex items-center gap-1.5 rounded bg-[#0b0d14] border border-[#eef0f5]/10 px-2 py-0.5 text-[11px] font-medium text-[#eef0f5]"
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
        <div className="border-t border-[#eef0f5]/10 pt-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#eef0f5]">
              <MapPin className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
              {connected ? 'Vote circuit' : 'Select circuit'}
            </span>
            <span className="text-[11px] text-[#a1a7b3] tabular-nums">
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
                  className={`rounded-md border px-3 py-2 text-left transition-colors duration-150 ${
                    tileDisabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    !mapUnlocked
                      ? 'bg-[#11141c]/50 border-amber-400/20 text-[#646b78]'
                      : isMyVote
                        ? 'bg-[#191d28] border-sky-400/70 text-[#eef0f5]'
                        : isLeading
                          ? 'bg-[#191d28] border-[#eef0f5]/40 text-[#eef0f5]'
                          : 'bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/8 text-[#a1a7b3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium truncate text-[#eef0f5]">
                      {!mapUnlocked ? (
                        <Lock className="w-3 h-3 text-amber-300 shrink-0" strokeWidth={1.75} />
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
                      <span className="font-mono text-[10px] font-medium text-[#a1a7b3] tabular-nums shrink-0">
                        {voteCount} {voteCount === 1 ? 'vote' : 'votes'}
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-[#646b78] shrink-0">{map.lengthLabel}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1.5 text-[10px] text-[#646b78] mt-0.5">
                    <span className="truncate">{!mapUnlocked ? 'Christmas release' : map.difficulty}</span>
                    {mapUnlocked && connected && (isMyVote || isLeading) && (
                      <span className={`font-medium shrink-0 ${isMyVote ? 'text-sky-300' : 'text-amber-300'}`}>
                        {isMyVote && isLeading ? 'Voted · Lead' : isMyVote ? 'Your vote' : 'Leading'}
                      </span>
                    )}
                  </div>
                  {mapUnlocked && connected && (
                    <div className="mt-1.5 h-1 w-full rounded-full bg-[#eef0f5]/10 overflow-hidden">
                      <div
                        className="h-full transition-[width] duration-200"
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
            <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">Callsign</label>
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
              className="w-full rounded-md bg-[#11141c] border border-[#eef0f5]/12 px-3 py-2 text-xs font-medium text-[#eef0f5] focus:outline-none focus:border-[#eef0f5]/35"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#a1a7b3] mb-1">Room code</label>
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
                className="w-full rounded-md bg-[#11141c] border border-[#eef0f5]/12 px-3 py-2 font-mono text-xs font-medium text-[#eef0f5] focus:outline-none focus:border-[#eef0f5]/35"
              />
              <button
                type="button"
                onClick={handleCreatePrivateRoom}
                title="Create random room"
                className="px-2.5 rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer transition-colors duration-150 shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => onJoinRoom(roomInput || 'APEX-1', nameInput || 'APEX-01')}
              className="w-full rounded-md bg-[#191d28] hover:bg-[#191d28]/80 border border-[#eef0f5]/12 py-2 text-xs font-semibold text-[#eef0f5] cursor-pointer transition-colors duration-150"
            >
              Join / Sync
            </button>
          </div>
        </div>

        {/* Live Shareable Room Link (Flat Hairline Section) */}
        <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#eef0f5]">
              <Link2 className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
              Invite link
            </span>
            <span className="text-[11px] text-[#646b78]">
              {lanIp ? `Wi-Fi LAN · ${lanIp}` : 'Cloud room URL'}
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
              className="flex-1 min-w-0 rounded-md bg-[#11141c] border border-[#eef0f5]/10 px-2.5 py-2 text-xs font-mono text-[#a1a7b3] focus:outline-none focus:border-[#eef0f5]/35 select-all"
            />
            <button
              type="button"
              onClick={handleCopyInvite}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-150 shrink-0 ${
                copied
                  ? 'bg-emerald-500/15 border border-emerald-400/45 text-emerald-300'
                  : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5]'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" strokeWidth={1.75} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>

        {/* Starting Grid (Flat Hairline Table) */}
        <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#eef0f5]">
              <Users className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
              Starting grid (7 racers)
            </span>
            <span className="text-[11px] text-[#646b78]">Bots fill open slots</span>
          </div>

          <div className="divide-y divide-[#eef0f5]/8 border-y border-[#eef0f5]/8">
            {roomState?.players.map((p) => {
              const isSelf = p.id === localSocketId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between py-2.5 px-1.5 gap-2 ${
                    isSelf ? 'bg-[#11141c]' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: p.paintColor }} />
                    {p.isAdmin && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />}
                    <span className="text-xs font-medium text-[#eef0f5] truncate">
                      {p.name}
                      {isSelf && <span className="text-sky-300 font-normal"> · You</span>}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-[#646b78] capitalize">
                      {p.isHost ? 'Host' : 'Ready'} · {p.carModel}
                    </span>
                    {isAdmin && !isSelf && onAdminKickPlayer && (
                      <button
                        type="button"
                        onClick={() => onAdminKickPlayer(p.id)}
                        title={`Remove ${p.name} from room`}
                        className="rounded bg-rose-500/12 hover:bg-rose-500/25 border border-rose-400/35 px-1.5 py-0.5 text-[10px] font-medium text-rose-200 flex items-center gap-1 cursor-pointer transition-colors duration-150"
                      >
                        <UserX className="w-3 h-3" strokeWidth={1.75} />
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
                className="flex items-center justify-between py-2.5 px-1.5 text-[#646b78]"
              >
                <div className="flex items-center gap-2.5">
                  <Bot className="w-3.5 h-3.5 text-[#646b78]" strokeWidth={1.75} />
                  <span className="text-xs font-medium">AI combat bot #{idx + 1}</span>
                </div>
                <span className="text-[11px] text-[#646b78]">Auto-fill</span>
              </div>
            ))}
          </div>
        </div>

        {/* All Online Players Across Rooms & Menus */}
        <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#eef0f5]">
              <Globe className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
              Online players ({onlinePlayers.length})
              {otherRoomPlayersCount > 0 && (
                <span className="font-mono text-[10px] text-sky-300 font-normal tabular-nums">
                  · {otherRoomPlayersCount} outside room
                </span>
              )}
            </span>
            <div className="flex items-center gap-1.5">
              {onlinePlayers.length > 4 && (
                <div className="relative">
                  <Search className="w-3 h-3 text-[#646b78] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                  <input
                    type="text"
                    value={onlineFilter}
                    onChange={(e) => setOnlineFilter(e.target.value)}
                    placeholder="Filter"
                    className="w-28 rounded bg-[#11141c] border border-[#eef0f5]/12 pl-6 pr-2 py-1 text-[11px] text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
                  />
                </div>
              )}
              {onRefreshOnline && (
                <button
                  type="button"
                  onClick={onRefreshOnline}
                  disabled={!connected}
                  title="Refresh online players"
                  className="rounded bg-[#11141c] hover:bg-[#191d28] disabled:opacity-45 border border-[#eef0f5]/12 px-2 py-1 text-[11px] text-[#a1a7b3] hover:text-[#eef0f5] flex items-center gap-1 cursor-pointer transition-colors duration-150"
                >
                  <RefreshCw className="w-3 h-3" strokeWidth={1.75} />
                  Refresh
                </button>
              )}
            </div>
          </div>

          {!connected ? (
            <div className="rounded-md border border-[#eef0f5]/10 bg-[#11141c] px-3 py-3 text-xs text-[#a1a7b3] space-y-2.5">
              {multiplayerAvailable ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#a1a7b3]">
                      {connectionError
                        ? 'Connecting to multiplayer server'
                        : 'Connecting to multiplayer directory'}
                    </span>
                    {onConfigureServerUrl && (
                      <button
                        type="button"
                        onClick={() => setEditingServer((v) => !v)}
                        className="text-[11px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer shrink-0"
                      >
                        {editingServer ? 'Hide' : 'Server URL'}
                      </button>
                    )}
                  </div>
                  {connectionError && (
                    <p className="text-[11px] text-amber-300/90 leading-snug">
                      {connectionError} (Cold server startup can take 30–50s.)
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#eef0f5]">
                    <Server className="w-3.5 h-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
                    <span>Static frontend detected (no backend server connected)</span>
                  </div>
                  <p className="text-[11px] text-[#a1a7b3] leading-relaxed">
                    Paste your backend URL below to connect now, or set <span className="font-mono text-[#eef0f5]">VITE_MULTIPLAYER_URL</span> and redeploy. Solo AI races work below anytime.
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
                    className="flex-1 min-w-0 rounded-md bg-[#0b0d14] border border-[#eef0f5]/12 px-2.5 py-1.5 font-mono text-[11px] text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-sky-400/60"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="submit"
                      className="rounded-md bg-[#191d28] hover:bg-[#191d28]/80 border border-sky-400/45 px-3 py-1.5 text-[11px] font-medium text-sky-200 cursor-pointer transition-colors duration-150"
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
                        className="rounded-md bg-[#0b0d14] hover:bg-[#191d28] border border-[#eef0f5]/12 px-2.5 py-1.5 text-[11px] font-medium text-[#a1a7b3] cursor-pointer transition-colors duration-150"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          ) : visibleOnlinePlayers.length === 0 ? (
            <div className="rounded-md border border-[#eef0f5]/10 bg-[#11141c] px-3 py-3 text-xs text-[#646b78]">
              No online players match your filter
            </div>
          ) : (
            <div className="max-h-44 overflow-y-auto divide-y divide-[#eef0f5]/8 border-y border-[#eef0f5]/8">
              {visibleOnlinePlayers.map((p) => {
                const isSelf = p.socketId === localSocketId;
                const sameRoom = Boolean(p.roomId && p.roomId === activeRoomId);
                const canJoinTargetRoom = Boolean(p.roomId && !sameRoom && !isSelf);
                return (
                  <div
                    key={p.socketId}
                    className={`flex items-center justify-between gap-2 py-2 px-1.5 ${
                      isSelf ? 'bg-[#11141c]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: p.paintColor || '#ff3b5c' }}
                      />
                      {p.isAdmin && <Crown className="w-3 h-3 text-amber-400 shrink-0" strokeWidth={1.75} />}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#eef0f5] truncate">
                          {p.playerName}
                          {isSelf && <span className="text-sky-300 font-normal"> · You</span>}
                        </div>
                        <div className="text-[10px] font-mono text-[#646b78] truncate">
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
                              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                              : 'border-[#eef0f5]/12 bg-[#11141c] text-[#a1a7b3]'
                          }`}
                        >
                          {p.roomId}
                          {p.roomStatus === 'racing' ? ' · Live' : ''}
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-[#646b78]">No room</span>
                      )}

                      {!isSelf && onOpenSendMoney && (
                        <button
                          type="button"
                          onClick={() => onOpenSendMoney(p.playerName)}
                          className="rounded bg-[#11141c] hover:bg-[#191d28] border border-amber-400/35 px-2 py-1 text-[10px] font-medium text-amber-200 flex items-center gap-1 cursor-pointer transition-colors duration-150"
                          title={`Send CR gift to ${p.playerName}`}
                        >
                          <Gift className="w-3 h-3" strokeWidth={1.75} />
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
                          className="rounded bg-[#191d28] hover:bg-[#191d28]/80 border border-sky-400/40 px-2 py-1 text-[10px] font-medium text-sky-200 flex items-center gap-1 cursor-pointer transition-colors duration-150"
                          title={`Join ${p.playerName}'s room (${p.roomId})`}
                        >
                          Join
                          <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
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
                <Crown className="w-3.5 h-3.5" strokeWidth={1.75} />
                Admin room controls
              </span>
              {roomState && (
                <span className="font-mono text-[11px] text-[#646b78]">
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
                className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-sky-400/35 py-2 px-2.5 text-[11px] font-medium text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
              >
                <Eye className="w-3.5 h-3.5 text-sky-300" strokeWidth={1.75} />
                {roomIsRacing ? 'Spectate live' : 'Spectate race'}
              </button>

              {connected && roomIsRacing && onAdminEndRace && (
                <button
                  type="button"
                  onClick={onAdminEndRace}
                  className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-rose-400/40 py-2 px-2.5 text-[11px] font-medium text-rose-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
                >
                  <Flag className="w-3.5 h-3.5 text-rose-300" strokeWidth={1.75} />
                  End race
                </button>
              )}

              {connected && roomState && roomState.status !== 'waiting' && onAdminResetRoom && (
                <button
                  type="button"
                  onClick={onAdminResetRoom}
                  className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 py-2 px-2.5 text-[11px] font-medium text-[#eef0f5] flex items-center justify-center gap-1.5 cursor-pointer transition-colors duration-150"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.75} />
                  Reset lobby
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
                  <Megaphone className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                  <input
                    type="text"
                    maxLength={120}
                    value={announceInput}
                    onChange={(e) => setAnnounceInput(e.target.value)}
                    placeholder="Admin announcement"
                    className="w-full rounded-md bg-[#11141c] border border-[#eef0f5]/12 pl-8 pr-2.5 py-1.5 text-[11px] text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-amber-400/50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!announceInput.trim()}
                  className="rounded-md bg-[#191d28] hover:bg-[#191d28]/80 disabled:opacity-45 border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 cursor-pointer transition-colors duration-150"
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
              <div className="flex-1 rounded-md py-2.5 px-3 text-xs font-medium flex items-center justify-center gap-2 bg-[#11141c] border border-amber-400/25 text-amber-200/90">
                <Lock className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.75} />
                <span>Race in progress — wait for 45s join window</span>
              </div>
            ) : arenaIsJoining ? (
              inNextQueue ? (
                <button
                  type="button"
                  onClick={onLeaveNextRace}
                  className="flex-1 rounded-md py-3 text-xs font-semibold flex items-center justify-center gap-2 bg-[#11141c] hover:bg-[#191d28] border border-emerald-400/45 text-emerald-200 cursor-pointer transition-colors duration-150"
                >
                  <Clock className="w-4 h-4 text-emerald-300" strokeWidth={1.75} />
                  Joined next race — starting in {arenaCountdownSec}s (click to leave)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nextRosterFull}
                  onClick={onJoinNextRace}
                  className="flex-1 rounded-md py-3 text-xs font-semibold flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-[#11141c] disabled:text-[#646b78] text-[#07080d] cursor-pointer transition-colors duration-150"
                >
                  <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                  {nextRosterFull
                    ? 'Next race grid full (7/7)'
                    : `Join next race (${arenaCountdownSec}s left)`}
                </button>
              )
            ) : (
              <button
                type="button"
                disabled={!canLaunchRace || noVotesYet}
                onClick={onStartMultiplayerRace}
                className={`flex-1 rounded-md py-3 text-xs font-semibold flex items-center justify-center gap-2 transition-colors duration-150 ${
                  canLaunchRace && !noVotesYet
                    ? 'bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] cursor-pointer'
                    : 'bg-[#11141c] text-[#646b78] cursor-not-allowed'
                }`}
              >
                <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                {noVotesYet
                  ? canLaunchRace
                    ? 'Vote for a map first'
                    : 'Waiting for map vote'
                  : isHost
                    ? `Launch race · ${activeMapConfig.shortName}`
                    : isAdmin
                      ? `Force launch · ${activeMapConfig.shortName}`
                      : 'Waiting for host'}
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onStartSoloBotRace}
              className="flex-1 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150"
            >
              <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
              Start solo race · {activeMapConfig.shortName}
            </button>
          )}
          {onEnterTrackWait && (
            <button
              type="button"
              onClick={onEnterTrackWait}
              className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
            >
              <Car className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
              {connected ? 'Wait in track' : 'Free drive'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
