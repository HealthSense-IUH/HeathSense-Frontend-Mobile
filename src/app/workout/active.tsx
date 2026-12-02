import React, { useEffect, useState, useRef } from 'react';
import { View, Text, Pressable, Vibration } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, Headphones, Music, MoreVertical } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { LiveHeartRateZoneStrip } from '@/components/features/workout/HeartRateZoneCard';
import {
  useWorkoutEngineStore,
  getDynamicStrideLengthMeters,
} from '@/services/workout/workoutEngineStore';
import { evaluateHeartRateZone } from '@/services/workout/heartRateZones';
import { locationTrackingService } from '@/services/workout/locationTrackingService';
import { stepMotionService } from '@/services/workout/stepMotionService';
import { getExerciseName } from '@/services/workout/workoutI18n';
import type { WorkoutTargetType } from '@/services/workout/workoutTypes';
import {
  buildActiveSummaryParams,
  computeTargetProgress,
  formatRunningCadence,
  formatRunningPace,
  isStepTrackedExercise,
  type TargetProgressState,
} from '@/components/features/workout/activeWorkoutHelpers';
import {
  ActiveControlsBar,
  ConfirmExitModal,
  CountdownCard,
  GpsActiveDashboard,
  IndoorStepDashboard,
  LockedFocusScreen,
  SetsRestDashboard,
  StandardActiveDashboard,
  TargetProgressHeader,
} from '@/components/features/workout/ActiveWorkoutViews';

function useActiveWorkoutTrackers(params: {
  status: string;
  isGoalReached: boolean;
  currentHeartRate: number;
  userAge?: number;
  isGpsSport: boolean;
  isStepTrackedSport: boolean;
  startCountdown: () => void;
}) {
  const {
    status,
    isGoalReached,
    currentHeartRate,
    userAge,
    isGpsSport,
    isStepTrackedSport,
    startCountdown,
  } = params;

  const hasCelebratedRef = useRef(false);
  const lastHighHrAlertAtRef = useRef(0);

  useEffect(() => {
    if (isGoalReached && !hasCelebratedRef.current) {
      hasCelebratedRef.current = true;
      try {
        Vibration.vibrate([0, 150, 100, 200]);
      } catch {}
    }
  }, [isGoalReached]);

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

  useEffect(() => {
    if (status === 'READY') startCountdown();
  }, [status, startCountdown]);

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
}

interface ActiveWorkoutDashboardProps {
  status: string;
  countdownValue: number;
  isGpsSport: boolean;
  isIndoorStepSport: boolean;
  isSetsSport: boolean;
  currentCalories: number;
  currentHeartRate: number;
  currentSpeedKmh: number;
  currentSteps: number;
  elapsedSeconds: number;
  currentDistanceKm: number;
  dynamicStrideCm: number;
  paceText: string;
  cadenceText: string;
  isResting: boolean;
  restSecondsLeft: number;
  currentSet: number;
  completedSets: number;
  targetType: WorkoutTargetType;
  targetValue: number;
  progress: TargetProgressState;
  onSkipRest: () => void;
  onCompleteSet: () => void;
}

function ActiveWorkoutDashboard(props: ActiveWorkoutDashboardProps) {
  const isPaused = props.status === 'PAUSED';

  if (props.status === 'COUNTDOWN') {
    return <CountdownCard countdownValue={props.countdownValue} />;
  }
  if (props.isGpsSport) {
    return (
      <GpsActiveDashboard
        isPaused={isPaused}
        currentCalories={props.currentCalories}
        currentHeartRate={props.currentHeartRate}
        currentSpeedKmh={props.currentSpeedKmh}
        currentSteps={props.currentSteps}
        elapsedSeconds={props.elapsedSeconds}
        currentDistanceKm={props.currentDistanceKm}
        paceText={props.paceText}
        cadenceText={props.cadenceText}
      />
    );
  }
  if (props.isIndoorStepSport) {
    return (
      <IndoorStepDashboard
        isPaused={isPaused}
        currentDistanceKm={props.currentDistanceKm}
        dynamicStrideCm={props.dynamicStrideCm}
        currentSpeedKmh={props.currentSpeedKmh}
        currentCalories={props.currentCalories}
        elapsedSeconds={props.elapsedSeconds}
        currentSteps={props.currentSteps}
        paceText={props.paceText}
        cadenceText={props.cadenceText}
      />
    );
  }
  if (props.isSetsSport) {
    return (
      <SetsRestDashboard
        status={props.status}
        isResting={props.isResting}
        restSecondsLeft={props.restSecondsLeft}
        currentSet={props.currentSet}
        completedSets={props.completedSets}
        targetType={props.targetType}
        targetValue={props.targetValue}
        elapsedSeconds={props.elapsedSeconds}
        currentCalories={props.currentCalories}
        currentHeartRate={props.currentHeartRate}
        onSkipRest={props.onSkipRest}
        onCompleteSet={props.onCompleteSet}
      />
    );
  }
  return (
    <StandardActiveDashboard
      isPaused={isPaused}
      showGoalConfetti={props.progress.hasTarget && props.progress.isGoalReached}
      elapsedSeconds={props.elapsedSeconds}
      currentCalories={props.currentCalories}
    />
  );
}

