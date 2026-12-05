import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  StyleSheet,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Settings,
  HeartPulse,
  ShieldAlert,
  Heart,
  AlertTriangle,
  ChevronRight,
  Activity,
  Zap,
  Square,
  ArrowRight,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Circle } from 'react-native-svg';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useShallow } from 'zustand/react/shallow';
import { LiveMeasurementCard } from '@/components/features/health/LiveMeasurementCard';
import { PendingPpgBanner } from '@/components/features/health/PendingPpgBanner';
import { useBleStore } from '@/services/ble-management/bleStore';
import { bleService } from '@/services/ble-management/bleService';
import { ppgRecorder } from '@/services/ppg-management/ppgRecorder';
import { selectPendingForUser, usePendingPpgStore } from '@/services/ppg-management/pendingPpgStore';
import { useAuthStore } from '@/services/authentication/authStore';
import { safeRouter } from '@/utils/safeNavigation';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { IllustratedMiniBanner } from '@/components/illustrations/LifestyleShowcase';
import { StitchHeartEcgIcon } from '@/components/ui/icons/StitchIcons';
import { THEME } from '@/constants/theme';
import { getPredictionMeta } from '@/constants/healthRecords';
import { AFIB_MEASUREMENT_SECONDS } from '@/constants/measurement';
import {
  getAFibScreeningAvailability,
  useWorkoutEngineStore,
} from '@/services/workout';
import type { HealthRecordResponse } from '@/types/response';

type MeasureMode = 'afib' | 'spot_check';
type ScreeningAvailability = ReturnType<typeof getAFibScreeningAvailability>;

