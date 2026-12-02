import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { safeRouter } from '@/utils/safeNavigation';
import { ArrowLeft, Calendar, MoreVertical } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { WorkoutCalendarModal } from '@/components/features/workout/WorkoutCalendarModal';
import { getMonthShort } from '@/services/workout/workoutI18n';
import {
  buildFilterOptions,
  buildHistoryPeriodData,
  buildWorkoutDatesSet,
  canShiftHistoryNext,
  computePeriodStats,
  findActiveColumnIndex,
  getPeriodSyncBounds,
  groupSessionsByDay,
  isDistanceSportFilter,
  isValidTabView,
  shiftHistoryAnchorDate,
  type TabView,
} from '@/components/features/workout/historyHelpers';
import {
  HistoryFilterModal,
  HistoryOtherDataStrip,
  HistorySessionList,
  HistorySummaryChartCard,
  HistoryTabSwitcher,
} from '@/components/features/workout/WorkoutHistorySections';

export default function WorkoutHistoryScreen() {
  const { t } = useTranslation('workout');
  const params = useLocalSearchParams<{ tab?: TabView }>();
  const sessions = useWorkoutCatalogStore((state) => state.sessions);
  const syncSessionsWithBackend = useWorkoutCatalogStore(
    (state) => state.syncSessionsWithBackend
  );

  const [activeTab, setActiveTab] = useState<TabView>(() =>
    isValidTabView(params.tab) ? params.tab : 'DAYS'
  );
  const [prevTabParam, setPrevTabParam] = useState(params.tab);
  const [selectedSportFilter, setSelectedSportFilter] = useState<string>('ALL');
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState<boolean>(false);
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [isCalendarVisible, setIsCalendarVisible] = useState<boolean>(false);

  if (params.tab !== prevTabParam) {
    setPrevTabParam(params.tab);
    if (isValidTabView(params.tab)) {
      setActiveTab(params.tab);
      setSelectedIndex(-1);
    }
  }

  const handleTabChange = (tab: TabView) => {
    if (tab === activeTab) return;
    React.startTransition(() => {
      setActiveTab(tab);
      setSelectedIndex(-1);
    });
  };

  const workoutDatesSet = useMemo(() => buildWorkoutDatesSet(sessions), [sessions]);

  const formatDayMonth = useCallback(
    (d: Date) =>
      t('date.dayMonth', {
        day: d.getDate(),
        month: d.getMonth() + 1,
        monthShort: getMonthShort(d.getMonth() + 1),
      }),
    [t]
  );

  const { rangeLabel, columns } = useMemo(
    () =>
      buildHistoryPeriodData(
        activeTab,
        anchorDate,
        sessions,
        selectedSportFilter,
        t,
        formatDayMonth
      ),
    [activeTab, anchorDate, sessions, selectedSportFilter, t, formatDayMonth]
  );

  const activeColumnIndex = useMemo(
    () => findActiveColumnIndex(selectedIndex, columns, anchorDate),
    [selectedIndex, columns, anchorDate]
  );
  const activeColumn = columns[activeColumnIndex] || columns[columns.length - 1];

  const maxDurationAcrossColumns = Math.max(600, ...columns.map((c) => c.durationSeconds));
  const canGoNext = useMemo(() => canShiftHistoryNext(columns), [columns]);

  useEffect(() => {
    const { startIso, endIso } = getPeriodSyncBounds(activeTab, anchorDate);
    void syncSessionsWithBackend(startIso, endIso);
  }, [activeTab, anchorDate, syncSessionsWithBackend]);

  const activeSessions = activeColumn?.sessions;
  const periodStats = useMemo(() => computePeriodStats(activeSessions || []), [activeSessions]);
  const groupedSessions = useMemo(
    () => groupSessionsByDay(activeSessions || [], t),
    [activeSessions, t]
  );

  const filterOptions = useMemo(() => buildFilterOptions(sessions, t), [sessions, t]);
  const currentFilterLabel = useMemo(() => {
    const found = filterOptions.find((o) => o.id === selectedSportFilter);
    return found ? found.name : t('common.all');
  }, [selectedSportFilter, filterOptions, t]);

  const isDistanceSport = useMemo(
    () => isDistanceSportFilter(selectedSportFilter, currentFilterLabel),
    [selectedSportFilter, currentFilterLabel]
  );

  const maxDistanceAcrossColumns = useMemo(
    () =>
      Math.max(
        1.1,
        ...columns.map((c) => c.sessions.reduce((sum, s) => sum + (s.distanceKm || 0), 0))
      ),
    [columns]
  );

  const handleShiftPeriod = (direction: -1 | 1) => {
    React.startTransition(() => {
      setAnchorDate(shiftHistoryAnchorDate(anchorDate, activeTab, direction));
      setSelectedIndex(-1);
    });
  };

  return (
    <ScreenWrapper
      title={t('history.title')}
      statusBarStyle="dark"
      className="bg-slate-50"
      headerLeft={
        <Pressable
          onPress={() => safeRouter.back()}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
        >
          <ArrowLeft color="#0F172A" size={22} />
        </Pressable>
      }
      headerRight={
        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => setIsCalendarVisible(true)}
            className="w-9 h-9 rounded-full bg-white border border-slate-200/80 items-center justify-center shadow-xs active:opacity-80"
          >
            <Calendar color="#475569" size={17} />
          </Pressable>
          <Pressable
            onPress={() => safeRouter.navigate('/workout/catalog')}
            className="w-9 h-9 rounded-full bg-white border border-slate-200/80 items-center justify-center shadow-xs active:opacity-80"
          >
            <MoreVertical color="#475569" size={17} />
          </Pressable>
        </View>
      }
    >
      <ScrollView className="flex-1 bg-slate-50" showsVerticalScrollIndicator={false}>
        <HistoryTabSwitcher activeTab={activeTab} onSelectTab={handleTabChange} />

        <HistorySummaryChartCard
          activeTab={activeTab}
          rangeLabel={rangeLabel}
          canGoNext={canGoNext}
          currentFilterLabel={currentFilterLabel}
          activeColumn={activeColumn}
          columns={columns}
          activeColumnIndex={activeColumnIndex}
          isDistanceSport={isDistanceSport}
          maxDurationAcrossColumns={maxDurationAcrossColumns}
          maxDistanceAcrossColumns={maxDistanceAcrossColumns}
          onOpenCalendar={() => setIsCalendarVisible(true)}
          onShiftPeriod={handleShiftPeriod}
          onOpenFilterMenu={() => setIsFilterMenuOpen(true)}
          onSelectColumn={(idx) => {
            React.startTransition(() => {
              setSelectedIndex(idx);
            });
          }}
        />

        <HistorySessionList groupedSessions={groupedSessions} activeTab={activeTab} />

        <HistoryOtherDataStrip periodStats={periodStats} />
      </ScrollView>

      <HistoryFilterModal
        visible={isFilterMenuOpen}
        filterOptions={filterOptions}
        selectedSportFilter={selectedSportFilter}
        onSelect={(sportId) => {
          setSelectedSportFilter(sportId);
          setIsFilterMenuOpen(false);
          setSelectedIndex(-1);
        }}
        onClose={() => setIsFilterMenuOpen(false)}
      />

      <WorkoutCalendarModal
        visible={isCalendarVisible}
        onClose={() => setIsCalendarVisible(false)}
        selectedDate={anchorDate}
        onSelectDate={(date) => {
          setAnchorDate(date);
          setSelectedIndex(-1);
        }}
        workoutDates={workoutDatesSet}
      />
    </ScreenWrapper>
  );
}
