import React, { useEffect, useState } from 'react';
import { X, Play, Target, Zap, Flame, CheckCircle2, Coins } from 'lucide-react';

interface WelcomeModalProps {
  playerName: string;
  paintColor: string;
  onStartRace: () => void;
  onDismiss: () => void;
}

type GuideStepId = 'drive' | 'drift' | 'powerups' | 'missions';

interface GuideStep {
  id: GuideStepId;
  tabLabel: string;
  headline: string;
  summary: string;
  keys: string[];
  carTranslate: string;
  carTilt: string;
  showDriftSparks: boolean;
  showNitroFlame: boolean;
  showShieldRing: boolean;
  showMissionPop: boolean;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'drive',
    tabLabel: 'Drive',
    headline: 'Steer & Attack Corners',
    summary: 'Hold W / Up to accelerate and A / D to carve canyon turns. Hit glowing green track pads for instant speed bursts.',
    keys: ['W', 'A', 'S', 'D'],
    carTranslate: 'translate3d(0px, -10px, 0)',
    carTilt: '-4deg',
    showDriftSparks: false,
    showNitroFlame: false,
    showShieldRing: false,
    showMissionPop: false,
  },
  {
    id: 'drift',
    tabLabel: 'Drift Boost',
    headline: 'Charge Tier 1–3 Sparks',
    summary: 'Hold Shift while steering into a corner to drift. Release once sparks flash gold or violet for an exit turbo launch.',
    keys: ['Shift', 'A / D'],
    carTranslate: 'translate3d(18px, 12px, 0)',
    carTilt: '15deg',
    showDriftSparks: true,
    showNitroFlame: false,
    showShieldRing: false,
    showMissionPop: false,
  },
  {
    id: 'powerups',
    tabLabel: 'Power-Ups',
    headline: 'Deploy Track Pickups',
    summary: 'Drive through floating crates for Nitro, Homing Missiles, Energy Shields, or EMP shockwaves. Press Space or E to fire.',
    keys: ['Space', 'E'],
    carTranslate: 'translate3d(44px, 0px, 0)',
    carTilt: '0deg',
    showDriftSparks: false,
    showNitroFlame: true,
    showShieldRing: true,
    showMissionPop: false,
  },
  {
    id: 'missions',
    tabLabel: 'Missions',
    headline: 'Earn Daily CR Bonuses',
    summary: 'Complete 3 rotating Daily Missions (podium finishes, drift boosts, boost pads, and combat hits) for automatic CR payouts.',
    keys: ['+CR'],
    carTranslate: 'translate3d(12px, -4px, 0)',
    carTilt: '-2deg',
    showDriftSparks: false,
    showNitroFlame: true,
    showShieldRing: false,
    showMissionPop: true,
  },
];

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  playerName,
  paintColor,
  onStartRace,
  onDismiss,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [autoCycle, setAutoCycle] = useState(true);

  useEffect(() => {
    if (!autoCycle) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % GUIDE_STEPS.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [autoCycle]);

  const activeStep = GUIDE_STEPS[stepIdx] ?? GUIDE_STEPS[0];

  const handleSelectStep = (idx: number) => {
    setAutoCycle(false);
    setStepIdx(idx);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070b]/84 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-apex-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#0b0e15] border border-white/15 p-6 shadow-2xl space-y-5 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-[#ff6b4f]">
              First-Run Driver Briefing · {playerName}
            </div>
            <h2
              id="welcome-apex-title"
              className="font-display text-2xl font-bold tracking-tight text-white"
            >
              Welcome to Apex
            </h2>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close welcome guide"
            className="w-9 h-9 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Animated Visual Guide */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/10">
              {GUIDE_STEPS.map((step, idx) => {
                const isActive = idx === stepIdx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => handleSelectStep(idx)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#ff3b1f] text-white'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {step.tabLabel}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-slate-400">
              {autoCycle ? 'Live preview' : 'Manual step'}
            </span>
          </div>

          {/* Animated Track Viewport */}
          <div className="relative h-40 w-full rounded-lg bg-[#07090e] border border-white/12 overflow-hidden">
            {/* Asphalt road markings scrolling smoothly */}
            <div className="absolute inset-x-0 top-5 h-[2px] bg-white/15" />
            <div className="absolute inset-x-0 bottom-5 h-[2px] bg-white/15" />
            <div className="absolute inset-y-0 left-0 right-0 flex items-center overflow-hidden pointer-events-none">
              <div className="welcome-road-scroll flex items-center gap-6 w-[140%] -ml-4">
                {Array.from({ length: 24 }).map((_, i) => (
                  <span key={i} className="w-6 h-1 bg-slate-500/45 shrink-0" />
                ))}
              </div>
            </div>

            {/* Track Boost Pad / Pickup Prop */}
            <div
              className="absolute right-12 top-1/2 -translate-y-1/2 flex items-center gap-3 pointer-events-none"
              aria-hidden="true"
            >
              <div
                className={`w-10 h-14 rounded-sm border transition-opacity duration-300 flex items-center justify-center ${
                  activeStep.id === 'drive' || activeStep.id === 'powerups'
                    ? 'opacity-95 border-emerald-400/60 bg-emerald-500/15'
                    : 'opacity-25 border-white/15 bg-white/[0.03]'
                }`}
              >
                <Zap className="w-4 h-4 text-emerald-300" />
              </div>
            </div>

            {/* Animated Top-Down Apex Car */}
            <div
              className="absolute left-14 top-1/2 -mt-4 transition-transform duration-500 ease-out"
              style={{ transform: activeStep.carTranslate }}
            >
              <div
                className="relative flex items-center transition-transform duration-500 ease-out"
                style={{ transform: `rotate(${activeStep.carTilt})` }}
              >
                {/* Energy shield halo */}
                <div
                  className={`absolute -inset-3 rounded-full border border-sky-400/75 bg-sky-400/10 transition-opacity duration-300 ${
                    activeStep.showShieldRing ? 'opacity-100' : 'opacity-0'
                  }`}
                />

                {/* Nitro exhaust cone */}
                <div
                  className={`mr-0.5 flex items-center transition-opacity duration-300 ${
                    activeStep.showNitroFlame ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div className="w-8 h-3 rounded-l-full bg-gradient-to-l from-amber-300 via-orange-500 to-transparent" />
                </div>

                {/* Drift tire spark streaks */}
                <div
                  className={`absolute -left-5 -bottom-2 flex flex-col gap-1 transition-opacity duration-300 ${
                    activeStep.showDriftSparks ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <span className="w-6 h-[2px] bg-amber-400 rounded-full" />
                  <span className="w-4 h-[2px] bg-orange-400 rounded-full" />
                </div>

                {/* Crisp Top-Down Car Silhouette */}
                <svg
                  width="64"
                  height="32"
                  viewBox="0 0 64 32"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-label="Animated race car preview"
                >
                  <rect x="6" y="4" width="52" height="24" rx="7" fill={paintColor} stroke="#f8fafc" strokeOpacity="0.45" strokeWidth="1.5" />
                  <rect x="18" y="8" width="24" height="16" rx="4" fill="#0b0e15" fillOpacity="0.88" />
                  <rect x="3" y="5" width="4" height="22" rx="1.5" fill="#1e293b" />
                  <circle cx="56" cy="9" r="2" fill="#fef08a" />
                  <circle cx="56" cy="23" r="2" fill="#fef08a" />
                </svg>
              </div>
            </div>

            {/* Mission Complete Overlay Card during Missions step */}
            <div
              className={`absolute right-4 top-4 rounded-md bg-[#0b0e15]/95 border border-emerald-400/50 px-3 py-2 transition-all duration-300 ${
                activeStep.showMissionPop ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Apex Drifter Complete</span>
              </div>
              <div className="flex items-center gap-1 text-xs font-display font-bold text-amber-300 tabular-nums mt-0.5">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>+160 CR Credited</span>
              </div>
            </div>

            {/* Active Maneuver Keycaps & Caption */}
            <div className="absolute inset-x-4 bottom-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {activeStep.keys.map((keyLabel) => (
                  <kbd
                    key={keyLabel}
                    className="px-2 py-0.5 rounded bg-white/12 border border-white/25 font-mono text-[11px] font-bold text-white tabular-nums"
                  >
                    {keyLabel}
                  </kbd>
                ))}
              </div>
              <span className="text-xs font-semibold text-white truncate">
                {activeStep.headline}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{activeStep.summary}</p>
        </div>

        {/* Two-Column Quick Reference: Controls + Mission Economy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-white/10">
          <div className="space-y-2 pt-3">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
              <Flame className="w-4 h-4 text-[#ff3b1f]" />
              01. Basic Controls
            </h3>
            <dl className="space-y-1.5 text-xs text-slate-300">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Drive &amp; Steer</dt>
                <dd className="font-mono text-white">W A S D / Joystick</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Drift &amp; Mini-Turbo</dt>
                <dd className="font-mono text-white">Hold Shift + Turn</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Use Power-Up</dt>
                <dd className="font-mono text-white">Space or E</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-400">Room Chat / Pause</dt>
                <dd className="font-mono text-white">T / Esc</dd>
              </div>
            </dl>
          </div>

          <div className="space-y-2 pt-3">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
              <Target className="w-4 h-4 text-sky-400" />
              02. Mission System &amp; Credits
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every day brings 3 fresh objectives on the Title screen — landing drifts, boost pads,
              combat hits, and top-3 finishes. Completed missions grant instant bonus CR to unlock
              faster cars, upgrades, and Loot Cases in the Garage.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-slate-200 px-4 py-2.5 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            Got It
          </button>
          <button
            type="button"
            onClick={onStartRace}
            className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white px-5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            Start First Race
          </button>
        </div>
      </div>
    </div>
  );
};
