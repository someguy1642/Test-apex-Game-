import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  Lock,
  Trophy,
  X,
} from 'lucide-react';
import type { LoginStreakState } from '../shared/types';
import { getTodayDateKey } from '../game/missions';
import {
  STREAK_MULTIPLIER_TIERS,
  dayIndexToDateKey,
  formatStreakMultiplier,
  getActiveStreakDateSet,
  getAllRecordedLoginDateSet,
  getDailyLoginBonusCoins,
  getNextStreakTier,
  getStreakMultiplier,
  offsetDateKey,
  parseDateKeyToDayIndex,
  sanitizeLoginStreakState,
} from '../game/streak';

interface LoginStreakHistoryModalProps {
  playerName: string;
  loginStreak?: LoginStreakState;
  dailyRewardClaimed?: boolean;
  onClaimDailyReward?: () => void;
  onClose: () => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function parseMonthYear(dateKey: string): { year: number; month: number } {
  const [y, m] = dateKey.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) && m >= 1 && m <= 12 ? m : 1,
  };
}

function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(total / 12),
    month: ((total % 12) + 12) % 12 + 1,
  };
}

function monthSerial(year: number, month: number): number {
  return year * 12 + (month - 1);
}

function formatReadableDate(dateKey: string): string {
  const idx = parseDateKeyToDayIndex(dateKey);
  if (idx === null) return dateKey;
  const dt = new Date(idx * 86400000);
  const weekday = WEEKDAY_LONG[dt.getUTCDay()];
  const month = SHORT_MONTH_NAMES[dt.getUTCMonth()];
  const day = dt.getUTCDate();
  const year = dt.getUTCFullYear();
  return `${weekday}, ${month} ${day}, ${year}`;
}

