import React, { useMemo, useState } from 'react';
import {
  Ban,
  Car,
  CheckCircle2,
  Coins,
  Crown,
  Eye,
  FastForward,
  Flag,
  Infinity as InfinityIcon,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquareOff,
  Play,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Snowflake,
  Unlock,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type {
  DisconnectedPlayerInfo,
  HudSnapshot,
  LobbyRoomState,
  OnlinePlayerInfo,
  OnlineScreenState,
  PlayerProfile,
  TrollActionType,
} from '../shared/types';
import { CAR_MODELS } from '../game/catalog';
import { hasInfiniteCoins, isKingAdmin } from '../game/storage';

interface AdminPanelModalProps {
  profile: PlayerProfile;
  screen: 'title' | 'garage' | 'playing' | 'paused' | 'podium';
  roomState: LobbyRoomState | null;
  socketConnected: boolean;
  localSocketId: string | null;
  onlinePlayers: OnlinePlayerInfo[];
  disconnectedPlayers: DisconnectedPlayerInfo[];
  bannedCount: number;
  hud: HudSnapshot;
  onToggleInfiniteCoins: () => void;
  onAddCoins: (amount: number) => void;
  onUnlockAll: (alsoInfinite: boolean) => void;
  onStartSoloRace: (spectatorOnly: boolean) => void;
  onAdminStartRoomRace: (spectatorOnly: boolean) => void;
  onAdminSpectateLive: () => void;
  onAdminEndRace: () => void;
  onAdminResetRoom: () => void;
  onAdminSkipCountdown: () => void;
  onAdminToggleSpectate: () => void;
  onAdminBoost: () => void;
  onAdminAnnounce: (text: string) => void;
  onRefreshPlayers: () => void;
  onKickPlayer: (targetId: string) => void;
  onDisconnectPlayer: (targetId: string) => void;
  onReconnectPlayer: (clientKey: string) => void;
  onReconnectAllPlayers: () => void;
  onForceLogoutPlayer: (targetId: string) => void;
  onToggleMutePlayer: (targetId: string) => void;
  onWarnPlayer: (targetId: string, text: string) => void;
  onGiftCoinsPlayer: (targetId: string, amount: number) => void;
  onTrollPlayer: (targetId: string, action: TrollActionType) => void;
  onSpectatePlayerRoom: (targetId: string) => void;
  onBanPlayer: (targetId: string) => void;
  onUnbanAll: () => void;
  onClose: () => void;
}

const SCREEN_LABEL: Record<OnlineScreenState, string> = {
  auth: 'Sign-In Gate',
  title: 'Title Screen',
  garage: 'Garage',
  playing: 'In Race',
  paused: 'Paused',
  podium: 'Podium',
};

const SCREEN_COLOR: Record<OnlineScreenState, string> = {
  auth: 'text-slate-400',
  title: 'text-sky-300',
  garage: 'text-amber-300',
  playing: 'text-emerald-300',
  paused: 'text-orange-300',
  podium: 'text-purple-300',
};

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  profile,
  screen,
  roomState,
  socketConnected,
  localSocketId,
  onlinePlayers,
  disconnectedPlayers,
  bannedCount,
  hud,
  onToggleInfiniteCoins,
  onAddCoins,
  onUnlockAll,
  onStartSoloRace,
  onAdminStartRoomRace,
  onAdminSpectateLive,
  onAdminEndRace,
  onAdminResetRoom,
  onAdminSkipCountdown,
  onAdminToggleSpectate,
  onAdminBoost,
  onAdminAnnounce,
  onRefreshPlayers,
  onKickPlayer,
  onDisconnectPlayer,
  onReconnectPlayer,
  onReconnectAllPlayers,
  onForceLogoutPlayer,
  onToggleMutePlayer,
  onWarnPlayer,
  onGiftCoinsPlayer,
  onTrollPlayer,
  onSpectatePlayerRoom,
  onBanPlayer,
  onUnbanAll,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'controls' | 'players'>('players');
  const [announceText, setAnnounceText] = useState('');
  const [playerQuery, setPlayerQuery] = useState('');
  const [warnTargetId, setWarnTargetId] = useState<string | null>(null);
  const [warnText, setWarnText] = useState('');

  const infinite = hasInfiniteCoins(profile);
  const allCarsUnlocked = CAR_MODELS.every((c) => profile.unlockedCars.includes(c.id));
  const allUpgradesMaxed =
    profile.upgrades.engine >= 5 &&
    profile.upgrades.turbo >= 5 &&
    profile.upgrades.handling >= 5 &&
    profile.upgrades.armor >= 5;
  const everythingUnlocked = allCarsUnlocked && allUpgradesMaxed;
  const inActiveRace = screen === 'playing' || screen === 'paused';
  const roomIsRacing = roomState?.status === 'racing';

  const filteredPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return onlinePlayers;
    return onlinePlayers.filter((p) => {
      return (
        p.playerName.toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.roomId ?? '').toLowerCase().includes(q) ||
        p.screen.toLowerCase().includes(q)
      );
    });
  }, [onlinePlayers, playerQuery]);

  const filteredDisconnectedPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return disconnectedPlayers;
    return disconnectedPlayers.filter((p) => {
      return (
        p.playerName.toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.roomId ?? '').toLowerCase().includes(q) ||
        p.carModel.toLowerCase().includes(q)
      );
    });
  }, [disconnectedPlayers, playerQuery]);

  if (!isKingAdmin(profile.playerName)) return null;

  const handleSendAnnounce = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = announceText.trim();
    if (!clean) return;
    onAdminAnnounce(clean);
    setAnnounceText('');
  };

  const handleSubmitWarn = (e: React.FormEvent, targetId: string) => {
    e.preventDefault();
    const clean = warnText.trim();
    if (!clean) return;
    onWarnPlayer(targetId, clean);
    setWarnText('');
    setWarnTargetId(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-[#0b0e15] border border-white/12 p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="font-display text-lg font-extrabold tracking-tight text-white">
                Admin Command Center
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Authorized operator: <span className="font-mono text-amber-300">{profile.playerName}</span>
                {socketConnected && roomState ? (
                  <span className="text-slate-500"> · Room {roomState.roomId} ({roomState.status})</span>
                ) : null}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Panel"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-md bg-white/[0.04] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`rounded px-3 py-2 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'players'
                ? 'bg-[#ff3b1f] text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Online Players ({onlinePlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('controls')}
            className={`rounded px-3 py-2 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'controls'
                ? 'bg-[#ff3b1f] text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            Match &amp; Economy
          </button>
        </div>

        {activeTab === 'players' ? (
          <div className="space-y-3">
            {/* Search & Refresh Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={playerQuery}
                  onChange={(e) => setPlayerQuery(e.target.value)}
                  placeholder="Filter by driver name, email, room..."
                  className="w-full rounded-md bg-white/[0.04] border border-white/12 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/55"
                />
              </div>
              <button
                type="button"
                onClick={onRefreshPlayers}
                disabled={!socketConnected}
                className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-45 border border-white/12 text-slate-200 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-sky-300" />
                Refresh
              </button>
              {disconnectedPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={onReconnectAllPlayers}
                  className="rounded-md bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/45 text-emerald-100 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Wifi className="w-3.5 h-3.5 text-emerald-300" />
                  Reconnect All ({disconnectedPlayers.length})
                </button>
              )}
              {bannedCount > 0 && (
                <button
                  type="button"
                  onClick={onUnbanAll}
                  className="rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Clear Bans ({bannedCount})
                </button>
              )}
            </div>

            {!socketConnected ? (
              <div className="rounded-md border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                Connecting to multiplayer server...
              </div>
            ) : filteredPlayers.length === 0 && filteredDisconnectedPlayers.length === 0 ? (
              <div className="rounded-md border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
                No matching online players found.
              </div>
            ) : (
              <div className="space-y-3 max-h-[54vh] overflow-y-auto pr-0.5">
                {filteredDisconnectedPlayers.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                        Disconnected Players ({filteredDisconnectedPlayers.length})
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Held offline until reconnected
                      </span>
                    </div>
                    {filteredDisconnectedPlayers.map((dp) => (
                      <div
                        key={dp.clientKey}
                        className="rounded-md border border-amber-400/30 bg-amber-500/[0.06] p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="mt-1 w-3 h-3 rounded-sm shrink-0 border border-white/30"
                            style={{ backgroundColor: dp.paintColor || '#ff3b5c' }}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-white truncate">
                                {dp.playerName}
                              </span>
                              <span className="font-mono text-[10px] font-semibold text-amber-300 border border-amber-400/40 rounded px-1.5 py-0.25">
                                DROPPED
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {dp.email ? (
                                <span className="text-slate-300">{dp.email}</span>
                              ) : (
                                <span className="italic text-slate-500">Not signed in yet</span>
                              )}
                              <span className="text-slate-600"> · </span>
                              <span className="font-mono text-[10px] uppercase text-slate-400">
                                {dp.carModel}
                              </span>
                              <span className="text-slate-600"> · </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {dp.roomId ? `Was in ${dp.roomId}` : 'No room'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onReconnectPlayer(dp.clientKey)}
                          className="rounded bg-emerald-500/20 hover:bg-emerald-500/32 border border-emerald-400/50 px-3 py-1.5 text-xs font-semibold text-emerald-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                          title="Allow this player to reconnect immediately"
                        >
                          <Wifi className="w-3.5 h-3.5 text-emerald-300" />
                          Reconnect
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                {filteredPlayers.map((p) => {
                  const isSelf = p.socketId === localSocketId;
                  const isWarningOpen = warnTargetId === p.socketId;
                  const inRoom = Boolean(p.roomId);

                  return (
                    <div
                      key={p.socketId}
                      className={`rounded-md border p-3 space-y-2.5 transition-colors ${
                        isSelf
                          ? 'bg-amber-500/[0.06] border-amber-400/35'
                          : 'bg-white/[0.03] border-white/10 hover:border-white/20'
                      }`}
                    >
                      {/* Player Identity & Live Telemetry Row */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="mt-1 w-3 h-3 rounded-sm shrink-0 border border-white/30"
                            style={{ backgroundColor: p.paintColor || '#ff3b5c' }}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-white truncate">
                                {p.playerName}
                              </span>
                              {p.isAdmin && (
                                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                              {isSelf && (
                                <span className="font-mono text-[10px] font-semibold text-amber-300 border border-amber-400/40 rounded px-1.5 py-0.25">
                                  YOU
                                </span>
                              )}
                              {p.isHost && (
                                <span className="font-mono text-[10px] font-semibold text-sky-300 border border-sky-400/35 rounded px-1.5 py-0.25">
                                  HOST
                                </span>
                              )}
                              {p.isMuted && (
                                <span className="font-mono text-[10px] font-semibold text-rose-300 border border-rose-400/45 bg-rose-500/15 rounded px-1.5 py-0.25">
                                  MUTED
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {p.email ? (
                                <span className="text-slate-300">{p.email}</span>
                              ) : (
                                <span className="italic text-slate-500">Not signed in yet</span>
                              )}
                              <span className="text-slate-600"> · </span>
                              <span className="font-mono text-[10px] uppercase text-slate-400">
                                {p.carModel}
                              </span>
                              <span className="text-slate-600"> · </span>
                              <span className="font-mono text-[10px] text-amber-300 tabular-nums">
                                {p.coins.toLocaleString()} CR
                              </span>
                              <span className="text-slate-600"> · </span>
                              <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                                {p.wins}W
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className={`font-mono text-[11px] font-semibold ${SCREEN_COLOR[p.screen]}`}>
                            {SCREEN_LABEL[p.screen]}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                            {p.roomId ? `Room ${p.roomId} (${p.roomStatus ?? 'waiting'})` : 'No room'}
                          </div>
                        </div>
                      </div>

                      {/* Direct Warning / DM Inline Input */}
                      {isWarningOpen && (
                        <form
                          onSubmit={(e) => handleSubmitWarn(e, p.socketId)}
                          className="flex items-center gap-1.5 pt-0.5"
                        >
                          <input
                            type="text"
                            maxLength={120}
                            autoFocus
                            value={warnText}
                            onChange={(e) => setWarnText(e.target.value)}
                            placeholder={`Direct message / warning to ${p.playerName}...`}
                            className="flex-1 rounded bg-[#090b10] border border-amber-400/45 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!warnText.trim()}
                            className="rounded bg-amber-500/25 hover:bg-amber-500/35 disabled:opacity-45 border border-amber-400/50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            Send
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWarnTargetId(null);
                              setWarnText('');
                            }}
                            className="rounded bg-white/[0.06] hover:bg-white/[0.12] px-2 py-1.5 text-[11px] text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </form>
                      )}

                      {/* Individual Moderation & Fun Actions */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 border-t border-white/8">
                        <button
                          type="button"
                          onClick={() => {
                            if (isWarningOpen) {
                              setWarnTargetId(null);
                            } else {
                              setWarnTargetId(p.socketId);
                              setWarnText('');
                            }
                          }}
                          className="rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/12 px-2 py-1 text-[11px] font-medium text-amber-200 flex items-center gap-1 cursor-pointer transition-colors"
                          title="Send direct banner notice or warning"
                        >
                          <ShieldAlert className="w-3 h-3 text-amber-300" />
                          Warn / DM
                        </button>

                        <button
                          type="button"
                          onClick={() => onGiftCoinsPlayer(p.socketId, 5000)}
                          className="rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/12 px-2 py-1 text-[11px] font-medium text-emerald-200 flex items-center gap-1 cursor-pointer transition-colors"
                          title="Gift 5,000 CR bonus coins"
                        >
                          <Coins className="w-3 h-3 text-emerald-300" />
                          +5k CR
                        </button>

                        {!isSelf && inRoom && (
                          <button
                            type="button"
                            onClick={() => {
                              onSpectatePlayerRoom(p.socketId);
                              onClose();
                            }}
                            className="rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 px-2 py-1 text-[11px] font-medium text-sky-200 flex items-center gap-1 cursor-pointer transition-colors"
                            title="Join & spectate this player's room"
                          >
                            <Eye className="w-3 h-3 text-sky-300" />
                            Watch
                          </button>
                        )}

                        {!isSelf && inRoom && p.roomStatus === 'racing' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onTrollPlayer(p.socketId, 'freeze')}
                              className="rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 px-2 py-1 text-[11px] font-medium text-cyan-200 flex items-center gap-1 cursor-pointer transition-colors"
                              title="Ice-freeze player car for 3s"
                            >
                              <Snowflake className="w-3 h-3" />
                              Freeze
                            </button>
                            <button
                              type="button"
                              onClick={() => onTrollPlayer(p.socketId, 'yeet')}
                              className="rounded bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/40 px-2 py-1 text-[11px] font-medium text-purple-200 flex items-center gap-1 cursor-pointer transition-colors"
                              title="Launch player skyward"
                            >
                              <Rocket className="w-3 h-3" />
                              Yeet
                            </button>
                          </>
                        )}

                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggleMutePlayer(p.socketId)}
                              className={`rounded border px-2 py-1 text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                                p.isMuted
                                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/40 text-emerald-200'
                                  : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/12 text-slate-200'
                              }`}
                              title={p.isMuted ? 'Unmute chat' : 'Mute chat'}
                            >
                              {p.isMuted ? (
                                <MessageSquare className="w-3 h-3 text-emerald-300" />
                              ) : (
                                <MessageSquareOff className="w-3 h-3 text-slate-300" />
                              )}
                              {p.isMuted ? 'Unmute' : 'Mute'}
                            </button>

                            {inRoom && (
                              <button
                                type="button"
                                onClick={() => onKickPlayer(p.socketId)}
                                className="rounded bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/40 px-2 py-1 text-[11px] font-medium text-orange-200 flex items-center gap-1 cursor-pointer transition-colors"
                                title="Kick player out of their room"
                              >
                                <UserMinus className="w-3 h-3" />
                                Kick
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onForceLogoutPlayer(p.socketId)}
                              className="rounded bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/45 px-2 py-1 text-[11px] font-semibold text-rose-200 flex items-center gap-1 cursor-pointer transition-colors"
                              title="Force sign-out player back to login screen"
                            >
                              <LogOut className="w-3 h-3" />
                              Log Out
                            </button>

                            <button
                              type="button"
                              onClick={() => onDisconnectPlayer(p.socketId)}
                              className="rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/12 px-2 py-1 text-[11px] font-medium text-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
                              title="Drop connection"
                            >
                              <WifiOff className="w-3 h-3" />
                              Drop
                            </button>

                            <button
                              type="button"
                              onClick={() => onBanPlayer(p.socketId)}
                              className="rounded bg-rose-600/22 hover:bg-rose-600/35 border border-rose-500/50 px-2 py-1 text-[11px] font-semibold text-rose-100 flex items-center gap-1 cursor-pointer transition-colors"
                              title="Session-ban account UID and disconnect"
                            >
                              <Ban className="w-3 h-3" />
                              Ban
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Live Account Ledger */}
            <div className="grid grid-cols-3 gap-3 text-left">
              <div>
                <div className="text-[11px] text-slate-400">Tokens</div>
                <div className="font-display text-sm font-bold text-amber-300 flex items-center gap-1 mt-0.5 tabular-nums">
                  {infinite ? (
                    <>
                      <InfinityIcon className="w-4 h-4 text-amber-400" />
                      CR
                    </>
                  ) : (
                    `${profile.coins.toLocaleString()} CR`
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Chassis</div>
                <div className="font-mono text-sm font-semibold text-white mt-0.5 tabular-nums">
                  {profile.unlockedCars.length}/{CAR_MODELS.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Upgrades</div>
                <div className="font-mono text-sm font-semibold text-sky-300 mt-0.5 tabular-nums">
                  {profile.upgrades.engine}/{profile.upgrades.turbo}/{profile.upgrades.handling}/{profile.upgrades.armor}
                </div>
              </div>
            </div>

            {/* Race & Match Director */}
            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-300">Race &amp; Match Director</div>
                <span className="font-mono text-[10px] text-amber-300 uppercase">
                  {inActiveRace ? (hud.isSpectating ? 'Spectating Live' : 'Active Race') : 'Standby'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {inActiveRace ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onAdminEndRace();
                        onClose();
                      }}
                      className="rounded-md bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/45 text-rose-100 px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5 text-rose-300" />
                      End Race Now
                    </button>

                    {!hud.spectatorOnly ? (
                      <button
                        type="button"
                        onClick={() => {
                          onAdminToggleSpectate();
                          onClose();
                        }}
                        className={`rounded-md px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border ${
                          hud.isSpectating
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                            : 'bg-white/[0.05] border-white/12 text-white hover:bg-white/[0.1]'
                        }`}
                      >
                        {hud.isSpectating ? <Car className="w-3.5 h-3.5 text-sky-300" /> : <Eye className="w-3.5 h-3.5 text-sky-300" />}
                        {hud.isSpectating ? 'Resume Driving' : 'Spectate Mode'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onStartSoloRace(false);
                          onClose();
                        }}
                        className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-white px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 text-emerald-400" />
                        Restart as Driver
                      </button>
                    )}

                    {hud.countdownActive && (
                      <button
                        type="button"
                        onClick={() => {
                          onAdminSkipCountdown();
                          onClose();
                        }}
                        className="rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <FastForward className="w-3.5 h-3.5 text-amber-300" />
                        Skip Countdown
                      </button>
                    )}

                    {!hud.spectatorOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          onAdminBoost();
                          onClose();
                        }}
                        className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-sky-200 px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Zap className="w-3.5 h-3.5 text-sky-300" />
                        Nitro + Shield
                      </button>
                    )}

                    {socketConnected && (
                      <button
                        type="button"
                        onClick={() => {
                          onAdminResetRoom();
                          onClose();
                        }}
                        className="col-span-2 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-slate-200 px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                        Return Entire Room to Lobby
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onStartSoloRace(false);
                        onClose();
                      }}
                      className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-white px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      Start Solo Race
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onStartSoloRace(true);
                        onClose();
                      }}
                      className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-sky-200 px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 text-sky-300" />
                      Spectate AI Race
                    </button>

                    {socketConnected && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onAdminStartRoomRace(false);
                            onClose();
                          }}
                          className="rounded-md bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/45 text-amber-100 px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 text-amber-300" />
                          Force Start Room
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (roomIsRacing) {
                              onAdminSpectateLive();
                            } else {
                              onAdminStartRoomRace(true);
                            }
                            onClose();
                          }}
                          className="rounded-md bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 text-sky-100 px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5 text-sky-300" />
                          {roomIsRacing ? 'Spectate Live Room' : 'Start Room (Spectate)'}
                        </button>

                        {roomIsRacing && (
                          <button
                            type="button"
                            onClick={onAdminEndRace}
                            className="rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            End Room Race
                          </button>
                        )}

                        {roomState && roomState.status !== 'waiting' && (
                          <button
                            type="button"
                            onClick={onAdminResetRoom}
                            className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-slate-200 px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                            Reset Room Lobby
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>

              {socketConnected && (
                <form onSubmit={handleSendAnnounce} className="flex items-center gap-2 pt-1">
                  <div className="relative flex-1">
                    <Megaphone className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      maxLength={120}
                      value={announceText}
                      onChange={(e) => setAnnounceText(e.target.value)}
                      placeholder="Broadcast room announcement..."
                      className="w-full rounded-md bg-white/[0.04] border border-white/12 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/55"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!announceText.trim()}
                    className="rounded-md bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-45 border border-amber-400/45 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer transition-colors"
                  >
                    Announce
                  </button>
                </form>
              )}
            </div>

            {/* Economy Controls */}
            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-300">Tokens &amp; Economy</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onToggleInfiniteCoins}
                  className={`rounded-md px-3.5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors border ${
                    infinite
                      ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/25'
                      : 'bg-white/[0.05] border-white/12 text-white hover:bg-white/[0.1]'
                  }`}
                >
                  <InfinityIcon className="w-4 h-4 text-amber-300" />
                  {infinite ? 'Infinite Tokens On' : 'Infinite Tokens'}
                </button>

                <button
                  type="button"
                  onClick={() => onAddCoins(50000)}
                  className="rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-slate-100 px-3.5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Coins className="w-4 h-4 text-amber-400" />
                  +50,000 CR
                </button>
              </div>
            </div>

            {/* Unlock Controls */}
            <div className="border-t border-white/10 pt-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-300">Garage Unlocks</div>
              <button
                type="button"
                disabled={everythingUnlocked}
                onClick={() => onUnlockAll(false)}
                className={`w-full rounded-md px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 transition-colors border ${
                  everythingUnlocked
                    ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-300 cursor-default'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/12 text-white cursor-pointer'
                }`}
              >
                {everythingUnlocked ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    All 6 Cars &amp; Lv 5 Upgrades Unlocked
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4 text-sky-300" />
                    Unlock All Cars &amp; Max Upgrades
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={everythingUnlocked && infinite}
                onClick={() => onUnlockAll(true)}
                className={`w-full rounded-md px-4 py-3 text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                  everythingUnlocked && infinite
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 cursor-default'
                    : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-white cursor-pointer shadow-[0_6px_18px_rgba(255,59,31,0.3)]'
                }`}
              >
                {everythingUnlocked && infinite ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Full Admin Mode Active
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Unlock Everything + Infinite Tokens
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
