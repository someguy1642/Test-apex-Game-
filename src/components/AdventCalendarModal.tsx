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
        ? 'Christmas Snow & Tree Trail switched back to Factory Exhaust.'
        : 'Christmas Snow & Tree Trail equipped! Drive on track to scatter snow & mini Christmas trees.',
    );
  };

  const handleOpenDoor = (day: number) => {
    setSelectedDay(day);

    if (claims[day]) {
      setNoticeTone('success');
      if (day === 24) {
        setNotice('Türchen #24 already claimed! Custom Christmas Snow & Tree Trail is unlocked.');
      } else {
        setNotice(`Türchen #${day} was already opened.`);
      }
      return;
    }

    if (day > maxUnlockedDay) {
      setNoticeTone('locked');
      setNotice(
        `Türchen #${day} opens on Dec ${day} at 00:00 Austrian Time (Vienna CET — currently ${vienna.viennaDateFormatted}, ${vienna.viennaTimeFormatted}).`,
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
      setNotice('TÜRCHEN #24 UNLOCKED! Christmas Snow & Tree Car Trail equipped + 1,500 CR!');
    } else {
      setNotice(`Türchen #${day} opened — Claimed ${reward.label}!`);
    }
  };

  const progressPct = Math.round((claimedCount / 24) * 100);
  const door24Openable = maxUnlockedDay >= 24;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5 animate-fadeIn">
      <div className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#070d16] border border-amber-400/35 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top Alpine Brass Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-amber-400/20 bg-gradient-to-r from-[#0e1b26] via-[#131d2b] to-[#1a1316]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-red-600/30 to-amber-500/25 border border-amber-400/45 text-amber-300">
              <TreePine className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">
                  WEIHNACHTS-ADVENTSKALENDER
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Winter Atelier
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Doors unlock daily on December 1–24 in Austrian Time (Vienna CET) · Door #24 awards the 3D Snow &amp; Tree Trail.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 rounded-lg bg-white/[0.04] border border-white/10 px-3 py-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-amber-300" />
              <span className="text-slate-300 font-medium">Austria (CET):</span>
              <span className="font-mono font-bold text-amber-200 tabular-nums">
                {vienna.viennaDateFormatted} · {vienna.viennaTimeFormatted}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Adventskalender"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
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
            <div className="rounded-xl bg-gradient-to-br from-[#0f241c] via-[#0c1824] to-[#1d1216] border border-amber-400/45 p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-300">
                    <Snowflake className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                      Türchen #24 Special Reward
                    </div>
                    <div className="text-sm font-black text-white">
                      Christmas Snow &amp; Mini Tree Trail
                    </div>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                  +1,500 CR
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Leaves a dense powdery winter snow wake behind your car while decorated miniature 3D Christmas trees &amp; holiday gifts sprout along your line.
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                {hasChristmasTrail ? (
                  <button
                    type="button"
                    onClick={handleEquipChristmasTrail}
                    className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                      trailEquipped
                        ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {trailEquipped ? 'Equipped (Click to Unequip)' : 'Equip Snow & Tree Trail'}
                  </button>
                ) : door24Openable ? (
                  <button
                    type="button"
                    onClick={() => handleOpenDoor(24)}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-gradient-to-r from-amber-400 to-amber-300 hover:brightness-105 text-slate-950 text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2 transition-all"
                  >
                    <Star className="h-3.5 w-3.5 fill-slate-950" />
                    Open Door #24 &amp; Claim Trail
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenDoor(24)}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-white/5 border border-white/12 text-slate-300 hover:border-amber-400/40 text-xs font-bold cursor-pointer flex items-center justify-center gap-2 transition-colors"
                  >
                    <Lock className="h-3.5 w-3.5 text-amber-300" />
                    Unlocks Dec 24 (Austrian Time)
                  </button>
                )}
              </div>
            </div>

            {/* Progress & Next Door Timer */}
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">Calendar Progress</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {claimedCount} / 24 Claimed ({progressPct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
                <span>
                  {maxUnlockedDay >= 24
                    ? 'All 24 holiday doors unlocked!'
                    : maxUnlockedDay > 0
                      ? `Open now: Doors 1–${maxUnlockedDay} (Dec ${maxUnlockedDay} CET)`
                      : 'Season starts Dec 1 (Vienna CET)'}
                </span>
                {maxUnlockedDay < 24 && (
                  <span className="font-mono text-amber-200/90 tabular-nums">
                    Door #{maxUnlockedDay + 1} in {vienna.nextUnlockCountdown}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Embossed 24 Holiday Doors Grid */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            {notice && (
              <div
                className={`rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 animate-fadeIn ${
                  noticeTone === 'locked'
                    ? 'bg-amber-500/12 border-amber-400/45 text-amber-200'
                    : 'bg-emerald-500/12 border-emerald-400/40 text-emerald-200'
                }`}
              >
                <span>{notice}</span>
                <span className="font-mono text-[10px] opacity-80 uppercase shrink-0">Door #{selectedDay}</span>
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
                    className={`relative group flex flex-col items-center justify-between rounded-xl border p-2.5 min-h-[104px] transition-all duration-200 cursor-pointer overflow-hidden ${
                      isClaimed
                        ? isEve
                          ? 'bg-gradient-to-b from-amber-500/18 to-emerald-950/35 border-amber-400/60 text-amber-100'
                          : 'bg-[#0b131f]/80 border-emerald-500/35 text-slate-300'
                        : isLocked
                          ? isEve
                            ? 'bg-gradient-to-b from-[#231418] to-[#0a131c] border-amber-400/30 text-slate-300/80 opacity-80 hover:border-amber-400/55'
                            : 'bg-[#080e17] border-white/8 text-slate-500 opacity-75 hover:border-white/20'
                          : isToday
                            ? 'bg-gradient-to-b from-[#45151a] via-[#2b1a14] to-[#112921] border-amber-300 text-white hover:-translate-y-0.5 shadow-[0_6px_22px_rgba(251,191,36,0.28)]'
                            : isEve
                              ? 'bg-gradient-to-b from-[#3b151a] via-[#221a12] to-[#0f261e] border-amber-400/80 text-white hover:-translate-y-0.5 shadow-[0_6px_22px_rgba(251,191,36,0.2)]'
                              : isSunday
                                ? 'bg-gradient-to-b from-[#10261e] to-[#09131d] border-emerald-400/40 text-white hover:-translate-y-0.5 hover:border-amber-300/70'
                                : 'bg-gradient-to-b from-[#181620] to-[#0b121c] border-white/18 text-white hover:-translate-y-0.5 hover:border-red-400/60'
                    }`}
                  >
                    {/* Snow frost top lip */}
                    <div
                      className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-sky-200/40 via-white/65 to-sky-200/40 ${
                        isLocked ? 'opacity-30' : 'opacity-75'
                      }`}
                    />

                    {/* Top corner number & badge */}
                    <div className="w-full flex items-center justify-between pt-1">
                      <span className="font-mono text-[10px] font-bold text-slate-400 tabular-nums">
                        {doorNum}
                      </span>
                      {isToday ? (
                        <span className="rounded bg-amber-400 px-1 py-0.5 text-[8px] font-black uppercase tracking-wider text-slate-950">
                          Today
                        </span>
                      ) : isLocked ? (
                        <Lock className="h-3 w-3 text-slate-500" />
                      ) : isEve ? (
                        <Star className="h-3.5 w-3.5 text-amber-300 fill-amber-300" />
                      ) : isSunday ? (
                        <span className="text-[9px] font-extrabold text-emerald-300 uppercase">Sun</span>
                      ) : null}
                    </div>

                    {/* Center Icon / Day */}
                    {isClaimed ? (
                      <div className="flex flex-col items-center my-1">
                        <CheckCircle2 className={`h-6 w-6 ${isEve ? 'text-amber-300' : 'text-emerald-400'}`} />
                        <span className={`text-[10px] font-bold mt-1 ${isEve ? 'text-amber-200' : 'text-emerald-300'}`}>
                          {isEve ? 'Snow & Trees' : 'Claimed'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center my-0.5">
                        {isEve ? (
                          <TreePine
                            className={`h-6 w-6 transition-transform ${
                              isLocked ? 'text-emerald-400/50' : 'text-emerald-300 group-hover:scale-110'
                            }`}
                          />
                        ) : (
                          <Gift
                            className={`h-5 w-5 transition-transform ${
                              isLocked
                                ? 'text-slate-600'
                                : isToday
                                  ? 'text-amber-300 group-hover:scale-110'
                                  : isSunday
                                    ? 'text-amber-300 group-hover:scale-110'
                                    : 'text-red-400 group-hover:scale-110'
                            }`}
                          />
                        )}
                        <span className="text-xl font-black tracking-tight leading-none mt-1 tabular-nums">
                          {day}
                        </span>
                      </div>
                    )}

                    {/* Bottom Reward / Unlock Date Label */}
                    <div className="w-full text-center">
                      {isLocked ? (
                        <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
                          Dec {day} CET
                        </span>
                      ) : isEve ? (
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-200">
                          Snow &amp; Trees
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-amber-300/90 tabular-nums">
                          <Coins className="h-2.5 w-2.5" />
                          {isSunday ? '750' : '300'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs text-slate-400">
              <span>
                Austrian Time (Europe/Vienna): Doors 1–{maxUnlockedDay} open today · Next door unlocks at 00:00 CET.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2 rounded-lg bg-gradient-to-r from-red-600 to-amber-500 font-bold text-white hover:brightness-110 transition-all cursor-pointer"
              >
                Back to Garage / Race
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
