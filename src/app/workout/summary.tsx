import React, { useState, useRef, useMemo, useEffect } from 'react';
import { View, Text, ScrollView, Share, TextInput } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { HeartRateZoneSummaryCard } from '@/components/features/workout/HeartRateZoneCard';
import { getSportThemeConfig } from '@/components/features/workout/sportThemeConfig';
import { useWorkoutEngineStore } from '@/services/workout/workoutEngineStore';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import {
  buildSummaryShareMessage,
  calculateTrackDistanceKm,
  decodeEffectiveGpsTrack,
  isDistanceWorkout,
  resolveSummaryFields,
} from '@/components/features/workout/summaryHelpers';
import {
  SummaryHeroBanner,
  SummaryMetricsGrid,
  SummaryNoteCard,
  SummaryRouteMapCard,
} from '@/components/features/workout/WorkoutSummarySections';

export default function WorkoutSummaryScreen() {
  const router = useRouter();
  const { t } = useTranslation('workout');
  const params = useLocalSearchParams();
  const lastSession = useWorkoutEngineStore((state) => state.lastCompletedSession);
  const sessions = useWorkoutCatalogStore((state) => state.sessions);
  const saveSession = useWorkoutCatalogStore((state) => state.saveSession);

  const sessionId = params.sessionId as string | undefined;
  const session = sessionId
    ? sessions.find((s) => s.id === sessionId)
    : lastSession;

  const fields = resolveSummaryFields(params, session, t('common.workout'));
  const [startedAt] = useState(
    () => Number(params.startedAt) || session?.startedAt || Date.now()
  );
  const [note, setNote] = useState<string>(session?.note || (params.note as string) || '');
  const [isSaved, setIsSaved] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const sessionGpsTrack = session?.gpsTrack;
  const sessionEncodedPolyline = session?.encodedPolyline;
  const sessionStartedAt = session?.startedAt;

  const effectiveGpsTrack = useMemo(
    () => decodeEffectiveGpsTrack(sessionGpsTrack, sessionEncodedPolyline, sessionStartedAt),
    [sessionGpsTrack, sessionEncodedPolyline, sessionStartedAt]
  );
  const calculatedTrackDistanceKm = useMemo(
    () => calculateTrackDistanceKm(effectiveGpsTrack),
    [effectiveGpsTrack]
  );

  const resolvedDistanceKm =
    fields.rawDistanceKm > 0 ? fields.rawDistanceKm : calculatedTrackDistanceKm;
  const isDistanceSport = isDistanceWorkout(
    session,
    fields.exerciseId,
    effectiveGpsTrack,
    resolvedDistanceKm
  );

  useEffect(() => {
    const missingDistance = !session?.distanceKm || session.distanceKm <= 0;
    if (session && missingDistance && calculatedTrackDistanceKm > 0) {
      saveSession({
        ...session,
        distanceKm: Math.round(calculatedTrackDistanceKm * 100) / 100,
      });
    }
  }, [session, calculatedTrackDistanceKm, saveSession]);

  const themeConfig = getSportThemeConfig(fields.exerciseId, fields.exerciseName);

  const handleNoteBlur = () => {
    if (!session || note === (session.note || '')) return;
    saveSession({ ...session, note });
    setIsSaved(true);
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/workout' as any);
    }
  };

  const handleShare = () => {
    const message = buildSummaryShareMessage({
      displayExerciseName: fields.displayExerciseName,
      durationSeconds: fields.durationSeconds,
      isDistanceSport,
      resolvedDistanceKm,
      completedSets: fields.completedSets,
      caloriesBurned: fields.caloriesBurned,
      avgHeartRate: fields.avgHeartRate,
      t,
    });
    void Share.share({ message }).catch(() => {});
  };

  return (
    <ScreenWrapper statusBarStyle="light">
      <View style={{ flex: 1, backgroundColor: themeConfig.bgColor }}>
        <ScrollView
          style={{ backgroundColor: themeConfig.bgColor, flex: 1 }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1 }}
        >
          <SummaryHeroBanner
            exerciseId={fields.exerciseId}
            exerciseName={fields.exerciseName}
            displayExerciseName={fields.displayExerciseName}
            isDistanceSport={isDistanceSport}
            resolvedDistanceKm={resolvedDistanceKm}
            durationSeconds={fields.durationSeconds}
            startedAt={startedAt}
            canEditNote={Boolean(session)}
            onBack={handleBack}
            onShare={handleShare}
            onFocusNote={() => inputRef.current?.focus()}
          />

          <View
            className="bg-white rounded-t-[36px] p-6 flex-1 shadow-2xl"
            style={{ minHeight: 460 }}
          >
            <Text className="text-slate-900 text-lg font-bold mb-4">{t('summary.details')}</Text>

            {effectiveGpsTrack && (
              <SummaryRouteMapCard
                gpsTrack={effectiveGpsTrack}
                isDistanceSport={isDistanceSport}
                resolvedDistanceKm={resolvedDistanceKm}
                avgSpeedKmh={session?.avgSpeedKmh}
              />
            )}

            <SummaryMetricsGrid
              isDistanceSport={isDistanceSport}
              resolvedDistanceKm={resolvedDistanceKm}
              durationSeconds={fields.durationSeconds}
              caloriesBurned={fields.caloriesBurned}
              totalCalories={fields.totalCalories}
              avgHeartRate={fields.avgHeartRate}
              totalSteps={fields.totalSteps}
              completedSets={fields.completedSets}
              avgSpeedKmh={fields.avgSpeedKmh}
            />

            <HeartRateZoneSummaryCard
              hrZoneSeconds={session?.hrZoneSeconds}
              maxHeartRate={session?.maxHeartRate}
              maxHrUsed={session?.maxHrUsed}
            />

            <SummaryNoteCard
              inputRef={inputRef}
              note={note}
              isSaved={isSaved}
              editable={Boolean(session)}
              onChangeText={(text) => {
                setNote(text);
                setIsSaved(false);
              }}
              onBlur={handleNoteBlur}
            />
          </View>
        </ScrollView>
      </View>
    </ScreenWrapper>
  );
}
