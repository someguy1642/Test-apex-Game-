import React from 'react';

interface FlakeSpec {
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  opacity: number;
}

const SNOWFLAKES: FlakeSpec[] = [
  { leftPct: 4, sizePx: 4, durationSec: 11, delaySec: -2, opacity: 0.55 },
  { leftPct: 9, sizePx: 3, durationSec: 14, delaySec: -6, opacity: 0.4 },
  { leftPct: 14, sizePx: 5, durationSec: 9.5, delaySec: -4, opacity: 0.6 },
  { leftPct: 19, sizePx: 3, durationSec: 13, delaySec: -9, opacity: 0.35 },
  { leftPct: 24, sizePx: 4, durationSec: 10.5, delaySec: -1, opacity: 0.5 },
  { leftPct: 30, sizePx: 5, durationSec: 12, delaySec: -7, opacity: 0.58 },
  { leftPct: 35, sizePx: 3, durationSec: 15, delaySec: -3, opacity: 0.35 },
  { leftPct: 41, sizePx: 4, durationSec: 11.5, delaySec: -8, opacity: 0.52 },
  { leftPct: 47, sizePx: 3, durationSec: 13.5, delaySec: -5, opacity: 0.42 },
  { leftPct: 52, sizePx: 5, durationSec: 10, delaySec: -2.5, opacity: 0.62 },
  { leftPct: 58, sizePx: 4, durationSec: 12.5, delaySec: -6.5, opacity: 0.48 },
  { leftPct: 63, sizePx: 3, durationSec: 14.5, delaySec: -10, opacity: 0.38 },
  { leftPct: 69, sizePx: 5, durationSec: 9.8, delaySec: -4.2, opacity: 0.55 },
  { leftPct: 74, sizePx: 3, durationSec: 13.2, delaySec: -7.5, opacity: 0.4 },
  { leftPct: 80, sizePx: 4, durationSec: 11.2, delaySec: -1.8, opacity: 0.5 },
  { leftPct: 86, sizePx: 5, durationSec: 10.4, delaySec: -5.4, opacity: 0.6 },
  { leftPct: 91, sizePx: 3, durationSec: 14, delaySec: -8.8, opacity: 0.36 },
  { leftPct: 96, sizePx: 4, durationSec: 12, delaySec: -3.6, opacity: 0.48 },
];

export const SnowfallOverlay: React.FC = () => {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
      aria-hidden="true"
    >
      {SNOWFLAKES.map((f, idx) => (
        <span
          key={idx}
          className="xmas-snow-flake absolute -top-3 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.65)]"
          style={{
            left: `${f.leftPct}%`,
            width: `${f.sizePx}px`,
            height: `${f.sizePx}px`,
            opacity: f.opacity,
            animationDuration: `${f.durationSec}s`,
            animationDelay: `${f.delaySec}s`,
          }}
        />
      ))}
    </div>
  );
};
