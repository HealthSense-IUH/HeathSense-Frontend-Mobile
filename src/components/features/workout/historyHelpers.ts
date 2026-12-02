import type { TFunction } from 'i18next';
import {
  getExerciseName,
  getMonthShort,
  getWeekdayAbbr,
} from '@/services/workout/workoutI18n';
import type { WorkoutSession } from '@/services/workout/workoutTypes';

export type TabView = 'DAYS' | 'WEEKS' | 'MONTHS';

export interface ChartColumnItem {
  id: string;
  label: string;
  startDate: Date;
  endDate: Date;
  durationSeconds: number;
  calories: number;
  count: number;
  sessions: WorkoutSession[];
  isSunday?: boolean;
}

export interface GroupedSessionDay {
  dateKey: string;
  headerLabel: string;
  totalDayDurationSec: number;
  totalDayCalories: number;
  items: WorkoutSession[];
}

export interface PeriodStats {
  steps: number;
  calories: number;
  avgHeartRate: number | null;
}

export interface FilterOption {
  id: string;
  name: string;
}

export function isValidTabView(tab: string | undefined): tab is TabView {
  return tab === 'DAYS' || tab === 'WEEKS' || tab === 'MONTHS';
}

function getMondayStart(anchorDate: Date): Date {
  const monday = new Date(anchorDate);
  const day = anchorDate.getDay();
  monday.setDate(anchorDate.getDate() - day + (day === 0 ? -6 : 1));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function filterSessionsInRange(
  sessions: WorkoutSession[],
  selectedSportFilter: string,
  startMs: number,
  endMs: number
): WorkoutSession[] {
  return sessions.filter((s) => {
    if (selectedSportFilter !== 'ALL' && s.exerciseId !== selectedSportFilter) {
      return false;
    }
    const sTime =
      typeof s.startedAt === 'string' ? new Date(s.startedAt).getTime() : s.startedAt;
    return sTime >= startMs && sTime <= endMs;
  });
}

function summarizeColumnSessions(colSessions: WorkoutSession[]) {
  const durationSeconds = colSessions.reduce((sum, s) => sum + (s.durationSeconds || 0), 0);
  const calories = colSessions.reduce((sum, s) => sum + (s.caloriesBurned || 0), 0);
  return { durationSeconds, calories, count: colSessions.length };
}

export function getPeriodSyncBounds(
  activeTab: TabView,
  anchorDate: Date
): { startIso: string; endIso: string } {
  if (activeTab === 'DAYS') {
    const monday = getMondayStart(anchorDate);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    return { startIso: monday.toISOString(), endIso: sunday.toISOString() };
  }

  if (activeTab === 'WEEKS') {
    const currentMonday = getMondayStart(anchorDate);
    const startMonday = new Date(currentMonday);
    startMonday.setDate(currentMonday.getDate() - 7 * 7);
    const endSunday = new Date(currentMonday);
    endSunday.setDate(currentMonday.getDate() + 6);
    endSunday.setHours(23, 59, 59, 999);
    return { startIso: startMonday.toISOString(), endIso: endSunday.toISOString() };
  }

  const startMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 5, 1, 0, 0, 0);
  const endMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0, 23, 59, 59);
  return { startIso: startMonth.toISOString(), endIso: endMonth.toISOString() };
}

function buildDayColumns(
  anchorDate: Date,
  sessions: WorkoutSession[],
  selectedSportFilter: string,
  formatDayMonth: (d: Date) => string
): { rangeLabel: string; columns: ChartColumnItem[] } {
  const monday = getMondayStart(anchorDate);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const columns: ChartColumnItem[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const start = new Date(d);
    start.setHours(0, 0, 0, 0);
    const end = new Date(d);
    end.setHours(23, 59, 59, 999);

    const dayNum = d.getDate();
    const label = dayNum === 1 ? `1/${d.getMonth() + 1}` : `${dayNum}`;
    const colSessions = filterSessionsInRange(
      sessions,
      selectedSportFilter,
      start.getTime(),
      end.getTime()
    );
    const totals = summarizeColumnSessions(colSessions);

    return {
      id: `day_${i}`,
      label,
      startDate: start,
      endDate: end,
      ...totals,
      sessions: colSessions,
      isSunday: d.getDay() === 0,
    };
  });

  return {
    rangeLabel: `${formatDayMonth(monday)} - ${formatDayMonth(sunday)}`,
    columns,
  };
}

