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
            className="rounded-md bg-[#0b0d14]/90 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-3 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
            Exit replay
          </button>

          <div className="text-xs text-[#a1a7b3] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] flex flex-wrap items-center gap-2">
            <span className="font-display font-semibold text-[#eef0f5]">{trackName}</span>
            <span className="text-[#646b78]" aria-hidden="true">·</span>
            <span className="font-medium text-[#eef0f5]">{replayHud.focusRacerName}</span>
            <span className="text-[#646b78]" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">
              P{replayHud.position}/{replayHud.totalRacers}
            </span>
            <span className="text-[#646b78]" aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">Lap {replayHud.lap}</span>
            <span className="text-[#646b78]" aria-hidden="true">·</span>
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
                    ? 'bg-[#ff3b1f] border-[#ff3b1f] text-white'
                    : 'bg-[#0b0d14]/90 hover:bg-[#191d28] border-[#eef0f5]/12 text-[#eef0f5]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-xs border border-[#eef0f5]/30 shrink-0"
                  style={{ backgroundColor: r.paintColor }}
                />
                {r.name}
              </button>
            );
          })}

          <button
            type="button"
            onClick={onDownloadJson}
            title="Download replay JSON"
            className="rounded-md bg-[#0b0d14]/90 hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
            Save JSON
          </button>

          <button
            type="button"
            onClick={onTriggerUpload}
            title="Load another replay JSON"
            className="rounded-md bg-[#0b0d14]/90 hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
            Load JSON
          </button>
        </div>
      </div>

      {/* Collapsible Unified Bottom Replay Dock */}
      <div className="relative z-10 flex flex-col items-center pb-4 px-3 sm:px-6">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 rounded-md bg-[#0b0d14]/90 hover:bg-[#191d28] border border-[#eef0f5]/12 px-3 py-1 text-[11px] font-medium text-[#a1a7b3] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} /> : <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
          {dockCollapsed ? 'Show controls' : 'Hide controls'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-[920px] rounded-lg bg-[#0b0d14]/94 border border-[#eef0f5]/14 px-4 py-3 space-y-2.5">
            {/* Timeline Scrubber */}
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-[#eef0f5] tabular-nums w-14 shrink-0">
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
                    background: `linear-gradient(to right, #ff3b1f ${progressPct}%, rgba(238,240,245,0.14) ${progressPct}%)`,
                  }}
                />
              </div>
              <span className="font-mono text-[11px] text-[#646b78] tabular-nums w-14 text-right shrink-0">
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
                  {replayHud.playing ? <Pause className="w-3.5 h-3.5" strokeWidth={1.75} /> : <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.75} />}
                  {replayHud.playing ? 'Pause' : 'Play'}
                </button>

                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, replayHud.currentTimeMs - 5000))}
                  className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  title="Rewind 5 seconds"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
                  -5s
                </button>

                <div className="flex items-center rounded-md bg-[#11141c] border border-[#eef0f5]/10 p-0.5">
                  {SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onSetSpeed(spd)}
                      className={`rounded px-2 py-1 font-mono text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        replayHud.speedMultiplier === spd
                          ? 'bg-[#eef0f5] text-[#07080d]'
                          : 'text-[#a1a7b3] hover:text-[#eef0f5]'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Angle Camera Switcher */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-[#a1a7b3] flex items-center gap-1 mr-1">
                  <Camera className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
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
                          ? 'bg-[#191d28] border-[#eef0f5]/40 text-[#eef0f5]'
                          : 'bg-[#11141c] hover:bg-[#191d28] border-[#eef0f5]/10 text-[#a1a7b3]'
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {replayHud.cameraAngle === 'orbit' && (
              <div className="text-[11px] text-[#a1a7b3] text-center">
                Drag anywhere across the 3D scene to orbit around {replayHud.focusRacerName}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
