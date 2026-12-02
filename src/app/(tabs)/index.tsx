import React, { useState, useEffect } from 'react';
import { ActivityIndicator, InteractionManager, Pressable, Text, TouchableOpacity, View, type ImageSourcePropType } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  Activity,
  BarChart3,
  Battery,
  Bluetooth,
  ChevronRight,
  Droplets,
  Eye,
  Flame,
  Footprints,
  HeartPulse,
  Waves,
} from 'lucide-react-native';
import { BackgroundGradient } from '@/components/ui/BackgroundGradient';
import {
  IllustratedEmptyState,
  LifestyleNavCard,
  MemberGreetingHero,
} from '@/components/illustrations/LifestyleShowcase';
import { useBleStore } from '@/services/ble-management/bleStore';
import { useAuthStore } from '@/services/authentication/authStore';
import { useBLE } from '@/context/BLEContext';
import { AFibScreeningCard } from '@/components/features/health/AFibScreeningCard';
import { PredictionBadge } from '@/components/features/health/PredictionBadge';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { THEME } from '@/constants/theme';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { stepTrackingService } from '@/services/workout/stepTrackingService';
import { useMyRecords } from '@/hooks/useHealthHistory';
import { prefetchConsultationData } from '@/hooks/useConsultationsLogic';
import { getHealthStatisticsApi, getMyRecordsApi } from '@/services/health-records';
import { nutritionApi } from '@/services/nutrition.service';
import { QUERY_KEYS } from '@/constants/queryKeys';
import { queryClient } from '@/utils/queryClient';
import { getPredictionMeta } from '@/constants/healthRecords';
import { formatHrvNumber, formatRecordDate } from '@/utils/formatters';
import { currentIntlLocale } from '@/i18n';
import type { HealthRecordResponse } from '@/types/health-records';

/** Lời chào theo giờ trong ngày (giống web MemberGreetingBanner). */
function greetingByHour(hour: number, t: TFunction<'health'>): { text: string; sub: string } {
  const slot = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
  return { text: t(`greeting.${slot}.text`), sub: t(`greeting.${slot}.subtext`) };
}

const APP_LOGO = require('../../../assets/images/icon.png') as ImageSourcePropType;
const cardShadow = { boxShadow: '0 4px 14px rgba(19, 42, 66, 0.06)' };

function useTodayDailySteps(workoutSteps: number): number {
  const [dailySteps, setDailySteps] = useState<number>(() =>
    Math.max(stepTrackingService.getTodayTotalSteps(), workoutSteps)
  );

  useEffect(() => {
    let isMounted = true;
    stepTrackingService
      .getHourlySteps(new Date())
      .then(({ totalSteps }) => {
        if (isMounted) {
          setDailySteps(Math.max(totalSteps, stepTrackingService.getTodayTotalSteps(), workoutSteps));
        }
      })
      .catch(() => {});

    const unsubscribe = stepTrackingService.startLiveTracking((liveTotal) => {
      if (isMounted) {
        setDailySteps(Math.max(liveTotal, workoutSteps));
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [workoutSteps]);

  return dailySteps;
}

function useHomePrefetch(statsDate: Date) {
  // Tải sẵn dữ liệu ngầm cho 4 mục Chăm sóc hằng ngày sau khi Home dựng xong để bấm vào là hiện liền
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      const y = statsDate.getFullYear();
      const m = String(statsDate.getMonth() + 1).padStart(2, '0');
      const d = String(statsDate.getDate()).padStart(2, '0');
      const dateKey = `${y}-${m}-${d}`;
      let timezone = 'UTC';
      try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      } catch {
        // giữ UTC mặc định
      }

      void queryClient.prefetchQuery({
        queryKey: ['nutrition', 'groups'],
        queryFn: nutritionApi.getGroups,
        staleTime: 10 * 60 * 1000,
      });
      void queryClient.prefetchQuery({
        queryKey: ['nutrition', 'diet-prescription'],
        queryFn: nutritionApi.getMyDietPrescription,
        staleTime: 10 * 60 * 1000,
      });
      void queryClient.prefetchQuery({
        queryKey: [QUERY_KEYS.HEALTH_RECORDS, 'reports', 100],
        queryFn: () => getMyRecordsApi(1, 100),
        staleTime: 5 * 60 * 1000,
      });
      void queryClient.prefetchQuery({
        queryKey: [QUERY_KEYS.HEALTH_STATS, 'MONTH', dateKey, timezone],
        queryFn: () => getHealthStatisticsApi('MONTH', dateKey, timezone),
        staleTime: 5 * 60 * 1000,
      });
      void prefetchConsultationData();
      void stepTrackingService.getPast7DaysSteps(0).catch(() => {});
      void useWorkoutCatalogStore.getState().syncSessionsWithBackend().catch(() => {});
    });
    return () => task.cancel();
  }, [statsDate]);
}

