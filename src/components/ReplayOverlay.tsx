import React, { useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Pause,
  Play,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { ReplayCameraAngle, ReplayHudState } from '../shared/types';

interface ReplayOverlayProps {
  replayHud: ReplayHudState;
  trackName: string;
  onTogglePlay: () => void;
  onSeek: (timeMs: number) => void;
  onSetSpeed: (speed: 0.5 | 1 | 2 | 4) => void;
  onSetCameraAngle: (angle: ReplayCameraAngle) => void;
  onSelectRacer: (racerId: string) => void;
  onOrbitDrag: (deltaRad: number) => void;
  onDownloadJson: () => void;
  onTriggerUpload: () => void;
  onExit: () => void;
}

function formatReplayClock(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

const CAMERA_ANGLES: Array<{ id: ReplayCameraAngle; label: string }> = [
  { id: 'chase', label: 'Chase' },
  { id: 'hood', label: 'Hood' },
  { id: 'side', label: 'Side' },
  { id: 'heli', label: 'Heli' },
  { id: 'cinematic', label: 'TV Cam' },
  { id: 'orbit', label: 'Orbit' },
];

const SPEEDS: Array<0.5 | 1 | 2 | 4> = [0.5, 1, 2, 4];

export const ReplayOverlay: React.FC<ReplayOverlayProps> = ({
  replayHud,
  trackName,
  onTogglePlay,
  onSeek,
  onSetSpeed,
  onSetCameraAngle,
  onSelectRacer,
  onOrbitDrag,
  onDownloadJson,
  onTriggerUpload,
  onExit,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);

  if (!replayHud.active) return null;

  const progressPct =
    replayHud.durationMs > 0
      ? Math.min(100, Math.max(0, (replayHud.currentTimeMs / replayHud.durationMs) * 100))
      : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Interactive drag surface for 360 Orbit camera */}
      {replayHud.cameraAngle === 'orbit' && (
        <div
          className="pointer-events-auto absolute inset-0 cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            draggingRef.current = true;
            lastXRef.current = e.clientX;
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            const dx = e.clientX - lastXRef.current;
            lastXRef.current = e.clientX;
            onOrbitDrag(dx * 0.008);
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            try {
              (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
            } catch {
              // ignore if not captured
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
        />
      )}

      {/* Minimal Top Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExit}
            className="rounded-md bg-[#090b10]/88 hover:bg-[#141a26] border border-white/15 text-slate-100 px-3 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5 text-rose-400" />
            Exit Replay
          </button>

          <div className="text-xs text-slate-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] flex flex-wrap items-center gap-2">
            <span className="font-display font-bold text-white">{trackName}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-semibold text-sky-300">{replayHud.focusRacerName}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">
              P{replayHud.position}/{replayHud.totalRacers}
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">Lap {replayHud.lap}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] text-amber-300 tabular-nums">
              {replayHud.speedKmh} km/h
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {replayHud.racers.map((r) => {
            const selected = r.id === replayHud.focusRacerId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRacer(r.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-[#ff3b1f] border-[#ff5138] text-white'
                    : 'bg-[#090b10]/88 hover:bg-[#141a26] border-white/12 text-slate-200'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-xs border border-white/30 shrink-0"
                  style={{ backgroundColor: r.paintColor }}
                />
                {r.name}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onDownloadJson}
            title="Download Replay JSON"
            className="rounded-md bg-[#090b10]/88 hover:bg-[#141a26] border border-white/12 text-slate-100 px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-sky-300" />
            Save JSON
          </button>

          <button
            type="button"
            onClick={onTriggerUpload}
            title="Load Another Replay JSON"
            className="rounded-md bg-[#090b10]/88 hover:bg-[#141a26] border border-white/12 text-slate-100 px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-amber-300" />
            Load JSON
          </button>
        </div>
      </div>

      {/* Collapsible Unified Bottom Replay Dock */}
      <div className="relative z-10 flex flex-col items-center pb-4 px-3 sm:px-6">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 rounded-md bg-[#090b10]/88 hover:bg-[#141a26] border border-white/12 px-3 py-1 text-[11px] font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[920px] rounded-lg bg-[#090b10]/92 border border-white/12 px-4 py-3 shadow-2xl space-y-2.5">
            {/* Timeline Scrubber */}
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-slate-200 tabular-nums w-14 shrink-0">
                {formatReplayClock(replayHud.currentTimeMs)}
              </span>
              <div className="relative flex-1 flex items-center">
                <input
                  type="range"
                  min={0}
                  max={Math.max(100, replayHud.durationMs)}
                  step={50}
                  value={replayHud.currentTimeMs}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Replay timeline"
                  className="w-full h-1.5 accent-[#ff3b1f] cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, #ff3b1f ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
                  }}
                />
              </div>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums w-14 text-right shrink-0">
                {formatReplayClock(replayHud.durationMs)}
              </span>
            </div>

            {/* Playback Transport + Camera Angle Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
              {/* Play, Rewind, Speed */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  {replayHud.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  {replayHud.playing ? 'Pause' : 'Play'}
                </button>

                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, replayHud.currentTimeMs - 5000))}
                  className="rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-slate-200 px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  title="Rewind 5 seconds"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  -5s
                </button>

                <div className="flex items-center rounded-md bg-white/[0.04] border border-white/10 p-0.5">
                  {SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onSetSpeed(spd)}
                      className={`rounded px-2 py-1 font-mono text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        replayHud.speedMultiplier === spd
                          ? 'bg-white text-[#090b10]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Angle Camera Switcher */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-slate-400 flex items-center gap-1 mr-1">
                  <Camera className="w-3.5 h-3.5 text-sky-300" />
                  <span className="hidden sm:inline">Camera</span>
                </span>
                {CAMERA_ANGLES.map((cam) => {
                  const active = replayHud.cameraAngle === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSetCameraAngle(cam.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors border whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-sky-500/22 border-sky-400/55 text-sky-100'
                          : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-slate-300'
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {replayHud.cameraAngle === 'orbit' && (
              <div className="text-[11px] text-slate-400 text-center">
                Drag anywhere across the 3D scene to orbit around {replayHud.focusRacerName}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
