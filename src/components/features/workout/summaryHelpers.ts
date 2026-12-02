import type { TFunction } from 'i18next';
import { decodePolyline } from '@/utils/polylineEncoder';
import {
  formatWorkoutDecimal,
  getExerciseName,
  getMonthShort,
  getWeekdayAbbr,
} from '@/services/workout/workoutI18n';
import type { GpsCoordinate, WorkoutSession } from '@/services/workout/workoutTypes';

export interface ResolvedSummaryFields {
  exerciseId: string;
  exerciseName: string;
  displayExerciseName: string;
  durationSeconds: number;
  caloriesBurned: number;
  totalCalories: number;
  avgHeartRate: number | undefined;
  totalSteps: number | undefined;
  completedSets: number | undefined;
  avgSpeedKmh: number | undefined;
  rawDistanceKm: number;
}

export function resolveSummaryFields(
  params: Record<string, string | string[] | undefined>,
  session: WorkoutSession | null | undefined,
  fallbackTitle: string
): ResolvedSummaryFields {
  const exerciseId = (params.exerciseId as string) || session?.exerciseId || '';
  const exerciseName = (params.exerciseName as string) || session?.exerciseName || fallbackTitle;
  const displayExerciseName = exerciseId
    ? getExerciseName({ id: exerciseId, name: exerciseName })
    : exerciseName;
  const durationSeconds = Number(params.durationSeconds) || session?.durationSeconds || 0;
  const caloriesBurned = Number(params.caloriesBurned) || session?.caloriesBurned || 0;
  const totalCalories = Number(params.totalCalories) || session?.totalCalories || caloriesBurned;

  return {
    exerciseId,
    exerciseName,
    displayExerciseName,
    durationSeconds,
    caloriesBurned,
    totalCalories,
    avgHeartRate: Number(params.avgHeartRate) || session?.avgHeartRate,
    totalSteps: Number(params.totalSteps) || session?.totalSteps,
    completedSets: Number(params.completedSets) || session?.completedSets,
    avgSpeedKmh: Number(params.avgSpeedKmh) || session?.avgSpeedKmh,
    rawDistanceKm: Number(params.distanceKm) || session?.distanceKm || 0,
  };
}

export function decodeEffectiveGpsTrack(
  gpsTrack: GpsCoordinate[] | undefined,
  encodedPolyline: string | undefined,
  startedAt: number | undefined
): GpsCoordinate[] | null {
  if (gpsTrack && gpsTrack.length >= 2) {
    return gpsTrack;
  }
  if (encodedPolyline && encodedPolyline.trim().length > 0) {
    const decoded = decodePolyline(encodedPolyline);
    if (decoded.length >= 2) {
      return decoded.map((coord, idx) => ({
        ...coord,
        timestamp: (startedAt || 0) + idx * 1000,
      }));
    }
  }
  return null;
}

