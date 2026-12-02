import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Modal,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { safeRouter } from '@/utils/safeNavigation';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MoreVertical,
  BarChart2,
  Activity,
  Target,
} from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { THEME } from '@/constants/theme';
import { useTranslation } from 'react-i18next';
import { formatWorkoutDecimal, getMonthShort, getWeekdayShort } from '@/services/workout/workoutI18n';

// Modular Feature Components
import { StepHeroCard } from '@/components/features/workout/steps/StepHeroCard';
import { StepHourlyCard } from '@/components/features/workout/steps/StepHourlyCard';
import { Step7DaysCard } from '@/components/features/workout/steps/Step7DaysCard';
import { StepComparisonCard } from '@/components/features/workout/steps/StepComparisonCard';
import { StepDetailCard } from '@/components/features/workout/steps/StepDetailCard';
import { StepRelatedDataGrid } from '@/components/features/workout/steps/StepRelatedDataGrid';
import { StepGoalModal } from '@/components/features/workout/steps/StepGoalModal';
import {
  stepTrackingService,
  HourlyStepData,
  Past7DaysResult,
} from '@/services/workout/stepTrackingService';

import type { TFunction } from 'i18next';

type ViewMode = 'OVERVIEW' | 'DETAIL';
type DetailTab = 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS';

function createInitialPast7Days(): Past7DaysResult {
  const today = new Date();
  return {
    items: Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(today.getDate() - (6 - i));
      return {
        date: d,
        dayNum: d.getDate(),
        isSunday: d.getDay() === 0,
        steps: 0,
        isCurrent: i === 6,
      };
    }),
    avgSteps: 0,
    comparisonPercentile: 0,
    activeWeeklyTrendPercent: 0,
  };
}

function getActivePeriodLabel(hourlyData: HourlyStepData[], t: TFunction<'workout'>): string {
  let peakHour = -1;
  let maxSteps = 0;
  hourlyData.forEach((h) => {
    if (h.steps > maxSteps) {
      maxSteps = h.steps;
      peakHour = h.hour;
    }
  });

  if (maxSteps === 0 || peakHour === -1) {
    return t('steps.noActivityYet', { defaultValue: 'Chưa có dữ liệu vận động nổi bật' });
  }

  const pad = (n: number) => n.toString().padStart(2, '0');
  const range = `${pad(peakHour)}:00 - ${pad(peakHour + 1)}:00`;
  return t('steps.activePeriod', { range });
}

function getDateNavLabel(
  dayOffset: number,
  selectedDate: Date,
  t: TFunction<'workout'>
): string {
  if (dayOffset === 0) return t('common:date.today');
  if (dayOffset === -1) return t('common:date.yesterday');
  const month = selectedDate.getMonth() + 1;
  return t('steps.dateNav', {
    weekday: getWeekdayShort(selectedDate.getDay()),
    day: selectedDate.getDate(),
    month,
    monthShort: getMonthShort(month),
  });
}

function StepHeaderRight({
  viewMode,
  onToggleMode,
  onOpenOptions,
  t,
}: {
  viewMode: ViewMode;
  onToggleMode: () => void;
  onOpenOptions: () => void;
  t: TFunction<'workout'>;
}) {
  return (
    <View className="flex-row items-center gap-1.5">
      <Pressable
        onPress={onToggleMode}
        className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
        hitSlop={6}
        accessibilityLabel={
          viewMode === 'OVERVIEW' ? t('steps.aria.detailChart') : t('steps.aria.overview')
        }
      >
        {viewMode === 'OVERVIEW' ? (
          <BarChart2 color="#334155" size={22} />
        ) : (
          <Activity color="#00C8FF" size={20} />
        )}
      </Pressable>

      <Pressable
        onPress={onOpenOptions}
        className="w-9 h-9 rounded-full items-center justify-center active:opacity-70"
        hitSlop={6}
        accessibilityLabel={t('steps.aria.options')}
      >
        <MoreVertical color="#334155" size={22} />
      </Pressable>
    </View>
  );
}