function formatShortMonthDay(dateKey: string): string {
  const idx = parseDateKeyToDayIndex(dateKey);
  if (idx === null) return dateKey;
  const dt = new Date(idx * 86400000);
  return `${SHORT_MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

interface CalendarCell {
  dateKey: string;
  dayIdx: number;
  dayNumber: number;
  inCurrentMonth: boolean;
}

function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const firstDateKey = `${year}-${String(month).padStart(2, '0')}-01`;
  const firstDayIdx = parseDateKeyToDayIndex(firstDateKey);
  if (firstDayIdx === null) return [];

  const firstUtcDay = new Date(firstDayIdx * 86400000).getUTCDay();
  const mondayFirstOffset = (firstUtcDay + 6) % 7;
  const gridStartIdx = firstDayIdx - mondayFirstOffset;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dayIdx = gridStartIdx + i;
    const dateKey = dayIndexToDateKey(dayIdx);
    const dt = new Date(dayIdx * 86400000);
    cells.push({
      dateKey,
      dayIdx,
      dayNumber: dt.getUTCDate(),
      inCurrentMonth: dt.getUTCFullYear() === year && dt.getUTCMonth() + 1 === month,
    });
  }
  return cells;
}

export const LoginStreakHistoryModal: React.FC<LoginStreakHistoryModalProps> = ({
  playerName,
  loginStreak,
  dailyRewardClaimed = false,
  onClaimDailyReward,
  onClose,
}) => {
  const todayKey = getTodayDateKey();
  const todayIdx = parseDateKeyToDayIndex(todayKey) ?? 0;
  const tomorrowKey = offsetDateKey(todayKey, 1) ?? todayKey;

  const normalizedStreak = useMemo(
    () =>
      sanitizeLoginStreakState(loginStreak) ?? {
        currentStreak: 1,
        longestStreak: 1,
        lastLoginDateKey: todayKey,
        recentLoginDates: [todayKey],
      },
    [loginStreak, todayKey],
  );

  const currentStreak = normalizedStreak.currentStreak;
  const longestStreak = normalizedStreak.longestStreak;
  const lastLoginIdx = parseDateKeyToDayIndex(normalizedStreak.lastLoginDateKey) ?? todayIdx;
  const multiplier = getStreakMultiplier(currentStreak);
  const dailyBonusCoins = getDailyLoginBonusCoins(currentStreak);
  const bonusPct = Math.round((multiplier - 1) * 100);
  const nextTier = getNextStreakTier(currentStreak);

  const activeStreakSet = useMemo(() => getActiveStreakDateSet(normalizedStreak), [normalizedStreak]);
  const recordedSet = useMemo(() => getAllRecordedLoginDateSet(normalizedStreak), [normalizedStreak]);

  const initialMonth = parseMonthYear(todayKey);
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(initialMonth);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const minAllowedSerial = monthSerial(initialMonth.year, initialMonth.month) - 2;
  const maxAllowedSerial = monthSerial(initialMonth.year, initialMonth.month) + 1;
  const activeSerial = monthSerial(viewMonth.year, viewMonth.month);
  const isViewingTodayMonth =
    viewMonth.year === initialMonth.year && viewMonth.month === initialMonth.month;

  const calendarCells = useMemo(
    () => buildCalendarCells(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const monthCheckInCount = useMemo(
    () => calendarCells.filter((c) => c.inCurrentMonth && recordedSet.has(c.dateKey)).length,
    [calendarCells, recordedSet],
  );

  const unlockedTierCount = useMemo(
    () => STREAK_MULTIPLIER_TIERS.filter((t) => currentStreak >= t.day).length,
    [currentStreak],
  );

  const selectedDayDetails = useMemo(() => {
    const idx = parseDateKeyToDayIndex(selectedDateKey) ?? todayIdx;
    const isToday = selectedDateKey === todayKey;
    const isTomorrow = selectedDateKey === tomorrowKey;
    const isActiveStreak = activeStreakSet.has(selectedDateKey);
    const isRecorded = recordedSet.has(selectedDateKey);

    if (isActiveStreak) {
      const offsetFromLast = lastLoginIdx - idx;
      const streakDay = Math.max(1, currentStreak - offsetFromLast);
      const dayMult = getStreakMultiplier(streakDay);
      return {
        title: isToday ? `Today · Streak Day ${streakDay}` : `Streak Day ${streakDay}`,
        subtitle: `Checked in · ${formatStreakMultiplier(dayMult)} race coin rate`,
        tone: 'active' as const,
      };
    }

    if (isRecorded) {
      return {
        title: 'Logged In · Previous Run',
        subtitle: 'Check-in recorded in your recent driver attendance log',
        tone: 'recorded' as const,
      };
    }

    if (isTomorrow) {
      const projectedDay =
        normalizedStreak.lastLoginDateKey === todayKey ? currentStreak + 1 : 1;
      const projectedMult = getStreakMultiplier(projectedDay);
      const projectedBonus = Math.round((projectedMult - 1) * 100);
      return {
        title: `Tomorrow · Target Day ${projectedDay}`,
        subtitle:
          projectedBonus > 0
            ? `Log in tomorrow to activate ${formatStreakMultiplier(projectedMult)} (+${projectedBonus}% CR)`
            : 'Log in tomorrow to maintain consecutive daily check-ins',
        tone: 'target' as const,
      };
    }

    if (idx < todayIdx) {
      return {
        title: 'Missed Check-In',
        subtitle: 'No login recorded on this date',
        tone: 'missed' as const,
      };
    }

    const daysAhead = idx - todayIdx;
    const projectedDay =
      normalizedStreak.lastLoginDateKey === todayKey ? currentStreak + daysAhead : daysAhead;
    const projectedMult = getStreakMultiplier(projectedDay);
    return {
      title: `Upcoming · Potential Day ${projectedDay}`,
      subtitle: `If streak continues unbroken: ${formatStreakMultiplier(projectedMult)} race coins`,
      tone: 'future' as const,
    };
  }, [
    selectedDateKey,
    todayIdx,
    todayKey,
    tomorrowKey,
    activeStreakSet,
    recordedSet,
    lastLoginIdx,
    currentStreak,
    normalizedStreak.lastLoginDateKey,
  ]);

  const handleJumpToday = () => {
    setViewMonth(initialMonth);
    setSelectedDateKey(todayKey);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080d]/85 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="streak-history-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl rounded-xl bg-[#0b0d14] border border-[#eef0f5]/12 overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#eef0f5]/10">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#11141c] border border-[#eef0f5]/12 flex items-center justify-center shrink-0 mt-0.5">
              <CalendarDays className="w-5 h-5 text-amber-300" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#a1a7b3] truncate">
                Driver attendance ledger · {playerName}
              </div>
              <h2
                id="streak-history-title"
                className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#eef0f5] mt-0.5"
              >
                Login streak &amp; milestones
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close streak calendar"
            className="w-9 h-9 rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Summary Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#eef0f5]/10 border-b border-[#eef0f5]/10 bg-[#11141c]/50">
          <div className="px-6 py-3.5 flex items-center justify-between sm:block">
            <div className="text-[11px] font-medium text-[#a1a7b3]">Current streak</div>
            <div className="sm:mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-semibold text-amber-300 tabular-nums">
                {currentStreak} {currentStreak === 1 ? 'Day' : 'Days'}
              </span>
              <span className="font-mono text-[11px] text-[#646b78] tabular-nums">
                · Last {formatShortMonthDay(normalizedStreak.lastLoginDateKey)}
              </span>
            </div>
          </div>

          <div className="px-6 py-3.5 flex items-center justify-between sm:block">
            <div className="text-[11px] font-medium text-[#a1a7b3]">Personal record</div>
            <div className="sm:mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-semibold text-[#eef0f5] tabular-nums">
                {longestStreak} {longestStreak === 1 ? 'Day' : 'Days'}
              </span>
              <span className="font-mono text-[11px] text-[#646b78] tabular-nums">
                · {recordedSet.size} logged
              </span>
            </div>
          </div>

          <div className="px-6 py-3.5 flex items-center justify-between sm:block">
            <div className="text-[11px] font-medium text-[#a1a7b3]">Race coin bonus</div>
            <div className="sm:mt-1 flex items-baseline gap-2">
              <span
                className={`font-display text-2xl font-semibold tabular-nums ${
                  bonusPct > 0 ? 'text-emerald-400' : 'text-[#eef0f5]'
                }`}
              >
                {formatStreakMultiplier(multiplier)}
              </span>
              <span className="font-mono text-[11px] text-[#646b78] tabular-nums">
                {bonusPct > 0 ? `· +${bonusPct}% CR` : '· Base payout'}
              </span>
            </div>
          </div>
        </div>

        {/* Main Content: Calendar Grid + Milestones Ladder */}
        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Monthly Calendar Grid */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#eef0f5]">
                  {MONTH_NAMES[viewMonth.month - 1]} {viewMonth.year}
                </h3>
                <p className="text-[11px] text-[#a1a7b3] tabular-nums mt-0.5">
                  {monthCheckInCount} {monthCheckInCount === 1 ? 'check-in' : 'check-ins'} recorded this month
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {!isViewingTodayMonth && (
                  <button
                    type="button"
                    onClick={handleJumpToday}
                    className="h-8 px-2.5 rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 text-[11px] font-medium text-[#eef0f5] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Today
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => addMonths(m.year, m.month, -1))}
                  disabled={activeSerial <= minAllowedSerial}
                  aria-label="Previous month"
                  className="w-8 h-8 rounded-md bg-[#11141c] hover:bg-[#191d28] disabled:opacity-30 disabled:cursor-not-allowed border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMonth((m) => addMonths(m.year, m.month, 1))}
                  disabled={activeSerial >= maxAllowedSerial}
                  aria-label="Next month"
                  className="w-8 h-8 rounded-md bg-[#11141c] hover:bg-[#191d28] disabled:opacity-30 disabled:cursor-not-allowed border border-[#eef0f5]/12 text-[#a1a7b3] hover:text-[#eef0f5] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAY_LABELS.map((day) => (
                <div
                  key={day}
                  className="font-mono text-[10px] font-medium text-[#646b78] py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* 6x7 Calendar Grid */}
            <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label="Login history calendar">
              {calendarCells.map((cell) => {
                const isToday = cell.dateKey === todayKey;
                const isTomorrow = cell.dateKey === tomorrowKey;
                const isActiveStreak = activeStreakSet.has(cell.dateKey);
                const isPastRecorded = !isActiveStreak && recordedSet.has(cell.dateKey);
                const isPast = cell.dayIdx < todayIdx;
                const isSelected = cell.dateKey === selectedDateKey;

                let cellStyle = 'bg-white/[0.02] border-white/8 text-slate-500 hover:border-white/25';
                if (isActiveStreak) {
                  cellStyle =
                    'bg-amber-500/18 border-amber-400/60 text-white hover:bg-amber-500/26 hover:border-amber-300';
                } else if (isPastRecorded) {
                  cellStyle =
                    'bg-emerald-500/14 border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/22';
                } else if (isTomorrow) {
                  cellStyle =
                    'bg-amber-500/[0.05] border-dashed border-amber-400/45 text-amber-200/90 hover:border-amber-300';
                } else if (isPast) {
                  cellStyle = 'bg-white/[0.02] border-white/8 text-slate-500 hover:border-white/20';
                }

                const statusLabel = isActiveStreak
                  ? 'Active streak check-in'
                  : isPastRecorded
                    ? 'Past check-in'
                    : isTomorrow
                      ? 'Tomorrow next streak target'
                      : isPast
                        ? 'Missed day'
                        : 'Upcoming day';

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey)}
                    aria-label={`${formatReadableDate(cell.dateKey)} — ${statusLabel}`}
                    aria-current={isToday ? 'date' : undefined}
                    className={`relative h-11 rounded-md border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${cellStyle} ${
                      !cell.inCurrentMonth ? 'opacity-40' : ''
                    } ${isToday ? 'ring-1 ring-[#ff3b1f] ring-offset-1 ring-offset-[#0b0e15]' : ''} ${
                      isSelected ? 'outline-2 outline-white/85 -outline-offset-2' : ''
                    }`}
                  >
                    <span className="font-mono text-xs font-medium leading-none tabular-nums">
                      {cell.dayNumber}
                    </span>

                    <span className="h-3 flex items-center justify-center" aria-hidden="true">
                      {isActiveStreak ? (
                        <Flame className="w-2.5 h-2.5 text-amber-400" strokeWidth={1.75} />
                      ) : isPastRecorded ? (
                        <Check className="w-2.5 h-2.5 text-emerald-400" strokeWidth={1.75} />
                      ) : isTomorrow ? (
                        <span className="font-mono text-[9px] font-semibold text-amber-300 leading-none">
                          Next
                        </span>
                      ) : isToday ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#ff3b1f]" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Day Inspector */}
            <div className="rounded-lg border border-[#eef0f5]/10 bg-[#07080d] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[11px] text-[#646b78]">
                  {formatReadableDate(selectedDateKey)}
                </div>
                <div className="text-xs font-semibold text-[#eef0f5] truncate mt-0.5">
                  {selectedDayDetails.title}
                </div>
                <div className="text-[11px] text-[#a1a7b3] truncate">
                  {selectedDayDetails.subtitle}
                </div>
              </div>
              <div className="shrink-0">
                {selectedDayDetails.tone === 'active' ? (
                  <Flame className="w-5 h-5 text-amber-400" strokeWidth={1.75} />
                ) : selectedDayDetails.tone === 'recorded' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" strokeWidth={1.75} />
                ) : selectedDayDetails.tone === 'target' ? (
                  <Coins className="w-5 h-5 text-amber-300" strokeWidth={1.75} />
                ) : (
                  <CalendarDays className="w-4 h-4 text-[#646b78]" strokeWidth={1.75} />
                )}
              </div>
            </div>

            {/* Minimal Legend */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#a1a7b3] pt-0.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/35 border border-amber-400/75" />
                Active streak
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/25 border border-emerald-400/60" />
                Past check-in
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-transparent border border-[#ff3b1f]" />
                Today
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/10 border border-dashed border-amber-400/60" />
                Next day target
              </span>
            </div>
          </div>

          {/* Right Column: Streak Milestones Ladder */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
                <h3 className="font-display text-sm font-semibold text-[#eef0f5]">
                  Streak milestones
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[#a1a7b3] tabular-nums">
                {unlockedTierCount}/7 unlocked
              </span>
            </div>

            {/* 7-Day Progress Meter */}
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-[#191d28] overflow-hidden">
                <div
                  className="h-full bg-[#ff3b1f]"
                  style={{ width: `${Math.min(100, (Math.min(currentStreak, 7) / 7) * 100)}%` }}
                />
              </div>
              <div className="text-[11px] text-[#a1a7b3] flex items-center justify-between">
                <span>
                  {nextTier
                    ? `${nextTier.nextDay - currentStreak} consecutive ${
                        nextTier.nextDay - currentStreak === 1 ? 'day' : 'days'
                      } to Day ${nextTier.nextDay}`
                    : 'Maximum multiplier tier active'}
                </span>
                {nextTier && (
                  <span className="font-mono text-amber-300 tabular-nums">
                    {formatStreakMultiplier(nextTier.nextMultiplier)}
                  </span>
                )}
              </div>
            </div>

            {/* Tier Rows */}
            <div className="divide-y divide-[#eef0f5]/8 border-y border-[#eef0f5]/10">
              {STREAK_MULTIPLIER_TIERS.map((tier) => {
                const isReached = currentStreak >= tier.day;
                const isCurrent =
                  tier.day === 7 ? currentStreak >= 7 : currentStreak === tier.day;
                const isNext = nextTier?.nextDay === tier.day;
                const tierBonusPct = Math.round((tier.multiplier - 1) * 100);

                return (
                  <div
                    key={tier.day}
                    className={`flex items-center justify-between gap-3 px-2.5 py-2 transition-colors ${
                      isCurrent
                        ? 'bg-[#191d28]'
                        : isReached
                          ? 'bg-[#11141c]'
                          : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
                          isCurrent
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                            : isReached
                              ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-400'
                              : isNext
                                ? 'bg-[#11141c] border-amber-400/35 text-[#a1a7b3]'
                                : 'bg-[#11141c] border-[#eef0f5]/10 text-[#646b78]'
                        }`}
                      >
                        {isCurrent ? (
                          <Flame className="w-3.5 h-3.5" strokeWidth={1.75} />
                        ) : isReached ? (
                          <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                        ) : (
                          <Lock className="w-3 h-3" strokeWidth={1.75} />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-xs font-semibold truncate ${
                              isReached || isCurrent ? 'text-[#eef0f5]' : 'text-[#a1a7b3]'
                            }`}
                          >
                            Day {tier.day}
                            {tier.day === 7 ? '+' : ''} · {tier.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#646b78]">
                          {isCurrent
                            ? `Active · +${tier.dailyBonusCoins.toLocaleString()} CR daily`
                            : isReached
                              ? `Completed · +${tier.dailyBonusCoins.toLocaleString()} CR`
                              : isNext
                                ? `Next · +${tier.dailyBonusCoins.toLocaleString()} CR`
                                : `+${tier.dailyBonusCoins.toLocaleString()} CR (${tier.day}d)`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isCurrent
                            ? 'text-amber-300'
                            : isReached
                              ? 'text-emerald-400'
                              : 'text-[#a1a7b3]'
                        }`}
                      >
                        {formatStreakMultiplier(tier.multiplier)}
                      </div>
                      <div className="font-mono text-[10px] text-[#646b78] tabular-nums">
                        {tierBonusPct > 0 ? `+${tierBonusPct}% CR` : 'Base'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#eef0f5]/10 bg-[#07080d] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <p className="text-[11px] text-[#a1a7b3]">
            Claim daily CR check-ins each day and stack consecutive days up to 2.75x race coins and 3,500 CR/day
          </p>
          <div className="flex w-full sm:w-auto items-center gap-2 shrink-0">
            {onClaimDailyReward && (
              <button
                type="button"
                disabled={dailyRewardClaimed}
                onClick={onClaimDailyReward}
                className={`flex-1 sm:flex-none rounded-md px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  dailyRewardClaimed
                    ? 'bg-[#11141c] border border-emerald-400/35 text-emerald-400 cursor-default'
                    : 'bg-[#eef0f5] hover:bg-white text-[#07080d] cursor-pointer'
                }`}
              >
                <Coins className="w-3.5 h-3.5" strokeWidth={1.75} />
                {dailyRewardClaimed
                  ? 'Daily bonus claimed'
                  : `Claim +${dailyBonusCoins.toLocaleString()} CR`}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white px-5 py-2 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
