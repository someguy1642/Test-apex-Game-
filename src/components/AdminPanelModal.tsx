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
  Gift,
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
  X,
  Zap,
} from 'lucide-react';
import type {
  HudSnapshot,
  LobbyRoomState,
  OnlinePlayerInfo,
  OnlineScreenState,
  PlayerProfile,
  TrollActionType,
} from '../shared/types';
import { CAR_MODELS } from '../game/catalog';
import { isChristmasReleased } from '../game/christmasEvent';
import { hasInfiniteCoins, isKingAdmin } from '../game/storage';

interface AdminPanelModalProps {
  profile: PlayerProfile;
  userEmail?: string | null;
  userEmailVerified?: boolean;
  screen: 'title' | 'garage' | 'playing' | 'paused' | 'podium';
  roomState: LobbyRoomState | null;
  socketConnected: boolean;
  localSocketId: string | null;
  onlinePlayers: OnlinePlayerInfo[];
  bannedCount: number;
  hud: HudSnapshot;
  onToggleInfiniteCoins: () => void;
  onAddCoins: (amount: number) => void;
  onUnlockAll: (alsoInfinite: boolean) => void;
  onEquipAdminSleigh?: () => void;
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
  track_wait: 'Waiting on Track',
  paused: 'Paused',
  podium: 'Podium',
};