interface StepOverviewContentProps {
  dayOffset: number;
  dateNavLabel: string;
  currentSteps: number;
  distanceKm: string;
  caloriesBurned: number;
  targetGoal: number;
  hourlyData: HourlyStepData[];
  activePeriodStr: string;
  past7DaysData: Past7DaysResult;
  onPrevDay: () => void;
  onNextDay: () => void;
  onOpenGoalModal: () => void;
  onOpenHoursTab: () => void;
  onOpenDaysTab: () => void;
  t: TFunction<'workout'>;
}

function StepOverviewContent({
  dayOffset,
  dateNavLabel,
  currentSteps,
  distanceKm,
  caloriesBurned,
  targetGoal,
  hourlyData,
  activePeriodStr,
  past7DaysData,
  onPrevDay,
  onNextDay,
  onOpenGoalModal,
  onOpenHoursTab,
  onOpenDaysTab,
  t,
}: StepOverviewContentProps) {
  return (
    <ScrollView
      key="steps-overview-scroll"
      className="flex-1 px-4 pt-1 bg-slate-50"
      showsVerticalScrollIndicator={false}
    >
      <View className="flex-row items-center justify-center gap-3 my-3">
        <Pressable
          onPress={onPrevDay}
          className="w-9 h-9 rounded-full items-center justify-center active:opacity-60"
          hitSlop={8}
          accessibilityLabel={t('steps.aria.prevDay')}
        >
          <ChevronLeft color="#64748B" size={22} />
        </Pressable>

        <View className="bg-slate-200/70 px-7 py-2.5 rounded-full items-center justify-center">
          <Text className="text-sm font-bold text-slate-800 tracking-wide">
            {dateNavLabel}
          </Text>
        </View>

        <Pressable
          onPress={onNextDay}
          disabled={dayOffset >= 0}
          className={`w-9 h-9 rounded-full items-center justify-center ${
            dayOffset >= 0 ? 'opacity-30' : 'active:opacity-60'
          }`}
          hitSlop={8}
          accessibilityLabel={t('steps.aria.nextDay')}
        >
          <ChevronRight color="#64748B" size={22} />
        </Pressable>
      </View>

      <StepHeroCard
        currentSteps={currentSteps}
        distanceKm={distanceKm}
        caloriesBurned={caloriesBurned}
        targetGoal={targetGoal}
        onOpenGoalModal={onOpenGoalModal}
      />

      <StepHourlyCard
        hourlyData={hourlyData}
        activePeriodStr={activePeriodStr}
        onPress={onOpenHoursTab}
      />

      <Step7DaysCard
        items={past7DaysData.items}
        avgSteps={past7DaysData.avgSteps}
        onPress={onOpenDaysTab}
      />

      <StepComparisonCard
        avgSteps={past7DaysData.avgSteps}
        comparisonPercentile={past7DaysData.comparisonPercentile}
        trendPercent={past7DaysData.activeWeeklyTrendPercent}
      />
    </ScrollView>
  );
}

interface StepDetailContentProps {
  activeTab: DetailTab;
  onSelectTab: (tab: DetailTab) => void;
  currentSteps: number;
  distanceKm: string;
  caloriesBurned: number;
  hourlyData: HourlyStepData[];
  past7DaysData: Past7DaysResult;
  todayActiveMinutes: number;
  todayCaloriesBurned: number;
  t: TFunction<'workout'>;
}

