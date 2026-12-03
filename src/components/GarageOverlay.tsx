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
  const infiniteTokens = isAdmin && hasInfiniteCoins(profile, userEmail);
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
    { label: 'Speed', pct: Math.min(100, Math.round(((liveStats.maxSpeed - 46) / 40) * 100)) },
    { label: 'Accel', pct: Math.min(100, Math.round(((liveStats.accel - 26) / 28) * 100)) },
    { label: 'Grip', pct: Math.min(100, Math.round(((liveStats.turnRate - 1.45) / 1.35) * 100)) },
    { label: 'Armor', pct: Math.min(100, Math.round(((liveStats.shieldDuration - 5.5) / 9) * 100)) },
  ];

  const handlePresetClick = (preset: 'hero' | 'front' | 'rear') => {
    setActivePreset(preset);
    onCameraPreset(preset);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Slim Minimal Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className={`rounded-md px-3 py-2 text-xs font-medium text-slate-100 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors border ${
              christmasReleased
                ? 'bg-[#08131a]/82 border-amber-400/25 hover:border-amber-300/55'
                : 'bg-[#090b10]/78 border-white/12 hover:border-white/30'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <div className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight">
              {activeSpec.name}
            </div>
            <div className={`text-[11px] ${christmasReleased ? 'text-amber-200/80' : 'text-slate-300/80'}`}>
              {christmasReleased ? 'Winter Holiday Garage · Drag to orbit' : '3D Performance Garage · Drag to orbit'}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3">
          <div className="flex items-center rounded-md bg-[#090b10]/78 border border-white/12 p-0.5 gap-0.5">
            {(['hero', 'front', 'rear'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePresetClick(p)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                  activePreset === p
                    ? 'bg-white/14 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-white/6'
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
              className="rounded-md bg-emerald-500/20 border border-emerald-400/50 hover:bg-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-100 flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Open 24-Door December Advent Calendar"
            >
              <Gift className="w-3.5 h-3.5 text-amber-300" />
              Advent 24
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="rounded-md bg-amber-400/15 border border-amber-400/45 hover:bg-amber-400/25 px-3 py-1.5 text-xs font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              Admin
            </button>
          )}

          <div className="flex items-center gap-1.5 font-display text-sm font-bold text-amber-300 tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            {infiniteTokens ? (
              <>
                <InfinityIcon className="w-4 h-4 text-amber-400" />
                CR
              </>
            ) : (
              <>
                <Coins className="w-4 h-4 text-amber-400" />
                {profile.coins} CR
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onStartRace}
            className={`rounded-md text-white px-4 sm:px-5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              christmasReleased
                ? 'bg-[#dc2638] hover:bg-[#ef4444] shadow-[0_4px_16px_rgba(220,38,56,0.35)]'
                : 'bg-[#ff3b1f] hover:bg-[#ff5138]'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Race Now
          </button>
        </div>
      </div>

      {/* Compact Collapsible Bottom Dock */}
      <div className="flex flex-col items-center">
        <div
          className={`pointer-events-auto transition-transform duration-200 w-full max-w-[840px] flex flex-col items-center ${
            collapsed ? 'translate-y-[calc(100%-32px)]' : 'translate-y-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={`rounded-t-md border border-b-0 px-3.5 py-1 text-[11px] font-medium hover:text-white flex items-center gap-1.5 cursor-pointer ${
              christmasReleased
                ? 'bg-[#08131a]/92 border-amber-400/30 text-amber-100'
                : 'bg-[#090b10]/88 border-white/12 text-slate-300'
            }`}
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {collapsed ? 'Show Garage' : 'Hide'}
          </button>

          <div
            className={`w-full rounded-lg border px-4 py-3 shadow-2xl ${
              christmasReleased
                ? 'bg-[#08131a]/94 border-amber-400/25'
                : 'bg-[#090b10]/88 border-white/12'
            }`}
          >
            {/* Flush Underline Tabs + Live Spec Summary */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-0 mb-3">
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
                    className={`pb-2.5 text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
                      tab === t.id
                        ? 'border-[#ff3b1f] text-white'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3.5 pb-2">
                {statBars.map((s) => (
                  <div key={s.label} className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-400">{s.label}</span>
                    <div className="w-10 sm:w-12 h-1 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-sky-400 transition-all duration-200" style={{ width: `${s.pct}%` }} />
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
                        className="rounded-md bg-white/[0.035] border border-white/8 p-3 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-bold text-white">
                              {meta.label}
                            </span>
                            <span className="font-mono text-[11px] font-medium text-sky-300 tabular-nums">
                              Lv {level}/5
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{meta.statLabel}</div>

                          <div className="flex gap-1 mt-2">
                            {[1, 2, 3, 4, 5].map((seg) => (
                              <div
                                key={seg}
                                className={`h-1 flex-1 rounded-xs ${
                                  seg <= level ? 'bg-sky-400' : 'bg-white/10'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isMax || !canAfford}
                          onClick={() => onUpgrade(key)}
                          className={`w-full py-1.5 rounded text-xs font-semibold transition-colors ${
                            isMax
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 cursor-default'
                              : canAfford
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                : 'bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed'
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
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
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
                          className={`rounded-md p-2.5 border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                            selected
                              ? 'bg-white/[0.09] border-white/45'
                              : !owned && !canAffordPaint
                              ? 'bg-white/[0.02] border-white/5 opacity-60 hover:border-white/15'
                              : 'bg-white/[0.03] border-white/8 hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded shrink-0 border border-white/25"
                            style={{ backgroundColor: p.hex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-slate-100 leading-tight truncate">{p.name}</div>
                            {!owned && (
                              <div className="text-[10px] font-semibold text-amber-300 flex items-center gap-1 mt-0.5">
                                <Lock className="w-2.5 h-2.5" />
                                {paintCost} CR
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Livery & Alloy Rim Finish */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-white/10 pt-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
                        Body Livery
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
                              className={`rounded-md p-2 border text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-white/[0.11] border-white/45 text-white'
                                  : 'bg-white/[0.03] border-white/8 hover:border-white/25 text-slate-300'
                              }`}
                            >
                              <div className="text-xs font-semibold leading-tight">{liv.label}</div>
                              <div className="text-[10px] text-slate-400 truncate">{liv.desc}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
                        Forged Wheel Finish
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
                              className={`rounded-md p-2 border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-white/[0.11] border-white/45 text-white'
                                  : 'bg-white/[0.03] border-white/8 hover:border-white/25 text-slate-300'
                              }`}
                            >
                              <span
                                className="w-4 h-4 rounded-full shrink-0 border border-white/25"
                                style={{ backgroundColor: rim.swatch }}
                              />
                              <span className="text-xs font-semibold truncate">{rim.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Special Trails Selector (Door 24 Advent Reward) */}
                  <div className="border-t border-white/10 pt-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        Special Trails
                      </span>
                      <span className="text-[10px] text-slate-400">Visible in races & free drive</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                            className={`rounded-md p-2.5 border text-left flex items-center justify-between gap-2.5 transition-colors ${
                              selected
                                ? 'bg-amber-400/15 border-amber-400/65 text-white cursor-default'
                                : unlockedTrail
                                  ? 'bg-white/[0.035] border-white/10 hover:border-amber-300/45 text-slate-100 cursor-pointer'
                                  : 'bg-white/[0.02] border-white/6 text-slate-500 cursor-not-allowed opacity-75'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-6 h-6 rounded shrink-0 border border-white/25"
                                style={{
                                  background: isAurora
                                    ? 'linear-gradient(135deg, #fbbf24 0%, #38bdf8 50%, #ff3b5c 100%)'
                                    : trail.swatch,
                                }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">{trail.label}</div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {unlockedTrail ? trail.desc : 'Unlock: Adventskalender Door #24'}
                                </div>
                              </div>
                            </div>
                            {selected ? (
                              <Check className="w-4 h-4 text-amber-300 shrink-0" />
                            ) : !unlockedTrail ? (
                              <Lock className="w-3.5 h-3.5 text-amber-300/80 shrink-0" />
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
                            ? 'bg-[#ff3b1f]/[0.08] border-[#ff3b1f]/65'
                            : isSleigh
                              ? 'bg-amber-500/[0.06] border-amber-400/30'
                              : 'bg-white/[0.035] border-white/8'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-xs font-bold text-white">
                              {spec.name}
                            </span>
                            {active ? (
                              <Check className="w-4 h-4 text-[#ff3b1f] shrink-0" />
                            ) : (
                              <span className="font-mono text-[10px] font-medium text-sky-300/90 tabular-nums shrink-0">
                                {spec.baseSpeedBonus > 0 ? `+${spec.baseSpeedBonus.toFixed(1)} SPD` : 'Stock'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 leading-snug">{spec.tagline}</p>
                        </div>

                        <button
                          type="button"
                          disabled={active || (!unlocked && !canAfford && !(isSleigh && sleighAccessible))}
                          onClick={() => onSelectOrUnlockCar(spec.id)}
                          className={`w-full py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-white/10 text-white border border-white/15 cursor-default'
                              : unlocked
                                ? 'bg-white/12 hover:bg-white/20 text-white cursor-pointer'
                                : canAfford || (isSleigh && sleighAccessible)
                                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                                  : 'bg-white/5 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {!unlocked && <Lock className="w-3 h-3" />}
                          {active
                            ? 'Equipped'
                            : unlocked
                              ? isSleigh && profile.sleighSerial
                                ? `Select (#${String(profile.sleighSerial).padStart(3, '0')})`
                                : 'Select'
                              : isSleigh
                                ? sleighAccessible || holidayActive
                                  ? 'Holiday Wheel (359 Copies)'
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
