import type { TFunction } from 'i18next';
import { formatWorkoutDecimal } from '@/services/workout/workoutI18n';
import type {
  Exercise,
  WorkoutSession,
  WorkoutTargetType,
} from '@/services/workout/workoutTypes';

export interface TargetProgressState {
  hasTarget: boolean;
  isGoalReached: boolean;
  targetProgressPercent: number;
  targetHeaderText: string;
}

const NON_STEP_GPS_EXERCISES = new Set(['cycling', 'open_water_swimming', 'skiing']);

export function isStepTrackedExercise(exercise: Exercise | null): boolean {
  if (!exercise) return false;
  if (exercise.trackingType === 'INDOOR_STEP') return true;
  return exercise.trackingType === 'DISTANCE_GPS' && !NON_STEP_GPS_EXERCISES.has(exercise.id);
}

export function formatActiveDuration(totalSecs: number): string {
  const hours = Math.floor(totalSecs / 3600);
  const minutes = Math.floor((totalSecs % 3600) / 60);
  const seconds = totalSecs % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function computeTargetProgress(params: {
  targetType: WorkoutTargetType;
  targetValue: number;
  currentDistanceKm: number;
  elapsedSeconds: number;
  currentCalories: number;
  completedSets: number;
  t: TFunction<'workout'>;
}): TargetProgressState {
  const {
    targetType,
    targetValue,
    currentDistanceKm,
    elapsedSeconds,
    currentCalories,
    completedSets,
    t,
  } = params;

  const hasTarget =
    (targetType === 'TIME' ||
      targetType === 'CALORIES' ||
      targetType === 'DISTANCE' ||
      targetType === 'SETS') &&
    targetValue > 0;

  if (!hasTarget) {
    return { hasTarget: false, isGoalReached: false, targetProgressPercent: 0, targetHeaderText: '' };
  }

  if (targetType === 'DISTANCE') {
    const remainingKm = Math.max(0, targetValue - currentDistanceKm);
    return {
      hasTarget: true,
      isGoalReached: currentDistanceKm >= targetValue,
      targetProgressPercent: Math.min(100, Math.max(0, (currentDistanceKm / targetValue) * 100)),
      targetHeaderText: t('active.remainingDistance', {
        value: formatWorkoutDecimal(remainingKm, 2),
      }),
    };
  }

  if (targetType === 'TIME') {
    const remainingSecs = Math.max(0, targetValue - elapsedSeconds);
    const mins = Math.floor(remainingSecs / 60);
    const secs = remainingSecs % 60;
    const formattedRemaining = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    return {
      hasTarget: true,
      isGoalReached: elapsedSeconds >= targetValue,
      targetProgressPercent: Math.min(100, Math.max(0, (elapsedSeconds / targetValue) * 100)),
      targetHeaderText: t('active.remainingTime', { value: formattedRemaining }),
    };
  }

  if (targetType === 'CALORIES') {
    const remainingCal = Math.max(0, Math.round(targetValue - currentCalories));
    return {
      hasTarget: true,
      isGoalReached: currentCalories >= targetValue,
      targetProgressPercent: Math.min(100, Math.max(0, (currentCalories / targetValue) * 100)),
      targetHeaderText: t('active.remainingCalories', { value: remainingCal }),
    };
  }

  const remainingSets = Math.max(0, Math.round(targetValue - completedSets));
  return {
    hasTarget: true,
    isGoalReached: completedSets >= targetValue,
    targetProgressPercent: Math.min(100, Math.max(0, (completedSets / targetValue) * 100)),
    targetHeaderText: t('active.remainingSets', { value: remainingSets }),
  };
}

export function formatRunningPace(
  currentSpeedKmh: number,
  currentDistanceKm: number,
  elapsedSeconds: number
): string {
  let paceSeconds = 0;
  if (currentSpeedKmh >= 0.4) {
    paceSeconds = Math.round(3600 / currentSpeedKmh);
  } else if (currentDistanceKm > 0.002 && elapsedSeconds > 2) {
    paceSeconds = Math.round(elapsedSeconds / currentDistanceKm);
  }

  if (paceSeconds <= 0 || paceSeconds > 7200) return '--';
  const m = Math.floor(paceSeconds / 60);
  const s = Math.floor(paceSeconds % 60);
  return `${m}'${s.toString().padStart(2, '0')}"`;
}

export function formatRunningCadence(
  currentCadenceSpm: number,
  currentSteps: number,
  elapsedSeconds: number,
  currentSpeedKmh: number,
  dynamicStrideM: number
): string {
  if (currentCadenceSpm >= 20 && currentCadenceSpm <= 260) {
    return `${currentCadenceSpm}`;
  }
  if (elapsedSeconds >= 2 && currentSteps > 0) {
    const avgSpm = Math.round((currentSteps / elapsedSeconds) * 60);
    if (avgSpm >= 20 && avgSpm <= 260) return `${avgSpm}`;
  }
  if (currentSpeedKmh >= 0.8) {
    const speedMs = currentSpeedKmh / 3.6;
    const spm = Math.round((speedMs / Math.max(dynamicStrideM, 0.45)) * 60);
    if (spm >= 20 && spm <= 260) return `${spm}`;
  }
  return '--';
}

export function buildActiveSummaryParams(session: WorkoutSession, fallbackExerciseId?: string) {
  return {
    sessionId: session.id,
    exerciseId: session.exerciseId || fallbackExerciseId || '',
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
