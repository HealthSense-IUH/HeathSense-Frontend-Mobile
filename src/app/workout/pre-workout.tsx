import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { safeRouter } from '@/utils/safeNavigation';
import {
  ArrowLeft,
  Headphones,
  Music,
  MoreVertical,
  ChevronDown,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { SportMapView } from '@/components/features/workout/SportMapView';
import { SportIllustration } from '@/components/features/workout/SportIllustration';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { useWorkoutEngineStore } from '@/services/workout/workoutEngineStore';
import type { WorkoutTargetType } from '@/services/workout/workoutTypes';
import { getExerciseName } from '@/services/workout/workoutI18n';
import { THEME } from '@/constants/theme';
import {
  computeTargetFinalValue,
  getTargetDropdownLabel,
  type TargetValuesState,
} from '@/components/features/workout/preWorkoutHelpers';
import {
  PauseOnTargetToggle,
  TargetSelectionModal,
  TargetWheelSelector,
} from '@/components/features/workout/PreWorkoutTargetControls';

interface TargetHandlers {
  onChangeWholeKm: (val: number) => void;
  onChangeDecimalKm: (val: number) => void;
  onChangeCalorie: (val: number) => void;
  onChangeHours: (val: number) => void;
  onChangeMinutes: (val: number) => void;
  onChangeSeconds: (val: number) => void;
  onChangeSets: (val: number) => void;
}

interface PreWorkoutBodyProps {
  targetType: WorkoutTargetType;
  dropdownLabel: string;
  targetValues: TargetValuesState;
  handlers: TargetHandlers;
  pauseOnTarget: boolean;
  startLabel: string;
  onOpenDropdown: () => void;
  onChangePauseOnTarget: (next: boolean) => void;
  onStart: () => void;
}

function GpsPreWorkoutBody({
  targetType,
  dropdownLabel,
  targetValues,
  handlers,
  pauseOnTarget,
  startLabel,
  onOpenDropdown,
  onChangePauseOnTarget,
  onStart,
}: PreWorkoutBodyProps) {
  return (
    <View className="flex-1 bg-[#F2F4F7] justify-between">
      <View className="flex-1 w-full relative">
        <SportMapView status="detected" height="100%" />
      </View>

      <View className="px-4 pb-6 pt-2 bg-[#F2F4F7]">
        <View
          className="bg-white rounded-[32px] p-5 border border-slate-100/90 shadow-sm mb-4 justify-between"
          style={{
            minHeight: targetType === 'NONE' ? 140 : 210,
            boxShadow: '0px 4px 14px rgba(15, 23, 42, 0.06)',
          }}
        >
          <Pressable
            onPress={onOpenDropdown}
            className="flex-row items-center justify-center gap-1.5 self-center py-1.5 px-3 mb-2 active:opacity-70"
          >
            <Text className="text-slate-900 text-base font-semibold">{dropdownLabel}</Text>
            <ChevronDown color="#0F172A" size={18} strokeWidth={2.4} />
          </Pressable>

          <TargetWheelSelector
            variant="gps"
            targetType={targetType}
            values={targetValues}
            {...handlers}
          />

          {targetType !== 'NONE' && (
            <PauseOnTargetToggle
              value={pauseOnTarget}
              onChange={onChangePauseOnTarget}
              compact
            />
          )}
        </View>

        <Pressable
          onPress={onStart}
          className="w-full py-4 rounded-full bg-[#E2E8F0] items-center justify-center active:bg-slate-300 shadow-xs"
        >
          <Text className="text-slate-950 font-bold text-base tracking-wide">{startLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function StandardPreWorkoutBody({
  targetType,
  dropdownLabel,
  targetValues,
  handlers,
  pauseOnTarget,
  startLabel,
  onOpenDropdown,
  onChangePauseOnTarget,
  onStart,
}: PreWorkoutBodyProps) {
  return (
    <View className="flex-1 justify-between px-4 pb-6 bg-[#F2F4F7]">
      <View
        className="bg-white rounded-[32px] p-5 border border-slate-100 shadow-sm flex-1 justify-between mb-4 mt-1"
        style={{ boxShadow: '0px 4px 12px rgba(15, 23, 42, 0.04)' }}
      >
        <View className="w-full">
          <SportIllustration />
        </View>

        <View className="items-center justify-center py-2 flex-1">
          <Pressable
            onPress={onOpenDropdown}
            className="flex-row items-center justify-center gap-2 py-2 px-4 rounded-full bg-slate-50 border border-slate-200/80 mb-2 active:bg-slate-100"
          >
            <Text className="text-slate-900 text-base font-semibold">{dropdownLabel}</Text>
            <ChevronDown color="#334155" size={18} strokeWidth={2.4} />
          </Pressable>

          <TargetWheelSelector
            variant="standard"
            targetType={targetType}
            values={targetValues}
            {...handlers}
          />
        </View>

        {targetType !== 'NONE' ? (
          <PauseOnTargetToggle value={pauseOnTarget} onChange={onChangePauseOnTarget} />
        ) : (
          <View className="h-4" />
        )}
      </View>

      <Pressable
        onPress={onStart}
        className="w-full py-4 rounded-full bg-slate-200/90 items-center justify-center active:bg-slate-300 shadow-sm"
      >
        <Text className="text-slate-950 font-bold text-base tracking-wide">{startLabel}</Text>
      </Pressable>
    </View>
  );
}

export default function PreWorkoutScreen() {
  const { t } = useTranslation('workout');
  const insets = useSafeAreaInsets();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();

  const exercises = useWorkoutCatalogStore((state) => state.exercises);
  const exercise = exercises.find((e) => e.id === exerciseId) || exercises[0];
  const setupWorkout = useWorkoutEngineStore((state) => state.setupWorkout);

  const [targetType, setTargetType] = useState<WorkoutTargetType>('NONE');
  const [showDropdown, setShowDropdown] = useState(false);
  const [pauseOnTarget, setPauseOnTarget] = useState(false);

  const [wholeKm, setWholeKm] = useState<number>(1);
  const [decimalKm, setDecimalKm] = useState<number>(0);
  const [calorieValue, setCalorieValue] = useState<number>(300);
  const [hours, setHours] = useState<number>(0);
  const [minutes, setMinutes] = useState<number>(30);
  const [seconds, setSeconds] = useState<number>(0);
  const [setsValue, setSetsValue] = useState<number>(() =>
    exercise?.defaultTargetType === 'SETS' && exercise?.defaultTargetValue
      ? exercise.defaultTargetValue
      : 3
  );

  const isGpsSport = exercise?.trackingType === 'DISTANCE_GPS';
  const isSetsSport = exercise?.trackingType === 'SETS_REST';
  const canUseDistance = isGpsSport || exercise?.trackingType === 'INDOOR_STEP';

  const targetValues: TargetValuesState = {
    wholeKm,
    decimalKm,
    calorieValue,
    hours,
    minutes,
    seconds,
    setsValue,
  };

  const targetHandlers: TargetHandlers = {
    onChangeWholeKm: setWholeKm,
    onChangeDecimalKm: setDecimalKm,
    onChangeCalorie: setCalorieValue,
    onChangeHours: setHours,
    onChangeMinutes: setMinutes,
    onChangeSeconds: setSeconds,
    onChangeSets: setSetsValue,
  };

  const handleStart = () => {
    const finalValue = computeTargetFinalValue(targetType, targetValues);
    setupWorkout(exercise, targetType, finalValue, undefined, pauseOnTarget);
    safeRouter.navigate('/workout/active');
  };

  const bodyProps: PreWorkoutBodyProps = {
    targetType,
    dropdownLabel: getTargetDropdownLabel(targetType, t),
    targetValues,
    handlers: targetHandlers,
    pauseOnTarget,
    startLabel: t('preWorkout.start'),
    onOpenDropdown: () => setShowDropdown(true),
    onChangePauseOnTarget: setPauseOnTarget,
    onStart: handleStart,
  };

  return (
    <ScreenWrapper
      title={exercise ? getExerciseName(exercise) : t('common.workout')}
      statusBarStyle="dark"
      scrollable={false}
      className="bg-[#F2F4F7]"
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
        <View className="flex-row items-center gap-1">
          <Pressable className="w-10 h-10 rounded-full items-center justify-center active:opacity-70" hitSlop={6}>
            <Headphones color={THEME.colors.textPrimary} size={20} />
          </Pressable>
          <Pressable className="w-10 h-10 rounded-full items-center justify-center active:opacity-70" hitSlop={6}>
            <Music color={THEME.colors.textPrimary} size={20} />
          </Pressable>
          <Pressable className="w-10 h-10 rounded-full items-center justify-center active:opacity-70" hitSlop={6}>
            <MoreVertical color={THEME.colors.textPrimary} size={20} />
          </Pressable>
        </View>
      }
    >
      {isGpsSport ? (
        <GpsPreWorkoutBody {...bodyProps} />
      ) : (
        <StandardPreWorkoutBody {...bodyProps} />
      )}

      <TargetSelectionModal
        visible={showDropdown}
        bottomInset={insets.bottom}
        selectedTarget={targetType}
        canUseDistance={canUseDistance}
        isSetsSport={isSetsSport}
        onSelect={setTargetType}
        onClose={() => setShowDropdown(false)}
      />
    </ScreenWrapper>
  );
}
