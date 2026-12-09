import React, { useMemo } from 'react';
import { Lock, LogIn, LogOut } from 'lucide-react';
import type { LeaderboardEntry, PlayerProfile, TrackMapId } from '../shared/types';
import { TRACK_MAPS, getTrackMapConfig } from '../game/maps';

/**
 * One broadcast accent per circuit. Values come from the existing map palette:
 * North Pole ice blue, Helios red, Magma orange, Sakura pink, Blockcraft green,
 * Starlight blue, Glacier cyan.
 */
const CIRCUIT_ACCENT: Record<TrackMapId, string> = {
  christmas: '#7dd3fc',
  canyon: '#ff3b1f',
  foundry: '#f97316',
  sakura: '#f472b6',
  voxel: '#22c55e',
  orbital: '#38bdf8',
  glacier: '#00f0ff',
};

const PANEL = 'bg-[#0b0d10]';
const RULE = 'border-white/[0.09]';

function formatLap(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--.---';
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const millis = Math.floor(ms % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

interface BroadcastMenuProps {
  selectedMapId: TrackMapId;
  profile: PlayerProfile;
  signedIn: boolean;
  leaderboard: LeaderboardEntry[];
  isMapUnlocked: (mapId: TrackMapId) => boolean;
  onSelectMap: (mapId: TrackMapId) => void;
  onRace: () => void;
  onFreeDrive: () => void;
  onGarage: () => void;
  onMultiplayer: () => void;
  onCases: () => void;
  onAdvent: () => void;
  onLoadReplay: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onEditName: () => void;
}

const SECONDARY_ACTIONS: Array<{ key: string; label: string }> = [
  { key: 'free-drive', label: 'Free drive' },
  { key: 'garage', label: 'Garage' },
  { key: 'multiplayer', label: 'Multiplayer' },
  { key: 'cases', label: 'Cases' },
  { key: 'advent', label: 'Advent 24' },
  { key: 'replay', label: 'Load replay' },
];

export const BroadcastMenu: React.FC<BroadcastMenuProps> = ({
  selectedMapId,
  profile,
  signedIn,
  leaderboard,
  isMapUnlocked,
  onSelectMap,
  onRace,
  onFreeDrive,
  onGarage,
  onMultiplayer,
  onCases,
  onAdvent,
  onLoadReplay,
  onSignIn,
  onSignOut,
  onEditName,
}) => {
  const raceMap = getTrackMapConfig(selectedMapId);
  const accent = CIRCUIT_ACCENT[selectedMapId] ?? CIRCUIT_ACCENT.christmas;
  // Data can arrive late or incomplete. Every value below falls back to a plain default.
  const coins = Number.isFinite(profile?.coins) ? Math.max(0, Math.floor(profile.coins)) : 0;
  const driverName = profile?.playerName?.trim() || 'GUEST';

  const timingRows = useMemo(() => {
    const rows = (Array.isArray(leaderboard) ? leaderboard : [])
      .filter((entry): entry is LeaderboardEntry => Boolean(entry) && typeof entry === 'object')
      .map((entry) => ({
        entry,
        lapMs: Number(entry.bestLapsByMap?.[selectedMapId]),
      }))
      .filter((row) => Number.isFinite(row.lapMs) && row.lapMs > 0)
      .sort((a, b) => a.lapMs - b.lapMs)
      .slice(0, 5);
    return Array.from({ length: 5 }, (_, index) => rows[index] ?? null);
  }, [leaderboard, selectedMapId]);

  const actionHandlers: Record<string, () => void> = {
    'free-drive': onFreeDrive,
    garage: onGarage,
    multiplayer: onMultiplayer,
    cases: onCases,
    advent: onAdvent,
    replay: onLoadReplay,
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20" aria-label="Main menu">
      {/* The only blurred layer: one sheet over the 3D scene. */}
      <div className="absolute inset-0 bg-[#07080d]/88 backdrop-blur-[3px]" aria-hidden="true" />

      <div className="relative flex h-full w-full flex-col">
        {/* TOP BAR */}
        <header
          className={`pointer-events-auto flex h-[50px] shrink-0 items-center justify-between gap-4 border-b ${RULE} ${PANEL} px-4 sm:px-6`}
        >
          <div className="flex min-w-0 items-baseline gap-3">
            <span className="truncate font-display text-[15px] font-bold uppercase leading-none tracking-[0.02em] text-[#eef0f5]">
              {raceMap.name}
            </span>
            <span className="shrink-0 font-display text-[13px] font-bold uppercase leading-none tracking-[0.02em] text-[#646b78]">
              {raceMap.lengthLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="font-display text-[13px] font-bold uppercase tracking-[0.02em] text-[#eef0f5]">
              {coins.toLocaleString()} <span className="text-[#646b78]">CR</span>
            </span>
            <span
              className="h-4 w-px"
              style={{ backgroundColor: 'rgba(255,255,255,0.09)' }}
              aria-hidden="true"
            />
            {signedIn ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onEditName}
                  title="Change driver callsign"
                  className="text-[11px] font-medium text-[#a1a7b3] hover:text-[#eef0f5]"
                >
                  {driverName}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="flex h-7 w-7 items-center justify-center text-[#a1a7b3] hover:text-[#eef0f5]"
                >
                  <LogOut size={14} strokeWidth={1.5} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="flex items-center gap-1.5 text-[11px] font-medium text-[#a1a7b3] hover:text-[#eef0f5]"
              >
                <LogIn size={14} strokeWidth={1.5} />
                Sign in
              </button>
            )}
          </div>
        </header>

        {/* THREE-ZONE BODY */}
        <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          <div className="flex h-full w-full flex-col md:grid md:grid-cols-[280px_minmax(0,1fr)_320px]">
            {/* LEFT: CIRCUIT LIST */}
            <nav
              aria-label="Circuits"
              className={`order-2 flex flex-col border-y ${RULE} md:order-none md:min-h-0 md:overflow-y-auto md:border-y-0 md:border-r ${PANEL}`}
            >
              <div className={`flex items-center border-b ${RULE} px-4 py-2.5`}>
                <span className="font-display text-[12px] font-bold uppercase tracking-[0.02em] text-[#a1a7b3]">
                  Circuits
                </span>
              </div>
              <ul>
                {TRACK_MAPS.map((map, index) => {
                  const isSelected = map.id === selectedMapId;
                  const unlocked = isMapUnlocked(map.id);
                  return (
                    <li key={map.id}>
                      <button
                        type="button"
                        onClick={() => onSelectMap(map.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`flex h-11 w-full items-center gap-3 border-l-2 px-4 text-left transition-colors duration-[120ms] ease-out ${
                          isSelected
                            ? 'bg-white/[0.045]'
                            : 'border-l-transparent hover:bg-white/[0.02]'
                        }`}
                        style={isSelected ? { borderLeftColor: accent } : undefined}
                      >
                        <span
                          className={`w-6 shrink-0 font-display text-[13px] font-bold leading-none tracking-[0.02em] ${
                            isSelected ? 'text-[#eef0f5]' : 'text-[#646b78]'
                          }`}
                        >
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`min-w-0 flex-1 truncate text-[12px] font-medium ${
                            isSelected ? 'text-[#eef0f5]' : 'text-[#a1a7b3]'
                          }`}
                        >
                          {map.shortName}
                        </span>
                        {!unlocked && (
                          <Lock size={12} strokeWidth={1.5} className="shrink-0 text-[#646b78]" />
                        )}
                        <span className="shrink-0 font-display text-[12px] font-bold tracking-[0.02em] text-[#646b78]">
                          {map.lengthLabel}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* CENTRE: TITLE ON THE SHEET */}
            <section className="order-1 flex min-h-[320px] flex-col justify-end px-6 pb-10 pt-12 md:order-none md:min-h-0 md:px-10 md:pb-14">
              <h1
                className="select-none font-display text-[clamp(52px,6.2vw,96px)] font-bold uppercase leading-[0.82] tracking-[0.02em] text-[#eef0f5]"
                aria-label="Apex Overdrive"
              >
                Apex
                <br />
                Overdrive
              </h1>
              <p className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] text-[#eef0f5]">
                <span>{raceMap.name}</span>
                <span className="text-[#3d434d]" aria-hidden="true">
                  /
                </span>
                <span className="font-display text-[13px] font-bold uppercase tracking-[0.02em] text-[#a1a7b3]">
                  {raceMap.lengthLabel}
                </span>
              </p>
            </section>

            {/* RIGHT: TIMING TOWER */}
            <aside
              aria-label="Timing tower"
              className={`order-3 flex flex-col border-t ${RULE} md:order-none md:min-h-0 md:border-t-0 md:border-l ${PANEL}`}
            >
              <div className={`flex items-baseline justify-between border-b ${RULE} px-4 py-2.5`}>
                <span className="font-display text-[12px] font-bold uppercase tracking-[0.02em] text-[#a1a7b3]">
                  Timing
                </span>
                <span className="text-[9px] uppercase tracking-[0.16em] text-[#646b78]">Best lap</span>
              </div>
              <div
                className={`flex items-center gap-2 border-b ${RULE} px-4 py-1.5 text-[9px] uppercase tracking-[0.16em] text-[#646b78]`}
              >
                <span className="w-5">#</span>
                <span className="flex-1">Driver</span>
                <span>Time</span>
              </div>
              <ol>
                {timingRows.map((row, index) => (
                  <li
                    key={row ? (row.entry.uid ?? `row-${index}`) : `empty-${index}`}
                    className={`flex h-9 items-center gap-2 border-b ${RULE} px-4 transition-colors duration-[90ms] ease-out`}
                  >
                    <span className="w-5 shrink-0 font-display text-[12px] font-bold tracking-[0.02em] text-[#646b78]">
                      {index + 1}
                    </span>
                    <span
                      className={`min-w-0 flex-1 truncate text-[12px] ${
                        row ? 'text-[#eef0f5]' : 'text-[#3d434d]'
                      }`}
                    >
                      {row ? (row.entry.playerName?.trim() || 'UNKNOWN') : '—'}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        index === 0 && row ? '' : 'text-[#a1a7b3]'
                      }`}
                      style={index === 0 && row ? { color: accent } : undefined}
                    >
                      {row ? formatLap(row.lapMs) : '--:--.---'}
                    </span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </div>

        {/* BOTTOM BAR */}
        <footer
          className={`pointer-events-auto flex h-[76px] shrink-0 items-center gap-5 overflow-x-auto border-t ${RULE} ${PANEL} px-4 sm:px-6`}
        >
          <button
            type="button"
            onClick={onRace}
            className="flex h-10 shrink-0 items-center gap-5 px-4 font-display text-[15px] font-bold uppercase leading-none tracking-[0.02em] hover:opacity-90 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-white/60"
            style={{ backgroundColor: accent, color: '#07080d' }}
          >
            Race
            <kbd className="border border-black/25 px-1.5 py-0.5 font-sans text-[10px] font-medium normal-case tracking-normal">
              Enter
            </kbd>
          </button>

          <span
            className="h-5 w-px shrink-0"
            style={{ backgroundColor: 'rgba(255,255,255,0.09)' }}
            aria-hidden="true"
          />

          <nav aria-label="Secondary actions" className="flex items-center gap-5 whitespace-nowrap">
            {SECONDARY_ACTIONS.map((action) => (
              <button
                key={action.key}
                type="button"
                onClick={actionHandlers[action.key]}
                className="text-[11px] font-medium text-[#8b919d] hover:text-[#eef0f5]"
              >
                {action.label}
              </button>
            ))}
          </nav>
        </footer>
      </div>
    </div>
  );
};