export function calculateTrackDistanceKm(track: GpsCoordinate[] | null): number {
  if (!track || track.length < 2) return 0;
  let totalKm = 0;
  const earthRadiusKm = 6371;
  for (let i = 1; i < track.length; i++) {
    const p1 = track[i - 1];
    const p2 = track[i];
    const dLat = ((p2.latitude - p1.latitude) * Math.PI) / 180;
    const dLon = ((p2.longitude - p1.longitude) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((p1.latitude * Math.PI) / 180) *
        Math.cos((p2.latitude * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = earthRadiusKm * c;
    if (d > 0.0005 && d < 0.2) {
      totalKm += d;
    }
  }
  return totalKm;
}

const DISTANCE_SPORT_KEYWORDS = ['walk', 'run', 'treadmill', 'cycl', 'hik'];

export function isDistanceWorkout(
  session: WorkoutSession | null | undefined,
  exerciseId: string,
  effectiveGpsTrack: GpsCoordinate[] | null,
  resolvedDistanceKm: number
): boolean {
  if (session?.trackingType === 'DISTANCE_GPS' || session?.trackingType === 'INDOOR_STEP') {
    return true;
  }
  if (DISTANCE_SPORT_KEYWORDS.some((kw) => exerciseId.includes(kw))) {
    return true;
  }
  return Boolean(effectiveGpsTrack && effectiveGpsTrack.length >= 2) || resolvedDistanceKm > 0;
}

export function formatSummaryDuration(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatSummaryDate(timestamp: number, t: TFunction<'workout'>): string {
  const date = new Date(timestamp);
  const hrs = date.getHours().toString().padStart(2, '0');
  const mins = date.getMinutes().toString().padStart(2, '0');
  return t('date.dateTime', {
    weekday: getWeekdayAbbr(date.getDay()),
    day: date.getDate(),
    monthShort: getMonthShort(date.getMonth() + 1),
    year: date.getFullYear(),
    time: `${hrs}:${mins}`,
  });
}

export function buildSummaryShareMessage(params: {
  displayExerciseName: string;
  durationSeconds: number;
  isDistanceSport: boolean;
  resolvedDistanceKm: number;
  completedSets?: number;
  caloriesBurned: number;
  avgHeartRate?: number;
  t: TFunction<'workout'>;
}): string {
  const {
    displayExerciseName,
    durationSeconds,
    isDistanceSport,
    resolvedDistanceKm,
    completedSets,
    caloriesBurned,
    avgHeartRate,
    t,
  } = params;

  const lines = [
    `HealthSense — ${displayExerciseName}`,
    `${t('summary.totalTime')}: ${formatSummaryDuration(durationSeconds)}`,
  ];
  if (isDistanceSport && resolvedDistanceKm > 0) {
    lines.push(`${t('summary.distance')}: ${formatWorkoutDecimal(resolvedDistanceKm, 2)} km`);
  }
  if (completedSets && completedSets > 0) {
    lines.push(`${t('active.completedSets')}: ${completedSets} ${t('preWorkout.setsUnit')}`);
  }
  lines.push(`${t('summary.activeCalories')}: ${caloriesBurned} kcal`);
  if (avgHeartRate && avgHeartRate > 0) {
    lines.push(`${t('summary.avgHeartRate')}: ${avgHeartRate} bpm`);
  }
  return lines.join('\n');
}

export interface SummaryMetricCardItem {
  key: string;
  label: string;
  labelColorClass: string;
  value: string;
  unit?: string;
}

export function buildSummaryMetricCards(params: {
  isDistanceSport: boolean;
  resolvedDistanceKm: number;
  durationSeconds: number;
  caloriesBurned: number;
  totalCalories: number;
  avgHeartRate?: number;
  totalSteps?: number;
  completedSets?: number;
  avgSpeedKmh?: number;
  t: TFunction<'workout'>;
}): SummaryMetricCardItem[] {
  const {
    isDistanceSport,
    resolvedDistanceKm,
    durationSeconds,
    caloriesBurned,
    totalCalories,
    avgHeartRate,
    totalSteps,
    completedSets,
    avgSpeedKmh,
    t,
  } = params;

  const cards: SummaryMetricCardItem[] = [];
  if (isDistanceSport) {
    cards.push({
      key: 'distance',
      label: t('summary.distance'),
      labelColorClass: 'text-emerald-500',
      value: formatWorkoutDecimal(resolvedDistanceKm, 2),
      unit: 'km',
    });
  }
  cards.push(
    {
      key: 'duration',
      label: t('summary.totalTime'),
      labelColorClass: 'text-cyan-500',
      value: formatSummaryDuration(durationSeconds),
    },
    {
      key: 'activeCalories',
      label: t('summary.activeCalories'),
      labelColorClass: 'text-purple-400',
      value: String(caloriesBurned),
      unit: 'kcal',
    },
    {
      key: 'totalCalories',
      label: t('summary.totalCalories'),
      labelColorClass: 'text-purple-400',
      value: String(totalCalories),
      unit: 'kcal',
    }
  );
  if (avgHeartRate && avgHeartRate > 0) {
    cards.push({
      key: 'avgHeartRate',
      label: t('summary.avgHeartRate'),
      labelColorClass: 'text-rose-500',
      value: String(avgHeartRate),
      unit: 'bpm',
    });
  }
  if (totalSteps && totalSteps > 0) {
    cards.push({
      key: 'steps',
      label: t('active.steps'),
      labelColorClass: 'text-amber-500',
      value: String(totalSteps),
      unit: t('common:units.steps'),
    });
  }
  if (completedSets && completedSets > 0) {
    cards.push({
      key: 'sets',
      label: t('active.completedSets'),
      labelColorClass: 'text-emerald-600',
      value: String(completedSets),
      unit: t('preWorkout.setsUnit'),
    });
  }
  if (avgSpeedKmh && avgSpeedKmh > 0) {
    cards.push({
      key: 'speed',
      label: t('active.speed'),
      labelColorClass: 'text-indigo-500',
      value: formatWorkoutDecimal(avgSpeedKmh, 1),
      unit: 'km/h',
    });
  }
  return cards;
}