function buildWeekColumns(
  anchorDate: Date,
  sessions: WorkoutSession[],
  selectedSportFilter: string,
  formatDayMonth: (d: Date) => string
): { rangeLabel: string; columns: ChartColumnItem[] } {
  const currentMonday = getMondayStart(anchorDate);
  const startMonday = new Date(currentMonday);
  startMonday.setDate(currentMonday.getDate() - 7 * 7);
  const endSunday = new Date(currentMonday);
  endSunday.setDate(currentMonday.getDate() + 6);
  endSunday.setHours(23, 59, 59, 999);

  const columns: ChartColumnItem[] = Array.from({ length: 8 }, (_, i) => {
    const wMonday = new Date(startMonday);
    wMonday.setDate(startMonday.getDate() + i * 7);
    const wSunday = new Date(wMonday);
    wSunday.setDate(wMonday.getDate() + 6);
    wSunday.setHours(23, 59, 59, 999);

    const prevMonday = new Date(wMonday);
    prevMonday.setDate(wMonday.getDate() - 7);
    const isNewMonth = i === 0 || wMonday.getMonth() !== prevMonday.getMonth();
    const label = isNewMonth
      ? `${wMonday.getMonth() + 1}/${wMonday.getDate()}`
      : `${wMonday.getDate()}`;

    const colSessions = filterSessionsInRange(
      sessions,
      selectedSportFilter,
      wMonday.getTime(),
      wSunday.getTime()
    );
    const totals = summarizeColumnSessions(colSessions);

    return {
      id: `week_${i}`,
      label,
      startDate: wMonday,
      endDate: wSunday,
      ...totals,
      sessions: colSessions,
    };
  });

  return {
    rangeLabel: `${formatDayMonth(startMonday)} - ${formatDayMonth(endSunday)}`,
    columns,
  };
}

function buildMonthColumns(
  anchorDate: Date,
  sessions: WorkoutSession[],
  selectedSportFilter: string,
  t: TFunction<'workout'>
): { rangeLabel: string; columns: ChartColumnItem[] } {
  const startMonthDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 5, 1, 0, 0, 0);
  const endMonthDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0, 23, 59, 59);

  const rangeLabel = t('history.monthRange', {
    startMonth: startMonthDate.getMonth() + 1,
    endMonth: endMonthDate.getMonth() + 1,
    startMonthShort: getMonthShort(startMonthDate.getMonth() + 1),
    endMonthShort: getMonthShort(endMonthDate.getMonth() + 1),
    year: endMonthDate.getFullYear(),
  });

  const columns: ChartColumnItem[] = Array.from({ length: 6 }, (_, i) => {
    const mStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 5 + i, 1, 0, 0, 0);
    const mEnd = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 0, 23, 59, 59);

    const colSessions = filterSessionsInRange(
      sessions,
      selectedSportFilter,
      mStart.getTime(),
      mEnd.getTime()
    );
    const totals = summarizeColumnSessions(colSessions);

    return {
      id: `month_${i}`,
      label: t('history.monthColumn', {
        month: mStart.getMonth() + 1,
        monthShort: getMonthShort(mStart.getMonth() + 1),
      }),
      startDate: mStart,
      endDate: mEnd,
      ...totals,
      sessions: colSessions,
    };
  });

  return { rangeLabel, columns };
}

export function buildHistoryPeriodData(
  activeTab: TabView,
  anchorDate: Date,
  sessions: WorkoutSession[],
  selectedSportFilter: string,
  t: TFunction<'workout'>,
  formatDayMonth: (d: Date) => string
): { rangeLabel: string; columns: ChartColumnItem[] } {
  if (activeTab === 'DAYS') {
    return buildDayColumns(anchorDate, sessions, selectedSportFilter, formatDayMonth);
  }
  if (activeTab === 'WEEKS') {
    return buildWeekColumns(anchorDate, sessions, selectedSportFilter, formatDayMonth);
  }
  return buildMonthColumns(anchorDate, sessions, selectedSportFilter, t);
}

