import React from 'react';
import { View, Text, Pressable, TextInput } from 'react-native';
import { ArrowLeft, Share2, Pencil, FileText, Check, MapPin } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { SportSummaryHeaderGraphic } from '@/components/features/workout/SportSummaryHeaderGraphic';
import { SportMapView } from '@/components/features/workout/SportMapView';
import { formatWorkoutDecimal } from '@/services/workout/workoutI18n';
import type { GpsCoordinate } from '@/services/workout/workoutTypes';
import {
  buildSummaryMetricCards,
  formatSummaryDate,
  formatSummaryDuration,
} from './summaryHelpers';

interface SummaryHeroBannerProps {
  exerciseId: string;
  exerciseName: string;
  displayExerciseName: string;
  isDistanceSport: boolean;
  resolvedDistanceKm: number;
  durationSeconds: number;
  startedAt: number;
  canEditNote: boolean;
  onBack: () => void;
  onShare: () => void;
  onFocusNote: () => void;
}

export function SummaryHeroBanner({
  exerciseId,
  exerciseName,
  displayExerciseName,
  isDistanceSport,
  resolvedDistanceKm,
  durationSeconds,
  startedAt,
  canEditNote,
  onBack,
  onShare,
  onFocusNote,
}: SummaryHeroBannerProps) {
  const { t } = useTranslation('workout');
  const showDistanceHero = isDistanceSport && resolvedDistanceKm > 0;
  const formattedDuration = formatSummaryDuration(durationSeconds);
  const formattedDate = formatSummaryDate(startedAt, t);

  return (
    <View className="px-5 pt-3 pb-8 relative">
      <View className="flex-row items-center justify-between mb-8">
        <Pressable
          onPress={onBack}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
          hitSlop={8}
        >
          <ArrowLeft color="#FFFFFF" size={24} />
        </Pressable>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={onShare}
            className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
            hitSlop={6}
          >
            <Share2 color="#FFFFFF" size={20} />
          </Pressable>
          {canEditNote && (
            <Pressable
              onPress={onFocusNote}
              className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
              hitSlop={6}
            >
              <Pencil color="#FFFFFF" size={20} />
            </Pressable>
          )}
        </View>
      </View>

      <View className="absolute right-5 top-12 opacity-95">
        <SportSummaryHeaderGraphic exerciseId={exerciseId} exerciseName={exerciseName} />
      </View>

      <View className="pr-28">
        <Text className="text-white text-base font-medium">{displayExerciseName}</Text>
        {showDistanceHero ? (
          <>
            <View className="flex-row items-baseline mt-1">
              <Text className="text-white text-5xl font-extrabold tracking-tight">
                {formatWorkoutDecimal(resolvedDistanceKm, 2)}
              </Text>
              <Text className="text-white/90 text-2xl font-bold ml-2">km</Text>
            </View>
            <Text className="text-white/80 text-xs font-normal mt-2">
              {formattedDuration} • {formattedDate}
            </Text>
          </>
        ) : (
          <>
            <Text className="text-white text-5xl font-extrabold mt-1 tracking-tight">
              {formattedDuration}
            </Text>
            <Text className="text-white/80 text-xs font-normal mt-2">{formattedDate}</Text>
          </>
        )}
      </View>
    </View>
  );
}

interface SummaryRouteMapCardProps {
  gpsTrack: GpsCoordinate[];
  isDistanceSport: boolean;
  resolvedDistanceKm: number;
  avgSpeedKmh?: number;
}

