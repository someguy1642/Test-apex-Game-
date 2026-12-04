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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080d]/88 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-apex-title"
    >
      <div className="w-full max-w-2xl rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 p-6 shadow-2xl space-y-5 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#eef0f5]/8 pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-[#ff3b1f]">
              Circuit briefing · {playerName}
            </div>
            <h2
              id="welcome-apex-title"
              className="font-display text-2xl font-semibold tracking-tight text-[#eef0f5]"
            >
              Apex Overdrive race briefing
            </h2>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close welcome guide"
            className="w-9 h-9 rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/10 text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors duration-150 shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Interactive Animated Visual Guide */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#11141c] border border-[#eef0f5]/10">
              {GUIDE_STEPS.map((step, idx) => {
                const isActive = idx === stepIdx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => handleSelectStep(idx)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors duration-150 whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#ff3b1f] text-white'
                        : 'text-[#a1a7b3] hover:text-[#eef0f5] hover:bg-[#191d28]'
                    }`}
                  >
                    {step.tabLabel}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-[#646b78]">
              {autoCycle ? 'Live preview' : 'Manual step'}
            </span>
          </div>

          {/* Animated Track Viewport */}
          <div className="relative h-40 w-full rounded-lg bg-[#07080d] border border-[#eef0f5]/10 overflow-hidden">
            {/* Asphalt road markings scrolling smoothly */}
            <div className="absolute inset-x-0 top-5 h-[2px] bg-[#eef0f5]/14" />
            <div className="absolute inset-x-0 bottom-5 h-[2px] bg-[#eef0f5]/14" />
            <div className="absolute inset-y-0 left-0 right-0 flex items-center overflow-hidden pointer-events-none">
              <div className="welcome-road-scroll flex items-center gap-6 w-[140%] -ml-4">
                {Array.from({ length: 24 }).map((_, i) => (
                  <span key={i} className="w-6 h-1 bg-[#646b78]/45 shrink-0" />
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
                    : 'opacity-25 border-[#eef0f5]/14 bg-[#11141c]'
                }`}
              >
                <Zap className="w-4 h-4 text-emerald-300" strokeWidth={1.75} />
              </div>
            </div>

            {/* Animated Top-Down Apex Car */}
            <div
              className="absolute left-14 top-1/2 -mt-4 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ transform: activeStep.carTranslate }}
            >
              <div
                className="relative flex items-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                  <div className="w-8 h-3 rounded-l-full bg-amber-400/80" />
                </div>

                {/* Drift tire spark streaks */}
                <div
                  className={`absolute -left-5 -bottom-2 flex flex-col gap-1 transition-opacity duration-300 ${
                    activeStep.showDriftSparks ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <span className="w-6 h-[2px] bg-amber-400 rounded-full" />
                  <span className="w-4 h-[2px] bg-amber-500 rounded-full" />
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
                  <rect x="6" y="4" width="52" height="24" rx="7" fill={paintColor} stroke="#eef0f5" strokeOpacity="0.45" strokeWidth="1.5" />
                  <rect x="18" y="8" width="24" height="16" rx="4" fill="#0b0d14" fillOpacity="0.88" />
                  <rect x="3" y="5" width="4" height="22" rx="1.5" fill="#1e293b" />
                  <circle cx="56" cy="9" r="2" fill="#fef08a" />
                  <circle cx="56" cy="23" r="2" fill="#fef08a" />
                </svg>
              </div>
            </div>

            {/* Mission Complete Overlay Card during Missions step */}
            <div
              className={`absolute right-4 top-4 rounded-md bg-[#0b0d14]/95 border border-emerald-400/45 px-3 py-2 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                activeStep.showMissionPop ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Apex Drifter complete</span>
              </div>
              <div className="flex items-center gap-1 text-xs font-mono font-semibold text-amber-300 tabular-nums mt-0.5">
                <Coins className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                <span>+160 CR credited</span>
              </div>
            </div>

            {/* Active Maneuver Keycaps & Caption */}
            <div className="absolute inset-x-4 bottom-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {activeStep.keys.map((keyLabel) => (
                  <kbd
                    key={keyLabel}
                    className="px-2 py-0.5 rounded bg-[#11141c] border border-[#eef0f5]/20 font-mono text-[11px] font-medium text-[#eef0f5] tabular-nums"
                  >
                    {keyLabel}
                  </kbd>
                ))}
              </div>
              <span className="text-xs font-medium text-[#eef0f5] truncate">
                {activeStep.headline}
              </span>
            </div>
          </div>

          <p className="text-xs text-[#a1a7b3] leading-relaxed">{activeStep.summary}</p>
        </div>

        {/* Two-Column Quick Reference: Controls + Mission Economy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-[#eef0f5]/8">
          <div className="space-y-2 pt-3">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[#eef0f5]">
              <Flame className="w-4 h-4 text-[#ff3b1f]" strokeWidth={1.75} />
              01 · Driving controls
            </h3>
            <dl className="space-y-1.5 text-xs text-[#a1a7b3]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#a1a7b3]">Drive and steer</dt>
                <dd className="font-mono text-[#eef0f5]">W A S D / Joystick</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#a1a7b3]">Drift and mini-turbo</dt>
                <dd className="font-mono text-[#eef0f5]">Hold Shift + Turn</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#a1a7b3]">Use power-up</dt>
                <dd className="font-mono text-[#eef0f5]">Space or E</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#a1a7b3]">Room chat / Pause</dt>
                <dd className="font-mono text-[#eef0f5]">T / Esc</dd>
              </div>
            </dl>
          </div>

          <div className="space-y-2 pt-3">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[#eef0f5]">
              <Target className="w-4 h-4 text-sky-400" strokeWidth={1.75} />
              02 · Daily missions &amp; credits
            </h3>
            <p className="text-xs text-[#a1a7b3] leading-relaxed">
              Every day brings 3 fresh objectives on the title screen covering drifts, boost pads, combat hits, and top-3 finishes. Completed missions grant bonus CR for cars, upgrades, and cases in the Garage.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-[#eef0f5]/8">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#eef0f5] px-4 py-2.5 text-xs font-medium cursor-pointer transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            Continue to pit lane
          </button>
          <button
            type="button"
            onClick={onStartRace}
            className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white px-5 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            Start first race
          </button>
        </div>
      </div>
    </div>
  );
};
