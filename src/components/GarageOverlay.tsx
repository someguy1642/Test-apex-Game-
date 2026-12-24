import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Coins, Crown, Gift, Infinity as InfinityIcon, Play, Check, Lock, Sparkles } from 'lucide-react';
import type { CarModelId, LiveryPattern, PlayerProfile, RimFinish, TrailEffectId, UpgradeKey } from '../shared/types';
import {
  CAR_MODELS,
  DEFAULT_CUSTOMIZATION,
  LIVERY_PATTERNS,
  PAINT_OPTIONS,
  RIM_FINISHES,
  TRAIL_OPTIONS,
  UPGRADE_META,
  computeCarStats,
  getUpgradeCost,
} from '../game/catalog';
import { hasInfiniteCoins, loadUnlockedCasePaints, loadUnlockedShopPaints } from '../game/storage';
import { canAccessSleigh, getChristmasCountdown, isChristmasEarlyAccess, type ChristmasCountdownSnapshot } from '../game/christmasEvent';

interface GarageOverlayProps {
  profile: PlayerProfile;
  isAdmin: boolean;
  userEmail?: string | null;
  userEmailVerified?: boolean;
  onOpenAdmin: () => void;
  onOpenAdvent?: () => void;
  onSelectPaint: (hex: string) => void;
  onSelectLivery?: (livery: LiveryPattern) => void;
  onSelectRimFinish?: (rim: RimFinish) => void;
  onSelectTrail?: (trailId: TrailEffectId) => void;
  onSelectOrUnlockCar: (carId: CarModelId) => void;
  onUpgrade: (key: UpgradeKey) => void;
  onCameraPreset: (preset: 'hero' | 'front' | 'rear') => void;
  onBack: () => void;
  onStartRace: () => void;
}