export function SummaryRouteMapCard({
  gpsTrack,
  isDistanceSport,
  resolvedDistanceKm,
  avgSpeedKmh,
}: SummaryRouteMapCardProps) {
  const { t } = useTranslation('workout');
  const hasAvgSpeed = typeof avgSpeedKmh === 'number' && avgSpeedKmh > 0;

  return (
    <View className="mb-5 bg-white border border-slate-200/90 rounded-3xl overflow-hidden shadow-sm">
      <View className="px-4 py-3 flex-row items-center justify-between bg-slate-50 border-b border-slate-100">
        <View className="flex-row items-center gap-2">
          <View className="w-7 h-7 rounded-lg bg-emerald-100 items-center justify-center">
            <MapPin color="#059669" size={16} />
          </View>
          <View>
            <Text className="text-xs font-bold text-slate-800">{t('map.routeMap')}</Text>
            <Text className="text-[10px] text-slate-500 font-medium">
              {t('map.routePointsCount', { count: gpsTrack.length })}
            </Text>
          </View>
        </View>

        {isDistanceSport && (
          <View className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/70">
            <Text className="text-xs font-bold text-emerald-700">
              {formatWorkoutDecimal(resolvedDistanceKm, 2)} km
            </Text>
          </View>
        )}
      </View>

      <SportMapView
        gpsTrack={gpsTrack}
        height={260}
        showPolyline
        showUserLocation={false}
        showStartFinishMarkers
        fitBoundsOnMount
      />

      <View className="p-3.5 bg-white flex-row items-center justify-between border-t border-slate-100">
        <View className="flex-row items-center gap-4">
          <View className="flex-row items-center gap-1.5">
            <View className="w-2.5 h-2.5 rounded-full bg-[#10B981] border border-white shadow-xs" />
            <Text className="text-[11px] font-semibold text-slate-600">{t('map.startPoint')}</Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <View className="w-2.5 h-2.5 rounded-full bg-[#EF4444] border border-white shadow-xs" />
            <Text className="text-[11px] font-semibold text-slate-600">
              {t('map.finishPoint')}
            </Text>
          </View>
        </View>

        {hasAvgSpeed && (
          <Text className="text-[11px] font-bold text-slate-700">
            {formatWorkoutDecimal(avgSpeedKmh, 1)} km/h
          </Text>
        )}
      </View>
    </View>
  );
}

interface SummaryMetricsGridProps {
  isDistanceSport: boolean;
  resolvedDistanceKm: number;
  durationSeconds: number;
  caloriesBurned: number;
  totalCalories: number;
  avgHeartRate?: number;
  totalSteps?: number;
  completedSets?: number;
  avgSpeedKmh?: number;
}

export function SummaryMetricsGrid(props: SummaryMetricsGridProps) {
  const { t } = useTranslation('workout');
  const cards = buildSummaryMetricCards({ ...props, t });

  return (
    <View className="flex-row flex-wrap justify-between gap-y-3.5 mb-4">
      {cards.map((card) => (
        <View
          key={card.key}
          className="w-[48%] bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm"
        >
          <Text className={`${card.labelColorClass} font-semibold text-xs mb-1.5`}>
            {card.label}
          </Text>
          <Text className="text-slate-900 font-bold text-2xl tracking-tight">
            {card.value}
            {card.unit ? (
              <>
                {' '}
                <Text className="text-base font-normal text-slate-700">{card.unit}</Text>
              </>
            ) : null}
          </Text>
        </View>
      ))}
    </View>
  );
}

interface SummaryNoteCardProps {
  inputRef: React.RefObject<TextInput | null>;
  note: string;
  isSaved: boolean;
  editable: boolean;
  onChangeText: (text: string) => void;
  onBlur: () => void;
}

export function SummaryNoteCard({
  inputRef,
  note,
  isSaved,
  editable,
  onChangeText,
  onBlur,
}: SummaryNoteCardProps) {
  const { t } = useTranslation('workout');

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      className="flex-row items-start gap-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 mt-2 shadow-sm active:opacity-90"
    >
      <View className="pt-0.5">
        <FileText color="#94A3B8" size={20} />
      </View>
      <TextInput
        ref={inputRef}
        value={note}
        onChangeText={onChangeText}
        onBlur={onBlur}
        editable={editable}
        placeholder={t('summary.notePlaceholder')}
        placeholderTextColor="#94A3B8"
        multiline
        className="flex-1 text-slate-800 font-medium text-sm p-0 m-0 leading-5"
        style={{ minHeight: 24, textAlignVertical: 'top' }}
      />
      {note.trim().length > 0 && isSaved && (
        <View className="pt-0.5">
          <Check color="#10B981" size={18} strokeWidth={2.5} />
        </View>
      )}
    </Pressable>
  );
}
