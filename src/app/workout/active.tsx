import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  Pressable,
  Modal,
  Vibration,
  ScrollView,
  useWindowDimensions,
  Animated,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Headphones,
  Music,
  MoreVertical,
  Lock,
  Unlock,
  Settings,
} from 'lucide-react-native';
import Svg, { Text as SvgText, Defs, LinearGradient, Stop } from 'react-native-svg';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { SlideToUnlock } from '@/components/features/workout/SlideToUnlock';
import { SportMapView } from '@/components/features/workout/SportMapView';
import { LiveHeartRateZoneStrip } from '@/components/features/workout/HeartRateZoneCard';
import {
  useWorkoutEngineStore,
  getDynamicStrideLengthMeters,
} from '@/services/workout/workoutEngineStore';
import { evaluateHeartRateZone } from '@/services/workout/heartRateZones';
import { locationTrackingService } from '@/services/workout/locationTrackingService';
import { stepMotionService } from '@/services/workout/stepMotionService';
import { formatWorkoutDecimal, getExerciseName } from '@/services/workout/workoutI18n';
import { useTranslation } from 'react-i18next';

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const { t } = useTranslation('workout');

  const status = useWorkoutEngineStore((state) => state.status);
  const exercise = useWorkoutEngineStore((state) => state.exercise);
  const targetType = useWorkoutEngineStore((state) => state.targetType);
  const targetValue = useWorkoutEngineStore((state) => state.targetValue);
  const elapsedSeconds = useWorkoutEngineStore((state) => state.elapsedSeconds);
  const currentCalories = useWorkoutEngineStore((state) => state.currentCalories);
  const currentHeartRate = useWorkoutEngineStore((state) => state.currentHeartRate);
  const countdownValue = useWorkoutEngineStore((state) => state.countdownValue);
  const isScreenLocked = useWorkoutEngineStore((state) => state.isScreenLocked);
  const currentDistanceKm = useWorkoutEngineStore((state) => state.currentDistanceKm);
  const currentSpeedKmh = useWorkoutEngineStore((state) => state.currentSpeedKmh);
  const currentSteps = useWorkoutEngineStore((state) => state.currentSteps);
  const currentCadenceSpm = useWorkoutEngineStore((state) => state.currentCadenceSpm);
  const currentSet = useWorkoutEngineStore((state) => state.currentSet);
  const completedSets = useWorkoutEngineStore((state) => state.completedSets);
  const isResting = useWorkoutEngineStore((state) => state.isResting);
  const restSecondsLeft = useWorkoutEngineStore((state) => state.restSecondsLeft);
  const userHeightCm = useWorkoutEngineStore((state) => state.userHeightCm);
  const userAge = useWorkoutEngineStore((state) => state.userAge);
  const userGender = useWorkoutEngineStore((state) => state.userGender);

  const startCountdown = useWorkoutEngineStore((state) => state.startCountdown);
  const pauseWorkout = useWorkoutEngineStore((state) => state.pauseWorkout);
  const resumeWorkout = useWorkoutEngineStore((state) => state.resumeWorkout);
  const finishWorkout = useWorkoutEngineStore((state) => state.finishWorkout);
  const resetWorkout = useWorkoutEngineStore((state) => state.resetWorkout);
  const toggleScreenLock = useWorkoutEngineStore((state) => state.toggleScreenLock);
  const completeSetAndRest = useWorkoutEngineStore((state) => state.completeSetAndRest);
  const skipRest = useWorkoutEngineStore((state) => state.skipRest);

  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const hasCelebratedRef = useRef(false);
  const lastHighHrAlertAtRef = useRef(0);
  const [, setActiveMetricPage] = useState<number>(0);
  const metricScrollRef = useRef<ScrollView>(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const { width: windowWidth } = useWindowDimensions();
  const [metricContainerWidth, setMetricContainerWidth] = useState<number>(
    () => windowWidth - 32
  );

  const isGpsSport = exercise?.trackingType === 'DISTANCE_GPS';
  const isIndoorStepSport = exercise?.trackingType === 'INDOOR_STEP';
  const isSetsSport = exercise?.trackingType === 'SETS_REST';
  const isStepTrackedSport =
    isIndoorStepSport ||
    (isGpsSport &&
      exercise?.id !== 'cycling' &&
      exercise?.id !== 'open_water_swimming' &&
      exercise?.id !== 'skiing');
  const exerciseTitle = exercise ? getExerciseName(exercise) : t('common.workout');

  // Stride Length Calculation
  const cadenceSpm =
    elapsedSeconds > 2 ? Math.round((currentSteps / elapsedSeconds) * 60) : 0;
  const dynamicStrideM = getDynamicStrideLengthMeters(
    userHeightCm,
    userGender,
    cadenceSpm
  );
  const dynamicStrideCm = Math.round(dynamicStrideM * 100);

  // Target Progress & Goal Reached Logic (DISTANCE, TIME, CALORIES, SETS)
  const hasTarget =
    (targetType === 'TIME' ||
      targetType === 'CALORIES' ||
      targetType === 'DISTANCE' ||
      targetType === 'SETS') &&
    targetValue > 0;
  
  let isGoalReached = false;
  let targetProgressPercent = 0;
  let targetHeaderText = '';

  if (targetType === 'DISTANCE' && targetValue > 0) {
    isGoalReached = currentDistanceKm >= targetValue;
    targetProgressPercent = Math.min(100, Math.max(0, (currentDistanceKm / targetValue) * 100));
    const remainingKm = Math.max(0, targetValue - currentDistanceKm);
    targetHeaderText = t('active.remainingDistance', { value: formatWorkoutDecimal(remainingKm, 2) });
  } else if (targetType === 'TIME' && targetValue > 0) {
    isGoalReached = elapsedSeconds >= targetValue;
    targetProgressPercent = Math.min(100, Math.max(0, (elapsedSeconds / targetValue) * 100));
    const remainingSecs = Math.max(0, targetValue - elapsedSeconds);
    const mins = Math.floor(remainingSecs / 60);
    const secs = remainingSecs % 60;
    const formattedRemaining = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    targetHeaderText = t('active.remainingTime', { value: formattedRemaining });
  } else if (targetType === 'CALORIES' && targetValue > 0) {
    isGoalReached = currentCalories >= targetValue;
    targetProgressPercent = Math.min(100, Math.max(0, (currentCalories / targetValue) * 100));
    const remainingCal = Math.max(0, Math.round(targetValue - currentCalories));
    targetHeaderText = t('active.remainingCalories', { value: remainingCal });
  } else if (targetType === 'SETS' && targetValue > 0) {
    isGoalReached = completedSets >= targetValue;
    targetProgressPercent = Math.min(100, Math.max(0, (completedSets / targetValue) * 100));
    const remainingSets = Math.max(0, Math.round(targetValue - completedSets));
    targetHeaderText = t('active.remainingSets', { value: remainingSets });
  }

  // Format running pace: m'ss"
  const formatPace = () => {
    // 1. Ưu tiên tính pace tức thời từ tốc độ di chuyển hiện tại (currentSpeedKmh)
    let paceSeconds = 0;
    if (currentSpeedKmh >= 0.4) {
      paceSeconds = Math.round(3600 / currentSpeedKmh);
    } else if (currentDistanceKm > 0.002 && elapsedSeconds > 2) {
      paceSeconds = Math.round(elapsedSeconds / currentDistanceKm);
    }

    if (paceSeconds <= 0 || paceSeconds > 7200) return '--'; // Hỗ trợ tới 120'/km (đi bộ chậm)
    const m = Math.floor(paceSeconds / 60);
    const s = Math.floor(paceSeconds % 60);
    return `${m}'${s.toString().padStart(2, '0')}"`;
  };

  // Format running cadence: SPM (steps per minute)
  const formatCadence = () => {
    // 1. Ưu tiên nhịp bước thời gian thực đo trực tiếp từ cảm biến gia tốc
    if (currentCadenceSpm >= 20 && currentCadenceSpm <= 260) {
      return `${currentCadenceSpm}`;
    }
    // 2. Nhịp trung bình buổi tập theo số bước chân tích lũy
    if (elapsedSeconds >= 2 && currentSteps > 0) {
      const avgSpm = Math.round((currentSteps / elapsedSeconds) * 60);
      if (avgSpm >= 20 && avgSpm <= 260) return `${avgSpm}`;
    }
    // 3. Ước tính từ tốc độ GPS
    if (currentSpeedKmh >= 0.8) {
      const speedMs = currentSpeedKmh / 3.6;
      const spm = Math.round((speedMs / Math.max(dynamicStrideM, 0.45)) * 60);
      if (spm >= 20 && spm <= 260) return `${spm}`;
    }
    return '--';
  };

  // Trigger celebration haptic vibration when goal is reached
  useEffect(() => {
    if (isGoalReached && !hasCelebratedRef.current) {
      hasCelebratedRef.current = true;
      try {
        Vibration.vibrate([0, 150, 100, 200]);
      } catch {}
    }
  }, [isGoalReached]);

  // High heart rate safety haptic alert (Zone 5 >= 90% HR_max), throttled to once per 30s
  useEffect(() => {
    if (status !== 'ACTIVE' || currentHeartRate <= 0) return;
    const evalZone = evaluateHeartRateZone(currentHeartRate, userAge);
    if (!evalZone.isHighAlert) return;
    const now = Date.now();
    if (now - lastHighHrAlertAtRef.current < 30000) return;
    lastHighHrAlertAtRef.current = now;
    try {
      Vibration.vibrate([0, 220, 120, 220]);
    } catch {}
  }, [status, currentHeartRate, userAge]);

  // Trigger countdown automatically on mount if status is READY
  useEffect(() => {
    if (status === 'READY') {
      startCountdown();
    }
  }, [status, startCountdown]);

  // Real-time GPS Location Tracking lifecycle for outdoor exercises
  useEffect(() => {
    if (isGpsSport && status === 'ACTIVE') {
      void locationTrackingService.startTracking();
    } else if (status === 'PAUSED' || status === 'COMPLETED' || status === 'IDLE') {
      void locationTrackingService.stopTracking();
    }

    return () => {
      void locationTrackingService.stopTracking();
    };
  }, [status, isGpsSport]);

  // Real-time Motion & Step Tracking: Chỉ kích hoạt với bài tập đếm bước (Đi bộ/Chạy/Leo thang)
  useEffect(() => {
    if (isStepTrackedSport && status === 'ACTIVE') {
      void stepMotionService.start();
    } else {
      stepMotionService.stop();
    }

    return () => {
      stepMotionService.stop();
    };
  }, [status, isStepTrackedSport]);

  // Format seconds to mm:ss or hh:mm:ss
  const formatDuration = (totalSecs: number) => {
    const hours = Math.floor(totalSecs / 3600);
    const minutes = Math.floor((totalSecs % 3600) / 60);
    const seconds = totalSecs % 60;

    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

    if (hours > 0) {
      return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(minutes)}:${pad(seconds)}`;
  };

  const handleFinish = async () => {
    const session = finishWorkout();
    if (session) {
      // finishWorkout() đã lưu MMKV và đồng bộ lên server qua catalogStore.saveSession
      // Navigate directly to summary screen (Image 4)
      router.replace({
        pathname: '/workout/summary' as any,
        params: {
          sessionId: session.id,
          exerciseId: session.exerciseId || exercise?.id || '',
          exerciseName: session.exerciseName,
          durationSeconds: String(session.durationSeconds),
          caloriesBurned: String(session.caloriesBurned),
          totalCalories: String(session.totalCalories || session.caloriesBurned),
          distanceKm: session.distanceKm ? String(session.distanceKm) : undefined,
          avgSpeedKmh: session.avgSpeedKmh ? String(session.avgSpeedKmh) : undefined,
          totalSteps: session.totalSteps ? String(session.totalSteps) : undefined,
          avgHeartRate: session.avgHeartRate ? String(session.avgHeartRate) : undefined,
          startedAt: String(session.startedAt),
        },
      });
    }
  };

  // =========================================================================
  // SCREEN LOCKED (FOCUS MODE) - Exact Samsung Health Image Specs
  // =========================================================================
  if (isScreenLocked) {
    return (
      <ScreenWrapper
        statusBarStyle="light"
        scrollable={false}
        className="bg-black"
      >
        <View className="flex-1 justify-between bg-black px-4 pb-6">
          {/* Top Bar: Only sport name, no exit/action buttons while locked */}
          <View className="pt-2 pb-1 px-1">
            <Text className="text-white font-bold text-xl tracking-tight">
              {exerciseTitle}
            </Text>
          </View>

          {/* Target Header & Progress Bar (Only if hasTarget) */}
          {hasTarget && (
            <View className="items-center justify-center pt-1 pb-2">
              {isGoalReached ? (
                <Text className="text-[#8E95A2] font-bold text-[17px] tracking-tight">
                  {t('active.goalReached')}
                </Text>
              ) : (
                <>
                  <Text className="text-[#8E95A2] font-medium text-[14px] tracking-tight mb-2">
                    {targetHeaderText}
                  </Text>
                  <View className="w-[62%] h-[6px] bg-[#27282B] rounded-full overflow-hidden">
                    <View
                      className="h-full bg-[#00C853] rounded-full"
                      style={{ width: `${Math.max(targetProgressPercent, 3)}%` }}
                    />
                  </View>
                </>
              )}
            </View>
          )}

          {/* Live Heart Rate Zone Strip (Dark focus mode) */}
          {currentHeartRate > 0 && (
            <LiveHeartRateZoneStrip
              bpm={currentHeartRate}
              userAge={userAge}
              theme="dark"
            />
          )}

          {/* Two Dark Focus Cards */}
          <View className="flex-1 justify-between mb-4 mt-1">
            {/* CARD 1: THỜI LƯỢNG */}
            <View
              className="bg-[#18181A] rounded-[32px] p-6 flex-1 items-center justify-center mb-3.5 relative overflow-hidden"
              style={{
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.5,
                shadowRadius: 10,
                elevation: 3,
              }}
            >
              {/* Confetti specks for Goal Reached */}
              {hasTarget && isGoalReached && (
                <>
                  <View
                    className="absolute w-4 h-1.5 rounded-full bg-amber-400 opacity-80"
                    style={{ top: 36, left: 28, transform: [{ rotate: '-25deg' }] }}
                  />
                  <View
                    className="absolute w-4 h-2 rounded-full bg-emerald-500 opacity-90"
                    style={{ top: 24, left: '52%', transform: [{ rotate: '15deg' }] }}
                  />
                  <View
                    className="absolute w-3 h-1.5 rounded-full bg-amber-400 opacity-85"
                    style={{ top: 85, left: 38, transform: [{ rotate: '42deg' }] }}
                  />
                </>
              )}

              <Text className="text-[#8E95A2] text-sm font-medium mb-2.5">
                {t('active.duration')}
              </Text>
              <Text className="text-[52px] font-extrabold tracking-tight text-white">
                {formatDuration(elapsedSeconds)}
              </Text>
            </View>

            {/* CARD 2: KHOẢNG CÁCH (GPS) HOẶC CALO */}
            <View
              className="bg-[#18181A] rounded-[32px] p-6 flex-1 items-center justify-center"
              style={{
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.5,
                shadowRadius: 10,
                elevation: 3,
              }}
            >
              <Text className="text-[#8E95A2] text-sm font-medium mb-2.5">
                {(isGpsSport || isIndoorStepSport) && targetType !== 'CALORIES' ? t('active.distance') : t('active.calories')}
              </Text>
              <Text className="text-[52px] font-extrabold tracking-tight text-white">
                {(isGpsSport || isIndoorStepSport) && targetType !== 'CALORIES'
                  ? `${formatWorkoutDecimal(currentDistanceKm, 2)} km`
                  : `${Math.round(currentCalories)} kcal`}
              </Text>
            </View>
          </View>

          {/* Bottom Slide to Unlock Slider */}
          <View className="pt-2 pb-1">
            <SlideToUnlock onUnlock={toggleScreenLock} />
          </View>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper
      statusBarStyle="dark"
      scrollable={false}
      className="bg-[#F2F4F7]"
    >
      <View className="flex-1 justify-between bg-[#F2F4F7] px-4 pb-6">
        {/* ========================================================================= */}
        {/* TOP COMPACT BAR: < Tên bài tập             [headphones] [music] [more]    */}
        {/* ========================================================================= */}
        <View className="flex-row items-center justify-between pt-1 pb-1">
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => setShowExitConfirm(true)}
              className="w-10 h-10 items-center justify-center -ml-2 active:opacity-70"
              hitSlop={8}
            >
              <ArrowLeft color="#0F172A" size={24} strokeWidth={2.2} />
            </Pressable>
            <Text className="text-slate-900 font-bold text-xl tracking-tight">
              {exerciseTitle}
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable className="w-10 h-10 items-center justify-center active:opacity-70" hitSlop={6}>
              <Headphones color="#0F172A" size={22} strokeWidth={2} />
            </Pressable>
            <Pressable className="w-10 h-10 items-center justify-center active:opacity-70" hitSlop={6}>
              <Music color="#0F172A" size={22} strokeWidth={2} />
            </Pressable>
            <Pressable className="w-10 h-10 items-center justify-center active:opacity-70" hitSlop={6}>
              <MoreVertical color="#0F172A" size={22} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        {/* ========================================================================= */}
        {/* TARGET HEADER & PROGRESS BAR (Images 1 & 2 Specs)                         */}
        {/* ========================================================================= */}
        {hasTarget && (
          <View className="items-center justify-center pt-1 pb-2">
            {isGoalReached ? (
              <Text className="text-[#788292] font-bold text-[17px] tracking-tight">
                {t('active.goalReached')}
              </Text>
            ) : (
              <>
                <Text className="text-[#788292] font-medium text-[14px] tracking-tight mb-2">
                  {targetHeaderText}
                </Text>
                <View className="w-[62%] h-[6px] bg-[#E3E6EB] rounded-full overflow-hidden">
                  <View
                    className="h-full bg-[#00C853] rounded-full"
                    style={{ width: `${Math.max(targetProgressPercent, 3)}%` }}
                  />
                </View>
              </>
            )}
          </View>
        )}


        {/* ========================================================================= */}
        {/* LIVE HEART RATE ZONE BAR (Z1–Z5 + Zone 5 Safety Alert)                    */}
        {/* ========================================================================= */}
        {status !== 'COUNTDOWN' && currentHeartRate > 0 && (
          <LiveHeartRateZoneStrip
            bpm={currentHeartRate}
            userAge={userAge}
            theme="light"
          />
        )}

        {/* ========================================================================= */}
        {/* STATE 1: COUNTDOWN (3 -> 2 -> 1)                                          */}
        {/* ========================================================================= */}
        {status === 'COUNTDOWN' ? (
          <View
            className="bg-white rounded-[32px] p-6 border border-slate-100 shadow-sm flex-1 items-center justify-center mb-4 mt-1"
            style={{
              shadowColor: 'rgba(15, 23, 42, 0.04)',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 1,
              shadowRadius: 12,
              elevation: 2,
            }}
          >
            {/* Giant Green Gradient Number */}
            <Svg height="240" width="200" viewBox="0 0 100 120">
              <Defs>
                <LinearGradient id="countdownGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor="#4ADE80" />
                  <Stop offset="50%" stopColor="#22C55E" />
                  <Stop offset="100%" stopColor="#16A34A" />
                </LinearGradient>
              </Defs>
              <SvgText
                x="50"
                y="100"
                fontSize="110"
                fontWeight="900"
                textAnchor="middle"
                fill="url(#countdownGrad)"
              >
                {countdownValue}
              </SvgText>
            </Svg>
          </View>
        ) : isGpsSport ? (
          /* ========================================================================= */
          /* GPS MAP WORKOUT ACTIVE/PAUSED SCREEN (Exact Screenshot 4 Specs)           */
          /* ========================================================================= */
          <View className="flex-1 justify-between mb-3 mt-1">
            {/* Top Section: Map Container (~48% height) */}
            <View
              className="w-full h-[47%] rounded-[28px] overflow-hidden mb-2.5 border border-slate-200/80 shadow-sm"
              style={{
                shadowColor: 'rgba(15, 23, 42, 0.05)',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 1,
                shadowRadius: 10,
                elevation: 2,
              }}
            >
              <SportMapView status="detected" height="100%" showPolyline />
            </View>

            {/* Bottom Section: 2x2 Metric Cards Grid + Pagination Dots */}
            <View className="flex-1 justify-between">
              <View
                className="flex-1"
                onLayout={(e) => {
                  const w = e.nativeEvent.layout.width;
                  if (w > 0 && Math.abs(w - metricContainerWidth) > 1) {
                    setMetricContainerWidth(w);
                  }
                }}
              >
                <Animated.ScrollView
                  ref={metricScrollRef}
                  horizontal
                  pagingEnabled={Platform.OS === 'ios'}
                  snapToInterval={metricContainerWidth}
                  snapToAlignment="start"
                  decelerationRate="fast"
                  disableIntervalMomentum={true}
                  showsHorizontalScrollIndicator={false}
                  nestedScrollEnabled={true}
                  bounces={false}
                  overScrollMode="never"
                  scrollEventThrottle={16}
                  onScroll={Animated.event(
                    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                    { useNativeDriver: false }
                  )}
                  onMomentumScrollEnd={(e) => {
                    const x = e.nativeEvent.contentOffset.x;
                    const page = Math.round(x / Math.max(metricContainerWidth, 1));
                    setActiveMetricPage(page);
                  }}
                  className="flex-1"
                >
                  {/* Trang 1 Mới: Calo, Nhịp tim, Tốc độ, Số bước */}
                  <View style={{ width: metricContainerWidth }} className="flex-1 flex-col justify-between py-0.5">
                    {/* Row 1 */}
                    <View className="flex-row gap-3 flex-1 mb-2.5">
                      {/* Card 1: Calo */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.calories')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {Math.round(currentCalories)}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-500 ml-1.5">
                            kcal
                          </Text>
                        </View>
                      </View>

                      {/* Card 2: Nhịp tim (BPM) */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.heartRate')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {currentHeartRate > 0 ? currentHeartRate : '--'}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-500 ml-1.5">
                            bpm
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Row 2 */}
                    <View className="flex-row gap-3 flex-1">
                      {/* Card 3: Tốc độ */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.speed')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {formatWorkoutDecimal(currentSpeedKmh, 1)}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-500 ml-1.5">
                            km/h
                          </Text>
                        </View>
                      </View>

                      {/* Card 4: Số bước */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.steps')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {currentSteps}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-500 ml-1.5">
                            {t('common:units.steps')}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* Trang 2 Mới: Thời lượng, Khoảng cách, Nhịp độ, Nhịp SPM */}
                  <View style={{ width: metricContainerWidth }} className="flex-1 flex-col justify-between py-0.5">
                    {/* Row 1 */}
                    <View className="flex-row gap-3 flex-1 mb-2.5">
                      {/* Card 1: Thời lượng */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.duration')}
                        </Text>
                        <Text
                          className={`text-[26px] font-extrabold tracking-tight ${
                            status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                          }`}
                        >
                          {formatDuration(elapsedSeconds)}
                        </Text>
                      </View>

                      {/* Card 2: Khoảng cách */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.distance')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {formatWorkoutDecimal(currentDistanceKm, 2)}
                          </Text>
                          <Text className="text-sm font-semibold text-slate-800 ml-1.5">
                            km
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Row 2 */}
                    <View className="flex-row gap-3 flex-1">
                      {/* Card 3: Nhịp độ */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.pace')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {formatPace()}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-500 ml-1">
                            /km
                          </Text>
                        </View>
                      </View>

                      {/* Card 4: Nhịp */}
                      <View
                        className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                        style={{
                          shadowColor: 'rgba(15, 23, 42, 0.04)',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 1,
                          shadowRadius: 6,
                          elevation: 1,
                        }}
                      >
                        <Text className="text-[#788292] text-xs font-medium mb-1">
                          {t('active.cadence')}
                        </Text>
                        <View className="flex-row items-baseline">
                          <Text
                            className={`text-[26px] font-extrabold tracking-tight ${
                              status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                            }`}
                          >
                            {formatCadence()}
                          </Text>
                          <Text className="text-xs font-semibold text-slate-500 ml-1">
                            spm
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </Animated.ScrollView>
              </View>

              {/* Animated Liquid Pagination Indicator Dots */}
              <View className="flex-row items-center justify-center gap-1.5 pt-2 pb-0.5">
                <Pressable
                  onPress={() => {
                    setActiveMetricPage(0);
                    metricScrollRef.current?.scrollTo({ x: 0, animated: true });
                  }}
                  hitSlop={8}
                >
                  <Animated.View
                    style={{
                      width: scrollX.interpolate({
                        inputRange: [0, Math.max(metricContainerWidth, 1)],
                        outputRange: [20, 7],
                        extrapolate: 'clamp',
                      }),
                      height: 7,
                      backgroundColor: scrollX.interpolate({
                        inputRange: [0, Math.max(metricContainerWidth, 1)],
                        outputRange: ['#334155', '#CBD5E1'],
                        extrapolate: 'clamp',
                      }),
                      borderRadius: 4,
                    }}
                  />
                </Pressable>
                <Pressable
                  onPress={() => {
                    setActiveMetricPage(1);
                    metricScrollRef.current?.scrollTo({ x: metricContainerWidth, animated: true });
                  }}
                  hitSlop={8}
                >
                  <Animated.View
                    style={{
                      width: scrollX.interpolate({
                        inputRange: [0, Math.max(metricContainerWidth, 1)],
                        outputRange: [7, 20],
                        extrapolate: 'clamp',
                      }),
                      height: 7,
                      backgroundColor: scrollX.interpolate({
                        inputRange: [0, Math.max(metricContainerWidth, 1)],
                        outputRange: ['#CBD5E1', '#334155'],
                        extrapolate: 'clamp',
                      }),
                      borderRadius: 4,
                    }}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        ) : isIndoorStepSport ? (
          /* ========================================================================= */
          /* INDOOR RUNNING / TREADMILL ACTIVE & PAUSED - Dedicated Dashboard         */
          /* ========================================================================= */
          <View className="flex-1 justify-between mb-3 mt-1">
            {/* Top Highlight Card: Khoảng cách chạy trên máy & Sải chân */}
            <View
              className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm items-center justify-center mb-2.5"
              style={{
                shadowColor: 'rgba(15, 23, 42, 0.05)',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 1,
                shadowRadius: 10,
                elevation: 2,
              }}
            >
              <Text className="text-[#788292] text-xs font-semibold uppercase tracking-wider mb-1">
                {t('active.distance')}
              </Text>
              <View className="flex-row items-baseline">
                <Text
                  className={`text-[48px] font-black tracking-tight ${
                    status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                  }`}
                >
                  {formatWorkoutDecimal(currentDistanceKm, 2)}
                </Text>
                <Text className="text-xl font-bold text-slate-800 ml-2">km</Text>
              </View>
              <Text className="text-xs text-slate-500 mt-1">
                {t('active.strideLength')}: {dynamicStrideCm} cm • {formatWorkoutDecimal(currentSpeedKmh, 1)} km/h • {Math.round(currentCalories)} kcal
              </Text>
            </View>

            {/* Bottom 2x2 Grid: Thời lượng, Số bước, Nhịp độ, Nhịp SPM */}
            <View className="flex-1 justify-between">
              <View className="flex-1 flex-col justify-between py-0.5">
                {/* Row 1 */}
                <View className="flex-row gap-3 flex-1 mb-2.5">
                  {/* Thời lượng */}
                  <View
                    className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                    style={{
                      shadowColor: 'rgba(15, 23, 42, 0.04)',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 1,
                      shadowRadius: 6,
                      elevation: 1,
                    }}
                  >
                    <Text className="text-[#788292] text-xs font-medium mb-1">
                      {t('active.duration')}
                    </Text>
                    <Text
                      className={`text-[26px] font-extrabold tracking-tight ${
                        status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                      }`}
                    >
                      {formatDuration(elapsedSeconds)}
                    </Text>
                  </View>

                  {/* Số bước */}
                  <View
                    className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                    style={{
                      shadowColor: 'rgba(15, 23, 42, 0.04)',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 1,
                      shadowRadius: 6,
                      elevation: 1,
                    }}
                  >
                    <Text className="text-[#788292] text-xs font-medium mb-1">
                      {t('active.steps')}
                    </Text>
                    <View className="flex-row items-baseline">
                      <Text
                        className={`text-[26px] font-extrabold tracking-tight ${
                          status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                        }`}
                      >
                        {currentSteps}
                      </Text>
                      <Text className="text-xs font-semibold text-slate-500 ml-1.5">
                        {t('common:units.steps')}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Row 2 */}
                <View className="flex-row gap-3 flex-1">
                  {/* Nhịp độ */}
                  <View
                    className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                    style={{
                      shadowColor: 'rgba(15, 23, 42, 0.04)',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 1,
                      shadowRadius: 6,
                      elevation: 1,
                    }}
                  >
                    <Text className="text-[#788292] text-xs font-medium mb-1">
                      {t('active.pace')}
                    </Text>
                    <View className="flex-row items-baseline">
                      <Text
                        className={`text-[26px] font-extrabold tracking-tight ${
                          status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                        }`}
                      >
                        {formatPace()}
                      </Text>
                      <Text className="text-xs font-semibold text-slate-500 ml-1">
                        /km
                      </Text>
                    </View>
                  </View>

                  {/* Nhịp SPM */}
                  <View
                    className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
                    style={{
                      shadowColor: 'rgba(15, 23, 42, 0.04)',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 1,
                      shadowRadius: 6,
                      elevation: 1,
                    }}
                  >
                    <Text className="text-[#788292] text-xs font-medium mb-1">
                      {t('active.cadence')}
                    </Text>
                    <View className="flex-row items-baseline">
                      <Text
                        className={`text-[26px] font-extrabold tracking-tight ${
                          status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                        }`}
                      >
                        {formatCadence()}
                      </Text>
                      <Text className="text-xs font-semibold text-slate-500 ml-1">
                        spm
                      </Text>
                    </View>
                  </View>
                </View>
              </View>
            </View>
          </View>
        ) : isSetsSport ? (
          /* ========================================================================= */
          /* SETS & REST WORKOUT ACTIVE & PAUSED (Gym, Calisthenics, HIIT, Boxing)     */
          /* ========================================================================= */
          <View className="flex-1 justify-between mb-3 mt-1">
            {/* Top Card: Set Counter & Rest Countdown */}
            <View
              className="bg-white rounded-[32px] p-6 shadow-sm flex-1 items-center justify-center mb-3"
              style={{
                shadowColor: 'rgba(15, 23, 42, 0.04)',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              {isResting ? (
                <>
                  <Text className="text-emerald-600 text-xs font-bold uppercase tracking-wider mb-1">
                    {t('active.resting')}
                  </Text>
                  <Text className="text-[54px] font-black tracking-tight text-emerald-600">
                    {t('active.restSeconds', { seconds: restSecondsLeft })}
                  </Text>
                  <Text className="text-xs text-slate-500 mt-1 mb-4">
                    {t('active.completedSets')}: {completedSets}
                    {targetType === 'SETS' && targetValue > 0 ? ` / ${targetValue}` : ''}
                  </Text>
                  <Pressable
                    onPress={skipRest}
                    className="px-6 py-2.5 rounded-full bg-slate-900 active:opacity-80"
                  >
                    <Text className="text-white font-bold text-sm">{t('active.skipRest')}</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text className="text-[#788292] text-xs font-semibold uppercase tracking-wider mb-1">
                    {t('active.currentSet')}
                  </Text>
                  <Text
                    className={`text-[54px] font-black tracking-tight ${
                      status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                    }`}
                  >
                    #{currentSet}
                  </Text>
                  <Text className="text-xs text-slate-500 mt-1 mb-4">
                    {t('active.completedSets')}: {completedSets}
                    {targetType === 'SETS' && targetValue > 0 ? ` / ${targetValue}` : ''}
                  </Text>
                  <Pressable
                    disabled={status !== 'ACTIVE'}
                    onPress={() => completeSetAndRest(30)}
                    className={`px-7 py-3 rounded-full ${
                      status === 'ACTIVE'
                        ? 'bg-emerald-600 active:bg-emerald-700'
                        : 'bg-slate-200'
                    }`}
                  >
                    <Text
                      className={`font-bold text-sm ${
                        status === 'ACTIVE' ? 'text-white' : 'text-slate-400'
                      }`}
                    >
                      {t('active.completeSet', { set: currentSet })}
                    </Text>
                  </Pressable>
                </>
              )}
            </View>

            {/* Bottom 3 Compact Metric Cards: Duration, Calories, Heart Rate */}
            <View className="flex-row gap-2.5">
              <View className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm items-center justify-center">
                <Text className="text-[#788292] text-xs font-medium mb-1">
                  {t('active.duration')}
                </Text>
                <Text className="text-[20px] font-extrabold tracking-tight text-[#1E232A]">
                  {formatDuration(elapsedSeconds)}
                </Text>
              </View>
              <View className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm items-center justify-center">
                <Text className="text-[#788292] text-xs font-medium mb-1">
                  {t('active.calories')}
                </Text>
                <Text className="text-[20px] font-extrabold tracking-tight text-[#1E232A]">
                  {Math.round(currentCalories)} kcal
                </Text>
              </View>
              <View className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm items-center justify-center">
                <Text className="text-[#788292] text-xs font-medium mb-1">
                  {t('active.heartRate')}
                </Text>
                <Text className="text-[20px] font-extrabold tracking-tight text-rose-600">
                  {currentHeartRate > 0 ? `${currentHeartRate}` : '--'}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          /* ========================================================================= */
          /* NON-GPS ACTIVE & PAUSED - Standard 2 Big Cards                            */
          /* ========================================================================= */
          <View className="flex-1 justify-between mb-3 mt-1">
            {/* CARD 1: THỜI LƯỢNG */}
            <View
              className="bg-white rounded-[32px] p-6 shadow-sm flex-1 items-center justify-center mb-3.5 relative overflow-hidden"
              style={{
                shadowColor: 'rgba(15, 23, 42, 0.04)',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              {/* Confetti specks for Goal Reached */}
              {hasTarget && isGoalReached && (
                <>
                  <View
                    className="absolute w-4 h-1.5 rounded-full bg-amber-400 opacity-80"
                    style={{
                      top: 36,
                      left: 28,
                      transform: [{ rotate: '-25deg' }],
                    }}
                  />
                  <View
                    className="absolute w-4 h-2 rounded-full bg-emerald-500 opacity-90"
                    style={{
                      top: 24,
                      left: '52%',
                      transform: [{ rotate: '15deg' }],
                    }}
                  />
                  <View
                    className="absolute w-3 h-1.5 rounded-full bg-amber-400 opacity-85"
                    style={{
                      top: 85,
                      left: 38,
                      transform: [{ rotate: '42deg' }],
                    }}
                  />
                </>
              )}

              <Text className="text-[#788292] text-sm font-medium mb-2.5">
                {t('active.duration')}
              </Text>
              <Text
                className={`text-[52px] font-extrabold tracking-tight ${
                  status === 'PAUSED' ? 'text-slate-200' : 'text-[#1E232A]'
                }`}
              >
                {formatDuration(elapsedSeconds)}
              </Text>
            </View>

            {/* CARD 2: CALO */}
            <View
              className="bg-white rounded-[32px] p-6 shadow-sm flex-1 items-center justify-center"
              style={{
                shadowColor: 'rgba(15, 23, 42, 0.04)',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              <Text className="text-[#788292] text-sm font-medium mb-2.5">
                {t('active.calories')}
              </Text>
              <Text
                className={`text-[52px] font-extrabold tracking-tight ${
                  status === 'PAUSED' ? 'text-slate-300' : 'text-[#1E232A]'
                }`}
              >
                {Math.round(currentCalories)} kcal
              </Text>
            </View>
          </View>
        )}

        {/* ========================================================================= */}
        {/* BOTTOM CONTROLS BAR (Images 1, 2, 3)                                     */}
        {/* ========================================================================= */}
        <View className="flex-row items-center justify-between pt-2">
          {/* Lock Button */}
          <Pressable
            disabled={status === 'COUNTDOWN'}
            onPress={toggleScreenLock}
            className={`w-[50px] h-[50px] rounded-full items-center justify-center shadow-sm ${
              status === 'COUNTDOWN' ? 'bg-[#EAECEF]/60' : 'bg-[#EAECEF] active:bg-slate-300'
            }`}
            hitSlop={6}
          >
            {isScreenLocked ? (
              <Unlock color="#1E232A" size={22} strokeWidth={2.2} />
            ) : (
              <Lock
                color={status === 'COUNTDOWN' ? '#94A3B8' : '#1E232A'}
                size={22}
                strokeWidth={2.2}
              />
            )}
          </Pressable>

          {/* Central Actions depending on Status */}
          {status === 'COUNTDOWN' ? (
            /* Disabled "Tạm dừng" button during countdown (Image 1) */
            <View className="flex-1 py-4 bg-[#EAECEF]/60 rounded-full items-center justify-center mx-3 shadow-sm">
              <Text className="text-slate-400 font-bold text-base tracking-wide">
                {t('active.pause')}
              </Text>
            </View>
          ) : status === 'ACTIVE' ? (
            /* Active "Tạm dừng" button (Image 2) */
            <Pressable
              onPress={pauseWorkout}
              className="flex-1 py-4 bg-[#EAECEF] active:bg-slate-300 rounded-full items-center justify-center mx-3 shadow-sm"
            >
              <Text className="text-[#1E232A] font-bold text-base tracking-wide">
                {t('active.pause')}
              </Text>
            </Pressable>
          ) : (
            /* Paused State: "Tiếp tục" + "Hoàn tất" (Image 3) */
            <View className="flex-1 flex-row mx-2">
              {/* Nút Tiếp tục */}
              <Pressable
                onPress={resumeWorkout}
                className="flex-1 py-4 bg-[#EAECEF] active:bg-slate-300 rounded-full items-center justify-center mr-2 shadow-sm"
              >
                <Text className="text-[#1E232A] font-bold text-base tracking-wide">
                  {t('active.resume')}
                </Text>
              </Pressable>

              {/* Nút Hoàn tất (Red Pill) */}
              <Pressable
                onPress={handleFinish}
                className="flex-1 py-4 bg-[#D91B1B] active:bg-red-700 rounded-full items-center justify-center ml-2 shadow-md"
              >
                <Text className="text-white font-bold text-base tracking-wide">
                  {t('active.finish')}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Settings Gear Button */}
          <Pressable
            disabled={status === 'COUNTDOWN'}
            className={`w-[50px] h-[50px] rounded-full items-center justify-center shadow-sm ${
              status === 'COUNTDOWN' ? 'bg-[#EAECEF]/60' : 'bg-[#EAECEF] active:bg-slate-300'
            }`}
            hitSlop={6}
          >
            <Settings
              color={status === 'COUNTDOWN' ? '#94A3B8' : '#1E232A'}
              size={22}
              strokeWidth={2.2}
            />
          </Pressable>
        </View>

        {/* SCREEN LOCK OVERLAY */}
        {isScreenLocked && (
          <View className="absolute inset-0 bg-black/60 z-50 items-center justify-center rounded-[32px] m-4">
            <Pressable
              onPress={toggleScreenLock}
              className="items-center p-6 bg-white rounded-3xl border border-slate-200 shadow-2xl active:opacity-85"
            >
              <Lock color="#10B981" size={40} className="mb-3" />
              <Text className="text-slate-900 font-bold text-base mb-1">
                {t('active.screenLocked')}
              </Text>
              <Text className="text-slate-500 text-xs">
                {t('active.tapToUnlock')}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* CONFIRM EXIT MODAL */}
      <Modal
        visible={showExitConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowExitConfirm(false)}
      >
        <View className="flex-1 bg-black/50 items-center justify-center p-6">
          <View className="bg-white rounded-3xl p-6 border border-slate-100 w-full max-w-sm shadow-2xl">
            <Text className="text-slate-900 font-bold text-lg mb-2">
              {t('active.exitTitle')}
            </Text>
            <Text className="text-slate-500 text-sm leading-5 mb-6">
              {t('active.exitMessage')}
            </Text>

            <View className="flex-row gap-3">
              <Pressable
                onPress={() => setShowExitConfirm(false)}
                className="flex-1 py-3 rounded-2xl bg-slate-100 active:bg-slate-200 items-center justify-center"
              >
                <Text className="text-slate-700 font-semibold">{t('active.keepGoing')}</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setShowExitConfirm(false);
                  resetWorkout();
                  router.back();
                }}
                className="flex-1 py-3 rounded-2xl bg-red-600 active:bg-red-700 items-center justify-center"
              >
                <Text className="text-white font-bold">{t('common.exit')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenWrapper>
  );
}
