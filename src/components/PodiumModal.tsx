import React, { useState } from 'react';
import {
  Trophy,
  Coins,
  RotateCcw,
  Wrench,
  Play,
  Home,
  CheckCircle2,
  Download,
  Film,
  Flame,
  Clock,
  Lock,
  MapPin,
  Car,
} from 'lucide-react';
import type { ArenaStatePayload, DailyMission, PodiumEntry, TrackMapId } from '../shared/types';
import { TRACK_MAPS, getTrackMapConfig } from '../game/maps';
import { isChristmasReleased, isTrackMapUnlocked } from '../game/christmasEvent';
import { formatStreakMultiplier } from '../game/streak';

function formatTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

interface PauseModalProps {
  trackName?: string;
  isTrackWait?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  trackName = 'Helios Gorge GP',
  isTrackWait = false,
  onResume,
  onRestart,
  onQuitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#07080d]/84 p-4">
      <div className="w-full max-w-sm rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-6 shadow-2xl space-y-5">
        <div>
          <div className="text-xs font-medium text-[#a1a7b3]">{trackName}</div>
          <h2 className="font-display text-2xl font-semibold text-[#eef0f5] mt-1">
            {isTrackWait ? 'Track warmup paused' : 'Race paused'}
          </h2>
        </div>

        <div className="space-y-2">
          <button
            onClick={onResume}
            className="w-full rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
            {isTrackWait ? 'Resume driving' : 'Resume race'}
          </button>
          <button
            onClick={onRestart}
            className="w-full rounded-lg bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
            {isTrackWait ? 'Reset to grid' : 'Restart'}
          </button>
          <button
            onClick={onQuitToTitle}
            className="w-full rounded-lg bg-[#0b0d14] hover:bg-[#11141c] border border-[#eef0f5]/10 text-[#a1a7b3] hover:text-[#eef0f5] py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" strokeWidth={1.75} />
            Back to title
          </button>
        </div>
      </div>
    </div>
  );
};

interface PodiumModalProps {
  standings: PodiumEntry[];
  localPlayerId: string;
  trackName?: string;
  socketConnected?: boolean;
  localSocketId?: string | null;
  arenaState?: ArenaStatePayload | null;
  arenaCountdownSec?: number;
  onJoinNextRace?: () => void;
  onLeaveNextRace?: () => void;
  onVoteMap?: (mapId: TrackMapId) => void;
  onEnterTrackWait?: () => void;
  coinsEarned: number;
  streakDays: number;
  streakMultiplier: number;
  streakBonusCoins: number;
  missionBonusCoins: number;
  completedMissions: DailyMission[];
  bestLapMs: number | null;
  hasReplay: boolean;
  onDownloadReplay: () => void;
  onWatchReplay: () => void;
  onRaceAgain: () => void;
  onOpenGarage: () => void;
  onReturnTitle: () => void;
}