// Sub-component riêng cho Spot-check để việc cập nhật BPM/SpO2 liên tục không làm re-render toàn bộ màn hình đo AFib
const SpotCheckActivePod = React.memo(function SpotCheckActivePod() {
  const { t } = useTranslation('health');
  const { liveBPM, currentBPM, liveSpO2, currentSpO2 } = useBleStore(
    useShallow((state) => ({
      liveBPM: state.liveBPM,
      currentBPM: state.currentBPM,
      liveSpO2: state.liveSpO2,
      currentSpO2: state.currentSpO2,
    }))
  );

  const spotBPM = liveBPM ?? (currentBPM > 0 ? currentBPM : null);
  const spotSpO2 = liveSpO2 ?? (currentSpO2 > 0 ? currentSpO2 : null);

  return (
    <View
      style={{
        width: 176,
        height: 176,
        borderRadius: 88,
        backgroundColor: '#FFFFFF',
        borderWidth: 2,
        borderColor: '#10B981',
        boxShadow: '0px 12px 28px rgba(16, 185, 129, 0.25)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <View className="flex-row items-center gap-1.5 mb-1">
        <HeartPulse color="#E11D48" size={24} strokeWidth={2.4} />
        <Text className="text-3xl font-extrabold text-slate-900 tracking-tight">
          {spotBPM !== null && spotBPM > 0 ? spotBPM : '--'}
        </Text>
        <Text className="text-xs font-bold text-slate-500">BPM</Text>
      </View>
      <View className="flex-row items-center bg-cyan-50 px-2.5 py-0.5 rounded-full border border-cyan-200/60 mt-0.5">
        <Text className="text-xs font-semibold text-cyan-800">
          SpO2:{' '}
          <Text className="font-extrabold text-cyan-700">
            {spotSpO2 !== null && spotSpO2 > 0 ? `${spotSpO2}%` : '--'}
          </Text>
        </Text>
      </View>
      <Text className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider mt-2">
        {t('measure.spotCheck.measuring')}
      </Text>
    </View>
  );
});

function useSpinInterpolation() {
  const [rotateAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const rotation = Animated.loop(
      Animated.timing(rotateAnim, {
        toValue: 1,
        duration: 28000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    rotation.start();
    return () => rotation.stop();
  }, [rotateAnim]);

  return rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
}

function useScreeningAvailability() {
  const workoutStatus = useWorkoutEngineStore((state) => state.status);
  const lastWorkoutEndedAt = useWorkoutEngineStore((state) => state.lastWorkoutEndedAt);
  const watchWorkoutDetected = useWorkoutEngineStore((state) => state.watchWorkoutDetected);
  const stopWatchWorkout = useWorkoutEngineStore((state) => state.stopWatchWorkout);
  const [availability, setAvailability] = useState(() => getAFibScreeningAvailability());

  useEffect(() => {
    const check = () => setAvailability(getAFibScreeningAvailability());
    check();
    const current = getAFibScreeningAvailability();
    if (!current.reason) return;
    const interval = setInterval(check, 1000);
    return () => clearInterval(interval);
  }, [workoutStatus, lastWorkoutEndedAt, watchWorkoutDetected]);

  return { availability, workoutStatus, stopWatchWorkout };
}

function MeasureAmbientBackground() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#F5FBF8', overflow: 'hidden' }]}>
      <View
        className="absolute top-10 -left-16 w-72 h-72 rounded-full pointer-events-none"
        style={{ backgroundColor: '#CCF4E5', opacity: 0.42 }}
      />
      <View
        className="absolute top-24 -right-12 w-60 h-60 rounded-full pointer-events-none"
        style={{ backgroundColor: '#FDE8B2', opacity: 0.35 }}
      />
      <View
        className="absolute bottom-20 right-4 w-64 h-64 rounded-full pointer-events-none"
        style={{ backgroundColor: '#FFDAD5', opacity: 0.35 }}
      />
    </View>
  );
}

function MeasureModeTabs({
  measureMode,
  locked,
  onChangeMode,
  t,
}: {
  measureMode: MeasureMode;
  locked: boolean;
  onChangeMode: (mode: MeasureMode) => void;
  t: TFunction<'health'>;
}) {
  return (
    <View className="flex-row bg-slate-200/80 p-1 rounded-2xl mb-2.5 self-center">
      <Pressable
        key="mode-tab-afib"
        onPress={() => {
          if (!locked) onChangeMode('afib');
        }}
        className={`px-4 py-2 rounded-xl flex-row items-center gap-1.5 will-change-variable ${
          measureMode === 'afib' ? 'bg-white shadow-xs' : 'opacity-75'
        }`}
      >
        <Activity size={14} color={measureMode === 'afib' ? '#0D6EFD' : '#64748B'} strokeWidth={2.4} />
        <Text className={`text-xs font-bold ${measureMode === 'afib' ? 'text-slate-900' : 'text-slate-600'}`}>
          {t('measure.spotCheck.screeningTabTitle')}
        </Text>
      </Pressable>

      <Pressable
        key="mode-tab-spot-check"
        onPress={() => {
          if (!locked) onChangeMode('spot_check');
        }}
        className={`px-4 py-2 rounded-xl flex-row items-center gap-1.5 will-change-variable ${
          measureMode === 'spot_check' ? 'bg-white shadow-xs' : 'opacity-75'
        }`}
      >
        <Zap size={14} color={measureMode === 'spot_check' ? '#059669' : '#64748B'} strokeWidth={2.4} />
        <Text className={`text-xs font-bold ${measureMode === 'spot_check' ? 'text-slate-900' : 'text-slate-600'}`}>
          {t('measure.spotCheck.tabTitle')}
        </Text>
      </Pressable>
    </View>
  );
}

const IDLE_RADAR_THEMES = {
  spot_check: {
    ringStroke: '#6EE7B7',
    guideGradient: ['rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0.5)', 'rgba(236, 253, 245, 0.4)'] as const,
    guideBorder: 'rgba(167, 243, 208, 0.8)',
    podBorder: '#ECFDF5',
    podShadow: '0px 12px 28px rgba(5, 150, 105, 0.16)',
    iconBgClass: 'bg-emerald-50/80',
    titleClass: 'text-[14px] font-bold text-slate-800 tracking-tight text-center',
    subClass: 'text-[11px] font-medium text-slate-400 mt-0.5 text-center',
  },
  afib: {
    ringStroke: '#A8C8F0',
    guideGradient: ['rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0.5)', 'rgba(239, 246, 255, 0.4)'] as const,
    guideBorder: 'rgba(191, 219, 254, 0.8)',
    podBorder: '#F0F9FF',
    podShadow: '0px 12px 28px rgba(13, 110, 253, 0.14)',
    iconBgClass: 'bg-blue-50/80',
    titleClass: 'text-[14px] font-bold text-[#1E3A8A] tracking-tight',
    subClass: 'text-[11px] font-medium text-slate-400 mt-0.5',
  },
};

function IdleRadarPod({
  mode,
  spin,
  t,
}: {
  mode: MeasureMode;
  spin: Animated.AnimatedInterpolation<string>;
  t: TFunction<'health'>;
}) {
  const theme = IDLE_RADAR_THEMES[mode];
  return (
    <View className="relative w-64 h-64 sm:w-72 sm:h-72 items-center justify-center">
      <Animated.View
        style={{
          position: 'absolute',
          width: 270,
          height: 270,
          transform: [{ rotate: spin }],
        }}
      >
        <Svg width={270} height={270} viewBox="0 0 280 280">
          <Circle
            cx="140"
            cy="140"
            r="126"
            fill="none"
            stroke={theme.ringStroke}
            strokeWidth={4.5}
            strokeDasharray="10 12"
            strokeLinecap="round"
            opacity={0.9}
          />
        </Svg>
      </Animated.View>

      <LinearGradient
        colors={theme.guideGradient}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={{
          position: 'absolute',
          width: 210,
          height: 210,
          borderRadius: 105,
          borderWidth: 2,
          borderColor: theme.guideBorder,
        }}
      />

      <View
        style={{
          width: 168,
          height: 168,
          borderRadius: 84,
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: theme.podBorder,
          boxShadow: theme.podShadow,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <View className="w-16 h-16 items-center justify-center mb-1">
          <View className={`absolute inset-0 rounded-full ${theme.iconBgClass}`} />
          {mode === 'spot_check' ? (
            <Zap size={36} color="#059669" strokeWidth={2.4} />
          ) : (
            <StitchHeartEcgIcon size={52} heartColor="#4F80E1" ecgColor="#2563EB" />
          )}
        </View>
        <Text className={theme.titleClass}>{t('measure.ready')}</Text>
        <Text className={theme.subClass}>{t('measure.readySub')}</Text>
      </View>
    </View>
  );
}

function AfibResultPod({ result, t }: { result: HealthRecordResponse; t: TFunction<'health'> }) {
  const resultMeta = getPredictionMeta(result.predictionLabel, result.status);
  return (
    <View
      style={{
        width: 192,
        height: 192,
        borderRadius: 96,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 4,
        borderColor: resultMeta.dot,
        backgroundColor: resultMeta.bg,
        boxShadow: '0px 10px 24px rgba(15, 23, 42, 0.16)',
      }}
    >
      {resultMeta.isRisk ? (
        <ShieldAlert color={resultMeta.dot} size={54} />
      ) : (
        <Heart color={resultMeta.dot} size={54} />
      )}
      <Text className="text-lg font-bold mt-2" style={{ color: resultMeta.text }}>
        {resultMeta.label}
      </Text>
      <Text className="text-xs text-slate-500 font-medium mt-0.5">
        {t('afibHistory.card.afibProbability', { value: ((result.confidence ?? 0) * 100).toFixed(1) })}
      </Text>
      <Pressable
        onPress={() => safeRouter.navigate(`/health-record/${result.id}` as any)}
        hitSlop={8}
        className="mt-1.5 flex-row items-center active:opacity-70"
        style={{ gap: 2 }}
      >
        <Text className="text-xs font-semibold text-[#0D6EFD]">{t('common:actions.viewDetails')}</Text>
        <ChevronRight color="#0D6EFD" size={14} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

function PulseRadarSensorVisual({
  measureMode,
  isSpotChecking,
  countdown,
  isRecording,
  timeLeft,
  isAnalyzing,
  result,
  spin,
  t,
}: {
  measureMode: MeasureMode;
  isSpotChecking: boolean;
  countdown: number | null;
  isRecording: boolean;
  timeLeft: number;
  isAnalyzing: boolean;
  result: HealthRecordResponse | null;
  spin: Animated.AnimatedInterpolation<string>;
  t: TFunction<'health'>;
}) {
  if (measureMode === 'spot_check') {
    if (!isSpotChecking) return <IdleRadarPod mode="spot_check" spin={spin} t={t} />;
    return (
      <View className="relative items-center justify-center w-64 h-64 sm:w-72 sm:h-72">
        <View className="absolute w-72 h-72 rounded-full border border-emerald-300/40" style={{ opacity: 0.7 }} />
        <View className="absolute w-60 h-60 rounded-full border border-emerald-400/25" style={{ opacity: 0.5 }} />
        <SpotCheckActivePod />
      </View>
    );
  }

  if (countdown !== null) {
    return (
      <View
        style={{
          width: 176,
          height: 176,
          borderRadius: 88,
          backgroundColor: '#EFF6FF',
          borderWidth: 6,
          borderColor: '#0D6EFD',
          boxShadow: '0px 8px 20px rgba(13, 110, 253, 0.25)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text className="text-6xl font-extrabold text-[#0D6EFD]">{countdown}</Text>
        <Text className="text-xs font-bold text-blue-600 mt-1 uppercase tracking-wider">
          {t('measure.preparing')}
        </Text>
      </View>
    );
  }

  if (isRecording) {
    return (
      <View className="relative items-center justify-center w-64 h-64 sm:w-72 sm:h-72">
        <View className="absolute w-72 h-72 rounded-full border border-blue-300/40" style={{ opacity: 0.7 }} />
        <View className="absolute w-60 h-60 rounded-full border border-blue-400/25" style={{ opacity: 0.5 }} />
        <View
          style={{
            width: 176,
            height: 176,
            borderRadius: 88,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: '#F0F9FF',
            boxShadow: '0px 12px 28px rgba(225, 29, 72, 0.18)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <HeartPulse color="#E11D48" size={46} strokeWidth={2.2} className="mb-1" />
          <Text className="text-3xl font-extrabold text-rose-600 tracking-tight">{timeLeft}s</Text>
          <Text className="text-[11px] font-bold text-rose-500 uppercase tracking-wider mt-1">
            {t('measure.recording')}
          </Text>
        </View>
      </View>
    );
  }

  if (isAnalyzing) {
    return (
      <View
        style={{
          width: 176,
          height: 176,
          borderRadius: 88,
          backgroundColor: '#F8FAFC',
          borderWidth: 3,
          borderColor: '#0D6EFD',
          boxShadow: '0px 8px 20px rgba(13, 110, 253, 0.2)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="large" color="#0D6EFD" />
        <Text className="text-sm font-bold text-slate-800 mt-3">{t('measure.analyzing')}</Text>
        <Text className="text-[11px] text-slate-400 mt-0.5">{t('measure.analyzingSub')}</Text>
      </View>
    );
  }

  if (result) {
    return <AfibResultPod result={result} t={t} />;
  }

  return <IdleRadarPod mode="afib" spin={spin} t={t} />;
}

function GuidanceChecklistCard({ measureMode, t }: { measureMode: MeasureMode; t: TFunction<'health'> }) {
  return (
    <View style={{ gap: 10, marginBottom: 14 }}>
      <IllustratedMiniBanner
        art={measureMode === 'spot_check' ? 'seniorsMorning' : 'friendsYoga'}
        tone={measureMode === 'spot_check' ? 'warning' : 'success'}
        eyebrow={t('measure.protocolBadge')}
        title={t('measure.ready')}
        description={t('measure.readySub')}
      />
      <View
        className="rounded-2xl p-3.5 border border-[#D4EFE3] flex-row items-center justify-between"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          boxShadow: '0px 2px 8px rgba(19, 42, 66, 0.04)',
        }}
      >
        <View className="flex-row items-center">
          <View className="w-7 h-7 rounded-xl bg-[#E4F8EF] items-center justify-center mr-2">
            <Text className="text-[#0E7C5B] text-xs font-bold">1</Text>
          </View>
          <Text className="text-xs font-semibold text-[#132A42]">{t('measure.steps.sitStill')}</Text>
        </View>
        <View className="w-px h-6 bg-[#E0ECE8]" />
        <View className="flex-row items-center">
          <View className="w-7 h-7 rounded-xl bg-[#E6F4FE] items-center justify-center mr-2">
            <Text className="text-[#1262B3] text-xs font-bold">2</Text>
          </View>
          <Text className="text-xs font-semibold text-[#132A42]">{t('measure.steps.armStill')}</Text>
        </View>
        <View className="w-px h-6 bg-[#E0ECE8]" />
        <View className="flex-row items-center">
          <View className="w-7 h-7 rounded-xl bg-[#FFF0EC] items-center justify-center mr-2">
            <Text className="text-[#C84336] text-xs font-bold">3</Text>
          </View>
          <Text className="text-xs font-semibold text-[#132A42]">{t('measure.steps.noTalking')}</Text>
        </View>
      </View>
    </View>
  );
}

function getAfibCtaStyle(availability: ScreeningAvailability) {
  if (!availability.canScreen) {
    return {
      colors: ['#94A3B8', '#64748B', '#475569'] as const,
      boxShadow: '0px 8px 18px rgba(100, 116, 139, 0.35)',
    };
  }
  if (availability.reason === 'COOLDOWN_ACTIVE') {
    return {
      colors: ['#F59E0B', '#D97706', '#B45309'] as const,
      boxShadow: '0px 8px 18px rgba(217, 119, 6, 0.32)',
    };
  }
  return {
    colors: ['#6CA3FA', '#4D8BF5', '#3B82F6'] as const,
    boxShadow: '0px 8px 18px rgba(59, 130, 246, 0.35)',
  };
}

function MeasurePrimaryAction({
  measureMode,
  isSpotChecking,
  isRecording,
  isConnected,
  countdown,
  isAnalyzing,
  availability,
  onSpotCheckToggle,
  onStartCountdown,
  onManualUpload,
  onCancelMeasurement,
  t,
}: {
  measureMode: MeasureMode;
  isSpotChecking: boolean;
  isRecording: boolean;
  isConnected: boolean;
  countdown: number | null;
  isAnalyzing: boolean;
  availability: ScreeningAvailability;
  onSpotCheckToggle: () => void;
  onStartCountdown: () => void;
  onManualUpload: () => void;
  onCancelMeasurement: () => void;
  t: TFunction<'health'>;
}) {
  if (measureMode === 'spot_check') {
    if (isSpotChecking) {
      return (
        <Pressable
          onPress={onSpotCheckToggle}
          className="w-full bg-rose-500 py-4 rounded-2xl flex-row items-center justify-center shadow-lg shadow-rose-500/30 active:opacity-80 mb-2 gap-2"
        >
          <Square size={18} color="#FFFFFF" fill="#FFFFFF" />
          <Text className="text-base font-bold text-white">{t('measure.spotCheck.stopCta')}</Text>
        </Pressable>
      );
    }

    return (
      <LinearGradient
        colors={['#10B981', '#059669', '#047857']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{
          borderRadius: 16,
          boxShadow: '0px 8px 18px rgba(5, 150, 105, 0.35)',
          opacity: isConnected ? 1 : 0.75,
        }}
      >
        <Pressable
          onPress={onSpotCheckToggle}
          disabled={!isConnected}
          className="w-full py-4 rounded-2xl flex-row items-center justify-center gap-2.5 active:opacity-90"
        >
          <Zap size={20} color="#FFFFFF" strokeWidth={2.4} />
          <Text className="text-white font-bold text-base tracking-wide">
            {t('measure.spotCheck.startCta')}
          </Text>
        </Pressable>
      </LinearGradient>
    );
  }

  if (isRecording) {
    return (
      <View className="gap-2.5 mb-2">
        <Pressable
          onPress={onManualUpload}
          className="w-full bg-rose-500 py-4 rounded-2xl flex-row items-center justify-center shadow-lg shadow-rose-500/30 active:opacity-80"
        >
          <Text className="text-base font-bold text-white">{t('measure.stopAndAnalyze')}</Text>
        </Pressable>
        <Pressable
          onPress={onCancelMeasurement}
          className="w-full py-3 rounded-2xl flex-row items-center justify-center active:opacity-75 bg-slate-100/90 border border-slate-200"
        >
          <Text className="text-sm font-semibold text-slate-600">{t('common:actions.cancel')}</Text>
        </Pressable>
      </View>
    );
  }

  const ctaStyle = getAfibCtaStyle(availability);
  const ctaLabel =
    availability.reason === 'WORKOUT_IN_PROGRESS'
      ? t('measure.cta.workout')
      : isAnalyzing
      ? t('measure.cta.processing')
      : t('measure.cta.start');
  const isDisabled = !isConnected || countdown !== null || isAnalyzing;

  return (
    <LinearGradient
      colors={ctaStyle.colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{
        borderRadius: 16,
        boxShadow: ctaStyle.boxShadow,
        opacity: isDisabled || !availability.canScreen ? 0.75 : 1,
      }}
    >
      <Pressable
        onPress={onStartCountdown}
        disabled={isDisabled}
        className="w-full py-4 rounded-2xl flex-row items-center justify-center gap-2.5 active:opacity-90"
      >
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Path
            d="M2.25 12h3.75l2.25-6 3.75 12 2.25-6H21.75"
            stroke="#FFFFFF"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Text className="text-white font-bold text-base tracking-wide">{ctaLabel}</Text>
      </Pressable>
    </LinearGradient>
  );
}

function MeasureWarningBanner({
  measureMode,
  availability,
  isConnected,
  onSwitchToSpotCheck,
  t,
}: {
  measureMode: MeasureMode;
  availability: ScreeningAvailability;
  isConnected: boolean;
  onSwitchToSpotCheck: () => void;
  t: TFunction<'health'>;
}) {
  if (measureMode === 'afib' && (!availability.canScreen || availability.reason === 'COOLDOWN_ACTIVE')) {
    return (
      <View className="mt-3">
        <View className="flex-row items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-amber-50/90 border border-amber-200/80 shadow-xs">
          <AlertTriangle color="#D97706" size={15} />
          <Text className="text-xs font-semibold text-amber-700 tracking-tight text-center">
            {availability.reason === 'COOLDOWN_ACTIVE'
              ? t('measure.banner.cooldown', { time: availability.formattedRemainingTime })
              : t('measure.banner.workout')}
          </Text>
        </View>

        {availability.reason === 'COOLDOWN_ACTIVE' ? (
          <View className="mt-2.5 p-3 rounded-2xl bg-blue-50/90 border border-blue-200/80">
            <View className="flex-row items-center gap-1.5 mb-1.5">
              <Zap size={14} color="#0D6EFD" />
              <Text className="text-xs font-medium text-blue-900 flex-1">
                {t('measure.spotCheck.cooldownAlternative')}
              </Text>
            </View>
            <Pressable
              onPress={onSwitchToSpotCheck}
              className="bg-blue-600 py-2.5 px-3 rounded-xl flex-row items-center justify-center gap-1.5 active:opacity-85 mt-1"
            >
              <Text className="text-xs font-bold text-white">{t('measure.spotCheck.switchToSpotCheck')}</Text>
              <ArrowRight size={14} color="#FFFFFF" strokeWidth={2.4} />
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }

  if (!isConnected) {
    return (
      <View className="flex-row items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-50/90 border border-rose-200/80 shadow-xs mt-3">
        <AlertTriangle color="#E11D48" size={15} />
        <Text className="text-xs font-semibold text-rose-600 tracking-tight text-center">
          <Trans
            t={t}
            i18nKey="measure.banner.notConnected"
            components={{
              link: (
                <Text
                  className="underline font-bold"
                  onPress={() => safeRouter.navigate('/(public)/scan' as any)}
                />
              ),
            }}
          />
        </Text>
      </View>
    );
  }

  return null;
}

function useAFibMeasureController(initialMode: MeasureMode, t: TFunction<'health'>) {
  const [measureMode, setMeasureMode] = useState<MeasureMode>(initialMode);
  const store = useBleStore(
    useShallow((state) => ({
      isRecordingPpg: state.isRecordingPpg,
      isSpotChecking: state.isSpotChecking,
      isAnalyzing: state.isAnalyzing,
      aiAnalysisResult: state.aiAnalysisResult,
      recordingError: state.recordingError,
      recordingStartedAt: state.recordingStartedAt,
      connectedDeviceId: state.connectedDeviceId,
      setRecordingState: state.setRecordingState,
    }))
  );

  const { availability, workoutStatus, stopWatchWorkout } = useScreeningAvailability();
  const [countdown, setCountdown] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(AFIB_MEASUREMENT_SECONDS);
  const [localUploadMsg, setLocalUploadMsg] = useState<string | null>(null);
  const countdownTimeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const isCountingDownRef = useRef(false);

  const isRecording = store.isRecordingPpg;
  const isSpotChecking = store.isSpotChecking;
  const isAnalyzing = store.isAnalyzing;
  const isConnected = Boolean(store.connectedDeviceId);

  // Timer logic for measuring: đếm lùi AFIB_MEASUREMENT_SECONDS (72 s) và tự động hoàn tất khi về 0s
  useEffect(() => {
    if (!isRecording || !store.recordingStartedAt) return;
    const startedAt = store.recordingStartedAt;
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = Math.max(0, AFIB_MEASUREMENT_SECONDS - elapsed);
      setTimeLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
        void ppgRecorder.stopExportAndUpload().catch((err) => {
          console.warn('[AFibMeasure] Tự động xuất CSV & upload PPG khi hết giờ đo thất bại:', err);
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording, store.recordingStartedAt]);

  const clearAllCountdownTimeouts = useCallback(() => {
    countdownTimeoutsRef.current.forEach((timer) => clearTimeout(timer));
    countdownTimeoutsRef.current = [];
    isCountingDownRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      clearAllCountdownTimeouts();
      if (useBleStore.getState().isSpotChecking) {
        void bleService.stopSpotCheck().catch(() => {});
      }
    };
  }, [clearAllCountdownTimeouts]);

  const startMeasurement = useCallback(async () => {
    try {
      ppgRecorder.start();
      await bleService.sendCommand('CMD:START_SCREENING');
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('settings:ble.recording.startFailed');
      ppgRecorder.cancelRecording(msg);
    }
  }, [t]);

  const beginCountdownFlow = useCallback(() => {
    if (isCountingDownRef.current || isRecording || isAnalyzing || !isConnected) return;
    clearAllCountdownTimeouts();
    isCountingDownRef.current = true;
    setLocalUploadMsg(null);
    setTimeLeft(AFIB_MEASUREMENT_SECONDS);
    store.setRecordingState({ aiAnalysisResult: null, recordingError: null });
    setCountdown(3);

    const t2 = setTimeout(() => setCountdown(2), 1000);
    const t1 = setTimeout(() => setCountdown(1), 2000);
    const tStart = setTimeout(() => {
      setCountdown(null);
      isCountingDownRef.current = false;
      void startMeasurement();
    }, 3000);
    countdownTimeoutsRef.current = [t2, t1, tStart];
  }, [clearAllCountdownTimeouts, isAnalyzing, isConnected, isRecording, startMeasurement, store]);

  const startCountdown = useCallback(() => {
    if (isCountingDownRef.current || isRecording || isAnalyzing) return;
    const current = getAFibScreeningAvailability();
    if (!current.canScreen && current.reason === 'WORKOUT_IN_PROGRESS') {
      const hasAppWorkout = workoutStatus === 'ACTIVE' || workoutStatus === 'PAUSED' || workoutStatus === 'COUNTDOWN';
      Alert.alert(t('screening.workoutPaused.title'), t('screening.workoutPaused.measureMessage'), [
        { text: t('screening.understood'), style: 'cancel' },
        hasAppWorkout
          ? { text: t('screening.workoutPaused.openWorkout'), onPress: () => safeRouter.navigate('/workout/active' as any) }
          : { text: t('screening.workoutPaused.stopWatchWorkout'), style: 'destructive', onPress: () => stopWatchWorkout() },
      ]);
      return;
    }
    if (!isConnected) return;
    if (current.reason === 'COOLDOWN_ACTIVE') {
      Alert.alert(
        t('screening.cooldown.title'),
        t('screening.cooldown.warningMessage', { time: current.formattedRemainingTime }),
        [
          { text: t('common:actions.cancel'), style: 'cancel' },
          { text: t('screening.cooldown.continueMeasure'), onPress: () => beginCountdownFlow() },
        ]
      );
      return;
    }
    beginCountdownFlow();
  }, [beginCountdownFlow, isAnalyzing, isConnected, isRecording, stopWatchWorkout, t, workoutStatus]);

  const handleSpotCheckToggle = useCallback(async () => {
    if (!isConnected) return;
    try {
      if (isSpotChecking) await bleService.stopSpotCheck();
      else await bleService.startSpotCheck();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('settings:ble.recording.startFailed');
      Alert.alert(t('common:error.title'), msg);
    }
  }, [isConnected, isSpotChecking, t]);

  const handleManualUpload = useCallback(async () => {
    if (!isRecording) return;
    setLocalUploadMsg(t('measure.processingData'));
    try {
      await ppgRecorder.stopExportAndUpload();
    } catch (err: any) {
      setLocalUploadMsg(err?.message || t('measure.uploadError'));
    }
  }, [isRecording, t]);

  const handleCancelMeasurement = useCallback(async () => {
    ppgRecorder.cancelRecording(t('ppg.cancelled'));
    setLocalUploadMsg(null);
    setTimeLeft(AFIB_MEASUREMENT_SECONDS);
    try {
      await bleService.sendCommand('CMD:IDLE');
    } catch (err) {
      console.warn('[AFibMeasure] Failed to send IDLE command on cancel:', err);
    }
  }, [t]);

  return {
    measureMode,
    setMeasureMode,
    isRecording,
    isSpotChecking,
    isAnalyzing,
    result: store.aiAnalysisResult,
    error: store.recordingError,
    isConnected,
    availability,
    countdown,
    timeLeft,
    localUploadMsg,
    startCountdown,
    handleSpotCheckToggle,
    handleManualUpload,
    handleCancelMeasurement,
  };
}

function MeasureInstructionText({ measureMode, t }: { measureMode: MeasureMode; t: TFunction<'health'> }) {
  return (
    <View className="items-center mt-0.5">
      <Text className="text-[13px] leading-relaxed text-slate-600 font-medium max-w-[320px] text-center">
        {measureMode === 'spot_check' ? (
          t('measure.spotCheck.description')
        ) : (
          <Trans
            t={t}
            i18nKey="measure.instruction"
            components={{ b: <Text className="font-bold text-[#0B1E3F]" /> }}
          />
        )}
      </Text>
    </View>
  );
}

function MeasureStatusFeedback({
  error,
  localUploadMsg,
  pendingUploadCount,
}: {
  error: string | null;
  localUploadMsg: string | null;
  pendingUploadCount: number;
}) {
  const showError = Boolean(error) && pendingUploadCount === 0;
  const showLocalMsg = !showError && Boolean(localUploadMsg) && pendingUploadCount === 0;

  return (
    <View className="mt-4 w-full px-4" style={{ gap: 8 }}>
      <PendingPpgBanner syncToMeasureScreen />
      {showError ? (
        <View className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 flex-row items-center">
          <AlertTriangle color="#E11D48" size={18} className="mr-2" />
          <Text className="text-xs font-semibold text-rose-700 flex-1">{error}</Text>
        </View>
      ) : null}
      {showLocalMsg ? (
        <Text className="text-xs text-slate-500 font-medium text-center">{localUploadMsg}</Text>
      ) : null}
    </View>
  );
}

export default function AFibMeasureScreen() {
  const { t } = useTranslation('health');
  const params = useLocalSearchParams<{ mode?: string }>();
  const initialMode: MeasureMode = params.mode === 'spot_check' ? 'spot_check' : 'afib';
  const currentUserId = useAuthStore((state) => state.user?.userId);
  const pendingUploadCount = usePendingPpgStore(
    (state) => selectPendingForUser(state.items, currentUserId).length,
  );
  const spin = useSpinInterpolation();
  const ctrl = useAFibMeasureController(initialMode, t);

  const handleShowProtocolInfo = () => {
    Alert.alert(t('measure.protocolBadge'), t('measure.protocolSteps'), [
      { text: t('screening.understood'), style: 'default' },
    ]);
  };

  const isLiveActive = ctrl.isRecording || ctrl.isSpotChecking;
  const isIdleEmpty = !isLiveActive && ctrl.countdown === null && !ctrl.isAnalyzing && !ctrl.result;
  const screenTitle = ctrl.measureMode === 'spot_check' ? t('measure.spotCheck.tabTitle') : t('measure.title');

  return (
    <ScreenWrapper
      title={screenTitle}
      statusBarStyle="dark"
      backgroundComponent={<MeasureAmbientBackground />}
      headerLeft={
        <Pressable
          onPress={() => safeRouter.back()}
          className="w-11 h-11 rounded-full bg-white/95 shadow-sm border border-blue-100 items-center justify-center active:opacity-80"
          style={{ boxShadow: '0px 2px 6px rgba(13, 110, 253, 0.08)' }}
          aria-label={t('common:actions.back')}
        >
          <ArrowLeft color={THEME.colors.primary} size={20} strokeWidth={2.4} />
        </Pressable>
      }
      headerRight={
        <Pressable
          onPress={handleShowProtocolInfo}
          className="w-11 h-11 rounded-full bg-slate-100/90 items-center justify-center shadow-inner active:opacity-80"
          aria-label={t('measure.settingsAria')}
        >
          <Settings color="#64748B" size={18} strokeWidth={2} />
        </Pressable>
      }
    >
      <View className="px-6 flex-1 justify-between pb-7 pt-1">
        <MeasureModeTabs
          measureMode={ctrl.measureMode}
          locked={isLiveActive}
          onChangeMode={ctrl.setMeasureMode}
          t={t}
        />

        <MeasureInstructionText measureMode={ctrl.measureMode} t={t} />

        <View className="flex-1 items-center justify-center my-4">
          <PulseRadarSensorVisual
            measureMode={ctrl.measureMode}
            isSpotChecking={ctrl.isSpotChecking}
            countdown={ctrl.countdown}
            isRecording={ctrl.isRecording}
            timeLeft={ctrl.timeLeft}
            isAnalyzing={ctrl.isAnalyzing}
            result={ctrl.result}
            spin={spin}
            t={t}
          />

          <MeasureStatusFeedback
            error={ctrl.error}
            localUploadMsg={ctrl.localUploadMsg}
            pendingUploadCount={pendingUploadCount}
          />
        </View>

        {isLiveActive ? <LiveMeasurementCard /> : null}

        <View className="w-full">
          {isIdleEmpty ? <GuidanceChecklistCard measureMode={ctrl.measureMode} t={t} /> : null}

          <View className="w-full">
            <MeasurePrimaryAction
              measureMode={ctrl.measureMode}
              isSpotChecking={ctrl.isSpotChecking}
              isRecording={ctrl.isRecording}
              isConnected={ctrl.isConnected}
              countdown={ctrl.countdown}
              isAnalyzing={ctrl.isAnalyzing}
              availability={ctrl.availability}
              onSpotCheckToggle={() => void ctrl.handleSpotCheckToggle()}
              onStartCountdown={ctrl.startCountdown}
              onManualUpload={() => void ctrl.handleManualUpload()}
              onCancelMeasurement={() => void ctrl.handleCancelMeasurement()}
              t={t}
            />

            <MeasureWarningBanner
              measureMode={ctrl.measureMode}
              availability={ctrl.availability}
              isConnected={ctrl.isConnected}
              onSwitchToSpotCheck={() => ctrl.setMeasureMode('spot_check')}
              t={t}
            />
          </View>
        </View>
      </View>
    </ScreenWrapper>
  );
}
