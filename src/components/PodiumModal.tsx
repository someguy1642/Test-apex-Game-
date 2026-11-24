import React, { useState } from 'react';
import { Trophy, Coins, RotateCcw, Wrench, Play, Home, CheckCircle2, Download, Film } from 'lucide-react';
import type { DailyMission, PodiumEntry } from '../shared/types';

function formatTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({ onResume, onRestart, onQuitToTitle }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/82 p-4">
      <div className="w-full max-w-sm rounded-lg bg-[#0b0e15] border border-white/12 p-6 shadow-2xl space-y-5">
        <div>
          <div className="text-[11px] font-semibold text-slate-400">Helios Gorge GP</div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">Race Paused</h2>
        </div>

        <div className="space-y-2">
          <button
            onClick={onResume}
            className="w-full rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume Race
          </button>
          <button
            onClick={onRestart}
            className="w-full rounded-md bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-white py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Restart
          </button>
          <button
            onClick={onQuitToTitle}
            className="w-full rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-slate-300 py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface PodiumModalProps {
  standings: PodiumEntry[];
  localPlayerId: string;
  coinsEarned: number;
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
  coinsEarned,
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

  const handleSaveReplay = () => {
    onDownloadReplay();
    setReplaySaved(true);
    window.setTimeout(() => setReplaySaved(false), 2400);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/84 p-4">
      <div className="w-full max-w-xl rounded-lg bg-[#0b0e15] border border-white/12 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Official Classification</div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                {isSpectator
                  ? winner
                    ? `Winner: ${winner.name}`
                    : 'Race Ended'
                  : playerEntry.place === 1
                    ? 'Victory — 1st Place'
                    : `Finished #${playerEntry.place}`}
              </h2>
            </div>
          </div>

          <div className="text-right shrink-0">
            {isSpectator ? (
              <div className="font-mono text-xs font-semibold text-sky-300">Spectator Mode</div>
            ) : (
              <div className="flex items-center justify-end gap-1.5 font-display text-lg font-bold text-amber-300 tabular-nums">
                <Coins className="w-4 h-4 text-amber-400" />
                +{coinsEarned + missionBonusCoins} CR
              </div>
            )}
            <div className="text-[11px] text-slate-400 tabular-nums">
              Best Lap <span className="font-mono text-slate-200">{formatTime(bestLapMs)}</span>
            </div>
          </div>
        </div>

        {completedMissions.length > 0 && (
          <div className="border-y border-emerald-400/25 bg-emerald-500/[0.06] px-3 py-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-emerald-300">
              Daily Missions Completed (+{missionBonusCoins} Bonus CR)
            </div>
            {completedMissions.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-xs text-white">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {m.title}
                </span>
                <span className="font-display font-bold text-amber-300 tabular-nums">+{m.rewardCoins} CR</span>
              </div>
            ))}
          </div>
        )}

        {/* Motorsport Classification Table */}
        <div className="divide-y divide-white/8 border-y border-white/10">
          {standings.map((entry) => {
            const isYou = entry.id === localPlayerId;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between px-2 py-2.5 ${
                  isYou ? 'bg-white/[0.04]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 text-center font-display text-sm font-extrabold tabular-nums shrink-0 ${
                      entry.place === 1
                        ? 'text-amber-300'
                        : entry.place === 2
                          ? 'text-slate-200'
                          : entry.place === 3
                            ? 'text-amber-600'
                            : 'text-slate-500'
                    }`}
                  >
                    {entry.place}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs border border-white/20 shrink-0"
                    style={{ backgroundColor: entry.paintColor }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {entry.name}
                      {isYou && <span className="text-sky-300 font-normal"> · You</span>}
                    </div>
                    <div className="text-[11px] text-slate-400 capitalize">{entry.carModel}</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-medium text-slate-200 tabular-nums">
                    {entry.finishTimeMs ? formatTime(entry.finishTimeMs) : 'Running'}
                  </div>
                  <div className="font-display text-[11px] font-bold text-amber-400 tabular-nums">
                    +{entry.rewardCoins} CR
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
              className={`rounded-md py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors border whitespace-nowrap ${
                replaySaved
                  ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-slate-100'
              }`}
            >
              {replaySaved ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : <Download className="w-4 h-4 text-sky-300" />}
              {replaySaved ? 'Replay Saved' : 'Save Replay JSON'}
            </button>
            <button
              type="button"
              onClick={onWatchReplay}
              className="rounded-md bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 text-sky-100 py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Film className="w-4 h-4 text-sky-300" />
              Watch Replay
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            onClick={onRaceAgain}
            className="flex-1 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            {isSpectator ? 'Spectate Again' : 'Race Again'}
          </button>
          <button
            onClick={onOpenGarage}
            className="flex-1 rounded-md bg-white/10 hover:bg-white/18 border border-white/12 text-white py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Wrench className="w-4 h-4 text-amber-400" />
            Open Garage
          </button>
          <button
            onClick={onReturnTitle}
            className="rounded-md bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 px-4 py-3 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};