function StatCard({
  label,
  icon,
  bgColors,
  borderColor,
  labelColor,
  value,
  unit,
  progress,
  progressColor,
  onPress,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  bgColors: [string, string];
  borderColor: string;
  labelColor: string;
  value?: string;
  unit?: string;
  progress?: number;
  progressColor?: string;
  onPress?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className="w-[48%] mb-3 rounded-3xl overflow-hidden border active:opacity-85"
      style={{ borderColor, ...cardShadow }}
    >
      <LinearGradient
        colors={bgColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flexGrow: 1, justifyContent: 'space-between' }}
        className="p-3.5"
      >
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <View className="h-8 w-8 rounded-xl bg-white/95 items-center justify-center">
            {icon}
          </View>
          <Text
            className="text-[12px] font-bold flex-1"
            style={{ color: labelColor }}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>

        <View className="mt-2.5">
          {children ?? (
            <Text className="text-2xl font-extrabold text-[#132A42] tracking-tight" numberOfLines={1}>
              {value}
              {unit ? (
                <Text className="text-xs font-semibold" style={{ color: labelColor }}>
                  {' '}
                  {unit}
                </Text>
              ) : null}
            </Text>
          )}
          {typeof progress === 'number' && progressColor ? (
            <View className="mt-2 h-1.5 rounded-full bg-white/80 overflow-hidden">
              <View
                className="h-full rounded-full"
                style={{ width: `${Math.max(4, Math.min(100, progress))}%`, backgroundColor: progressColor }}
              />
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </Pressable>
  );
}

function HomeHeaderLogo() {
  return (
    <View
      className="h-9 w-9 rounded-xl bg-white p-1 border border-[#D4EFE3] items-center justify-center"
      style={{ boxShadow: '0 2px 6px rgba(22, 163, 122, 0.12)' }}
    >
      <Image
        source={APP_LOGO}
        style={{ width: '100%', height: '100%', borderRadius: 6 }}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={0}
      />
    </View>
  );
}

function BleStatusPill({
  isConnected,
  deviceName,
  batteryLevel,
  onPress,
  t,
}: {
  isConnected: boolean;
  deviceName?: string | null;
  batteryLevel: number | null;
  onPress: () => void;
  t: TFunction<'health'>;
}) {
  const accentColor = isConnected ? THEME.colors.statusNormal : THEME.colors.primary;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      className="flex-row items-center gap-1.5 py-1.5 px-3 rounded-full bg-white/95 border shadow-sm"
      style={{
        borderColor: isConnected ? '#B7EED7' : '#C8E2FA',
        boxShadow: '0 2px 8px rgba(22, 163, 122, 0.10)',
      }}
    >
      <Bluetooth color={accentColor} size={14} strokeWidth={2.4} />
      <Text className="text-xs font-bold" style={{ color: accentColor }}>
        {isConnected ? (deviceName || t('home.ble.connected')) : t('home.ble.waiting')}
      </Text>
      {isConnected && batteryLevel !== null ? (
        <View className="flex-row items-center pl-1 border-l border-emerald-200" style={{ gap: 2 }}>
          <Battery color={THEME.colors.statusNormal} size={12} />
          <Text className="text-[11px] font-bold text-emerald-700">{batteryLevel}%</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

function EmergencyBanner({
  emergencyType,
  countdownSeconds,
  onCancelSos,
  onOpenDevice,
}: {
  emergencyType: string | null;
  countdownSeconds: number | null;
  onCancelSos: () => void;
  onOpenDevice: () => void;
}) {
  return (
    <View className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4">
      <Text className="text-base font-bold text-red-700">Emergency detected</Text>
      <Text className="text-sm text-red-700 mt-1">
        {emergencyType ?? 'EMERGENCY'}
        {typeof countdownSeconds === 'number' ? ` • ${countdownSeconds}s left` : ''}
      </Text>
      <View className="flex-row gap-3 mt-3">
        <TouchableOpacity
          onPress={onCancelSos}
          className="flex-1 rounded-xl bg-red-600 px-4 py-3 items-center"
          activeOpacity={0.85}
        >
          <Text className="text-white font-bold">Cancel SOS</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onOpenDevice}
          className="rounded-xl bg-white border border-red-200 px-4 py-3 items-center"
          activeOpacity={0.85}
        >
          <Text className="text-red-700 font-bold">Device</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function HealthOverviewGrid({
  latest,
  liveHr,
  liveSpo2,
  isConnected,
  dailySteps,
  stepPercent,
  caloriesBurned,
  locale,
  onOpenRoute,
  t,
}: {
  latest: HealthRecordResponse | null;
  liveHr: number | null;
  liveSpo2: number | null;
  isConnected: boolean;
  dailySteps: number;
  stepPercent: number;
  caloriesBurned: number;
  locale: string;
  onOpenRoute: (route: any) => void;
  t: TFunction<'health'>;
}) {
  const latestMeta = latest ? getPredictionMeta(latest.predictionLabel, latest.status) : null;
  const latestHr = latest?.hrvFeatures?.HR_mean ? Math.round(Number(latest.hrvFeatures.HR_mean)) : null;
  const latestRmssd = latest?.hrvFeatures?.RMSSD ? Number(latest.hrvFeatures.RMSSD) : null;
  const displayedHr = liveHr ?? latestHr;
  const openLatest = latest ? () => onOpenRoute(`/health-record/${latest.id}`) : undefined;
  const openSpo2 = () =>
    onOpenRoute(isConnected ? { pathname: '/afib-measure', params: { mode: 'spot_check' } } : '/(public)/scan');

  return (
    <>
      <View className="mb-3 flex-row items-center justify-between" style={{ gap: 8 }}>
        <Text className="text-lg font-extrabold text-[#132A42] tracking-tight flex-1" numberOfLines={1}>
          {t('home.overview.title')}
        </Text>
        <Pressable
          onPress={() => onOpenRoute('/afib-analysis-details')}
          className="flex-row items-center px-3 py-1.5 rounded-full bg-[#E6F3FE] border border-[#B7DAFB] active:opacity-80"
          style={{ gap: 4 }}
        >
          <BarChart3 size={14} color={THEME.colors.primary} />
          <Text className="text-xs font-bold" style={{ color: THEME.colors.primary }}>{t('analysis.title')}</Text>
          <ChevronRight size={13} color={THEME.colors.primary} />
        </Pressable>
      </View>
      <View className="flex-row flex-wrap justify-between">
        <StatCard
          label={t('home.overview.heartRate.title')}
          icon={<HeartPulse size={16} color="#F26B5B" />}
          bgColors={['#FFE6E1', '#FFF3F0']}
          borderColor="#FFC4B8"
          labelColor="#B83B2E"
          value={displayedHr ? String(displayedHr) : '--'}
          unit={t('common:units.bpm')}
          onPress={openLatest}
        />
        <StatCard
          label={t('home.overview.spo2.title')}
          icon={<Droplets size={16} color="#1CA3C8" />}
          bgColors={['#DCF4FC', '#EEF9FE']}
          borderColor="#A9DFF2"
          labelColor="#0E6F8A"
          value={liveSpo2 ? String(liveSpo2) : '--'}
          unit={t('common:units.percent')}
          onPress={openSpo2}
        />
        <StatCard
          label={t('home.overview.afib.title')}
          icon={<Activity size={16} color="#1877D2" />}
          bgColors={['#DFEEFF', '#EFF6FF']}
          borderColor="#B3D3FA"
          labelColor="#1659A8"
          onPress={() => onOpenRoute('/(tabs)/history')}
        >
          {latestMeta ? (
            <View className="flex-row items-center flex-wrap" style={{ gap: 6 }}>
              <PredictionBadge meta={latestMeta} size="sm" />
              {latest?.confidence != null ? (
                <Text className="text-sm font-extrabold text-[#132A42]">{(latest.confidence * 100).toFixed(1)}%</Text>
              ) : null}
            </View>
          ) : (
            <Text className="text-sm font-bold text-[#1659A8]/70">--</Text>
          )}
        </StatCard>
        <StatCard
          label={t('home.overview.hrv.title')}
          icon={<Waves size={16} color="#8B74E8" />}
          bgColors={['#ECE6FF', '#F6F3FF']}
          borderColor="#D1C2FB"
          labelColor="#5E43C2"
          value={latestRmssd ? formatHrvNumber(latestRmssd, 1) : '--'}
          unit={t('common:units.ms')}
          onPress={openLatest}
        />
        <StatCard
          label={t('home.overview.steps.title')}
          icon={<Footprints size={16} color="#16A37A" />}
          bgColors={['#DDF7EB', '#EEFBF5']}
          borderColor="#A5E4C8"
          labelColor="#0D7556"
          value={dailySteps.toLocaleString(locale)}
          unit={t('common:units.steps')}
          progress={stepPercent}
          progressColor="#16A37A"
          onPress={() => onOpenRoute('/workout/steps')}
        />
        <StatCard
          label={t('home.overview.calories.title')}
          icon={<Flame size={16} color="#E68A1E" />}
          bgColors={['#FFEFC9', '#FFF8E6']}
          borderColor="#F8D283"
          labelColor="#A85A0B"
          value={caloriesBurned.toLocaleString(locale)}
          unit={t('common:units.kcal')}
          onPress={() => onOpenRoute('/workout')}
        />
      </View>
    </>
  );
}

function DailyCareGrid({
  onOpenRoute,
  t,
}: {
  onOpenRoute: (route: any) => void;
  t: TFunction<'health'>;
}) {
  return (
    <>
      <Text className="text-lg font-extrabold text-[#132A42] tracking-tight mb-3 mt-2">{t('home.dailyCare.title')}</Text>
      <View className="flex-row flex-wrap justify-between mb-2">
        <LifestyleNavCard
          art="familyMeal"
          tone="success"
          badge={t('common:lifestyle.cards.nutrition.badge')}
          title={t('common:lifestyle.cards.nutrition.title')}
          cta={t('common:lifestyle.cards.nutrition.cta')}
          onPress={() => onOpenRoute('/nutrition')}
        />
        <LifestyleNavCard
          art="friendsJogging"
          tone="cyan"
          badge={t('common:lifestyle.cards.workout.badge')}
          title={t('common:lifestyle.cards.workout.title')}
          cta={t('common:lifestyle.cards.workout.cta')}
          onPress={() => onOpenRoute('/workout')}
        />
        <LifestyleNavCard
          art="doctorFamilyCare"
          tone="lavender"
          badge={t('common:lifestyle.cards.care.badge')}
          title={t('common:lifestyle.cards.care.title')}
          cta={t('common:lifestyle.cards.care.cta')}
          onPress={() => onOpenRoute('/(tabs)/consultation')}
        />
        <LifestyleNavCard
          art="seniorsMorning"
          tone="warning"
          badge={t('common:lifestyle.cards.reports.badge')}
          title={t('common:lifestyle.cards.reports.title')}
          cta={t('common:lifestyle.cards.reports.cta')}
          onPress={() => onOpenRoute('/reports')}
        />
      </View>
    </>
  );
}

function RecentRecordsSection({
  loading,
  records,
  onOpenRoute,
  t,
}: {
  loading: boolean;
  records: HealthRecordResponse[];
  onOpenRoute: (route: any) => void;
  t: TFunction<'health'>;
}) {
  if (loading && records.length === 0) {
    return (
      <View className="mt-2 rounded-3xl bg-white/95 border border-[#DEEDE8] py-8 items-center" style={cardShadow}>
        <ActivityIndicator color={THEME.colors.primary} />
      </View>
    );
  }

  if (records.length === 0) {
    return (
      <View className="mt-2">
        <IllustratedEmptyState
          art="friendsParkTea"
          tone="warning"
          title={t('memberDashboard.recent.title')}
          description={t('memberDashboard.recent.empty')}
          ctaLabel={t('screening.card.cta.start')}
          onPressCta={() => onOpenRoute('/afib-measure')}
        />
      </View>
    );
  }

  const visibleRecords = records.slice(0, 3);
  return (
    <View className="mt-2 rounded-3xl bg-white/95 border border-[#DEEDE8] overflow-hidden" style={cardShadow}>
      <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-[#EDF5F1]">
        <Text className="text-base font-extrabold text-[#132A42] flex-1">{t('memberDashboard.recent.title')}</Text>
        <Pressable onPress={() => onOpenRoute('/(tabs)/history')} className="flex-row items-center active:opacity-70" style={{ gap: 2 }}>
          <Text className="text-xs font-bold" style={{ color: THEME.colors.primary }}>{t('common:actions.viewAll')}</Text>
          <ChevronRight size={14} color={THEME.colors.primary} />
        </Pressable>
      </View>
      {visibleRecords.map((record, idx) => {
        const meta = getPredictionMeta(record.predictionLabel, record.status);
        const hr = record.hrvFeatures?.HR_mean ? Math.round(Number(record.hrvFeatures.HR_mean)) : null;
        const pct = record.confidence != null ? (record.confidence * 100).toFixed(1) : null;
        return (
          <Pressable
            key={String(record.id)}
            onPress={() => onOpenRoute(`/health-record/${record.id}`)}
            className={`px-4 py-3 flex-row items-center active:bg-[#F5FBF8] ${idx < visibleRecords.length - 1 ? 'border-b border-[#EDF5F1]' : ''}`}
            style={{ gap: 10 }}
          >
            <View className="w-1.5 h-9 rounded-full" style={{ backgroundColor: meta.dot }} />
            <View className="flex-1">
              <Text className="text-xs font-semibold text-[#132A42]">{formatRecordDate(record.createdAt)}</Text>
              <View className="flex-row items-center mt-1" style={{ gap: 6 }}>
                <PredictionBadge meta={meta} size="sm" />
                <Text className="text-[11px] text-[#52697D]">
                  {pct !== null ? `${pct}%` : '--'}
                  {hr ? ` • ${hr} ${t('common:units.bpm')}` : ''}
                </Text>
              </View>
            </View>
            <Eye size={16} color="#94A3B8" />
          </Pressable>
        );
      })}
    </View>
  );
}

export default function HomeScreen() {
  const { t } = useTranslation('health');
  const router = useRouter();
  const { cancelEmergency } = useBLE();
  const user = useAuthStore((state) => state.user);
  const currentBPM = useBleStore((state) => state.currentBPM);
  const currentSpO2 = useBleStore((state) => state.currentSpO2);
  const connectedDevice = useBleStore((state) => state.connectedDeviceId);
  const knownDevice = useBleStore((state) => state.knownDevice);
  const batteryLevel = useBleStore((state) => state.batteryLevel);
  const emergencyActive = useBleStore((state) => state.emergencyActive);
  const emergencyType = useBleStore((state) => state.emergencyType);
  const emergencyCountdownSeconds = useBleStore((state) => state.emergencyCountdownSeconds);

  // Bước / calo hôm nay = tổng các buổi tập hôm nay (đồng hồ chỉ đếm bước khi đang tập); đăng ký sessions để tự cập nhật
  useWorkoutCatalogStore((state) => state.sessions);
  const todayStats = useWorkoutCatalogStore.getState().getTodayStats();
  const dailySteps = useTodayDailySteps(todayStats.totalSteps);
  const stepGoal = stepTrackingService.getStoredStepGoal();
  const stepPercent = stepGoal > 0 ? Math.min(100, Math.round((dailySteps / stepGoal) * 100)) : 0;

  // Tổng quan như web: 5 lần đo gần nhất + thống kê tầm soát cả năm
  const { data: recentPage, isLoading: loadingRecent } = useMyRecords(1, 5);
  const [statsDate] = useState(() => new Date());
  useHomePrefetch(statsDate);

  const recentRecords = recentPage?.content ?? [];
  const isConnected = Boolean(connectedDevice);
  const liveHr = isConnected && currentBPM > 0 ? currentBPM : null;
  const liveSpo2 = isConnected && currentSpO2 > 0 ? currentSpO2 : null;
  const greeting = greetingByHour(statsDate.getHours(), t);
  const displayName = user?.fullName || user?.email?.split('@')[0] || t('greeting.fallbackName');
  const locale = currentIntlLocale();

  const openRoute = (route: any) => router.push(route);
  const openScanDeferred = () => {
    setTimeout(() => {
      router.push('/(public)/scan' as any);
    }, 50);
  };

  return (
    <ScreenWrapper
      title="HealthSense"
      titleLeft={<HomeHeaderLogo />}
      withBottomNav
      statusBarStyle="dark"
      backgroundComponent={<BackgroundGradient />}
      headerRight={
        <BleStatusPill
          isConnected={isConnected}
          deviceName={knownDevice?.name}
          batteryLevel={batteryLevel}
          onPress={openScanDeferred}
          t={t}
        />
      }
    >
      <View className="px-5 mt-2">
        {emergencyActive ? (
          <EmergencyBanner
            emergencyType={emergencyType}
            countdownSeconds={emergencyCountdownSeconds}
            onCancelSos={() => {
              void cancelEmergency().catch(() => {});
            }}
            onOpenDevice={() => openRoute('/(public)/scan')}
          />
        ) : null}

        <MemberGreetingHero
          hour={statsDate.getHours()}
          badge={t('common:lifestyle.dashboardTitle')}
          greetingText={greeting.text}
          displayName={displayName}
          subtext={greeting.sub}
        />

        <HealthOverviewGrid
          latest={recentRecords[0] ?? null}
          liveHr={liveHr}
          liveSpo2={liveSpo2}
          isConnected={isConnected}
          dailySteps={dailySteps}
          stepPercent={stepPercent}
          caloriesBurned={todayStats.caloriesBurned}
          locale={locale}
          onOpenRoute={openRoute}
          t={t}
        />

        <DailyCareGrid onOpenRoute={openRoute} t={t} />

        <Text className="text-lg font-extrabold text-[#132A42] tracking-tight mb-3 mt-3">{t('home.afibSection')}</Text>
        <AFibScreeningCard />

        <RecentRecordsSection
          loading={loadingRecent}
          records={recentRecords}
          onOpenRoute={openRoute}
          t={t}
        />
        <View className="h-6" />
      </View>
    </ScreenWrapper>
  );
}