export function buildWorkoutDatesSet(sessions: WorkoutSession[]): Set<string> {
  const set = new Set<string>();
  const pad = (n: number) => n.toString().padStart(2, '0');
  sessions.forEach((s) => {
    if (s.startedAt) {
      const d = new Date(s.startedAt);
      set.add(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    }
  });
  return set;
}

export function findActiveColumnIndex(
  selectedIndex: number,
  columns: ChartColumnItem[],
  anchorDate: Date
): number {
  if (selectedIndex >= 0 && selectedIndex < columns.length) {
    return selectedIndex;
  }
  const anchorMs = anchorDate.getTime();
  const foundIdx = columns.findIndex(
    (c) => anchorMs >= c.startDate.getTime() && anchorMs <= c.endDate.getTime()
  );
  return foundIdx >= 0 ? foundIdx : columns.length - 1;
}

export function computePeriodStats(list: WorkoutSession[]): PeriodStats {
  const hrValues = list
    .map((s) => s.avgHeartRate)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  return {
    steps: list.reduce((sum, s) => sum + (s.totalSteps || 0), 0),
    calories: Math.round(list.reduce((sum, s) => sum + (s.caloriesBurned || 0), 0)),
    avgHeartRate: hrValues.length
      ? Math.round(hrValues.reduce((sum, v) => sum + v, 0) / hrValues.length)
      : null,
  };
}

export function groupSessionsByDay(
  list: WorkoutSession[],
  t: TFunction<'workout'>
): GroupedSessionDay[] {
  const groups: GroupedSessionDay[] = [];
  const sorted = [...list].sort((a, b) => b.startedAt - a.startedAt);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;

  sorted.forEach((session) => {
    const sessionDate = new Date(session.startedAt);
    const dateKey = `${sessionDate.getFullYear()}-${pad(sessionDate.getMonth() + 1)}-${pad(sessionDate.getDate())}`;

    let group = groups.find((g) => g.dateKey === dateKey);
    if (!group) {
      const prefix =
        dateKey === todayStr
          ? t('common:date.today')
          : dateKey === yesterdayStr
            ? t('common:date.yesterday')
            : getWeekdayAbbr(sessionDate.getDay());
      group = {
        dateKey,
        headerLabel: t('date.dayHeader', {
          prefix,
          day: sessionDate.getDate(),
          monthShort: getMonthShort(sessionDate.getMonth() + 1),
        }),
        totalDayDurationSec: 0,
        totalDayCalories: 0,
        items: [],
      };
      groups.push(group);
    }

    group.items.push(session);
    group.totalDayDurationSec += session.durationSeconds || 0;
    group.totalDayCalories += session.caloriesBurned || 0;
  });

  return groups;
}

export function buildFilterOptions(
  sessions: WorkoutSession[],
  t: TFunction<'workout'>
): FilterOption[] {
  const map = new Map<string, string>();
  sessions.forEach((s) => {
    if (s.exerciseId && s.exerciseName) {
      map.set(s.exerciseId, getExerciseName({ id: s.exerciseId, name: s.exerciseName }));
    }
  });
  return [
    { id: 'ALL', name: t('common.all') },
    ...Array.from(map.entries()).map(([id, name]) => ({ id, name })),
  ];
}

export function isDistanceSportFilter(
  selectedSportFilter: string,
  currentFilterLabel: string
): boolean {
  const lower = currentFilterLabel.toLowerCase();
  return (
    selectedSportFilter === 'walking' ||
    selectedSportFilter === 'running' ||
    selectedSportFilter === 'cycling' ||
    lower.includes('bộ') ||
    lower.includes('chạy') ||
    lower.includes('xe')
  );
}

export function formatHistoryDuration(totalSec: number): string {
  if (totalSec <= 0) return '00:00:00';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatChartAxisDuration(totalSec: number): string {
  if (totalSec <= 0) return '00:00';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}`;
}

export function shiftHistoryAnchorDate(
  anchorDate: Date,
  activeTab: TabView,
  direction: -1 | 1
): Date {
  const next = new Date(anchorDate);
  if (activeTab === 'DAYS') {
    next.setDate(anchorDate.getDate() + direction * 7);
  } else if (activeTab === 'WEEKS') {
    next.setDate(anchorDate.getDate() + direction * 7 * 8);
  } else {
    next.setMonth(anchorDate.getMonth() + direction * 6);
  }
  return next;
}

export function canShiftHistoryNext(columns: ChartColumnItem[]): boolean {
  const now = new Date();
  const lastCol = columns[columns.length - 1];
  if (!lastCol) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return lastCol.startDate.getTime() < startOfToday;
}

export function computeBarHeight(durationSeconds: number, maxDuration: number): number {
  if (durationSeconds <= 0) return 0;
  const scaled = Math.round((durationSeconds / Math.max(1, maxDuration)) * 48) + 10;
  return Math.max(18, Math.min(52, scaled));
}

export function hasSessionGpsRoute(session: WorkoutSession): boolean {
  return Boolean(
    (session.gpsTrack && session.gpsTrack.length >= 2) ||
      (session.encodedPolyline && session.encodedPolyline.trim().length > 0)
  );
}
