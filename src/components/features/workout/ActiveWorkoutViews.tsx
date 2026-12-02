import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Modal,
  ScrollView,
  useWindowDimensions,
  Animated,
  Platform,
} from 'react-native';
import { Lock, Unlock, Settings } from 'lucide-react-native';
import Svg, { Text as SvgText, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { SlideToUnlock } from '@/components/features/workout/SlideToUnlock';
import { SportMapView } from '@/components/features/workout/SportMapView';
import { LiveHeartRateZoneStrip } from '@/components/features/workout/HeartRateZoneCard';
import { formatWorkoutDecimal } from '@/services/workout/workoutI18n';
import type { WorkoutTargetType } from '@/services/workout/workoutTypes';
import {
  formatActiveDuration,
  type TargetProgressState,
} from './activeWorkoutHelpers';

export function TargetProgressHeader({
  progress,
  theme = 'light',
}: {
  progress: TargetProgressState;
  theme?: 'light' | 'dark';
}) {
  const { t } = useTranslation('workout');
  if (!progress.hasTarget) return null;

  const textColor = theme === 'dark' ? 'text-[#8E95A2]' : 'text-[#788292]';
  const trackBg = theme === 'dark' ? 'bg-[#27282B]' : 'bg-[#E3E6EB]';

  return (
    <View className="items-center justify-center pt-1 pb-2">
      {progress.isGoalReached ? (
        <Text className={`${textColor} font-bold text-[17px] tracking-tight`}>
          {t('active.goalReached')}
        </Text>
      ) : (
        <>
          <Text className={`${textColor} font-medium text-[14px] tracking-tight mb-2`}>
            {progress.targetHeaderText}
          </Text>
          <View className={`w-[62%] h-[6px] ${trackBg} rounded-full overflow-hidden`}>
            <View
              className="h-full bg-[#00C853] rounded-full"
              style={{ width: `${Math.max(progress.targetProgressPercent, 3)}%` }}
            />
          </View>
        </>
      )}
    </View>
  );
}

function GoalConfettiOverlay({ show }: { show: boolean }) {
  if (!show) return null;
  return (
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
  );
}

interface LockedFocusScreenProps {
  exerciseTitle: string;
  progress: TargetProgressState;
  currentHeartRate: number;
  userAge?: number;
  elapsedSeconds: number;
  showDistanceCard: boolean;
  currentDistanceKm: number;
  currentCalories: number;
  onUnlock: () => void;
}

export function LockedFocusScreen({
  exerciseTitle,
  progress,
  currentHeartRate,
  userAge,
  elapsedSeconds,
  showDistanceCard,
  currentDistanceKm,
  currentCalories,
  onUnlock,
}: LockedFocusScreenProps) {
  const { t } = useTranslation('workout');
  const secondLabel = showDistanceCard ? t('active.distance') : t('active.calories');
  const secondValue = showDistanceCard
    ? `${formatWorkoutDecimal(currentDistanceKm, 2)} km`
    : `${Math.round(currentCalories)} kcal`;

  return (
    <ScreenWrapper statusBarStyle="light" scrollable={false} className="bg-black">
      <View className="flex-1 justify-between bg-black px-4 pb-6">
        <View className="pt-2 pb-1 px-1">
          <Text className="text-white font-bold text-xl tracking-tight">{exerciseTitle}</Text>
        </View>

        <TargetProgressHeader progress={progress} theme="dark" />

        {currentHeartRate > 0 && (
          <LiveHeartRateZoneStrip bpm={currentHeartRate} userAge={userAge} theme="dark" />
        )}

        <View className="flex-1 justify-between mb-4 mt-1">
          <View
            className="bg-[#18181A] rounded-[32px] p-6 flex-1 items-center justify-center mb-3.5 relative overflow-hidden"
            style={{ boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.5)' }}
          >
            <GoalConfettiOverlay show={progress.hasTarget && progress.isGoalReached} />
            <Text className="text-[#8E95A2] text-sm font-medium mb-2.5">
              {t('active.duration')}
            </Text>
            <Text className="text-[52px] font-extrabold tracking-tight text-white">
              {formatActiveDuration(elapsedSeconds)}
            </Text>
          </View>

          <View
            className="bg-[#18181A] rounded-[32px] p-6 flex-1 items-center justify-center"
            style={{ boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.5)' }}
          >
            <Text className="text-[#8E95A2] text-sm font-medium mb-2.5">{secondLabel}</Text>
            <Text className="text-[52px] font-extrabold tracking-tight text-white">
              {secondValue}
            </Text>
          </View>
        </View>

        <View className="pt-2 pb-1">
          <SlideToUnlock onUnlock={onUnlock} />
        </View>
      </View>
    </ScreenWrapper>
  );
}

export function CountdownCard({ countdownValue }: { countdownValue: number }) {
  return (
    <View
      className="bg-white rounded-[32px] p-6 border border-slate-100 shadow-sm flex-1 items-center justify-center mb-4 mt-1"
      style={{ boxShadow: '0px 4px 12px rgba(15, 23, 42, 0.04)' }}
    >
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
  );
}

function CompactMetricCard({
  label,
  value,
  unit,
  unitClassName = 'text-xs font-semibold text-slate-500 ml-1.5',
  isPaused,
}: {
  label: string;
  value: string | number;
  unit?: string;
  unitClassName?: string;
  isPaused: boolean;
}) {
  const valueClass = isPaused ? 'text-slate-300' : 'text-[#1E232A]';
  return (
    <View
      className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm justify-center"
      style={{ boxShadow: '0px 2px 6px rgba(15, 23, 42, 0.04)' }}
    >
      <Text className="text-[#788292] text-xs font-medium mb-1">{label}</Text>
      {unit ? (
        <View className="flex-row items-baseline">
          <Text className={`text-[26px] font-extrabold tracking-tight ${valueClass}`}>{value}</Text>
          <Text className={unitClassName}>{unit}</Text>
        </View>
      ) : (
        <Text className={`text-[26px] font-extrabold tracking-tight ${valueClass}`}>{value}</Text>
      )}
    </View>
  );
}

interface GpsActiveDashboardProps {
  isPaused: boolean;
  currentCalories: number;
  currentHeartRate: number;
  currentSpeedKmh: number;
  currentSteps: number;
  elapsedSeconds: number;
  currentDistanceKm: number;
  paceText: string;
  cadenceText: string;
}

export function GpsActiveDashboard({
  isPaused,
  currentCalories,
  currentHeartRate,
  currentSpeedKmh,
  currentSteps,
  elapsedSeconds,
  currentDistanceKm,
  paceText,
  cadenceText,
}: GpsActiveDashboardProps) {
  const { t } = useTranslation('workout');
  const { width: windowWidth } = useWindowDimensions();
  const [metricContainerWidth, setMetricContainerWidth] = useState<number>(() => windowWidth - 32);
  const metricScrollRef = useRef<ScrollView>(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const safeWidth = Math.max(metricContainerWidth, 1);

  return (
    <View className="flex-1 justify-between mb-3 mt-1">
      <View
        className="w-full h-[47%] rounded-[28px] overflow-hidden mb-2.5 border border-slate-200/80 shadow-sm"
        style={{ boxShadow: '0px 3px 10px rgba(15, 23, 42, 0.05)' }}
      >
        <SportMapView status="detected" height="100%" showPolyline />
      </View>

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
            disableIntervalMomentum
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            bounces={false}
            overScrollMode="never"
            scrollEventThrottle={16}
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { x: scrollX } } }],
              { useNativeDriver: false }
            )}
            className="flex-1"
          >
            {/* Page 1: Calories, HR, Speed, Steps */}
            <View
              style={{ width: metricContainerWidth }}
              className="flex-1 flex-col justify-between py-0.5"
            >
              <View className="flex-row gap-3 flex-1 mb-2.5">
                <CompactMetricCard
                  label={t('active.calories')}
                  value={Math.round(currentCalories)}
                  unit="kcal"
                  isPaused={isPaused}
                />
                <CompactMetricCard
                  label={t('active.heartRate')}
                  value={currentHeartRate > 0 ? currentHeartRate : '--'}
                  unit="bpm"
                  isPaused={isPaused}
                />
              </View>
              <View className="flex-row gap-3 flex-1">
                <CompactMetricCard
                  label={t('active.speed')}
                  value={formatWorkoutDecimal(currentSpeedKmh, 1)}
                  unit="km/h"
                  isPaused={isPaused}
                />
                <CompactMetricCard
                  label={t('active.steps')}
                  value={currentSteps}
                  unit={t('common:units.steps')}
                  isPaused={isPaused}
                />
              </View>
            </View>

            {/* Page 2: Duration, Distance, Pace, Cadence */}
            <View
              style={{ width: metricContainerWidth }}
              className="flex-1 flex-col justify-between py-0.5"
            >
              <View className="flex-row gap-3 flex-1 mb-2.5">
                <CompactMetricCard
                  label={t('active.duration')}
                  value={formatActiveDuration(elapsedSeconds)}
                  isPaused={isPaused}
                />
                <CompactMetricCard
                  label={t('active.distance')}
                  value={formatWorkoutDecimal(currentDistanceKm, 2)}
                  unit="km"
                  unitClassName="text-sm font-semibold text-slate-800 ml-1.5"
                  isPaused={isPaused}
                />
              </View>
              <View className="flex-row gap-3 flex-1">
                <CompactMetricCard
                  label={t('active.pace')}
                  value={paceText}
                  unit="/km"
                  unitClassName="text-xs font-semibold text-slate-500 ml-1"
                  isPaused={isPaused}
                />
                <CompactMetricCard
                  label={t('active.cadence')}
                  value={cadenceText}
                  unit="spm"
                  unitClassName="text-xs font-semibold text-slate-500 ml-1"
                  isPaused={isPaused}
                />
              </View>
            </View>
          </Animated.ScrollView>
        </View>

        <View className="flex-row items-center justify-center gap-1.5 pt-2 pb-0.5">
          <Pressable
            onPress={() => metricScrollRef.current?.scrollTo({ x: 0, animated: true })}
            hitSlop={8}
          >
            <Animated.View
              style={{
                width: scrollX.interpolate({
                  inputRange: [0, safeWidth],
                  outputRange: [20, 7],
                  extrapolate: 'clamp',
                }),
                height: 7,
                backgroundColor: scrollX.interpolate({
                  inputRange: [0, safeWidth],
                  outputRange: ['#334155', '#CBD5E1'],
                  extrapolate: 'clamp',
                }),
                borderRadius: 4,
              }}
            />
          </Pressable>
          <Pressable
            onPress={() =>
              metricScrollRef.current?.scrollTo({ x: metricContainerWidth, animated: true })
            }
            hitSlop={8}
          >
            <Animated.View
              style={{
                width: scrollX.interpolate({
                  inputRange: [0, safeWidth],
                  outputRange: [7, 20],
                  extrapolate: 'clamp',
                }),
                height: 7,
                backgroundColor: scrollX.interpolate({
                  inputRange: [0, safeWidth],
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
  );
}

interface IndoorStepDashboardProps {
  isPaused: boolean;
  currentDistanceKm: number;
  dynamicStrideCm: number;
  currentSpeedKmh: number;
  currentCalories: number;
  elapsedSeconds: number;
  currentSteps: number;
  paceText: string;
  cadenceText: string;
}

export function IndoorStepDashboard({
  isPaused,
  currentDistanceKm,
  dynamicStrideCm,
  currentSpeedKmh,
  currentCalories,
  elapsedSeconds,
  currentSteps,
  paceText,
  cadenceText,
}: IndoorStepDashboardProps) {
  const { t } = useTranslation('workout');

  return (
    <View className="flex-1 justify-between mb-3 mt-1">
      <View
        className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm items-center justify-center mb-2.5"
        style={{ boxShadow: '0px 3px 10px rgba(15, 23, 42, 0.05)' }}
      >
        <Text className="text-[#788292] text-xs font-semibold uppercase tracking-wider mb-1">
          {t('active.distance')}
        </Text>
        <View className="flex-row items-baseline">
          <Text
            className={`text-[48px] font-black tracking-tight ${
              isPaused ? 'text-slate-300' : 'text-[#1E232A]'
            }`}
          >
            {formatWorkoutDecimal(currentDistanceKm, 2)}
          </Text>
          <Text className="text-xl font-bold text-slate-800 ml-2">km</Text>
        </View>
        <Text className="text-xs text-slate-500 mt-1">
          {t('active.strideLength')}: {dynamicStrideCm} cm •{' '}
          {formatWorkoutDecimal(currentSpeedKmh, 1)} km/h • {Math.round(currentCalories)} kcal
        </Text>
      </View>

      <View className="flex-1 justify-between">
        <View className="flex-1 flex-col justify-between py-0.5">
          <View className="flex-row gap-3 flex-1 mb-2.5">
            <CompactMetricCard
              label={t('active.duration')}
              value={formatActiveDuration(elapsedSeconds)}
              isPaused={isPaused}
            />
            <CompactMetricCard
              label={t('active.steps')}
              value={currentSteps}
              unit={t('common:units.steps')}
              isPaused={isPaused}
            />
          </View>
          <View className="flex-row gap-3 flex-1">
            <CompactMetricCard
              label={t('active.pace')}
              value={paceText}
              unit="/km"
              unitClassName="text-xs font-semibold text-slate-500 ml-1"
              isPaused={isPaused}
            />
            <CompactMetricCard
              label={t('active.cadence')}
              value={cadenceText}
              unit="spm"
              unitClassName="text-xs font-semibold text-slate-500 ml-1"
              isPaused={isPaused}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

interface SetsRestDashboardProps {
  status: string;
  isResting: boolean;
  restSecondsLeft: number;
  currentSet: number;
  completedSets: number;
  targetType: WorkoutTargetType;
  targetValue: number;
  elapsedSeconds: number;
  currentCalories: number;
  currentHeartRate: number;
  onSkipRest: () => void;
  onCompleteSet: () => void;
}

export function SetsRestDashboard({
  status,
  isResting,
  restSecondsLeft,
  currentSet,
  completedSets,
  targetType,
  targetValue,
  elapsedSeconds,
  currentCalories,
  currentHeartRate,
  onSkipRest,
  onCompleteSet,
}: SetsRestDashboardProps) {
  const { t } = useTranslation('workout');
  const targetSuffix = targetType === 'SETS' && targetValue > 0 ? ` / ${targetValue}` : '';
  const isActive = status === 'ACTIVE';

  return (
    <View className="flex-1 justify-between mb-3 mt-1">
      <View
        className="bg-white rounded-[32px] p-6 shadow-sm flex-1 items-center justify-center mb-3"
        style={{ boxShadow: '0px 4px 12px rgba(15, 23, 42, 0.04)' }}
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
              {targetSuffix}
            </Text>
            <Pressable
              onPress={onSkipRest}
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
              {targetSuffix}
            </Text>
            <Pressable
              disabled={!isActive}
              onPress={onCompleteSet}
              className={`px-7 py-3 rounded-full ${
                isActive ? 'bg-emerald-600 active:bg-emerald-700' : 'bg-slate-200'
              }`}
            >
              <Text className={`font-bold text-sm ${isActive ? 'text-white' : 'text-slate-400'}`}>
                {t('active.completeSet', { set: currentSet })}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      <View className="flex-row gap-2.5">
        <View className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm items-center justify-center">
          <Text className="text-[#788292] text-xs font-medium mb-1">{t('active.duration')}</Text>
          <Text className="text-[20px] font-extrabold tracking-tight text-[#1E232A]">
            {formatActiveDuration(elapsedSeconds)}
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm items-center justify-center">
          <Text className="text-[#788292] text-xs font-medium mb-1">{t('active.calories')}</Text>
          <Text className="text-[20px] font-extrabold tracking-tight text-[#1E232A]">
            {Math.round(currentCalories)} kcal
          </Text>
        </View>
        <View className="flex-1 bg-white rounded-[22px] p-4 border border-slate-100/90 shadow-sm items-center justify-center">
          <Text className="text-[#788292] text-xs font-medium mb-1">{t('active.heartRate')}</Text>
          <Text className="text-[20px] font-extrabold tracking-tight text-rose-600">
            {currentHeartRate > 0 ? `${currentHeartRate}` : '--'}
          </Text>
        </View>
      </View>
    </View>
  );
}

interface StandardActiveDashboardProps {
  isPaused: boolean;
  showGoalConfetti: boolean;
  elapsedSeconds: number;
  currentCalories: number;
}

export function StandardActiveDashboard({
  isPaused,
  showGoalConfetti,
  elapsedSeconds,
  currentCalories,
}: StandardActiveDashboardProps) {
  const { t } = useTranslation('workout');

  return (
    <View className="flex-1 justify-between mb-3 mt-1">
      <View
        className="bg-white rounded-[32px] p-6 shadow-sm flex-1 items-center justify-center mb-3.5 relative overflow-hidden"
        style={{ boxShadow: '0px 4px 12px rgba(15, 23, 42, 0.04)' }}
      >
        <GoalConfettiOverlay show={showGoalConfetti} />
        <Text className="text-[#788292] text-sm font-medium mb-2.5">{t('active.duration')}</Text>
        <Text
          className={`text-[52px] font-extrabold tracking-tight ${
            isPaused ? 'text-slate-200' : 'text-[#1E232A]'
          }`}
        >
          {formatActiveDuration(elapsedSeconds)}
        </Text>
      </View>

      <View
        className="bg-white rounded-[32px] p-6 shadow-sm flex-1 items-center justify-center"
        style={{ boxShadow: '0px 4px 12px rgba(15, 23, 42, 0.04)' }}
      >
        <Text className="text-[#788292] text-sm font-medium mb-2.5">{t('active.calories')}</Text>
        <Text
          className={`text-[52px] font-extrabold tracking-tight ${
            isPaused ? 'text-slate-300' : 'text-[#1E232A]'
          }`}
        >
          {Math.round(currentCalories)} kcal
        </Text>
      </View>
    </View>
  );
}

interface ActiveControlsBarProps {
  status: string;
  isScreenLocked: boolean;
  onToggleLock: () => void;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
}

export function ActiveControlsBar({
  status,
  isScreenLocked,
  onToggleLock,
  onPause,
  onResume,
  onFinish,
}: ActiveControlsBarProps) {
  const { t } = useTranslation('workout');
  const isCountdown = status === 'COUNTDOWN';
  const sideBtnClass = isCountdown ? 'bg-[#EAECEF]/60' : 'bg-[#EAECEF] active:bg-slate-300';
  const sideIconColor = isCountdown ? '#94A3B8' : '#1E232A';

  return (
    <View className="flex-row items-center justify-between pt-2">
      <Pressable
        disabled={isCountdown}
        onPress={onToggleLock}
        className={`w-[50px] h-[50px] rounded-full items-center justify-center shadow-sm ${sideBtnClass}`}
        hitSlop={6}
      >
        {isScreenLocked ? (
          <Unlock color="#1E232A" size={22} strokeWidth={2.2} />
        ) : (
          <Lock color={sideIconColor} size={22} strokeWidth={2.2} />
        )}
      </Pressable>

      {isCountdown ? (
        <View className="flex-1 py-4 bg-[#EAECEF]/60 rounded-full items-center justify-center mx-3 shadow-sm">
          <Text className="text-slate-400 font-bold text-base tracking-wide">
            {t('active.pause')}
          </Text>
        </View>
      ) : status === 'ACTIVE' ? (
        <Pressable
          onPress={onPause}
          className="flex-1 py-4 bg-[#EAECEF] active:bg-slate-300 rounded-full items-center justify-center mx-3 shadow-sm"
        >
          <Text className="text-[#1E232A] font-bold text-base tracking-wide">
            {t('active.pause')}
          </Text>
        </Pressable>
      ) : (
        <View className="flex-1 flex-row mx-2">
          <Pressable
            onPress={onResume}
            className="flex-1 py-4 bg-[#EAECEF] active:bg-slate-300 rounded-full items-center justify-center mr-2 shadow-sm"
          >
            <Text className="text-[#1E232A] font-bold text-base tracking-wide">
              {t('active.resume')}
            </Text>
          </Pressable>

          <Pressable
            onPress={onFinish}
            className="flex-1 py-4 bg-[#D91B1B] active:bg-red-700 rounded-full items-center justify-center ml-2 shadow-md"
          >
            <Text className="text-white font-bold text-base tracking-wide">
              {t('active.finish')}
            </Text>
          </Pressable>
        </View>
      )}

      <Pressable
        disabled={isCountdown}
        className={`w-[50px] h-[50px] rounded-full items-center justify-center shadow-sm ${sideBtnClass}`}
        hitSlop={6}
      >
        <Settings color={sideIconColor} size={22} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

interface ConfirmExitModalProps {
  visible: boolean;
  onClose: () => void;
  onMinimize: () => void;
  onDiscardExit: () => void;
}

export function ConfirmExitModal({
  visible,
  onClose,
  onMinimize,
  onDiscardExit,
}: ConfirmExitModalProps) {
  const { t } = useTranslation('workout');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/50 items-center justify-center p-6">
        <View className="bg-white rounded-3xl p-6 border border-slate-100 w-full max-w-sm shadow-2xl">
          <Text className="text-slate-900 font-bold text-lg mb-2">{t('active.exitTitle')}</Text>
          <Text className="text-slate-500 text-sm leading-5 mb-6">{t('active.exitMessage')}</Text>

          <View className="gap-2.5">
            <Pressable
              onPress={onMinimize}
              className="w-full py-3 rounded-2xl bg-emerald-600 active:bg-emerald-700 items-center justify-center"
            >
              <Text className="text-white font-bold">{t('active.minimizeAndKeepRunning')}</Text>
            </Pressable>

            <View className="flex-row gap-3">
              <Pressable
                onPress={onClose}
                className="flex-1 py-3 rounded-2xl bg-slate-100 active:bg-slate-200 items-center justify-center"
              >
                <Text className="text-slate-700 font-semibold">{t('active.keepGoing')}</Text>
              </Pressable>

              <Pressable
                onPress={onDiscardExit}
                className="flex-1 py-3 rounded-2xl bg-red-600 active:bg-red-700 items-center justify-center"
              >
                <Text className="text-white font-bold">{t('common.exit')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