export const PodiumModal: React.FC<PodiumModalProps> = ({
  standings,
  localPlayerId,
  trackName = 'Helios Gorge GP',
  socketConnected = false,
  localSocketId = null,
  arenaState = null,
  arenaCountdownSec = 0,
  onJoinNextRace,
  onLeaveNextRace,
  onVoteMap,
  onEnterTrackWait,
  coinsEarned,
  streakDays,
  streakMultiplier,
  streakBonusCoins,
  missionBonusCoins,
  completedMissions,
  bestLapMs,
  hasReplay,
  onDownloadReplay,
  onWatchReplay,
  onRaceAgain,
  onOpenGarage,
  onReturnTitle,
}) => {
  const [replaySaved, setReplaySaved] = useState(false);
  const playerEntry = standings.find((s) => s.id === localPlayerId);
  const isSpectator = !playerEntry;
  const winner = standings[0];
  const arenaPhase = socketConnected && arenaState ? arenaState.phase : 'idle';
  const arenaIsJoining = arenaPhase === 'joining';
  const arenaIsRacing = arenaPhase === 'racing';
  const inNextQueue = Boolean(
    localSocketId && arenaState?.nextRaceRoster.some((p) => p.socketId === localSocketId),
  );
  const nextRosterFull = Boolean(arenaState && arenaState.nextRaceRoster.length >= 7 && !inNextQueue);
  const totalMapVotes = socketConnected && arenaState ? arenaState.totalMapVotes : 0;
  const myVotedMapId =
    socketConnected && localSocketId && arenaState ? (arenaState.playerMapVotes[localSocketId] ?? null) : null;

  const handleSaveReplay = () => {
    onDownloadReplay();
    setReplaySaved(true);
    window.setTimeout(() => setReplaySaved(false), 2400);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#07080d]/84 p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#eef0f5]/10 pb-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" strokeWidth={1.75} />
            <div>
              <div className="text-xs font-medium text-[#a1a7b3]">Official classification · {trackName}</div>
              <h2 className="font-display text-2xl font-semibold text-[#eef0f5] mt-0.5">
                {isSpectator
                  ? winner
                    ? `Winner: ${winner.name}`
                    : 'Race ended'
                  : playerEntry.place === 1
                    ? 'Victory — 1st place'
                    : `Finished #${playerEntry.place}`}
              </h2>
            </div>
          </div>

          <div className="text-right shrink-0">
            {isSpectator ? (
              <div className="font-mono text-xs font-medium text-[#a1a7b3]">Spectator mode</div>
            ) : (
              <div className="flex items-center justify-end gap-1.5 font-mono text-lg font-semibold text-amber-300 tabular-nums">
                <Coins className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                +{(coinsEarned + streakBonusCoins + missionBonusCoins).toLocaleString()} CR
              </div>
            )}
            <div className="text-xs text-[#646b78] tabular-nums mt-0.5">
              Best lap <span className="font-mono text-[#eef0f5]">{formatTime(bestLapMs)}</span>
            </div>
          </div>
        </div>

        {!isSpectator && streakBonusCoins > 0 && (
          <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-medium text-[#eef0f5]">
              <Flame className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
              Day {streakDays} login streak ({formatStreakMultiplier(streakMultiplier)} race coins)
            </span>
            <span className="font-mono font-semibold text-amber-300 tabular-nums">+{streakBonusCoins.toLocaleString()} CR</span>
          </div>
        )}

        {completedMissions.length > 0 && (
          <div className="rounded-lg border border-[#eef0f5]/10 bg-[#11141c] px-3.5 py-3 space-y-2">
            <div className="text-xs font-semibold text-emerald-400">
              Daily missions completed (+{missionBonusCoins.toLocaleString()} bonus CR)
            </div>
            {completedMissions.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-xs text-[#eef0f5]">
                <span className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.75} />
                  {m.title}
                </span>
                <span className="font-mono font-semibold text-amber-300 tabular-nums">+{m.rewardCoins.toLocaleString()} CR</span>
              </div>
            ))}
          </div>
        )}

        {/* Motorsport Classification Table */}
        <div className="divide-y divide-[#eef0f5]/8 border-y border-[#eef0f5]/10">
          {standings.map((entry) => {
            const isYou = entry.id === localPlayerId;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between px-2.5 py-2.5 ${
                  isYou ? 'bg-[#11141c]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 text-center font-mono text-sm font-semibold tabular-nums shrink-0 ${
                      entry.place === 1
                        ? 'text-amber-300'
                        : entry.place === 2
                          ? 'text-[#eef0f5]'
                          : entry.place === 3
                            ? 'text-amber-600'
                            : 'text-[#646b78]'
                    }`}
                  >
                    {entry.place}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs border border-[#eef0f5]/20 shrink-0"
                    style={{ backgroundColor: entry.paintColor }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#eef0f5] truncate">
                      {entry.name}
                      {isYou && <span className="text-[#a1a7b3] font-normal"> · You</span>}
                    </div>
                    <div className="text-[11px] text-[#646b78] capitalize">{entry.carModel}</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-medium text-[#eef0f5] tabular-nums">
                    {entry.finishTimeMs ? formatTime(entry.finishTimeMs) : 'Running'}
                  </div>
                  <div className="font-mono text-[11px] font-medium text-amber-400 tabular-nums">
                    +{entry.rewardCoins.toLocaleString()} CR
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {hasReplay && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleSaveReplay}
              className={`rounded-lg py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors border whitespace-nowrap ${
                replaySaved
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/12 text-[#eef0f5]'
              }`}
            >
              {replaySaved ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" strokeWidth={1.75} />
              ) : (
                <Download className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
              )}
              {replaySaved ? 'Replay saved' : 'Save replay JSON'}
            </button>
            <button
              type="button"
              onClick={onWatchReplay}
              className="rounded-lg bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Film className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
              Watch replay
            </button>
          </div>
        )}

        {socketConnected && arenaIsJoining && arenaState && (
          <div className="rounded-xl border border-[#eef0f5]/12 bg-[#11141c] px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#eef0f5]">
                <Clock className="w-3.5 h-3.5 text-[#a1a7b3] shrink-0" strokeWidth={1.75} />
                Next race join window
              </span>
              <span className="font-mono text-sm font-semibold text-[#ff3b1f] tabular-nums">
                {arenaCountdownSec}s
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#eef0f5]/10 overflow-hidden">
              <div
                className="h-full bg-[#ff3b1f] transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, (arenaCountdownSec / 45) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#a1a7b3]">
              <span className="tabular-nums">
                {arenaState.nextRaceRoster.length}/7 joined ·{' '}
                {totalMapVotes > 0
                  ? `Leading: ${getTrackMapConfig(arenaState.mapId).shortName}`
                  : 'Vote for next map'}
              </span>
              {inNextQueue && <span className="text-emerald-400 font-medium">In queue</span>}
            </div>
            {onVoteMap && (
              <div className="space-y-2 border-t border-[#eef0f5]/10 pt-2.5">
                <div className="flex items-center justify-between text-xs text-[#a1a7b3]">
                  <span className="flex items-center gap-1.5 font-medium text-[#eef0f5]">
                    <MapPin className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
                    Vote next map
                  </span>
                  <span className="font-mono text-[11px] text-[#646b78] tabular-nums">
                    {totalMapVotes} {totalMapVotes === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {TRACK_MAPS.map((map) => {
                    const mapUnlocked = isTrackMapUnlocked(map.id) || isChristmasReleased();
                    const votes = arenaState.mapVotes[map.id] ?? 0;
                    const isMyVote = myVotedMapId === map.id;
                    const isLeading = totalMapVotes > 0 && arenaState.mapId === map.id;
                    return (
                      <button
                        key={map.id}
                        type="button"
                        disabled={!mapUnlocked}
                        onClick={() => onVoteMap(map.id)}
                        title={!mapUnlocked ? 'Unlocks when the Christmas countdown ends' : map.name}
                        className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          !mapUnlocked
                            ? 'bg-[#0b0d14] border-[#eef0f5]/8 text-[#646b78] opacity-60 cursor-not-allowed'
                            : isMyVote
                              ? 'bg-[#191d28] border-[#ff3b1f] text-[#eef0f5] cursor-pointer'
                              : isLeading
                                ? 'bg-[#191d28] border-[#eef0f5]/30 text-[#eef0f5] cursor-pointer'
                                : 'bg-[#0b0d14] hover:bg-[#191d28] border-[#eef0f5]/10 text-[#a1a7b3] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-medium">
                          <span className="flex items-center gap-1.5 truncate">
                            {!mapUnlocked ? (
                              <Lock className="w-3 h-3 text-[#646b78] shrink-0" strokeWidth={1.75} />
                            ) : (
                              <span
                                className="w-1.5 h-1.5 rounded-xs shrink-0"
                                style={{ backgroundColor: map.accentHex }}
                              />
                            )}
                            <span className="truncate">{map.shortName}</span>
                          </span>
                          <span className="font-mono text-[10px] text-[#eef0f5] tabular-nums shrink-0">
                            {!mapUnlocked ? 'Soon' : `${votes}v`}
                          </span>
                        </div>
                        {mapUnlocked && isMyVote && (
                          <div className="text-[10px] font-medium text-[#ff3b1f] mt-0.5">Your vote</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {socketConnected && arenaIsRacing && (
          <div className="rounded-lg border border-[#eef0f5]/12 bg-[#11141c] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#a1a7b3]">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" strokeWidth={1.75} />
            <span>Another racer is finishing. Wait for the 45-second join window to open</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
          {socketConnected && arenaIsRacing ? (
            onEnterTrackWait ? (
              <button
                type="button"
                onClick={onEnterTrackWait}
                className="flex-1 rounded-lg bg-[#eef0f5] hover:bg-[#dfe3eb] text-[#07080d] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Car className="w-4 h-4" strokeWidth={1.75} />
                Wait in track
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="flex-1 rounded-lg bg-[#11141c] border border-[#eef0f5]/10 text-[#646b78] py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
              >
                <Lock className="w-4 h-4" strokeWidth={1.75} />
                Wait for active race
              </button>
            )
          ) : socketConnected && arenaIsJoining ? (
            <>
              {inNextQueue ? (
                <button
                  type="button"
                  onClick={onLeaveNextRace}
                  className="flex-1 rounded-lg bg-[#191d28] hover:bg-[#222736] border border-emerald-400/40 text-emerald-300 py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap tabular-nums"
                >
                  <Clock className="w-4 h-4" strokeWidth={1.75} />
                  Joined next ({arenaCountdownSec}s) · Leave
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nextRosterFull}
                  onClick={onJoinNextRace}
                  className="flex-1 rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] disabled:bg-[#11141c] disabled:text-[#646b78] text-[#eef0f5] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap tabular-nums"
                >
                  <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                  {nextRosterFull ? 'Grid full (7/7)' : `Join next race (${arenaCountdownSec}s)`}
                </button>
              )}
              {onEnterTrackWait && (
                <button
                  type="button"
                  onClick={onEnterTrackWait}
                  className="rounded-lg bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] py-3 px-3.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Car className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  Wait in track
                </button>
              )}
            </>
          ) : (
            <button
              onClick={onRaceAgain}
              className="flex-1 rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              {isSpectator ? 'Spectate again' : 'Race again'}
            </button>
          )}
          <button
            onClick={onOpenGarage}
            className="flex-1 rounded-lg bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Wrench className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
            Open garage
          </button>
          <button
            onClick={onReturnTitle}
            className="rounded-lg bg-[#0b0d14] hover:bg-[#11141c] border border-[#eef0f5]/10 text-[#a1a7b3] hover:text-[#eef0f5] px-4 py-3 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};

