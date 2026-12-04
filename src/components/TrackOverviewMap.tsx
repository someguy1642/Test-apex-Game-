import React, { useMemo } from 'react';
import { Flag, Map as MapIcon, Navigation, Plane, X } from 'lucide-react';
import type { HudSnapshot } from '../shared/types';

interface TrackOverviewMapProps {
  minimapPath: Array<{ x: number; z: number }>;
  racers: HudSnapshot['minimapRacers'];
  missiles: HudSnapshot['minimapMissiles'];
  totalLaps: number;
  militaryMode: HudSnapshot['militaryMode'];
  spectateTargetId?: string | null;
  onSpectateRacer?: (racerId: string) => void;
  onClose: () => void;
}

const SVG_WIDTH = 360;
const SVG_HEIGHT = 300;
const SVG_PADDING = 28;

export const TrackOverviewMap: React.FC<TrackOverviewMapProps> = ({
  minimapPath,
  racers,
  missiles,
  totalLaps,
  militaryMode,
  spectateTargetId = null,
  onSpectateRacer,
  onClose,
}) => {
  const anyJetOrBase = militaryMode !== 'none' || racers.some((r) => r.isJet || r.x < -140);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    if (minimapPath.length > 0) {
      for (const p of minimapPath) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.z < minZ) minZ = p.z;
        if (p.z > maxZ) maxZ = p.z;
      }
    } else {
      minX = -150;
      maxX = 300;
      minZ = -200;
      maxZ = 340;
    }

    // Include Fort Helios Airbase landmark & ensure any off-track racer / jet stays visible
    minX = Math.min(minX, -335);
    for (const r of racers) {
      if (r.x < minX) minX = r.x;
      if (r.x > maxX) maxX = r.x;
      if (r.z < minZ) minZ = r.z;
      if (r.z > maxZ) maxZ = r.z;
    }

    return {
      minX: minX - 28,
      maxX: maxX + 28,
      minZ: minZ - 28,
      maxZ: maxZ + 28,
    };
  }, [minimapPath, racers]);

  const toMapCoord = (x: number, z: number) => {
    const worldW = bounds.maxX - bounds.minX || 1;
    const worldH = bounds.maxZ - bounds.minZ || 1;
    const drawW = SVG_WIDTH - SVG_PADDING * 2;
    const drawH = SVG_HEIGHT - SVG_PADDING * 2;
    const scale = Math.min(drawW / worldW, drawH / worldH);
    const ox = (SVG_WIDTH - worldW * scale) / 2;
    const oz = (SVG_HEIGHT - worldH * scale) / 2;
    return {
      cx: ox + (x - bounds.minX) * scale,
      cy: oz + (z - bounds.minZ) * scale,
    };
  };

  const trackGeometry = useMemo(() => {
    if (minimapPath.length < 3) {
      return {
        pathD: '',
        startFinish: null,
        sectors: [] as Array<{ label: string; cx: number; cy: number }>,
        arrows: [] as Array<{ cx: number; cy: number; angleDeg: number }>,
      };
    }

    const mapped = minimapPath.map((p) => toMapCoord(p.x, p.z));
    const pathD =
      mapped
        .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.cx.toFixed(1)},${pt.cy.toFixed(1)}`)
        .join(' ') + ' Z';

    // Start/Finish perpendicular line at index 0
    const p0 = mapped[0];
    const pNext = mapped[1];
    const dx = pNext.cx - p0.cx;
    const dy = pNext.cy - p0.cy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const startFinish = {
      x1: p0.cx - nx * 9,
      y1: p0.cy - ny * 9,
      x2: p0.cx + nx * 9,
      y2: p0.cy + ny * 9,
      labelX: p0.cx + nx * 16,
      labelY: p0.cy + ny * 16,
    };

    // Sector split markers at 1/3 and 2/3 along loop
    const idxS2 = Math.floor(mapped.length / 3);
    const idxS3 = Math.floor((mapped.length * 2) / 3);
    const sectors = [
      { label: 'S2', cx: mapped[idxS2].cx, cy: mapped[idxS2].cy },
      { label: 'S3', cx: mapped[idxS3].cx, cy: mapped[idxS3].cy },
    ];

    // Direction-of-travel arrows sampled at 4 spots
    const arrows: Array<{ cx: number; cy: number; angleDeg: number }> = [];
    for (const frac of [0.14, 0.39, 0.64, 0.89]) {
      const idx = Math.floor(mapped.length * frac);
      const a = mapped[idx];
      const b = mapped[(idx + 1) % mapped.length];
      const angleDeg = (Math.atan2(b.cx - a.cx, -(b.cy - a.cy)) * 180) / Math.PI;
      arrows.push({ cx: a.cx, cy: a.cy, angleDeg });
    }

    return { pathD, startFinish, sectors, arrows };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimapPath, bounds]);

  const baseBox = useMemo(() => {
    const tl = toMapCoord(-330, -20);
    const br = toMapCoord(-170, 140);
    return {
      x: tl.cx,
      y: tl.cy,
      w: Math.max(12, br.cx - tl.cx),
      h: Math.max(12, br.cy - tl.cy),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds]);

  // Draw non-player racers first so the player's marker is always layered on top
  const renderOrderRacers = useMemo(
    () => [...racers].sort((a, b) => Number(a.isPlayer) - Number(b.isPlayer)),
    [racers],
  );

  return (
    <div
      className="pointer-events-auto fixed top-16 right-4 z-30 w-[calc(100vw-2rem)] max-w-[600px] rounded-xl bg-[#0b0d14]/96 border border-[#eef0f5]/14 shadow-2xl overflow-hidden"
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-label="Track Overview Map"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#eef0f5]/10 bg-[#11141c]">
        <div className="flex items-center gap-2">
          <MapIcon className="w-4 h-4 text-[#a1a7b3] shrink-0" strokeWidth={1.75} />
          <div className="flex items-baseline gap-2">
            <span className="font-display text-xs font-semibold text-[#eef0f5]">
              Track overview
            </span>
            <span className="text-[11px] text-[#646b78]">Helios Gorge GP</span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400 tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Live · {racers.length} racers
          </span>
          <span className="rounded bg-[#0b0d14] border border-[#eef0f5]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#a1a7b3]">
            M
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Track Overview Map"
            className="w-6 h-6 rounded-md hover:bg-[#191d28] text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Body: Circuit Map + Live Racer Telemetry List */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_196px] divide-y sm:divide-y-0 sm:divide-x divide-[#eef0f5]/10">
        {/* High-Level Map Canvas */}
        <div className="relative p-2 bg-[#07080d]/85">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full h-auto block max-h-[300px]"
          >
            {/* Subtle Coordinate Grid */}
            <defs>
              <pattern
                id="overview-grid"
                width="30"
                height="30"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 30 0 L 0 0 0 30"
                  fill="none"
                  stroke="rgba(255,255,255,0.045)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="url(#overview-grid)" rx="6" />

            {/* Cardinal Compass Ticks */}
            <text
              x={SVG_WIDTH / 2}
              y="13"
              textAnchor="middle"
              className="fill-slate-500 font-mono text-[9px] font-semibold"
            >
              N
            </text>
            <text
              x={SVG_WIDTH - 10}
              y={SVG_HEIGHT / 2 + 3}
              textAnchor="middle"
              className="fill-slate-600 font-mono text-[9px]"
            >
              E
            </text>
            <text
              x="10"
              y={SVG_HEIGHT / 2 + 3}
              textAnchor="middle"
              className="fill-slate-600 font-mono text-[9px]"
            >
              W
            </text>

            {/* Fort Helios Military Airbase Landmark */}
            <g opacity={anyJetOrBase ? 1 : 0.55}>
              <rect
                x={baseBox.x}
                y={baseBox.y}
                width={baseBox.w}
                height={baseBox.h}
                rx="3"
                fill="rgba(245,158,11,0.12)"
                stroke="rgba(245,158,11,0.55)"
                strokeWidth="1"
                strokeDasharray="3 2"
              />
              <text
                x={baseBox.x + baseBox.w / 2}
                y={baseBox.y - 4}
                textAnchor="middle"
                className="fill-amber-300/85 font-mono text-[8px] font-semibold"
              >
                Airbase
              </text>
            </g>

            {/* Multi-Layer Circuit Spline */}
            {trackGeometry.pathD && (
              <>
                <path
                  d={trackGeometry.pathD}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="13"
                  strokeLinejoin="round"
                />
                <path
                  d={trackGeometry.pathD}
                  fill="none"
                  stroke="#0d1320"
                  strokeWidth="9"
                  strokeLinejoin="round"
                />
                <path
                  d={trackGeometry.pathD}
                  fill="none"
                  stroke="rgba(56,189,248,0.8)"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Track Direction Chevrons */}
            {trackGeometry.arrows.map((a, idx) => (
              <g
                key={idx}
                transform={`translate(${a.cx.toFixed(1)}, ${a.cy.toFixed(1)}) rotate(${a.angleDeg.toFixed(1)})`}
              >
                <path
                  d="M 0,-4 L 3.2,2.5 L 0,0.8 L -3.2,2.5 Z"
                  fill="rgba(186,230,253,0.72)"
                />
              </g>
            ))}

            {/* Sector Markers */}
            {trackGeometry.sectors.map((sec) => (
              <g key={sec.label}>
                <circle
                  cx={sec.cx}
                  cy={sec.cy}
                  r="3.2"
                  fill="#090b10"
                  stroke="rgba(148,163,184,0.8)"
                  strokeWidth="1.2"
                />
                <text
                  x={sec.cx + 6}
                  y={sec.cy - 5}
                  className="fill-slate-400 font-mono text-[8px] font-semibold"
                  style={{ paintOrder: 'stroke', stroke: '#06080d', strokeWidth: '2.5px' }}
                >
                  {sec.label}
                </text>
              </g>
            ))}

            {/* Start / Finish Gate */}
            {trackGeometry.startFinish && (
              <g>
                <line
                  x1={trackGeometry.startFinish.x1}
                  y1={trackGeometry.startFinish.y1}
                  x2={trackGeometry.startFinish.x2}
                  y2={trackGeometry.startFinish.y2}
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeLinecap="butt"
                />
                <line
                  x1={trackGeometry.startFinish.x1}
                  y1={trackGeometry.startFinish.y1}
                  x2={trackGeometry.startFinish.x2}
                  y2={trackGeometry.startFinish.y2}
                  stroke="#ff3b1f"
                  strokeWidth="3"
                  strokeDasharray="3 3"
                />
                <text
                  x={trackGeometry.startFinish.labelX}
                  y={trackGeometry.startFinish.labelY}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-white font-mono text-[8px] font-semibold"
                  style={{ paintOrder: 'stroke', stroke: '#06080d', strokeWidth: '2.5px' }}
                >
                  S/F
                </text>
              </g>
            )}

            {/* Active Homing Missiles */}
            {missiles.map((m, idx) => {
              const c = toMapCoord(m.x, m.z);
              return (
                <g key={idx}>
                  <circle cx={c.cx} cy={c.cy} r="4.5" fill="rgba(255,59,31,0.3)" />
                  <circle cx={c.cx} cy={c.cy} r="2.2" fill="#ff3b1f" />
                </g>
              );
            })}

            {/* Live Racer Markers */}
            {renderOrderRacers.map((r) => {
              const c = toMapCoord(r.x, r.z);
              const labelOffsetY = c.cy < 26 ? 15 : -11;
              const shortName = r.isPlayer ? `${r.name} (You)` : r.name;

              return (
                <g key={r.id}>
                  {r.isPlayer && (
                    <circle
                      cx={c.cx}
                      cy={c.cy}
                      r="10"
                      fill="rgba(255,59,31,0.18)"
                      stroke="rgba(255,59,31,0.65)"
                      strokeWidth="1"
                    />
                  )}
                  <g
                    transform={`translate(${c.cx.toFixed(1)}, ${c.cy.toFixed(1)}) rotate(${r.headingDeg})`}
                  >
                    {r.isJet ? (
                      <polygon
                        points="0,-7.5 5.5,5.5 0,2.5 -5.5,5.5"
                        fill={r.isPlayer ? '#38bdf8' : r.color}
                        stroke="#ffffff"
                        strokeWidth="1.2"
                      />
                    ) : (
                      <polygon
                        points="0,-6.5 5,5 0,2.5 -5,5"
                        fill={r.isPlayer ? '#ffffff' : r.color}
                        stroke={r.isPlayer ? '#ff3b1f' : '#090b10'}
                        strokeWidth={r.isPlayer ? 1.8 : 1.2}
                      />
                    )}
                  </g>
                  <text
                    x={c.cx}
                    y={c.cy + labelOffsetY}
                    textAnchor="middle"
                    className={`font-mono text-[8.5px] font-semibold ${
                      r.isPlayer ? 'fill-white' : 'fill-slate-200'
                    }`}
                    style={{
                      paintOrder: 'stroke',
                      stroke: '#06080d',
                      strokeWidth: '3px',
                      strokeLinejoin: 'round',
                    }}
                  >
                    #{r.position} {shortName}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Live Racer Locations & Grid Order List */}
        <div className="flex flex-col justify-between p-3 space-y-3 bg-[#0b0d14]/95">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#646b78]">
              <span>Live positions</span>
              <span>Lap</span>
            </div>
            <div className="divide-y divide-[#eef0f5]/8 border-t border-[#eef0f5]/10">
              {racers.map((r) => {
                const isFocused = r.isPlayer || r.id === spectateTargetId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={!onSpectateRacer}
                    onClick={() => onSpectateRacer?.(r.id)}
                    className={`w-full text-left flex items-center justify-between gap-2 py-1.5 px-1.5 rounded-xs transition-colors ${
                      isFocused ? 'bg-[#191d28]' : ''
                    } ${onSpectateRacer ? 'hover:bg-[#191d28] cursor-pointer' : 'cursor-default'}`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-4 font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                          r.position === 1
                            ? 'text-amber-300'
                            : r.position === 2
                              ? 'text-[#eef0f5]'
                              : r.position === 3
                                ? 'text-amber-600'
                                : 'text-[#646b78]'
                        }`}
                      >
                        {r.position}
                      </span>
                      <span
                        className="w-2 h-2 rounded-[2px] border border-[#eef0f5]/25 shrink-0"
                        style={{ backgroundColor: r.color }}
                      />
                      <span
                        className={`text-xs truncate ${
                          isFocused ? 'font-semibold text-[#eef0f5]' : 'font-medium text-[#a1a7b3]'
                        }`}
                      >
                        {r.name}
                      </span>
                      {r.isJet && <Plane className="w-3 h-3 text-[#a1a7b3] shrink-0" strokeWidth={1.75} />}
                    </div>

                    <span className="font-mono text-[10px] text-[#646b78] tabular-nums shrink-0">
                      {r.finished ? 'Fin' : `${Math.min(r.lap, totalLaps)}/${totalLaps}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[#eef0f5]/10 grid grid-cols-2 gap-y-1.5 gap-x-2 text-[10px] text-[#a1a7b3]">
            <span className="inline-flex items-center gap-1.5">
              <Navigation className="w-2.5 h-2.5 text-[#eef0f5]" strokeWidth={1.75} />
              You
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Flag className="w-2.5 h-2.5 text-[#ff3b1f]" strokeWidth={1.75} />
              Start / Finish
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
              Rival racer
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ff3b1f] inline-block" />
              Missile
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