function StepDetailTabBar({
  activeTab,
  onSelectTab,
  t,
}: {
  activeTab: DetailTab;
  onSelectTab: (tab: DetailTab) => void;
  t: TFunction<'workout'>;
}) {
  const tabs: readonly { key: DetailTab; label: string }[] = [
    { key: 'HOURS', label: t('steps.tabs.hours') },
    { key: 'DAYS', label: t('steps.tabs.days') },
    { key: 'WEEKS', label: t('steps.tabs.weeks') },
    { key: 'MONTHS', label: t('steps.tabs.months') },
  ];

  return (
    <View className="flex-row items-center justify-between my-2.5 px-1">
      {tabs.map((tab) => {
        const isSelected = activeTab === tab.key;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onSelectTab(tab.key)}
            className="px-5 py-2 rounded-full active:opacity-80"
            style={{ backgroundColor: isSelected ? '#E2E8F0' : 'transparent' }}
          >
            <Text
              className={`text-sm ${
                isSelected ? 'font-bold text-slate-900' : 'font-semibold text-slate-500'
              }`}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function StepDetailContent({
  activeTab,
  onSelectTab,
  currentSteps,
  distanceKm,
  caloriesBurned,
  hourlyData,
  past7DaysData,
  todayActiveMinutes,
  todayCaloriesBurned,
  t,
}: StepDetailContentProps) {
  return (
    <ScrollView
      key="steps-detail-scroll"
      className="flex-1 px-4 pt-1 bg-slate-50"
      showsVerticalScrollIndicator={false}
    >
      <StepDetailTabBar activeTab={activeTab} onSelectTab={onSelectTab} t={t} />

      <StepDetailCard
        activeTab={activeTab}
        currentSteps={currentSteps}
        distanceKm={distanceKm}
        caloriesBurned={caloriesBurned}
        hourlyData={hourlyData}
        past7DaysData={past7DaysData}
      />

      <StepRelatedDataGrid
        activeMinutes={todayActiveMinutes}
        caloriesBurned={todayCaloriesBurned}
      />
    </ScrollView>
  );
}

function StepOptionsMenuModal({
  visible,
  viewMode,
  onClose,
  onOpenGoal,
  onToggleViewMode,
  t,
}: {
  visible: boolean;
  viewMode: ViewMode;
  onClose: () => void;
  onOpenGoal: () => void;
  onToggleViewMode: () => void;
  t: TFunction<'workout'>;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        className="flex-1 bg-black/40 justify-start items-end pt-16 pr-5"
      >
        <View className="bg-white rounded-2xl p-2 shadow-lg border border-slate-100 min-w-[170px]">
          <Pressable
            onPress={onOpenGoal}
            className="py-2.5 px-3 rounded-xl flex-row items-center active:bg-slate-50"
          >
            <Target size={16} color="#475569" className="mr-2.5" />
            <Text className="text-xs font-semibold text-slate-800">{t('steps.menu.setGoal')}</Text>
          </Pressable>
          <Pressable
            onPress={onToggleViewMode}
            className="py-2.5 px-3 rounded-xl flex-row items-center active:bg-slate-50"
          >
            <BarChart2 size={16} color="#475569" className="mr-2.5" />
            <Text className="text-xs font-semibold text-slate-800">
              {viewMode === 'OVERVIEW' ? t('steps.menu.viewDetail') : t('steps.menu.viewOverview')}
            </Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

export default function StepDetailScreen() {
  const { t } = useTranslation('workout');
  const params = useLocalSearchParams<{
    view?: 'overview' | 'detail';
    tab?: 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS';
  }>();

  const getTodayStats = useWorkoutCatalogStore((state) => state.getTodayStats);
  const todayStats = getTodayStats();

  const [viewMode, setViewMode] = useState<ViewMode>(
    params.view === 'detail' || params.tab ? 'DETAIL' : 'OVERVIEW'
  );
  const [activeTab, setActiveTab] = useState<DetailTab>(params.tab || 'HOURS');
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [targetGoal, setTargetGoal] = useState<number>(() =>
    stepTrackingService.getStoredStepGoal()
  );
  const [isGoalModalVisible, setIsGoalModalVisible] = useState<boolean>(false);
  const [isOptionsMenuVisible, setIsOptionsMenuVisible] = useState<boolean>(false);

  const [currentSteps, setCurrentSteps] = useState<number>(() =>
    Math.max(stepTrackingService.getTodayTotalSteps(), todayStats.totalSteps)
  );
  const [hourlyData, setHourlyData] = useState<HourlyStepData[]>(() =>
    Array.from({ length: 24 }, (_, hour) => ({ hour, steps: 0 }))
  );
  const [past7DaysData, setPast7DaysData] = useState<Past7DaysResult>(createInitialPast7Days);

  const selectedDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    return d;
  }, [dayOffset]);

  const distanceKm = useMemo(
    () => formatWorkoutDecimal(currentSteps * 0.00076, 2),
    [currentSteps]
  );
  const caloriesBurned = useMemo(() => Math.round(currentSteps * 0.033), [currentSteps]);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        const { hourlyData: hData, totalSteps: hTotal } =
          await stepTrackingService.getHourlySteps(selectedDate);
        const p7Result = await stepTrackingService.getPast7DaysSteps(dayOffset);

        if (isMounted) {
          setHourlyData(hData);
          setCurrentSteps((prev) => (dayOffset === 0 ? Math.max(hTotal, prev) : hTotal));
          setPast7DaysData(p7Result);
        }
      } catch (e) {
        console.warn('[StepDetailScreen] Error loading pedometer data:', e);
      }
    }

    loadData();

    let unsubscribeLive: (() => void) | undefined;
    if (dayOffset === 0) {
      unsubscribeLive = stepTrackingService.startLiveTracking((totalTodaySteps: number) => {
        if (isMounted) setCurrentSteps(totalTodaySteps);
      });
    }

    return () => {
      isMounted = false;
      unsubscribeLive?.();
    };
  }, [selectedDate, dayOffset]);

  const activePeriodStr = useMemo(() => getActivePeriodLabel(hourlyData, t), [hourlyData, t]);
  const dateNavLabel = useMemo(
    () => getDateNavLabel(dayOffset, selectedDate, t),
    [dayOffset, selectedDate, t]
  );

  const handleBack = () => {
    if (viewMode === 'DETAIL') {
      setViewMode('OVERVIEW');
    } else {
      safeRouter.back();
    }
  };

  const handleSaveGoal = (newGoal: number) => {
    setTargetGoal(newGoal);
    stepTrackingService.setStoredStepGoal(newGoal);
  };

  const toggleViewMode = () => {
    setViewMode((prev) => (prev === 'OVERVIEW' ? 'DETAIL' : 'OVERVIEW'));
  };

  return (
    <ScreenWrapper
      title={t('steps.title')}
      statusBarStyle="dark"
      className="bg-slate-50"
      headerLeft={
        <Pressable
          onPress={handleBack}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
          hitSlop={8}
          accessibilityLabel={t('common:actions.back')}
        >
          <ArrowLeft color={THEME.colors.textPrimary} size={22} />
        </Pressable>
      }
      headerRight={
        <StepHeaderRight
          viewMode={viewMode}
          onToggleMode={toggleViewMode}
          onOpenOptions={() => setIsOptionsMenuVisible(true)}
          t={t}
        />
      }
    >
      {viewMode === 'OVERVIEW' ? (
        <StepOverviewContent
          dayOffset={dayOffset}
          dateNavLabel={dateNavLabel}
          currentSteps={currentSteps}
          distanceKm={distanceKm}
          caloriesBurned={caloriesBurned}
          targetGoal={targetGoal}
          hourlyData={hourlyData}
          activePeriodStr={activePeriodStr}
          past7DaysData={past7DaysData}
          onPrevDay={() => setDayOffset((prev) => prev - 1)}
          onNextDay={() => setDayOffset((prev) => Math.min(0, prev + 1))}
          onOpenGoalModal={() => setIsGoalModalVisible(true)}
          onOpenHoursTab={() => {
            setActiveTab('HOURS');
            setViewMode('DETAIL');
          }}
          onOpenDaysTab={() => {
            setActiveTab('DAYS');
            setViewMode('DETAIL');
          }}
          t={t}
        />
      ) : (
        <StepDetailContent
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          currentSteps={currentSteps}
          distanceKm={distanceKm}
          caloriesBurned={caloriesBurned}
          hourlyData={hourlyData}
          past7DaysData={past7DaysData}
          todayActiveMinutes={todayStats.activeMinutes}
          todayCaloriesBurned={todayStats.caloriesBurned}
          t={t}
        />
      )}

      <StepGoalModal
        visible={isGoalModalVisible}
        currentTargetGoal={targetGoal}
        onClose={() => setIsGoalModalVisible(false)}
        onSave={handleSaveGoal}
      />

      <StepOptionsMenuModal
        visible={isOptionsMenuVisible}
        viewMode={viewMode}
        onClose={() => setIsOptionsMenuVisible(false)}
        onOpenGoal={() => {
          setIsOptionsMenuVisible(false);
          setIsGoalModalVisible(true);
        }}
        onToggleViewMode={() => {
          setIsOptionsMenuVisible(false);
          toggleViewMode();
        }}
        t={t}
      />
    </ScreenWrapper>
  );
}