export const GarageOverlay: React.FC<GarageOverlayProps> = ({
  profile,
  isAdmin,
  userEmail = null,
  userEmailVerified = false,
  onOpenAdmin,
  onOpenAdvent,
  onSelectPaint,
  onSelectLivery,
  onSelectRimFinish,
  onSelectTrail,
  onSelectOrUnlockCar,
  onUpgrade,
  onCameraPreset,
  onBack,
  onStartRace,
}) => {
  const [tab, setTab] = useState<'upgrades' | 'paint' | 'chassis'>('upgrades');
  const [collapsed, setCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<'hero' | 'front' | 'rear'>('hero');
  const [countdown, setCountdown] = useState<ChristmasCountdownSnapshot>(() => getChristmasCountdown());
  const infiniteTokens = isAdmin && hasInfiniteCoins(profile, userEmail, userEmailVerified);
  const christmasReleased = countdown.released;
  const holidayActive = christmasReleased || isChristmasEarlyAccess(userEmail, profile.playerName, isAdmin);
  const sleighAccessible = canAccessSleigh(userEmail, profile.playerName, isAdmin);

  useEffect(() => {
    const sync = () => setCountdown(getChristmasCountdown());
    sync();
    const timer = window.setInterval(sync, 1000);
    window.addEventListener('apex:christmas_state', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('apex:christmas_state', sync);
    };
  }, []);

  const unlockedShopPaints = useMemo(
    () => new Set(loadUnlockedShopPaints(profile.paintColor)),
    [profile.paintColor, profile.coins],
  );

  const allPaints = useMemo(() => {
    const baseHexes = new Set(PAINT_OPTIONS.map((p) => p.hex.toLowerCase()));
    const extra = loadUnlockedCasePaints()
      .filter((p) => !baseHexes.has(p.hex.toLowerCase()))
      .map((p, idx) => ({
        id: `case-${idx}-${p.hex}`,
        name: p.name,
        hex: p.hex,
        accentHex: '#ffffff',
        cost: 0,
      }));
    return [...PAINT_OPTIONS, ...extra];
  }, [profile.paintColor]);

  const activeSpec = CAR_MODELS.find((c) => c.id === profile.carModel) ?? CAR_MODELS[0];

  const liveStats = useMemo(
    () => computeCarStats(profile.carModel, profile.upgrades),
    [profile.carModel, profile.upgrades],
  );

  // Normalized 0..100 visual gauges across max tuned Valkyrie vs base Viper
  const statBars = [
    { label: 'Speed', pct: Math.min(100, Math.round(((liveStats.maxSpeed - 34) / 18) * 100)) },
    { label: 'Accel', pct: Math.min(100, Math.round(((liveStats.accel - 20) / 14) * 100)) },
    { label: 'Grip', pct: Math.min(100, Math.round(((liveStats.turnRate - 1.45) / 1.35) * 100)) },
    { label: 'Armor', pct: Math.min(100, Math.round(((liveStats.shieldDuration - 5.5) / 9) * 100)) },
  ];

  const handlePresetClick = (preset: 'hero' | 'front' | 'rear') => {
    setActivePreset(preset);
    onCameraPreset(preset);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Slim Minimal Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-md px-3 py-2 text-xs font-medium text-[#eef0f5] bg-[#0b0d14]/88 border border-[#eef0f5]/12 hover:bg-[#191d28] hover:border-[#eef0f5]/25 flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
            Back
          </button>
          <div className="drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            <div className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#eef0f5] leading-tight">
              {activeSpec.name}
            </div>
            <div className="text-[11px] text-[#a1a7b3]">
              {christmasReleased ? 'Winter holiday garage · Drag to orbit' : '3D performance garage · Drag to orbit'}
            </div>
            <div className="text-[10px] text-[#646b78]">
              Car model: detailed CC0 model via{' '}
              <a
                href="https://mint.gg/free-3d-models/collection/racing-and-motorsport-vehicles/realistic"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-[#eef0f5]"
              >
                Mint (CC0 1.0)
              </a>
              {' '}· fallback “Porsche 911 GT3” by ChevroletSS, CC BY 4.0
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/12 p-0.5 gap-0.5">
            {(['hero', 'front', 'rear'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePresetClick(p)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize cursor-pointer transition-colors duration-150 ${
                  activePreset === p
                    ? 'bg-[#191d28] text-[#eef0f5]'
                    : 'text-[#646b78] hover:text-[#eef0f5]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {onOpenAdvent && (
            <button
              type="button"
              onClick={onOpenAdvent}
              className="rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/12 hover:border-[#eef0f5]/25 hover:bg-[#191d28] px-3 py-1.5 text-xs font-medium text-[#eef0f5] flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
              title="Open 24-door December Advent calendar"
            >
              <Gift className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
              Advent 24
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="rounded-md bg-[#0b0d14]/88 border border-amber-400/35 hover:bg-[#191d28] px-3 py-1.5 text-xs font-medium text-amber-200 flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.75} />
              Admin
            </button>
          )}

          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-300 tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] mx-1">
            {infiniteTokens ? (
              <>
                <InfinityIcon className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                CR
              </>
            ) : (
              <>
                <Coins className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                {profile.coins.toLocaleString()} CR
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onStartRace}
            className="rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] px-4 sm:px-5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
          >
            <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.75} />
            Race now
          </button>
        </div>
      </div>

      {/* Compact Collapsible Bottom Dock */}
      <div className="flex flex-col items-center">
        <div
          className={`pointer-events-auto transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] w-full max-w-[840px] flex flex-col items-center ${
            collapsed ? 'translate-y-[calc(100%-32px)]' : 'translate-y-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-t-md border border-b-0 bg-[#0b0d14]/92 border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] px-3.5 py-1 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} /> : <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.75} />}
            {collapsed ? 'Show garage' : 'Hide'}
          </button>

          <div className="w-full rounded-lg border border-[#eef0f5]/12 bg-[#0b0d14]/94 px-4 py-3">
            {/* Flush Underline Tabs + Live Spec Summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef0f5]/10 pb-0 mb-3">
              <div className="flex items-center gap-5">
                {(
                  [
                    { id: 'upgrades', label: 'Upgrades' },
                    { id: 'paint', label: 'Paint' },
                    { id: 'chassis', label: `Chassis (${CAR_MODELS.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setCollapsed(false);
                    }}
                    className={`pb-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors duration-150 ${
                      tab === t.id
                        ? 'border-[#ff3b1f] text-[#eef0f5]'
                        : 'border-transparent text-[#646b78] hover:text-[#a1a7b3]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3.5 pb-2">
                {statBars.map((s) => (
                  <div key={s.label} className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-[#a1a7b3]">{s.label}</span>
                    <div className="w-10 sm:w-12 h-1 rounded-full bg-[#eef0f5]/10 overflow-hidden">
                      <div className="h-full bg-sky-400 transition-[width] duration-200" style={{ width: `${s.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="max-h-[44vh] overflow-y-auto pr-0.5">
              {tab === 'upgrades' && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  {(['engine', 'turbo', 'handling', 'armor'] as UpgradeKey[]).map((key) => {
                    const meta = UPGRADE_META[key];
                    const level = profile.upgrades[key];
                    const isMax = level >= 5;
                    const cost = getUpgradeCost(key, level);
                    const canAfford = infiniteTokens || profile.coins >= cost;

                    return (
                      <div
                        key={key}
                        className="rounded-md bg-[#11141c] border border-[#eef0f5]/8 p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-semibold text-[#eef0f5]">
                              {meta.label}
                            </span>
                            <span className="font-mono text-[11px] font-medium text-sky-300 tabular-nums">
                              Lv {level}/5
                            </span>
                          </div>
                          <div className="text-[11px] text-[#a1a7b3] mt-0.5">{meta.statLabel}</div>

                          <div className="flex gap-1 mt-2">
                            {[1, 2, 3, 4, 5].map((seg) => (
                              <div
                                key={seg}
                                className={`h-1 flex-1 rounded-xs ${
                                  seg <= level ? 'bg-sky-400' : 'bg-[#eef0f5]/10'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isMax || !canAfford}
                          onClick={() => onUpgrade(key)}
                          className={`w-full py-1.5 rounded text-xs font-semibold transition-colors duration-150 tabular-nums ${
                            isMax
                              ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25 cursor-default'
                              : canAfford
                                ? 'bg-[#eef0f5] hover:bg-[#eef0f5]/90 text-[#07080d] cursor-pointer'
                                : 'bg-[#0b0d14] text-[#646b78] border border-[#eef0f5]/8 cursor-not-allowed'
                          }`}
                        >
                          {isMax ? 'Maxed' : infiniteTokens ? 'Upgrade · Free' : `Upgrade · ${cost} CR`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === 'paint' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                    {allPaints.map((p) => {
                      const hexLower = p.hex.toLowerCase();
                      const selected = profile.paintColor.toLowerCase() === hexLower;
                      const paintCost = p.cost ?? 0;
                      const owned = paintCost <= 0 || unlockedShopPaints.has(hexLower) || infiniteTokens;
                      const canAffordPaint = infiniteTokens || profile.coins >= paintCost;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectPaint(p.hex)}
                          className={`rounded-md p-2.5 border text-left flex items-center gap-2.5 cursor-pointer transition-colors duration-150 ${
                            selected
                              ? 'bg-[#191d28] border-[#eef0f5]/45'
                              : !owned && !canAffordPaint
                                ? 'bg-[#11141c]/60 border-[#eef0f5]/6 opacity-60 hover:border-[#eef0f5]/18'
                                : 'bg-[#11141c] border-[#eef0f5]/8 hover:border-[#eef0f5]/24'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded shrink-0 border border-[#eef0f5]/20"
                            style={{ backgroundColor: p.hex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-[#eef0f5] leading-tight truncate">{p.name}</div>
                            {!owned && (
                              <div className="text-[10px] font-mono font-medium text-amber-300 flex items-center gap-1 mt-0.5 tabular-nums">
                                <Lock className="w-2.5 h-2.5" strokeWidth={1.75} />
                                {paintCost} CR
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Livery & Alloy Rim Finish */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-[#eef0f5]/10 pt-3">
                    <div>
                      <div className="text-[11px] font-medium text-[#a1a7b3] mb-2">
                        Body livery
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {LIVERY_PATTERNS.map((liv) => {
                          const activeLiv = (profile.customization ?? DEFAULT_CUSTOMIZATION).livery;
                          const selected = activeLiv === liv.id;
                          return (
                            <button
                              key={liv.id}
                              type="button"
                              onClick={() => onSelectLivery?.(liv.id)}
                              className={`rounded-md p-2 border text-left transition-colors duration-150 cursor-pointer ${
                                selected
                                  ? 'bg-[#191d28] border-[#eef0f5]/45 text-[#eef0f5]'
                                  : 'bg-[#11141c] border-[#eef0f5]/8 hover:border-[#eef0f5]/24 text-[#a1a7b3]'
                              }`}
                            >
                              <div className="text-xs font-medium leading-tight text-[#eef0f5]">{liv.label}</div>
                              <div className="text-[10px] text-[#646b78] truncate">{liv.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-[#a1a7b3] mb-2">
                        Forged wheel finish
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {RIM_FINISHES.map((rim) => {
                          const activeRim = (profile.customization ?? DEFAULT_CUSTOMIZATION).rimFinish;
                          const selected = activeRim === rim.id;
                          return (
                            <button
                              key={rim.id}
                              type="button"
                              onClick={() => onSelectRimFinish?.(rim.id)}
                              className={`rounded-md p-2 border text-left flex items-center gap-2 transition-colors duration-150 cursor-pointer ${
                                selected
                                  ? 'bg-[#191d28] border-[#eef0f5]/45 text-[#eef0f5]'
                                  : 'bg-[#11141c] border-[#eef0f5]/8 hover:border-[#eef0f5]/24 text-[#a1a7b3]'
                              }`}
                            >
                              <span
                                className="w-4 h-4 rounded-full shrink-0 border border-[#eef0f5]/20"
                                style={{ backgroundColor: rim.swatch }}
                              />
                              <span className="text-xs font-medium truncate">{rim.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Special Trails Selector (Door 24 Advent Reward) */}
                  <div className="border-t border-[#eef0f5]/10 pt-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-medium text-[#a1a7b3] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.75} />
                        Special trails
                      </span>
                      <span className="text-[10px] text-[#646b78]">Visible in races and free drive</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {TRAIL_OPTIONS.map((trail) => {
                        const activeTrail = (profile.customization ?? DEFAULT_CUSTOMIZATION).trailEffect ?? 'none';
                        const isAurora = trail.id === 'aurora_holiday';
                        const unlockedTrail =
                          !isAurora ||
                          Boolean(profile.unlockedTrails?.includes('aurora_holiday') || profile.adventClaims?.[24]);
                        const selected = activeTrail === trail.id && unlockedTrail;
                        return (
                          <button
                            key={trail.id}
                            type="button"
                            disabled={!unlockedTrail}
                            onClick={() => unlockedTrail && onSelectTrail?.(trail.id)}
                            className={`rounded-md p-2.5 border text-left flex items-center justify-between gap-2.5 transition-colors duration-150 ${
                              selected
                                ? 'bg-[#191d28] border-amber-400/60 text-[#eef0f5] cursor-default'
                                : unlockedTrail
                                  ? 'bg-[#11141c] border-[#eef0f5]/10 hover:border-[#eef0f5]/25 text-[#eef0f5] cursor-pointer'
                                  : 'bg-[#11141c]/50 border-[#eef0f5]/6 text-[#646b78] cursor-not-allowed opacity-75'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-6 h-6 rounded shrink-0 border border-[#eef0f5]/20"
                                style={{ backgroundColor: isAurora ? '#38bdf8' : trail.swatch }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">{trail.label}</div>
                                <div className="text-[10px] text-[#a1a7b3] truncate">
                                  {unlockedTrail ? trail.desc : 'Unlocks in Advent Door 24'}
                                </div>
                              </div>
                            </div>
                            {selected ? (
                              <Check className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.75} />
                            ) : !unlockedTrail ? (
                              <Lock className="w-3.5 h-3.5 text-[#646b78] shrink-0" strokeWidth={1.75} />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'chassis' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {CAR_MODELS.map((spec) => {
                    const isSleigh = spec.id === 'sleigh';
                    const unlocked = profile.unlockedCars.includes(spec.id) && (!isSleigh || sleighAccessible);
                    const active = profile.carModel === spec.id && (!isSleigh || sleighAccessible);
                    const canAfford = spec.wheelOnly
                      ? false
                      : infiniteTokens || profile.coins >= spec.cost;

                    return (
                      <div
                        key={spec.id}
                        className={`rounded-md p-3 border flex flex-col justify-between gap-2.5 ${
                          active
                            ? 'bg-[#191d28] border-[#ff3b1f]/65'
                            : isSleigh
                              ? 'bg-[#11141c] border-amber-400/30'
                              : 'bg-[#11141c] border-[#eef0f5]/8'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-semibold text-[#eef0f5]">
                              {spec.name}
                            </span>
                            {active ? (
                              <Check className="w-4 h-4 text-[#ff3b1f] shrink-0" strokeWidth={1.75} />
                            ) : (
                              <span className="font-mono text-[10px] font-medium text-sky-300/90 tabular-nums shrink-0">
                                {spec.baseSpeedBonus > 0 ? `+${spec.baseSpeedBonus.toFixed(1)} SPD` : 'Stock'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#a1a7b3] mt-1 leading-snug">{spec.tagline}</p>
                        </div>

                        <button
                          type="button"
                          disabled={active || (!unlocked && !canAfford && !(isSleigh && sleighAccessible))}
                          onClick={() => onSelectOrUnlockCar(spec.id)}
                          className={`w-full py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 tabular-nums ${
                            active
                              ? 'bg-[#0b0d14] text-[#eef0f5] border border-[#eef0f5]/12 cursor-default'
                              : unlocked
                                ? 'bg-[#191d28] hover:bg-[#191d28]/80 border border-[#eef0f5]/14 text-[#eef0f5] cursor-pointer'
                                : canAfford || (isSleigh && sleighAccessible)
                                  ? 'bg-[#eef0f5] hover:bg-[#eef0f5]/90 text-[#07080d] cursor-pointer'
                                  : 'bg-[#0b0d14] text-[#646b78] border border-[#eef0f5]/6 cursor-not-allowed'
                          }`}
                        >
                          {!unlocked && <Lock className="w-3 h-3" strokeWidth={1.75} />}
                          {active
                            ? 'Equipped'
                            : unlocked
                              ? isSleigh && profile.sleighSerial
                                ? `Select (#${String(profile.sleighSerial).padStart(3, '0')})`
                                : 'Select'
                              : isSleigh
                                ? sleighAccessible || holidayActive
                                  ? 'Holiday wheel (359 copies)'
                                  : `Releases in ${countdown.formatted}`
                                : infiniteTokens
                                  ? 'Unlock · Free'
                                  : `Unlock · ${spec.cost} CR`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
