import React from 'react';
import { View, Text, Pressable, Alert } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Activity, Pause, Square, ChevronRight, Heart } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useWorkoutEngineStore } from '@/services/workout/workoutEngineStore';
import { useBleStore } from '@/services/ble-management/bleStore';
import { getExerciseName } from '@/services/workout/workoutI18n';
import type { WorkoutSession } from '@/services/workout/workoutTypes';
import { THEME } from '@/constants/theme';

function formatElapsed(totalSecs: number): string {
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return hours > 0 ? `${pad(hours)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function shouldHideBanner(segmentList: string[]): boolean {
  const firstSegment = segmentList[0];
  const secondSegment = segmentList[1];
  return (
    firstSegment === '(public)' ||
    (firstSegment === 'workout' && (secondSegment === 'active' || secondSegment === 'summary'))
  );
}

function buildSummaryParams(session: WorkoutSession) {
  return {
    sessionId: session.id,
    exerciseId: session.exerciseId || '',
    exerciseName: session.exerciseName,
    durationSeconds: String(session.durationSeconds),
    caloriesBurned: String(session.caloriesBurned),
    totalCalories: String(session.totalCalories || session.caloriesBurned),
    distanceKm: session.distanceKm ? String(session.distanceKm) : undefined,
    avgSpeedKmh: session.avgSpeedKmh ? String(session.avgSpeedKmh) : undefined,
    totalSteps: session.totalSteps ? String(session.totalSteps) : undefined,
    avgHeartRate: session.avgHeartRate ? String(session.avgHeartRate) : undefined,
    startedAt: String(session.startedAt),
  };
}

function getBannerVisuals(
  isPaused: boolean,
  isWatchOnlyWorkout: boolean,
  elapsedSeconds: number,
  t: TFunction<'workout'>
) {
  const statusTag = isPaused
    ? t('activeBanner.pausedTag')
    : isWatchOnlyWorkout
      ? t('activeBanner.watchTag')
      : formatElapsed(elapsedSeconds);

  return {
    statusTag,
    hintText: isWatchOnlyWorkout ? t('activeBanner.watchOnlyHint') : t('activeBanner.tapToReturn'),
    cardBg: isPaused ? '#1E293B' : '#0F172A',
    borderColor: isPaused ? 'rgba(251, 191, 36, 0.45)' : 'rgba(16, 185, 129, 0.45)',
    iconBg: isPaused ? 'rgba(251, 191, 36, 0.2)' : 'rgba(16, 185, 129, 0.2)',
    dotColor: isPaused ? '#FBBF24' : '#10B981',
    tagColor: isPaused ? '#FCD34D' : '#6EE7B7',
  };
}

function showStopWorkoutAlert(params: {
  isWatchOnlyWorkout: boolean;
  t: TFunction<'workout'>;
  stopWatchWorkout: () => void;
  finishWorkout: () => WorkoutSession | null;
  onNavigateSummary: (session: WorkoutSession) => void;
}) {
  const { isWatchOnlyWorkout, t, stopWatchWorkout, finishWorkout, onNavigateSummary } = params;

  if (isWatchOnlyWorkout) {
    Alert.alert(t('activeBanner.stopWatchTitle'), t('activeBanner.stopWatchMessage'), [
      { text: t('common:actions.cancel'), style: 'cancel' },
      {
        text: t('activeBanner.stopCta'),
        style: 'destructive',
        onPress: () => stopWatchWorkout(),
      },
    ]);
    return;
  }

  Alert.alert(t('activeBanner.finishTitle'), t('activeBanner.finishMessage'), [
    { text: t('common:actions.cancel'), style: 'cancel' },
    {
      text: t('active.finish'),
      style: 'destructive',
      onPress: () => {
        const session = finishWorkout();
        if (session) onNavigateSummary(session);
      },
    },
  ]);
}

export function ActiveWorkoutBanner() {
  const router = useRouter();
  const segments = useSegments();
  const { bottom: bottomInset } = useSafeAreaInsets();
  const { t } = useTranslation('workout');

  const status = useWorkoutEngineStore((state) => state.status);
  const exercise = useWorkoutEngineStore((state) => state.exercise);
  const elapsedSeconds = useWorkoutEngineStore((state) => state.elapsedSeconds);
  const currentHeartRate = useWorkoutEngineStore((state) => state.currentHeartRate);
  const watchWorkoutDetected = useWorkoutEngineStore((state) => state.watchWorkoutDetected);
  const finishWorkout = useWorkoutEngineStore((state) => state.finishWorkout);
  const stopWatchWorkout = useWorkoutEngineStore((state) => state.stopWatchWorkout);
  const liveBpm = useBleStore((state) => state.currentBPM);

  const isAppWorkoutRunning =
    (status === 'ACTIVE' || status === 'PAUSED' || status === 'COUNTDOWN') && exercise !== null;
  const isWatchOnlyWorkout = !isAppWorkoutRunning && watchWorkoutDetected;
  const segmentList = segments as string[];

  if ((!isAppWorkoutRunning && !isWatchOnlyWorkout) || shouldHideBanner(segmentList)) {
    return null;
  }

  // Đặt ngay phía trên CustomTabBar (+ FAB cao 28px) khi đang ở tab chính
  const inTabs = segmentList[0] === '(tabs)';
  const bottomOffset = inTabs ? THEME.layout.dockHeight + bottomInset + 36 : bottomInset + 16;
  const isPaused = status === 'PAUSED';
  const displayBpm = currentHeartRate > 0 ? currentHeartRate : Math.max(0, liveBpm);
  const titleText = exercise && isAppWorkoutRunning
    ? getExerciseName(exercise)
    : t('activeBanner.watchOnlyTitle');
  const visuals = getBannerVisuals(isPaused, isWatchOnlyWorkout, elapsedSeconds, t);

  const handleOpenWorkout = () => {
    router.push((isAppWorkoutRunning ? '/workout/active' : '/workout') as any);
  };

  const handleStopPress = () => {
    showStopWorkoutAlert({
      isWatchOnlyWorkout,
      t,
      stopWatchWorkout,
      finishWorkout,
      onNavigateSummary: (session) => {
        router.push({
          pathname: '/workout/summary' as any,
          params: buildSummaryParams(session),
        });
      },
    });
  };

  return (
    <View
      style={{
        position: 'absolute',
        left: 14,
        right: 14,
        bottom: bottomOffset,
        zIndex: 40,
      }}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={handleOpenWorkout}
        className="flex-row items-center justify-between px-3.5 py-2.5 rounded-2xl active:opacity-95"
        style={{
          backgroundColor: visuals.cardBg,
          borderWidth: 1,
          borderColor: visuals.borderColor,
          boxShadow: '0px 8px 20px rgba(15, 23, 42, 0.28)',
        }}
      >
        <View className="flex-row items-center flex-1 mr-2">
          <View
            className="w-9 h-9 rounded-xl items-center justify-center mr-2.5"
            style={{ backgroundColor: visuals.iconBg }}
          >
            {isPaused ? (
              <Pause size={18} color="#FBBF24" strokeWidth={2.4} />
            ) : (
              <Activity size={18} color="#34D399" strokeWidth={2.4} />
            )}
          </View>

          <View className="flex-1">
            <View className="flex-row items-center gap-1.5">
              <View className="w-2 h-2 rounded-full" style={{ backgroundColor: visuals.dotColor }} />
              <Text className="text-white font-bold text-xs flex-shrink" numberOfLines={1}>
                {titleText}
              </Text>
              <Text className="text-[11px] font-semibold" style={{ color: visuals.tagColor }}>
                {visuals.statusTag}
              </Text>
            </View>

            <View className="flex-row items-center gap-2 mt-0.5">
              {displayBpm > 0 && (
                <View className="flex-row items-center gap-1">
                  <Heart size={11} color="#FB7185" fill="#FB7185" />
                  <Text className="text-slate-300 text-[11px] font-semibold">
                    {displayBpm} bpm
                  </Text>
                </View>
              )}
              <Text className="text-slate-400 text-[11px]" numberOfLines={1}>
                {visuals.hintText}
              </Text>
            </View>
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              handleStopPress();
            }}
            hitSlop={6}
            className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 active:bg-rose-700"
          >
            <Square size={11} color="#FFFFFF" fill="#FFFFFF" />
            <Text className="text-white text-[11px] font-bold">
              {t('activeBanner.stopShort')}
            </Text>
          </Pressable>

          {isAppWorkoutRunning && <ChevronRight size={16} color="#94A3B8" />}
        </View>
      </Pressable>
    </View>
  );
}
