import React, { useState, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { safeRouter } from '@/utils/safeNavigation';
import {
  ArrowLeft,
  History,
  MoreVertical,
  ChevronRight,
} from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { IllustratedMiniBanner, LifestyleStripBanner } from '@/components/illustrations/LifestyleShowcase';
import { FavoriteWorkoutSection } from '@/components/features/workout/FavoriteWorkoutSection';
import { WeeklyWorkoutCard } from '@/components/features/workout/WeeklyWorkoutCard';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { stepTrackingService } from '@/services/workout/stepTrackingService';
import { THEME } from '@/constants/theme';
import { useTranslation } from 'react-i18next';
import { currentIntlLocale } from '@/i18n';

export default function WorkoutHubScreen() {
  const { t } = useTranslation('workout');
  const getTodayStats = useWorkoutCatalogStore((state) => state.getTodayStats);
  const getWeeklyStats = useWorkoutCatalogStore((state) => state.getWeeklyStats);

  const todayStats = getTodayStats();
  const weeklyStats = getWeeklyStats();

  const [dailySteps, setDailySteps] = useState<number>(() =>
    Math.max(stepTrackingService.getTodayTotalSteps(), todayStats.totalSteps)
  );
  const [targetGoal, setTargetGoal] = useState<number>(() => stepTrackingService.getStoredStepGoal());
  const [weekSteps, setWeekSteps] = useState<{ dayNum: number; isToday: boolean; steps: number }[]>(() =>
    stepTrackingService.getCachedPast7DaysSteps(0).items.map((it) => ({
      dayNum: it.dayNum,
      isToday: it.isCurrent,
      steps: it.steps,
    }))
  );

  useEffect(() => {
    let isMounted = true;

    async function loadSteps() {
      try {
        const { totalSteps } = await stepTrackingService.getHourlySteps(new Date());
        const past7 = await stepTrackingService.getPast7DaysSteps(0);
        const storedGoal = stepTrackingService.getStoredStepGoal();

        if (isMounted) {
          const effectiveSteps = Math.max(totalSteps, stepTrackingService.getTodayTotalSteps(), todayStats.totalSteps);
          setDailySteps(effectiveSteps);
          setTargetGoal(storedGoal);

          if (past7.items && past7.items.length > 0) {
            setWeekSteps(
              past7.items.map((it) => ({
                dayNum: it.dayNum,
                isToday: it.isCurrent,
                steps: it.steps,
              }))
            );
          }
        }
      } catch (err) {
        console.warn('[WorkoutHubScreen] loadSteps error:', err);
      }
    }

    loadSteps();

    const unsubscribe = stepTrackingService.startLiveTracking((liveTotal) => {
      if (isMounted) {
        setDailySteps(Math.max(liveTotal, todayStats.totalSteps));
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [todayStats.totalSteps]);

  // Thời lượng tập 7 ngày trong tuần (dữ liệu thật từ store); cột cao theo tỉ lệ với ngày tập nhiều nhất
  const dailyDist = weeklyStats.dailyDistribution || [];
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const maxWeekSteps = Math.max(1, ...weekSteps.map((w) => w.steps));

  return (
    <ScreenWrapper
      title={t('hub.title')}
      statusBarStyle="dark"
      headerLeft={
        <Pressable
          onPress={() => safeRouter.back()}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
          hitSlop={8}
        >
          <ArrowLeft color={THEME.colors.textPrimary} size={22} />
        </Pressable>
      }
      headerRight={
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => safeRouter.navigate('/workout/history')}
            className="w-9 h-9 rounded-full bg-white border border-slate-200/80 items-center justify-center shadow-sm active:opacity-70"
            hitSlop={6}
          >
            <History color="#475569" size={18} />
          </Pressable>
          <Pressable
            onPress={() => safeRouter.navigate('/workout/catalog')}
            className="w-9 h-9 rounded-full bg-white border border-slate-200/80 items-center justify-center shadow-sm active:opacity-70"
            hitSlop={6}
          >
            <MoreVertical color="#475569" size={18} />
          </Pressable>
        </View>
      }
    >
      <View className="px-4 pt-2">
        {/* TOP FITNESS LIFESTYLE BANNER (đồng bộ hệ sinh thái minh hoạ Web) */}
        <View className="mb-5">
          <LifestyleStripBanner
            art="communityRun"
            tone="success"
            eyebrow={t('common:lifestyle.banners.workout.eyebrow')}
            title={t('common:lifestyle.banners.workout.title')}
            description={t('hub.banner')}
          />
        </View>

        {/* SECTION 1: BƯỚC (Weekly Step Progress Card - Light Theme) */}
        <Pressable
          onPress={() => safeRouter.navigate('/workout/steps')}
          className="mb-5 rounded-3xl bg-white border border-[#D4EFE3] p-5 shadow-sm active:opacity-90"
          style={{
            boxShadow: '0px 4px 10px rgba(22, 163, 122, 0.06)',
          }}
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-sm font-bold text-[#132A42]">{t('hub.steps')}</Text>
            <ChevronRight size={18} color="#94A3B8" />
          </View>

          <View className="flex-row items-end justify-between">
            {/* Step Count Number */}
            <View>
              <Text className="text-4xl font-extrabold text-[#132A42] tracking-tight">
                {dailySteps.toLocaleString(currentIntlLocale())}
              </Text>
              <Text className="text-xs text-slate-500 mt-1 font-medium">
                {t('hub.stepsTarget', { value: targetGoal.toLocaleString(currentIntlLocale()) })}
              </Text>
            </View>

            {/* 7-Day Bar Chart Representation */}
            <View className="flex-row items-end gap-2 pb-1">
              {(weekSteps.length > 0
                ? weekSteps
                : dailyDist.map((d) => ({
                    dayNum: Number(d.dateStr.slice(8, 10)),
                    isToday: d.dateStr === todayStr,
                    steps: 0,
                  }))
              ).map((item) => {
                const isToday = item.isToday;
                const barHeight =
                  item.steps > 0
                    ? Math.max(8, (item.steps / maxWeekSteps) * 36)
                    : 6;

                return (
                  <View key={`step-bar-${item.dayNum}`} className="items-center">
                    {/* Vertical Bar */}
                    <View
                      className={`w-3.5 rounded-full ${
                        isToday ? 'bg-[#16A37A]' : 'bg-[#BCECD8]'
                      }`}
                      style={{ height: barHeight }}
                    />
                    {/* Day Number */}
                    <Text
                      className={`text-[11px] font-bold mt-2 ${
                        isToday ? 'text-[#F26B5B]' : 'text-slate-400'
                      }`}
                    >
                      {item.dayNum}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </Pressable>

        {/* SECTION: BÀI TẬP TUẦN NÀY (Samsung Health This Week's Workouts Card - Image 1 & 2) */}
        <WeeklyWorkoutCard />

        {/* SECTION 2: HUẤN LUYỆN CHẠY (Illustrated Mini Banner) */}
        <View className="mb-5">
          <IllustratedMiniBanner
            art="familyCycling"
            tone="warning"
            eyebrow={`${t('hub.runningCoach')} • ${t('hub.beta')}`}
            title={t('hub.runningLevelTitle')}
            description={t('hub.runningLevelDescription')}
            onPress={() => safeRouter.navigate('/workout/catalog')}
          />
        </View>

        {/* SECTION 3: TẬP THỂ DỤC (Favorite Exercises Card - Light Theme) */}
        <FavoriteWorkoutSection />
      </View>
    </ScreenWrapper>
  );
}