const SCREEN_COLOR: Record<OnlineScreenState, string> = {
  auth: 'text-slate-400',
  title: 'text-sky-300',
  garage: 'text-amber-300',
  playing: 'text-emerald-300',
  track_wait: 'text-cyan-300',
  paused: 'text-orange-300',
  podium: 'text-purple-300',
};

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  profile,
  userEmail = null,
  userEmailVerified = false,
  screen,
  roomState,
  socketConnected,
  localSocketId,
  onlinePlayers,
  bannedCount,
  hud,
  onToggleInfiniteCoins,
  onAddCoins,
  onUnlockAll,
  onEquipAdminSleigh,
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

  const infinite = hasInfiniteCoins(profile, userEmail, userEmailVerified);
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

  if (!isKingAdmin(profile.playerName, userEmail, userEmailVerified)) return null;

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
    <div className="fixed inset-0 z-50 bg-[#07080d]/82 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-5 sm:p-6 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Crown className="w-5 h-5 text-amber-400 shrink-0" strokeWidth={1.75} />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#eef0f5]">
                Admin command center
              </h2>
              <p className="text-xs text-[#a1a7b3] mt-0.5">
                Authorized operator: <span className="font-mono text-amber-300">{profile.playerName}</span>
                {socketConnected && roomState ? (
                  <span className="text-[#646b78]"> · Room {roomState.roomId} ({roomState.status})</span>
                ) : null}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Admin Panel"
            className="p-2 rounded-lg text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#11141c] p-1 border border-[#eef0f5]/10">
          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`rounded-md px-3 py-2 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors tabular-nums ${
              activeTab === 'players'
                ? 'bg-[#ff3b1f] text-[#eef0f5]'
                : 'text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28]'
            }`}
          >
            <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
            Online players ({onlinePlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('controls')}
            className={`rounded-md px-3 py-2 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'controls'
                ? 'bg-[#ff3b1f] text-[#eef0f5]'
                : 'text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" strokeWidth={1.75} />
            Match &amp; economy
          </button>
        </div>

        {activeTab === 'players' ? (
          <div className="space-y-3">
            {/* Search & Refresh Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#646b78] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                <input
                  type="text"
                  value={playerQuery}
                  onChange={(e) => setPlayerQuery(e.target.value)}
                  placeholder="Filter by driver name, email, or room"
                  className="w-full rounded-lg bg-[#11141c] border border-[#eef0f5]/12 pl-8 pr-3 py-1.5 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
                />
              </div>
              <button
                type="button"
                onClick={onRefreshPlayers}
                disabled={!socketConnected}
                className="rounded-lg bg-[#11141c] hover:bg-[#191d28] disabled:opacity-45 border border-[#eef0f5]/12 text-[#eef0f5] px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
                Refresh
              </button>
              {bannedCount > 0 && (
                <button
                  type="button"
                  onClick={onUnbanAll}
                  className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums"
                >
                  <Unlock className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Clear bans ({bannedCount})
                </button>
              )}
            </div>

            {!socketConnected ? (
              <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] p-6 text-center text-xs text-[#a1a7b3]">
                Connecting to multiplayer server
              </div>
            ) : filteredPlayers.length === 0 ? (
              <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] p-6 text-center text-xs text-[#a1a7b3]">
                No matching online players found
              </div>
            ) : (
              <div className="space-y-2 max-h-[54vh] overflow-y-auto pr-0.5">
                {filteredPlayers.map((p) => {
                  const isSelf = p.socketId === localSocketId;
                  const isWarningOpen = warnTargetId === p.socketId;
                  const inRoom = Boolean(p.roomId);

                  return (
                    <div
                      key={p.socketId}
                      className={`rounded-lg border p-3 space-y-2.5 transition-colors ${
                        isSelf
                          ? 'bg-[#191d28] border-[#ff3b1f]/40'
                          : 'bg-[#11141c] border-[#eef0f5]/10 hover:border-[#eef0f5]/20'
                      }`}
                    >
                      {/* Player Identity & Live Telemetry Row */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className="mt-1 w-3 h-3 rounded-xs shrink-0 border border-[#eef0f5]/25"
                            style={{ backgroundColor: p.paintColor || '#ff3b1f' }}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-semibold text-[#eef0f5] truncate">
                                {p.playerName}
                              </span>
                              {p.isAdmin && (
                                <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
                              )}
                              {isSelf && (
                                <span className="font-mono text-[10px] font-medium text-[#eef0f5] border border-[#eef0f5]/20 rounded px-1.5 py-0.5">
                                  You
                                </span>
                              )}
                              {p.isHost && (
                                <span className="font-mono text-[10px] font-medium text-[#a1a7b3] border border-[#eef0f5]/15 rounded px-1.5 py-0.5">
                                  Host
                                </span>
                              )}
                              {p.isMuted && (
                                <span className="font-mono text-[10px] font-medium text-rose-300 border border-rose-400/35 bg-rose-500/12 rounded px-1.5 py-0.5">
                                  Muted
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#a1a7b3] truncate mt-0.5">
                              {p.email ? (
                                <span className="text-[#eef0f5]">{p.email}</span>
                              ) : (
                                <span className="text-[#646b78]">Not signed in yet</span>
                              )}
                              <span className="text-[#646b78]"> · </span>
                              <span className="font-mono text-[10px] capitalize text-[#a1a7b3]">
                                {p.carModel}
                              </span>
                              <span className="text-[#646b78]"> · </span>
                              <span className="font-mono text-[10px] text-amber-300 tabular-nums">
                                {p.coins.toLocaleString()} CR
                              </span>
                              <span className="text-[#646b78]"> · </span>
                              <span className="font-mono text-[10px] text-[#646b78] tabular-nums">
                                {p.wins}W
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className={`font-mono text-[11px] font-semibold ${SCREEN_COLOR[p.screen]}`}>
                            {SCREEN_LABEL[p.screen]}
                          </div>
                          <div className="font-mono text-[10px] text-[#646b78] mt-0.5">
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
                            placeholder={`Direct message or warning to ${p.playerName}`}
                            className="flex-1 rounded-md bg-[#0b0d14] border border-[#eef0f5]/18 px-2.5 py-1.5 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/40"
                          />
                          <button
                            type="submit"
                            disabled={!warnText.trim()}
                            className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] disabled:opacity-45 px-2.5 py-1.5 text-[11px] font-semibold text-[#eef0f5] flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Send className="w-3 h-3" strokeWidth={1.75} />
                            Send
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setWarnTargetId(null);
                              setWarnText('');
                            }}
                            className="rounded-md bg-[#191d28] hover:bg-[#222736] px-2.5 py-1.5 text-[11px] text-[#a1a7b3] cursor-pointer transition-colors"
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
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Live Account Ledger */}
            <div className="grid grid-cols-3 gap-3 text-left">
              <div>
                <div className="text-[11px] text-[#646b78]">Tokens</div>
                <div className="font-mono text-sm font-semibold text-amber-300 flex items-center gap-1 mt-0.5 tabular-nums">
                  {infinite ? (
                    <>
                      <InfinityIcon className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                      CR
                    </>
                  ) : (
                    `${profile.coins.toLocaleString()} CR`
                  )}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#646b78]">Chassis</div>
                <div className="font-mono text-sm font-semibold text-[#eef0f5] mt-0.5 tabular-nums">
                  {profile.unlockedCars.length}/{CAR_MODELS.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#646b78]">Upgrades</div>
                <div className="font-mono text-sm font-semibold text-[#a1a7b3] mt-0.5 tabular-nums">
                  {profile.upgrades.engine}/{profile.upgrades.turbo}/{profile.upgrades.handling}/{profile.upgrades.armor}
                </div>
              </div>
            </div>

            {/* Race & Match Director */}
            <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[#eef0f5]">Race &amp; match director</div>
                <span className="font-mono text-[11px] text-amber-300">
                  {inActiveRace ? (hud.isSpectating ? 'Spectating live' : 'Active race') : 'Standby'}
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
                    <Megaphone className="w-3.5 h-3.5 text-[#a1a7b3] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
                    <input
                      type="text"
                      maxLength={120}
                      value={announceText}
                      onChange={(e) => setAnnounceText(e.target.value)}
                      placeholder="Broadcast room announcement"
                      className="w-full rounded-lg bg-[#11141c] border border-[#eef0f5]/12 pl-8 pr-3 py-1.5 text-xs text-[#eef0f5] placeholder:text-[#646b78] focus:outline-none focus:border-[#eef0f5]/35"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!announceText.trim()}
                    className="rounded-lg bg-[#191d28] hover:bg-[#222736] disabled:opacity-45 border border-[#eef0f5]/14 px-3 py-1.5 text-xs font-semibold text-[#eef0f5] cursor-pointer transition-colors"
                  >
                    Announce
                  </button>
                </form>
              )}
            </div>

            {/* Economy Controls */}
            <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2.5">
              <div className="text-xs font-semibold text-[#eef0f5]">Tokens &amp; economy</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onToggleInfiniteCoins}
                  className={`rounded-lg px-3.5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors border ${
                    infinite
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/22'
                      : 'bg-[#11141c] border-[#eef0f5]/12 text-[#eef0f5] hover:bg-[#191d28]'
                  }`}
                >
                  <InfinityIcon className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                  {infinite ? 'Infinite tokens on' : 'Infinite tokens'}
                </button>

                <button
                  type="button"
                  onClick={() => onAddCoins(50000)}
                  className="rounded-lg bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] px-3.5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors tabular-nums"
                >
                  <Coins className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                  +50,000 CR
                </button>
              </div>
            </div>

            {/* Unlock Controls */}
            <div className="border-t border-[#eef0f5]/10 pt-4 space-y-2.5">
              <div className="text-xs font-semibold text-[#eef0f5]">Garage unlocks &amp; Christmas update</div>

              {onEquipAdminSleigh && (() => {
                const christmasLive = isChristmasReleased();
                return (
                  <button
                    type="button"
                    disabled={!christmasLive}
                    onClick={onEquipAdminSleigh}
                    className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 transition-colors border tabular-nums ${
                      !christmasLive
                        ? 'bg-[#11141c] border-[#eef0f5]/10 text-[#646b78] cursor-not-allowed'
                        : profile.carModel === 'sleigh'
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 cursor-pointer'
                          : 'bg-[#191d28] hover:bg-[#222736] border-[#eef0f5]/18 text-[#eef0f5] cursor-pointer'
                    }`}
                  >
                    <Gift className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                    {!christmasLive
                      ? 'Sleigh unlocks at countdown (00:00:00)'
                      : profile.carModel === 'sleigh'
                        ? `Sleigh equipped (#${String(profile.sleighSerial ?? 1).padStart(3, '0')}/359)`
                        : 'Equip Sleigh #001/359'}
                  </button>
                );
              })()}

              <button
                type="button"
                disabled={everythingUnlocked}
                onClick={() => onUnlockAll(false)}
                className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 transition-colors border ${
                  everythingUnlocked
                    ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300 cursor-default'
                    : 'bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/12 text-[#eef0f5] cursor-pointer'
                }`}
              >
                {everythingUnlocked ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                    All cars &amp; Lv 5 upgrades unlocked
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                    Unlock all cars &amp; max upgrades
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={everythingUnlocked && infinite}
                onClick={() => onUnlockAll(true)}
                className={`w-full rounded-lg px-4 py-3 text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  everythingUnlocked && infinite
                    ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25 cursor-default'
                    : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] cursor-pointer'
                }`}
              >
                {everythingUnlocked && infinite ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                    Full admin mode active
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" strokeWidth={1.75} />
                    Unlock everything + infinite tokens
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