function ActiveTopBar({
  exerciseTitle,
  onPressBack,
}: {
  exerciseTitle: string;
  onPressBack: () => void;
}) {
  return (
    <View className="flex-row items-center justify-between pt-1 pb-1">
      <View className="flex-row items-center gap-2">
        <Pressable
          onPress={onPressBack}
          className="w-10 h-10 items-center justify-center -ml-2 active:opacity-70"
          hitSlop={8}
        >
          <ArrowLeft color="#0F172A" size={24} strokeWidth={2.2} />
        </Pressable>
        <Text className="text-slate-900 font-bold text-xl tracking-tight">{exerciseTitle}</Text>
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
  );
}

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

  const isGpsSport = exercise?.trackingType === 'DISTANCE_GPS';
  const isIndoorStepSport = exercise?.trackingType === 'INDOOR_STEP';
  const isSetsSport = exercise?.trackingType === 'SETS_REST';
  const isStepTrackedSport = isStepTrackedExercise(exercise);
  const exerciseTitle = exercise ? getExerciseName(exercise) : t('common.workout');

  const cadenceSpm = elapsedSeconds > 2 ? Math.round((currentSteps / elapsedSeconds) * 60) : 0;
  const dynamicStrideM = getDynamicStrideLengthMeters(userHeightCm, userGender, cadenceSpm);
  const dynamicStrideCm = Math.round(dynamicStrideM * 100);

  const progress = computeTargetProgress({
    targetType,
    targetValue,
    currentDistanceKm,
    elapsedSeconds,
    currentCalories,
    completedSets,
    t,
  });

  useActiveWorkoutTrackers({
    status,
    isGoalReached: progress.isGoalReached,
    currentHeartRate,
    userAge,
    isGpsSport,
    isStepTrackedSport,
    startCountdown,
  });

  const handleFinish = () => {
    const session = finishWorkout();
    if (session) {
      router.replace({
        pathname: '/workout/summary' as any,
        params: buildActiveSummaryParams(session, exercise?.id),
      });
    }
  };

  if (isScreenLocked) {
    return (
      <LockedFocusScreen
        exerciseTitle={exerciseTitle}
        progress={progress}
        currentHeartRate={currentHeartRate}
        userAge={userAge}
        elapsedSeconds={elapsedSeconds}
        showDistanceCard={(isGpsSport || isIndoorStepSport) && targetType !== 'CALORIES'}
        currentDistanceKm={currentDistanceKm}
        currentCalories={currentCalories}
        onUnlock={toggleScreenLock}
      />
    );
  }

  const paceText = formatRunningPace(currentSpeedKmh, currentDistanceKm, elapsedSeconds);
  const cadenceText = formatRunningCadence(
    currentCadenceSpm,
    currentSteps,
    elapsedSeconds,
    currentSpeedKmh,
    dynamicStrideM
  );

  return (
    <ScreenWrapper statusBarStyle="dark" scrollable={false} className="bg-[#F2F4F7]">
      <View className="flex-1 justify-between bg-[#F2F4F7] px-4 pb-6">
        <ActiveTopBar exerciseTitle={exerciseTitle} onPressBack={() => setShowExitConfirm(true)} />

        <TargetProgressHeader progress={progress} theme="light" />

        {status !== 'COUNTDOWN' && currentHeartRate > 0 && (
          <LiveHeartRateZoneStrip bpm={currentHeartRate} userAge={userAge} theme="light" />
        )}

        <ActiveWorkoutDashboard
          status={status}
          countdownValue={countdownValue}
          isGpsSport={isGpsSport}
          isIndoorStepSport={isIndoorStepSport}
          isSetsSport={isSetsSport}
          currentCalories={currentCalories}
          currentHeartRate={currentHeartRate}
          currentSpeedKmh={currentSpeedKmh}
          currentSteps={currentSteps}
          elapsedSeconds={elapsedSeconds}
          currentDistanceKm={currentDistanceKm}
          dynamicStrideCm={dynamicStrideCm}
          paceText={paceText}
          cadenceText={cadenceText}
          isResting={isResting}
          restSecondsLeft={restSecondsLeft}
          currentSet={currentSet}
          completedSets={completedSets}
          targetType={targetType}
          targetValue={targetValue}
          progress={progress}
          onSkipRest={skipRest}
          onCompleteSet={() => completeSetAndRest(30)}
        />

        <ActiveControlsBar
          status={status}
          isScreenLocked={isScreenLocked}
          onToggleLock={toggleScreenLock}
          onPause={pauseWorkout}
          onResume={resumeWorkout}
          onFinish={handleFinish}
        />
      </View>

      <ConfirmExitModal
        visible={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        onMinimize={() => {
          setShowExitConfirm(false);
          router.back();
        }}
        onDiscardExit={() => {
          setShowExitConfirm(false);
          resetWorkout();
          router.back();
        }}
      />
    </ScreenWrapper>
  );
}
