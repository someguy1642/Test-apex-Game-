import React, { useEffect, useState } from 'react';
import { X, Gift, CheckCircle2, Star, Sparkles, TreePine, Snowflake, Coins, Lock, Clock } from 'lucide-react';
import type { PlayerProfile, TrailEffectId } from '../shared/types';
import { DEFAULT_CUSTOMIZATION } from '../game/catalog';
import { soundFX } from '../game/audio';
import { getAustrianAdventStatus, type AustrianAdventStatus } from '../game/christmasEvent';
import { AdventCalendar3DPreview } from './AdventCalendar3DPreview';

interface AdventCalendarModalProps {
  profile: PlayerProfile;
  onUpdateProfile: (updater: PlayerProfile | ((prev: PlayerProfile) => PlayerProfile)) => void;
  onClose: () => void;
}

export const AdventCalendarModal: React.FC<AdventCalendarModalProps> = ({
  profile,
  onUpdateProfile,
  onClose,
}) => {
  const [vienna, setVienna] = useState<AustrianAdventStatus>(() => getAustrianAdventStatus());
  const [selectedDay, setSelectedDay] = useState<number>(() => Math.max(1, getAustrianAdventStatus().maxUnlockedDay));
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<'success' | 'locked'>('success');

  useEffect(() => {
    const sync = () => setVienna(getAustrianAdventStatus());
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const claims = profile.adventClaims ?? {};
  const claimedCount = Object.keys(claims).filter((k) => Boolean(claims[Number(k)])).length;
  const hasChristmasTrail = Boolean(
    profile.unlockedTrails?.includes('aurora_holiday') || claims[24],
  );
  const trailEquipped = profile.customization?.trailEffect === 'aurora_holiday';
  const maxUnlockedDay = vienna.maxUnlockedDay;

  const getDayReward = (day: number) => {
    if (day === 24) {
      return {
        coins: 1500,
        trail: 'aurora_holiday' as TrailEffectId,
        label: 'Christmas Snow & Tree Car Trail + 1,500 CR',
        badge: 'GRAND FINALE',
      };
    }
    if (day % 7 === 0) {
      return {
        coins: 750,
        trail: null,
        label: 'Advent Sunday Bonus (+750 CR)',
        badge: 'SUNDAY',
      };
    }
    return {
      coins: 300,
      trail: null,
      label: `Day ${day} Holiday Gift (+300 CR)`,
      badge: 'DAILY',
    };
  };

  const handleEquipChristmasTrail = () => {
    if (!hasChristmasTrail) return;
    soundFX.playUpgradeClick();
    onUpdateProfile((prev: PlayerProfile) => ({
      ...prev,
      customization: {
        ...DEFAULT_CUSTOMIZATION,
        ...(prev.customization ?? {}),
        trailEffect: prev.customization?.trailEffect === 'aurora_holiday' ? 'none' : 'aurora_holiday',
      },
    }));
    setNoticeTone('success');
    setNotice(
      trailEquipped
        ? 'Christmas Snow & Tree Trail switched back to Factory Exhaust'
        : 'Christmas Snow & Tree Trail equipped. Drive on track to scatter snow and mini trees',
    );
  };

  const handleOpenDoor = (day: number) => {
    setSelectedDay(day);

    if (claims[day]) {
      setNoticeTone('success');
      if (day === 24) {
        setNotice('Door #24 already claimed. Custom Christmas Snow & Tree Trail is unlocked');
      } else {
        setNotice(`Door #${day} was already opened`);
      }
      return;
    }

    if (day > maxUnlockedDay) {
      setNoticeTone('locked');
      setNotice(
        `Door #${day} opens on Dec ${day} at 00:00 Austrian Time (Vienna CET — currently ${vienna.viennaDateFormatted}, ${vienna.viennaTimeFormatted})`,
      );
      return;
    }

    const reward = getDayReward(day);
    soundFX.playCaseWin(day === 24 ? 'legendary' : day % 7 === 0 ? 'epic' : 'rare');

    onUpdateProfile((prev: PlayerProfile) => {
      const nextClaims = { ...(prev.adventClaims ?? {}), [day]: true };
      const existingTrails = Array.isArray(prev.unlockedTrails) ? prev.unlockedTrails : [];
      const nextTrails: TrailEffectId[] = reward.trail
        ? Array.from(new Set<TrailEffectId>([...existingTrails, reward.trail]))
        : existingTrails;
      const nextCustomization = reward.trail
        ? {
            ...DEFAULT_CUSTOMIZATION,
            ...(prev.customization ?? {}),
            trailEffect: reward.trail,
          }
        : prev.customization;

      return {
        ...prev,
        coins: prev.coins + reward.coins,
        adventClaims: nextClaims,
        unlockedTrails: nextTrails,
        ...(nextCustomization ? { customization: nextCustomization } : {}),
      };
    });

    setNoticeTone('success');
    if (day === 24) {
      setNotice('Door #24 unlocked — Christmas Snow & Tree Car Trail equipped + 1,500 CR');
    } else {
      setNotice(`Door #${day} opened — claimed ${reward.label}`);
    }
  };

  const progressPct = Math.round((claimedCount / 24) * 100);
  const door24Openable = maxUnlockedDay >= 24;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080d]/86 p-3 sm:p-5">
      <div className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0b0d14] border border-[#eef0f5]/12 shadow-2xl">
        {/* Top Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#eef0f5]/10 bg-[#11141c]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#191d28] border border-[#eef0f5]/12 text-emerald-400">
              <TreePine className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-[#eef0f5] truncate">
                  Weihnachts-Adventskalender
                </h2>
                <span className="hidden sm:inline-flex items-center rounded bg-[#191d28] border border-[#eef0f5]/12 px-2 py-0.5 text-[11px] font-medium text-[#a1a7b3]">
                  Winter atelier
                </span>
              </div>
              <p className="text-xs text-[#a1a7b3] truncate mt-0.5">
                Doors unlock daily Dec 1–24 in Austrian Time (Vienna CET) · Door #24 awards the 3D Snow &amp; Tree Trail
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 rounded-lg bg-[#0b0d14] border border-[#eef0f5]/10 px-3 py-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.75} />
              <span className="text-[#a1a7b3] font-medium">Austria (CET):</span>
              <span className="font-mono font-semibold text-[#eef0f5] tabular-nums">
                {vienna.viennaDateFormatted} · {vienna.viennaTimeFormatted}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Adventskalender"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0b0d14] border border-[#eef0f5]/12 text-[#a1a7b3] hover:bg-[#191d28] hover:text-[#eef0f5] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Main Editorial 2-Column Showcase + 24 Doors */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 sm:p-6">
          {/* Left Column: Live 3D Diorama + Door 24 Showcase Card */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="h-[280px] sm:h-[320px] w-full">
              <AdventCalendar3DPreview
                carModel={profile.carModel}
                paintColor={profile.paintColor}
                claimedCount={claimedCount}
                trailUnlocked={hasChristmasTrail}
                trailEquipped={trailEquipped}
              />
            </div>

            {/* Door 24 Grand Finale Card */}
            <div className="rounded-xl bg-[#11141c] border border-[#eef0f5]/12 p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#191d28] border border-[#eef0f5]/12 text-amber-300">
                    <Snowflake className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-amber-300">
                      Door #24 grand finale
                    </div>
                    <div className="text-sm font-semibold text-[#eef0f5]">
                      Christmas Snow &amp; Mini Tree Trail
                    </div>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums shrink-0">
                  +1,500 CR
                </span>
              </div>

              <p className="text-xs text-[#a1a7b3] leading-relaxed">
                Leaves a powdery winter snow wake behind your car while miniature 3D Christmas trees and holiday gifts sprout along your line.
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                {hasChristmasTrail ? (
                  <button
                    type="button"
                    onClick={handleEquipChristmasTrail}
                    className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                      trailEquipped
                        ? 'bg-emerald-500/15 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/25'
                        : 'bg-[#eef0f5] hover:bg-white text-[#07080d]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {trailEquipped ? 'Equipped (click to unequip)' : 'Equip Snow & Tree Trail'}
                  </button>
                ) : door24Openable ? (
                  <button
                    type="button"
                    onClick={() => handleOpenDoor(24)}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition-colors"
                  >
                    <Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
                    Open Door #24 &amp; claim trail
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenDoor(24)}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#0b0d14] border border-[#eef0f5]/12 text-[#a1a7b3] hover:border-[#eef0f5]/25 hover:text-[#eef0f5] text-xs font-semibold cursor-pointer flex items-center justify-center gap-2 transition-colors"
                  >
                    <Lock className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.75} />
                    Unlocks Dec 24 (Austrian Time)
                  </button>
                )}
              </div>
            </div>

            {/* Progress & Next Door Timer */}
            <div className="rounded-xl bg-[#11141c] border border-[#eef0f5]/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#a1a7b3]">Calendar progress</span>
                <span className="font-mono font-semibold text-amber-300 tabular-nums">
                  {claimedCount} / 24 claimed ({progressPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#eef0f5]/10 overflow-hidden">
                <div
                  className="h-full bg-[#ff3b1f] transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#646b78] pt-0.5 tabular-nums">
                <span>
                  {maxUnlockedDay >= 24
                    ? 'All 24 holiday doors unlocked'
                    : maxUnlockedDay > 0
                      ? `Open now: Doors 1–${maxUnlockedDay} (Dec ${maxUnlockedDay} CET)`
                      : 'Season starts Dec 1 (Vienna CET)'}
                </span>
                {maxUnlockedDay < 24 && (
                  <span className="font-mono text-[#a1a7b3] tabular-nums">
                    Door #{maxUnlockedDay + 1} in {vienna.nextUnlockCountdown}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: 24 Holiday Doors Grid */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            {notice && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${
                  noticeTone === 'locked'
                    ? 'bg-[#11141c] border-amber-400/40 text-amber-200'
                    : 'bg-[#11141c] border-emerald-400/40 text-emerald-200'
                }`}
              >
                <span>{notice}</span>
                <span className="font-mono text-[11px] text-[#a1a7b3] shrink-0 tabular-nums">Door #{selectedDay}</span>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {Array.from({ length: 24 }, (_, i) => i + 1).map((day) => {
                const isClaimed = Boolean(claims[day]);
                const isLocked = !isClaimed && day > maxUnlockedDay;
                const isToday = !isClaimed && day === maxUnlockedDay;
                const isEve = day === 24;
                const isSunday = !isEve && day % 7 === 0;
                const doorNum = String(day).padStart(2, '0');

                return (
                  <button
                    type="button"
                    key={day}
                    onClick={() => handleOpenDoor(day)}
                    className={`relative flex flex-col items-center justify-between rounded-xl border p-2.5 min-h-[104px] transition-colors cursor-pointer overflow-hidden ${
                      isClaimed
                        ? isEve
                          ? 'bg-[#191d28] border-amber-400/55 text-[#eef0f5]'
                          : 'bg-[#0b0d14] border-emerald-500/35 text-[#a1a7b3]'
                        : isLocked
                          ? isEve
                            ? 'bg-[#11141c] border-amber-400/25 text-[#a1a7b3] opacity-75 hover:border-amber-400/45'
                            : 'bg-[#0b0d14] border-[#eef0f5]/8 text-[#646b78] opacity-75 hover:border-[#eef0f5]/20'
                          : isToday
                            ? 'bg-[#191d28] border-[#ff3b1f] text-[#eef0f5]'
                            : isEve
                              ? 'bg-[#191d28] border-amber-400/70 text-[#eef0f5]'
                              : isSunday
                                ? 'bg-[#11141c] border-emerald-400/40 text-[#eef0f5] hover:border-emerald-300/70'
                                : 'bg-[#11141c] border-[#eef0f5]/14 text-[#eef0f5] hover:bg-[#191d28] hover:border-[#eef0f5]/30'
                    }`}
                  >
                    {/* Top hairline */}
                    <div
                      className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
                        isToday ? 'bg-[#ff3b1f]' : isEve ? 'bg-amber-400' : 'bg-[#eef0f5]/20'
                      } ${isLocked ? 'opacity-25' : 'opacity-80'}`}
                    />

                    {/* Top corner number & badge */}
                    <div className="w-full flex items-center justify-between pt-1">
                      <span className="font-mono text-[10px] font-semibold text-[#646b78] tabular-nums">
                        {doorNum}
                      </span>
                      {isToday ? (
                        <span className="rounded bg-[#ff3b1f] px-1.5 py-0.5 text-[9px] font-semibold text-[#eef0f5]">
                          Today
                        </span>
                      ) : isLocked ? (
                        <Lock className="h-3 w-3 text-[#646b78]" strokeWidth={1.75} />
                      ) : isEve ? (
                        <Star className="h-3.5 w-3.5 text-amber-300 fill-amber-300" strokeWidth={1.75} />
                      ) : isSunday ? (
                        <span className="text-[10px] font-medium text-emerald-400">Sun</span>
                      ) : null}
                    </div>

                    {/* Center Icon / Day */}
                    {isClaimed ? (
                      <div className="flex flex-col items-center my-1">
                        <CheckCircle2 className={`h-5 w-5 ${isEve ? 'text-amber-300' : 'text-emerald-400'}`} strokeWidth={1.75} />
                        <span className={`text-[10px] font-medium mt-1 ${isEve ? 'text-amber-200' : 'text-emerald-400'}`}>
                          {isEve ? 'Snow & Trees' : 'Claimed'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center my-0.5">
                        {isEve ? (
                          <TreePine
                            className={`h-5 w-5 ${
                              isLocked ? 'text-emerald-400/50' : 'text-emerald-400'
                            }`}
                            strokeWidth={1.75}
                          />
                        ) : (
                          <Gift
                            className={`h-5 w-5 ${
                              isLocked
                                ? 'text-[#646b78]'
                                : isToday
                                  ? 'text-[#ff3b1f]'
                                  : isSunday
                                    ? 'text-amber-300'
                                    : 'text-[#a1a7b3]'
                            }`}
                            strokeWidth={1.75}
                          />
                        )}
                        <span className="text-xl font-semibold leading-none mt-1 tabular-nums">
                          {day}
                        </span>
                      </div>
                    )}

                    {/* Bottom Reward / Unlock Date Label */}
                    <div className="w-full text-center">
                      {isLocked ? (
                        <span className="text-[10px] font-mono text-[#646b78]">
                          Dec {day} CET
                        </span>
                      ) : isEve ? (
                        <span className="text-[10px] font-medium text-amber-300">
                          Snow &amp; Trees
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300 tabular-nums">
                          <Coins className="h-2.5 w-2.5" strokeWidth={1.75} />
                          {isSunday ? '750' : '300'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#eef0f5]/10 text-xs text-[#a1a7b3]">
              <span>
                Austrian Time (Europe/Vienna): Doors 1–{maxUnlockedDay} open today · Next unlocks at 00:00 CET
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-[#eef0f5] hover:bg-white font-semibold text-[#07080d] transition-colors cursor-pointer"
              >
                Back to garage
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
