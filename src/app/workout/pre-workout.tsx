import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  Switch,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { safeRouter } from '@/utils/safeNavigation';
import {
  ArrowLeft,
  Headphones,
  Music,
  MoreVertical,
  ChevronDown,
  Check,
} from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { SportMapView } from '@/components/features/workout/SportMapView';
import { SportIllustration } from '@/components/features/workout/SportIllustration';
import { WheelPicker, WheelPickerItem } from '@/components/ui/WheelPicker';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { useWorkoutEngineStore } from '@/services/workout/workoutEngineStore';
import { WorkoutTargetType } from '@/services/workout/workoutTypes';
import { getExerciseName } from '@/services/workout/workoutI18n';
import { THEME } from '@/constants/theme';
import { useTranslation } from 'react-i18next';

export default function PreWorkoutScreen() {
  const { t } = useTranslation('workout');
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();

  const exercises = useWorkoutCatalogStore((state) => state.exercises);
  const exercise = exercises.find((e) => e.id === exerciseId) || exercises[0];

  const setupWorkout = useWorkoutEngineStore((state) => state.setupWorkout);

  // Target mode state
  const [targetType, setTargetType] = useState<WorkoutTargetType>('NONE');
  const [showDropdown, setShowDropdown] = useState(false);
  const [pauseOnTarget, setPauseOnTarget] = useState(false);

  // Distance target values (default 1.00 km - Image 3 Specs)
  const [wholeKm, setWholeKm] = useState<number>(1);
  const [decimalKm, setDecimalKm] = useState<number>(0);

  // Calorie target value (default 300 kcal)
  const [calorieValue, setCalorieValue] = useState<number>(300);

  // Time target values (default 00:30:00)
  const [hours, setHours] = useState<number>(0);
  const [minutes, setMinutes] = useState<number>(30);
  const [seconds, setSeconds] = useState<number>(0);

  // Sets target value (for SETS_REST exercises)
  const [setsValue, setSetsValue] = useState<number>(
    exercise?.defaultTargetType === 'SETS' && exercise?.defaultTargetValue
      ? exercise.defaultTargetValue
      : 3
  );

  const isGpsSport = exercise?.trackingType === 'DISTANCE_GPS';
  const isSetsSport = exercise?.trackingType === 'SETS_REST';

  // Target title dropdown text
  const getDropdownLabel = () => {
    switch (targetType) {
      case 'DISTANCE':
        return t('preWorkout.target.distance');
      case 'TIME':
        return t('preWorkout.target.time');
      case 'CALORIES':
        return t('preWorkout.target.calories');
      case 'SETS':
        return t('preWorkout.target.sets');
      case 'NONE':
      default:
        return t('preWorkout.target.none');
    }
  };

  // Precomputed datasets for WheelPickers
  const wholeKmData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 100 }, (_, i) => ({
      label: String(i),
      value: i,
    }));
  }, []);

  const decimalKmData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 100 }, (_, i) => ({
      label: i.toString().padStart(2, '0'),
      value: i,
    }));
  }, []);

  const calorieData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 1951 }, (_, i) => {
      const val = 50 + i;
      return { label: String(val), value: val };
    });
  }, []);

  const hoursData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 24 }, (_, i) => ({
      label: i.toString().padStart(2, '0'),
      value: i,
    }));
  }, []);

  const minutesData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 60 }, (_, i) => ({
      label: i.toString().padStart(2, '0'),
      value: i,
    }));
  }, []);

  const secondsData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 60 }, (_, i) => ({
      label: i.toString().padStart(2, '0'),
      value: i,
    }));
  }, []);

  const setsData: WheelPickerItem[] = useMemo(() => {
    return Array.from({ length: 20 }, (_, i) => ({
      label: String(i + 1),
      value: i + 1,
    }));
  }, []);

  const handleStart = () => {
    let finalValue = 0;
    if (targetType === 'DISTANCE') {
      finalValue = wholeKm + decimalKm / 100;
    } else if (targetType === 'TIME') {
      finalValue = hours * 3600 + minutes * 60 + seconds;
    } else if (targetType === 'CALORIES') {
      finalValue = calorieValue;
    } else if (targetType === 'SETS') {
      finalValue = setsValue;
    }

    setupWorkout(exercise, targetType, finalValue, undefined, pauseOnTarget);
    safeRouter.navigate('/workout/active');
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
        /* ========================================================================= */
        /* GPS MAP WORKOUT PRE-SCREEN (Exact User Screenshots 1, 2, 3)               */
        /* ========================================================================= */
        <View className="flex-1 bg-[#F2F4F7] justify-between">
          {/* Top Half: Light Google Maps Vector Container (~58% height) */}
          <View className="flex-1 w-full relative">
            <SportMapView status="detected" height="100%" />
          </View>

          {/* Bottom Half: Target Selection Card & Start Button */}
          <View className="px-4 pb-6 pt-2 bg-[#F2F4F7]">
            {/* White Target Card with Rounded Top/Corners */}
            <View
              className="bg-white rounded-[32px] p-5 border border-slate-100/90 shadow-sm mb-4 justify-between"
              style={{
                minHeight: targetType === 'NONE' ? 140 : 210,
                shadowColor: 'rgba(15, 23, 42, 0.06)',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 1,
                shadowRadius: 14,
                elevation: 3,
              }}
            >
              {/* Target Dropdown Button */}
              <Pressable
                onPress={() => setShowDropdown(true)}
                className="flex-row items-center justify-center gap-1.5 self-center py-1.5 px-3 mb-2 active:opacity-70"
              >
                <Text className="text-slate-900 text-base font-semibold">
                  {getDropdownLabel()}
                </Text>
                <ChevronDown color="#0F172A" size={18} strokeWidth={2.4} />
              </Pressable>

              {/* STATE 1: KHÔNG CÓ MỤC TIÊU (Screenshot 1) */}
              {targetType === 'NONE' && (
                <View className="items-center justify-center py-4 px-6">
                  <Text className="text-slate-400 text-sm font-normal text-center leading-relaxed">
                    {t('preWorkout.noTargetHint')}
                  </Text>
                </View>
              )}

              {/* STATE 2: MỤC TIÊU QUÃNG ĐƯỜNG (Screenshot 3 - KM , 00 km) */}
              {targetType === 'DISTANCE' && (
                <View className="items-center justify-center w-full py-1">
                  <View className="flex-row items-center justify-center">
                    {/* Whole KM Column */}
                    <WheelPicker
                      data={wholeKmData}
                      selectedValue={wholeKm}
                      onValueChange={setWholeKm}
                      itemHeight={46}
                      width={64}
                      fontSize={34}
                    />

                    {/* Decimal separator (locale-specific) */}
                    <Text className="text-3xl font-extrabold text-slate-900 mx-2 -mt-1">
                      {t('common.decimalSeparator')}
                    </Text>

                    {/* Decimal KM Column (00-99) */}
                    <WheelPicker
                      data={decimalKmData}
                      selectedValue={decimalKm}
                      onValueChange={setDecimalKm}
                      itemHeight={46}
                      width={64}
                      fontSize={34}
                    />

                    {/* Unit 'km' on the right */}
                    <Text className="text-base font-bold text-slate-900 ml-4">
                      km
                    </Text>
                  </View>
                </View>
              )}

              {/* STATE 3: MỤC TIÊU THỜI GIAN (HH : MM : SS) */}
              {targetType === 'TIME' && (
                <View className="flex-row items-center justify-center w-full py-1">
                  <WheelPicker
                    data={hoursData}
                    selectedValue={hours}
                    onValueChange={setHours}
                    itemHeight={46}
                    width={64}
                    fontSize={32}
                  />
                  <Text className="text-2xl font-bold text-slate-900 mx-1">:</Text>
                  <WheelPicker
                    data={minutesData}
                    selectedValue={minutes}
                    onValueChange={setMinutes}
                    itemHeight={46}
                    width={64}
                    fontSize={32}
                  />
                  <Text className="text-2xl font-bold text-slate-900 mx-1">:</Text>
                  <WheelPicker
                    data={secondsData}
                    selectedValue={seconds}
                    onValueChange={setSeconds}
                    itemHeight={46}
                    width={64}
                    fontSize={32}
                  />
                </View>
              )}

              {/* STATE 4: MỤC TIÊU CALO */}
              {targetType === 'CALORIES' && (
                <View className="items-center justify-center w-full py-1">
                  <WheelPicker
                    data={calorieData}
                    selectedValue={calorieValue}
                    onValueChange={setCalorieValue}
                    itemHeight={46}
                    unit="kcal"
                    width={180}
                    fontSize={36}
                  />
                </View>
              )}

              {/* Bottom Toggle: Tạm dừng khi đạt mục tiêu (Screenshot 3) */}
              {targetType !== 'NONE' && (
                <Pressable
                  onPress={() => setPauseOnTarget(!pauseOnTarget)}
                  className="flex-row items-center justify-between pt-3 mt-1 border-t border-slate-100 active:opacity-75"
                >
                  <Text className="text-sm font-medium text-slate-800">
                    {t('preWorkout.pauseOnTarget')}
                  </Text>
                  <Switch
                    value={pauseOnTarget}
                    onValueChange={setPauseOnTarget}
                    trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                  />
                </Pressable>
              )}
            </View>

            {/* Bottom Button: Bắt đầu (Screenshot 1, 3) */}
            <Pressable
              onPress={handleStart}
              className="w-full py-4 rounded-full bg-[#E2E8F0] items-center justify-center active:bg-slate-300 shadow-xs"
            >
              <Text className="text-slate-950 font-bold text-base tracking-wide">
                {t('preWorkout.start')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        /* ========================================================================= */
        /* NON-GPS WORKOUT PRE-SCREEN (Gym, Badminton, Yoga, etc.)                   */
        /* ========================================================================= */
        <View className="flex-1 justify-between px-4 pb-6 bg-[#F2F4F7]">
          <View
            className="bg-white rounded-[32px] p-5 border border-slate-100 shadow-sm flex-1 justify-between mb-4 mt-1"
            style={{
              shadowColor: 'rgba(15, 23, 42, 0.04)',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 1,
              shadowRadius: 12,
              elevation: 2,
            }}
          >
            {/* Sport Illustration */}
            <View className="w-full">
              <SportIllustration />
            </View>

            {/* Target Selector */}
            <View className="items-center justify-center py-2 flex-1">
              <Pressable
                onPress={() => setShowDropdown(true)}
                className="flex-row items-center justify-center gap-2 py-2 px-4 rounded-full bg-slate-50 border border-slate-200/80 mb-2 active:bg-slate-100"
              >
                <Text className="text-slate-900 text-base font-semibold">
                  {getDropdownLabel()}
                </Text>
                <ChevronDown color="#334155" size={18} strokeWidth={2.4} />
              </Pressable>

              {targetType === 'NONE' && (
                <View className="items-center justify-center px-6 my-auto">
                  <Text className="text-slate-400 text-xs font-normal text-center leading-relaxed">
                    {t('preWorkout.noTargetHint')}
                  </Text>
                </View>
              )}

              {targetType === 'CALORIES' && (
                <View className="items-center justify-center w-full my-auto">
                  <WheelPicker
                    data={calorieData}
                    selectedValue={calorieValue}
                    onValueChange={setCalorieValue}
                    itemHeight={46}
                    unit="kcal"
                    width={200}
                    fontSize={36}
                  />
                </View>
              )}

              {targetType === 'DISTANCE' && (
                <View className="items-center justify-center w-full py-1 my-auto">
                  <View className="flex-row items-center justify-center">
                    <WheelPicker
                      data={wholeKmData}
                      selectedValue={wholeKm}
                      onValueChange={setWholeKm}
                      itemHeight={46}
                      width={64}
                      fontSize={34}
                    />
                    <Text className="text-3xl font-extrabold text-slate-900 mx-2 -mt-1">
                      {t('common.decimalSeparator')}
                    </Text>
                    <WheelPicker
                      data={decimalKmData}
                      selectedValue={decimalKm}
                      onValueChange={setDecimalKm}
                      itemHeight={46}
                      width={64}
                      fontSize={34}
                    />
                    <Text className="text-sm font-semibold text-slate-700 ml-2">
                      km
                    </Text>
                  </View>
                </View>
              )}

              {targetType === 'TIME' && (
                <View className="flex-row items-center justify-center w-full my-auto">
                  <WheelPicker
                    data={hoursData}
                    selectedValue={hours}
                    onValueChange={setHours}
                    itemHeight={46}
                    width={68}
                    fontSize={32}
                  />
                  <Text className="text-2xl font-bold text-slate-900 mx-1">:</Text>
                  <WheelPicker
                    data={minutesData}
                    selectedValue={minutes}
                    onValueChange={setMinutes}
                    itemHeight={46}
                    width={68}
                    fontSize={32}
                  />
                  <Text className="text-2xl font-bold text-slate-900 mx-1">:</Text>
                  <WheelPicker
                    data={secondsData}
                    selectedValue={seconds}
                    onValueChange={setSeconds}
                    itemHeight={46}
                    width={68}
                    fontSize={32}
                  />
                </View>
              )}

              {targetType === 'SETS' && (
                <View className="items-center justify-center w-full my-auto">
                  <WheelPicker
                    data={setsData}
                    selectedValue={setsValue}
                    onValueChange={setSetsValue}
                    itemHeight={46}
                    unit={t('preWorkout.setsUnit')}
                    width={180}
                    fontSize={36}
                  />
                </View>
              )}
            </View>

            {/* Toggle switch for non-GPS */}
            {targetType !== 'NONE' ? (
              <Pressable
                onPress={() => setPauseOnTarget(!pauseOnTarget)}
                className="flex-row items-center justify-between pt-4 border-t border-slate-100 active:opacity-75"
              >
                <Text className="text-sm font-medium text-slate-800">
                  {t('preWorkout.pauseOnTarget')}
                </Text>
                <Switch
                  value={pauseOnTarget}
                  onValueChange={setPauseOnTarget}
                  trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                  thumbColor="#FFFFFF"
                />
              </Pressable>
            ) : (
              <View className="h-4" />
            )}
          </View>

          {/* Bottom Action Button */}
          <Pressable
            onPress={handleStart}
            className="w-full py-4 rounded-full bg-slate-200/90 items-center justify-center active:bg-slate-300 shadow-sm"
          >
            <Text className="text-slate-950 font-bold text-base tracking-wide">
              {t('preWorkout.start')}
            </Text>
          </Pressable>
        </View>
      )}

      {/* ========================================================================= */}
      {/* TARGET SELECTION MODAL (Screenshot 2 Specs)                               */}
      {/* User explicit rule: EXACTLY 4 options, NO route or past result race       */}
      {/* 1. Không có mục tiêu                                                     */}
      {/* 2. Mục tiêu quãng đường (for GPS sports)                                 */}
      {/* 3. Mục tiêu thời gian                                                    */}
      {/* 4. Mục tiêu calo                                                         */}
      {/* ========================================================================= */}
      <Modal
        visible={showDropdown}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDropdown(false)}
      >
        <Pressable
          className="flex-1 bg-black/40 justify-end pb-16 px-4"
          onPress={() => setShowDropdown(false)}
        >
          <Pressable
            className="bg-white rounded-3xl p-5 shadow-2xl border border-slate-100"
            onPress={(e) => e.stopPropagation()}
          >
            {/* Option 1: Không có mục tiêu */}
            <Pressable
              onPress={() => {
                setTargetType('NONE');
                setShowDropdown(false);
              }}
              className="flex-row items-center justify-between py-3.5 px-3 border-b border-slate-100 active:bg-slate-50"
            >
              <Text
                className={`text-base ${
                  targetType === 'NONE'
                    ? 'text-emerald-600 font-bold'
                    : 'text-slate-800 font-medium'
                }`}
              >
                {t('preWorkout.target.none')}
              </Text>
              {targetType === 'NONE' && (
                <Check color="#10B981" size={20} strokeWidth={2.6} />
              )}
            </Pressable>

            {/* Option 2: Mục tiêu quãng đường (GPS Sports & Indoor Running) */}
            {(isGpsSport || exercise?.trackingType === 'INDOOR_STEP') && (
              <Pressable
                onPress={() => {
                  setTargetType('DISTANCE');
                  setShowDropdown(false);
                }}
                className="flex-row items-center justify-between py-3.5 px-3 border-b border-slate-100 active:bg-slate-50"
              >
                <Text
                  className={`text-base ${
                    targetType === 'DISTANCE'
                      ? 'text-emerald-600 font-bold'
                      : 'text-slate-800 font-medium'
                  }`}
                >
                  {t('preWorkout.target.distance')}
                </Text>
                {targetType === 'DISTANCE' && (
                  <Check color="#10B981" size={20} strokeWidth={2.6} />
                )}
              </Pressable>
            )}

            {/* Option 2b: Mục tiêu số hiệp (SETS_REST exercises) */}
            {isSetsSport && (
              <Pressable
                onPress={() => {
                  setTargetType('SETS');
                  setShowDropdown(false);
                }}
                className="flex-row items-center justify-between py-3.5 px-3 border-b border-slate-100 active:bg-slate-50"
              >
                <Text
                  className={`text-base ${
                    targetType === 'SETS'
                      ? 'text-emerald-600 font-bold'
                      : 'text-slate-800 font-medium'
                  }`}
                >
                  {t('preWorkout.target.sets')}
                </Text>
                {targetType === 'SETS' && (
                  <Check color="#10B981" size={20} strokeWidth={2.6} />
                )}
              </Pressable>
            )}

            {/* Option 3: Mục tiêu thời gian */}
            <Pressable
              onPress={() => {
                setTargetType('TIME');
                setShowDropdown(false);
              }}
              className="flex-row items-center justify-between py-3.5 px-3 border-b border-slate-100 active:bg-slate-50"
            >
              <Text
                className={`text-base ${
                  targetType === 'TIME'
                    ? 'text-emerald-600 font-bold'
                    : 'text-slate-800 font-medium'
                }`}
              >
                {t('preWorkout.target.time')}
              </Text>
              {targetType === 'TIME' && (
                <Check color="#10B981" size={20} strokeWidth={2.6} />
              )}
            </Pressable>

            {/* Option 4: Mục tiêu calo */}
            <Pressable
              onPress={() => {
                setTargetType('CALORIES');
                setShowDropdown(false);
              }}
              className="flex-row items-center justify-between py-3.5 px-3 active:bg-slate-50"
            >
              <Text
                className={`text-base ${
                  targetType === 'CALORIES'
                    ? 'text-emerald-600 font-bold'
                    : 'text-slate-800 font-medium'
                }`}
              >
                {t('preWorkout.target.calories')}
              </Text>
              {targetType === 'CALORIES' && (
                <Check color="#10B981" size={20} strokeWidth={2.6} />
              )}
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </ScreenWrapper>
  );
}
