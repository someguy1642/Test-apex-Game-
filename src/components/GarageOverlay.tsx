import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Coins, Crown, Infinity as InfinityIcon, Play, Check, Lock } from 'lucide-react';
import type { CarModelId, PlayerProfile, UpgradeKey } from '../shared/types';
import { CAR_MODELS, PAINT_OPTIONS, UPGRADE_META, computeCarStats, getUpgradeCost } from '../game/catalog';
import { hasInfiniteCoins, loadUnlockedCasePaints } from '../game/storage';
import { canAccessSleigh, getChristmasCountdown, isChristmasReleased } from '../game/christmasEvent';

interface GarageOverlayProps {
  profile: PlayerProfile;
  isAdmin: boolean;
  userEmail?: string | null;
  onOpenAdmin: () => void;
  onSelectPaint: (hex: string) => void;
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
  onSelectPaint,
  onSelectOrUnlockCar,
  onUpgrade,
  onCameraPreset,
  onBack,
  onStartRace,
}) => {
  const [tab, setTab] = useState<'upgrades' | 'paint' | 'chassis'>('upgrades');
  const [collapsed, setCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<'hero' | 'front' | 'rear'>('hero');
  const infiniteTokens = isAdmin && hasInfiniteCoins(profile, userEmail);

  const allPaints = useMemo(() => {
    const baseHexes = new Set(PAINT_OPTIONS.map((p) => p.hex.toLowerCase()));
    const extra = loadUnlockedCasePaints()
      .filter((p) => !baseHexes.has(p.hex.toLowerCase()))
      .map((p, idx) => ({
        id: `case-${idx}-${p.hex}`,
        name: p.name,
        hex: p.hex,
        accentHex: '#ffffff',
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
            className="rounded-md bg-[#08131a]/82 border border-amber-400/25 hover:border-amber-300/55 px-3 py-2 text-xs font-medium text-slate-100 hover:text-white flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            <div className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight">
              {activeSpec.name}
            </div>
            <div className="text-[11px] text-amber-200/80">Winter Holiday Garage · Drag to orbit</div>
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
            className="rounded-md bg-[#dc2638] hover:bg-[#ef4444] text-white px-4 sm:px-5 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-[0_4px_16px_rgba(220,38,56,0.35)]"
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
            className="rounded-t-md bg-[#08131a]/92 border border-b-0 border-amber-400/30 px-3.5 py-1 text-[11px] font-medium text-amber-100 hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {collapsed ? 'Show Garage' : 'Hide'}
          </button>

          <div className="w-full rounded-lg bg-[#08131a]/94 border border-amber-400/25 px-4 py-3 shadow-2xl">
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
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                  {allPaints.map((p) => {
                    const selected = profile.paintColor.toLowerCase() === p.hex.toLowerCase();
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectPaint(p.hex)}
                        className={`rounded-md p-2.5 border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                          selected
                            ? 'bg-white/[0.09] border-white/45'
                            : 'bg-white/[0.03] border-white/8 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded shrink-0 border border-white/25"
                          style={{ backgroundColor: p.hex }}
                        />
                        <span className="text-xs font-medium text-slate-100 leading-tight">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {tab === 'chassis' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {CAR_MODELS.map((spec) => {
                    const unlocked = profile.unlockedCars.includes(spec.id);
                    const active = profile.carModel === spec.id;
                    const isSleigh = spec.id === 'sleigh';
                    const sleighEarlyOrReleased = canAccessSleigh(userEmail, profile.playerName, isAdmin);
                    const countdown = isSleigh ? getChristmasCountdown() : null;
                    const canAdminEarlyEquip = isSleigh && isAdmin;
                    const canAfford = spec.wheelOnly
                      ? canAdminEarlyEquip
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
                          disabled={active || (!unlocked && !canAfford)}
                          onClick={() => onSelectOrUnlockCar(spec.id)}
                          className={`w-full py-1.5 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-white/10 text-white border border-white/15 cursor-default'
                              : unlocked
                                ? 'bg-white/12 hover:bg-white/20 text-white cursor-pointer'
                                : canAfford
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
                                ? canAdminEarlyEquip
                                  ? 'Early Admin Equip (#001)'
                                  : sleighEarlyOrReleased && isChristmasReleased()
                                    ? 'Holiday Wheel (359 Copies)'
                                    : `Releases in ${countdown?.formatted ?? '24:00:00'}`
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
