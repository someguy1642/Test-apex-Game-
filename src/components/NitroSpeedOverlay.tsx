import React, { useEffect, useRef } from 'react';

interface NitroSpeedOverlayProps {
  nitroTimer: number;
  speedKmh: number;
  isPaused: boolean;
  isJet?: boolean;
}

interface SpeedStreak {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  opacity: number;
  color: string;
}

const TEX_W = 960;
const TEX_H = 540;

const TINT_STROKE = {
  cyan: '#22d3ee',
  white: '#f0fdff',
  amber: '#fbbf24',
} as const;

function buildRadialStreaks(count: number, phaseOffset: number, wideSoft: boolean): SpeedStreak[] {
  const cx = TEX_W * 0.5;
  const cy = TEX_H * 0.5;
  const scale = TEX_W / 1600;
  const items: SpeedStreak[] = [];
  for (let i = 0; i < count; i++) {
    const jitter = Math.sin(i * 12.9898 + phaseOffset) * 0.045;
    const angle = (i / count) * Math.PI * 2 + phaseOffset + jitter;
    const innerBias = 0.5 + 0.5 * Math.cos(i * 7.23 + phaseOffset);
    // Keep center 42% clear so the player's car and upcoming apex stay crisp
    const rStart = ((wideSoft ? 360 : 395) + innerBias * 145) * scale;
    const rEnd = (980 + ((i * 53) % 180)) * scale;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tintKey = i % 7 === 0 ? 'amber' : i % 3 === 0 ? 'white' : 'cyan';

    items.push({
      x1: cx + cos * rStart,
      y1: cy + sin * rStart,
      x2: cx + cos * rEnd,
      y2: cy + sin * rEnd,
      width: (wideSoft ? 7 + (i % 4) * 3 : 1.6 + (i % 3) * 0.9) * scale,
      opacity: wideSoft ? 0.11 + (i % 3) * 0.04 : 0.34 + (i % 4) * 0.12,
      color: TINT_STROKE[tintKey],
    });
  }
  return items;
}

const STREAKS_A = [...buildRadialStreaks(20, 0.27, true), ...buildRadialStreaks(32, 0.0, false)];
const STREAKS_B = buildRadialStreaks(32, 0.1, false);

function paintStreakCanvas(canvas: HTMLCanvasElement | null, streaks: SpeedStreak[]): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, TEX_W, TEX_H);
  ctx.lineCap = 'round';

  for (let i = 0; i < streaks.length; i++) {
    const s = streaks[i];
    ctx.globalAlpha = s.opacity;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }

  // Feather inner tunnel edge once onto the static bitmap (avoids per-frame SVG masks or CSS blur)
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  const cx = TEX_W * 0.5;
  const cy = TEX_H * 0.5;
  const maxR = Math.hypot(cx, cy);
  const maskGrad = ctx.createRadialGradient(cx, cy, maxR * 0.28, cx, cy, maxR * 0.86);
  maskGrad.addColorStop(0, 'rgba(255,255,255,0)');
  maskGrad.addColorStop(0.52, 'rgba(255,255,255,0.72)');
  maskGrad.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  ctx.globalCompositeOperation = 'source-over';
}

// Drawn once on mount and animated exclusively on GPU compositor (transform + opacity, zero CSS blur)
const StreakCanvasLayers = React.memo<{ active: boolean }>(({ active }) => {
  const canvasARef = useRef<HTMLCanvasElement | null>(null);
  const canvasBRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    paintStreakCanvas(canvasARef.current, STREAKS_A);
    paintStreakCanvas(canvasBRef.current, STREAKS_B);
  }, []);

  const playState = active ? 'running' : 'paused';

  return (
    <>
      <canvas
        ref={canvasARef}
        width={TEX_W}
        height={TEX_H}
        style={{ animationPlayState: playState }}
        className="absolute inset-0 w-full h-full object-cover nitro-streak-layer-a"
      />
      <canvas
        ref={canvasBRef}
        width={TEX_W}
        height={TEX_H}
        style={{ animationPlayState: playState }}
        className="absolute inset-0 w-full h-full object-cover nitro-streak-layer-b"
      />
    </>
  );
});

export const NitroSpeedOverlay: React.FC<NitroSpeedOverlayProps> = React.memo(
  ({ nitroTimer, speedKmh, isPaused, isJet = false }) => {
    const active = nitroTimer > 0 && !isPaused;
    // Ramp intensity smoothly from speed and taper out cleanly over final 0.32s of nitro
    const tailFade = active ? Math.min(1, nitroTimer / 0.32) : 0;
    const speedBoost = Math.min(1, Math.max(0.35, (speedKmh - 95) / 185));
    const rawIntensity = active ? tailFade * (0.65 + speedBoost * 0.35) : 0;
    const intensity = Math.round(rawIntensity * 20) / 20;

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden transition-opacity duration-200 ease-out"
        style={{ opacity: intensity }}
      >
        {/* 1. Deep Peripheral Tunnel Vignette + Electric Cyan Edge Energy */}
        <div
          className="absolute inset-0"
          style={{
            background: isJet
              ? 'radial-gradient(ellipse 76% 72% at 50% 50%, rgba(0,0,0,0) 44%, rgba(56,189,248,0.18) 76%, rgba(4,9,22,0.82) 100%)'
              : 'radial-gradient(ellipse 74% 70% at 50% 50%, rgba(0,0,0,0) 42%, rgba(6,182,212,0.2) 74%, rgba(5,9,20,0.85) 100%)',
          }}
        />

        {/* 2. Subtle Chromatic Edge Shift (Left Cyan / Right Crimson-Amber) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,240,255,0.14) 0%, transparent 13%, transparent 87%, rgba(255,46,85,0.12) 100%)',
          }}
        />

        {/* 3. Pre-baked Feathered Radial Speed Streaks (zero SVG mask / zero per-frame blur filter) */}
        <StreakCanvasLayers active={active} />
      </div>
    );
  },
);
