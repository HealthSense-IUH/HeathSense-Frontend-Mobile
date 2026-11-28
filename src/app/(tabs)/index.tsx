import React, { useState, useEffect } from 'react';
import { ActivityIndicator, InteractionManager, Pressable, Text, TouchableOpacity, View } from 'react-native';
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
import { getLocalDateStr, useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { stepTrackingService } from '@/services/workout/stepTrackingService';
import { useMyRecords } from '@/hooks/useHealthHistory';
import { useHealthStatistics } from '@/hooks/useHealthStatistics';
import { prefetchConsultationData } from '@/hooks/useConsultationsLogic';
import { getHealthStatisticsApi, getMyRecordsApi } from '@/services/health-records';
import { nutritionApi } from '@/services/nutrition.service';
import { QUERY_KEYS } from '@/constants/queryKeys';
import { queryClient } from '@/utils/queryClient';
import { getPredictionMeta } from '@/constants/healthRecords';
import { formatHrvNumber, formatRecordDate } from '@/utils/formatters';
import { currentIntlLocale } from '@/i18n';

/** Lời chào theo giờ trong ngày (giống web MemberGreetingBanner). */
function greetingByHour(hour: number, t: TFunction<'health'>): { text: string; sub: string } {
  const slot = hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'evening';
  return { text: t(`greeting.${slot}.text`), sub: t(`greeting.${slot}.subtext`) };
}

const cardShadow = { boxShadow: '0 4px 14px rgba(19, 42, 66, 0.05)' };

/** Thời điểm của số liệu trên thẻ: trực tiếp từ thiết bị / cộng dồn hôm nay / lần đo gần nhất. */
type StatScope = 'live' | 'today' | 'latest';
const SCOPE_STYLE: Record<StatScope, { bg: string; text: string }> = {
  live: { bg: '#E2F8EE', text: '#0F7A5B' },
  today: { bg: '#E6F3FE', text: '#145EA8' },
  latest: { bg: '#F2F6F4', text: '#52697D' },
};

function StatCard({
  label,
  icon,
  iconBg,
  borderColor = '#E0ECE8',
  scope,
  value,
  unit,
  hint,
  onPress,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  iconBg: string;
  borderColor?: string;
  scope: StatScope;
  value?: string;
  unit?: string;
  hint?: string;
  onPress?: () => void;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation('health');
  const chip = SCOPE_STYLE[scope];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className="w-[48%] mb-3 rounded-3xl bg-white/95 border p-3.5 active:opacity-80"
      style={{ borderColor, ...cardShadow }}
    >
      <View className="flex-row items-center justify-between mb-2.5">
        <View className="h-8 w-8 rounded-xl items-center justify-center" style={{ backgroundColor: iconBg }}>
          {icon}
        </View>
        <View className="px-2 py-0.5 rounded-full" style={{ backgroundColor: chip.bg }}>
          <Text className="text-[10px] font-semibold" style={{ color: chip.text }}>{t(`home.overview.scope.${scope}`)}</Text>
        </View>
      </View>
      <Text className="text-[11px] font-semibold text-slate-500" numberOfLines={1}>{label}</Text>
      {children ?? (
        <Text className="text-2xl font-bold text-slate-900 mt-0.5" numberOfLines={1}>
          {value}
          {unit ? <Text className="text-xs font-normal text-slate-500"> {unit}</Text> : null}
        </Text>
      )}
      {hint ? <Text className="text-[11px] text-slate-500 mt-1" numberOfLines={1}>{hint}</Text> : null}
    </Pressable>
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
  // Bước / calo hôm nay = tổng các buổi tập hôm nay (đồng hồ chỉ đếm bước khi đang tập); đọc sessions để tự cập nhật
  const sessions = useWorkoutCatalogStore((state) => state.sessions);
  const todayStats = useWorkoutCatalogStore.getState().getTodayStats();

  const [dailySteps, setDailySteps] = useState<number>(() =>
    Math.max(stepTrackingService.getTodayTotalSteps(), todayStats.totalSteps)
  );
  const stepGoal = stepTrackingService.getStoredStepGoal();
  const stepPercent = stepGoal > 0 ? Math.min(100, Math.round((dailySteps / stepGoal) * 100)) : 0;

  useEffect(() => {
    let isMounted = true;
    stepTrackingService.getHourlySteps(new Date()).then(({ totalSteps }) => {
      if (isMounted) {
        setDailySteps(Math.max(totalSteps, stepTrackingService.getTodayTotalSteps(), todayStats.totalSteps));
      }
    }).catch(() => {});

    const unsubscribe = stepTrackingService.startLiveTracking((liveTotal) => {
      if (isMounted) {
        setDailySteps(Math.max(liveTotal, todayStats.totalSteps));
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [todayStats.totalSteps]);

  // Tổng quan như web: 5 lần đo gần nhất + thống kê tầm soát cả năm
  const { data: recentPage, isLoading: loadingRecent } = useMyRecords(1, 5);
  const [statsDate] = useState(() => new Date());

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
  const todayKey = getLocalDateStr(statsDate);
  const todaySessionCount = sessions.filter((s) => getLocalDateStr(s.startedAt) === todayKey).length;
  const { data: stats } = useHealthStatistics('YEAR', statsDate);
  const recentRecords = recentPage?.content ?? [];
  const latest = recentRecords[0] ?? null;
  const latestMeta = latest ? getPredictionMeta(latest.predictionLabel, latest.status) : null;
  const latestHr = latest?.hrvFeatures?.HR_mean ? Math.round(Number(latest.hrvFeatures.HR_mean)) : null;
  const latestRmssd = latest?.hrvFeatures?.RMSSD ? Number(latest.hrvFeatures.RMSSD) : null;
  const latestSdnn = latest?.hrvFeatures?.SDNN ? Number(latest.hrvFeatures.SDNN) : null;
  const totalNormal = stats?.totalNormal || 0;
  const totalWarning = (stats?.totalAfibRisk || 0) + (stats?.totalAfibSuspected || 0);
  const totalScreenings = totalNormal + totalWarning + (stats?.totalUncertain || 0);

  const isConnected = Boolean(connectedDevice);
  const liveHr = isConnected && currentBPM > 0 ? currentBPM : null;
  const liveSpo2 = isConnected && currentSpO2 > 0 ? currentSpO2 : null;
  const greeting = greetingByHour(statsDate.getHours(), t);
  const displayName = user?.fullName || user?.email?.split('@')[0] || t('greeting.fallbackName');
  const locale = currentIntlLocale();

  return (
    <ScreenWrapper
      title="HealthSense"
      withBottomNav
      statusBarStyle="dark"
      backgroundComponent={<BackgroundGradient />}
      headerRight={
        <TouchableOpacity
          onPress={() => {
            setTimeout(() => {
              router.push('/(public)/scan' as any);
            }, 50);
          }}
          activeOpacity={0.8}
          className="flex-row items-center gap-1.5 py-1.5 px-3 rounded-full bg-white/95 border shadow-sm"
          style={{
            borderColor: isConnected ? '#B7EED7' : '#C8E2FA',
            boxShadow: '0 2px 8px rgba(22, 163, 122, 0.10)',
          }}
        >
          <Bluetooth color={isConnected ? THEME.colors.statusNormal : THEME.colors.primary} size={14} strokeWidth={2.4} />
          <Text className="text-xs font-bold" style={{ color: isConnected ? THEME.colors.statusNormal : THEME.colors.primary }}>
            {isConnected ? (knownDevice?.name || t('home.ble.connected')) : t('home.ble.waiting')}
          </Text>
          {isConnected && batteryLevel !== null ? (
            <View className="flex-row items-center pl-1 border-l border-emerald-200" style={{ gap: 2 }}>
              <Battery color={THEME.colors.statusNormal} size={12} />
              <Text className="text-[11px] font-bold text-emerald-700">{batteryLevel}%</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      }
    >
      <View className="px-5 mt-2">
        {emergencyActive && (
          <View className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4">
            <Text className="text-base font-bold text-red-700">Emergency detected</Text>
            <Text className="text-sm text-red-700 mt-1">
              {emergencyType ?? 'EMERGENCY'}
              {typeof emergencyCountdownSeconds === 'number' ? ` • ${emergencyCountdownSeconds}s left` : ''}
            </Text>
            <View className="flex-row gap-3 mt-3">
              <TouchableOpacity
                onPress={() => {
                  void cancelEmergency().catch(() => {});
                }}
                className="flex-1 rounded-xl bg-red-600 px-4 py-3 items-center"
                activeOpacity={0.85}
              >
                <Text className="text-white font-bold">Cancel SOS</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => router.push('/(public)/scan' as any)}
                className="rounded-xl bg-white border border-red-200 px-4 py-3 items-center"
                activeOpacity={0.85}
              >
                <Text className="text-red-700 font-bold">Device</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Banner chào theo giờ trong ngày nền pastel sáng đồng bộ bộ tranh minh họa */}
        <MemberGreetingHero
          hour={statsDate.getHours()}
          badge={t('common:lifestyle.dashboardTitle')}
          greetingText={greeting.text}
          displayName={displayName}
          subtext={greeting.sub}
        />

        {/* Tổng quan sức khỏe: 6 thẻ đồng bộ tông màu tranh minh họa */}
        <View className="mb-3 flex-row items-center justify-between" style={{ gap: 8 }}>
          <View className="flex-1">
            <Text className="text-lg font-extrabold text-[#132A42] tracking-tight">{t('home.overview.title')}</Text>
            <Text className="text-xs text-[#52697D]">{t('home.overview.description')}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/afib-analysis-details' as any)}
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
            iconBg="#FFF1EE"
            borderColor="#FFD5CE"
            scope={liveHr ? 'live' : 'latest'}
            value={liveHr ? String(liveHr) : latestHr ? String(latestHr) : '--'}
            unit={t('common:units.bpm')}
            hint={
              liveHr
                ? t('home.overview.heartRate.latestHint', { value: latestHr ? `${latestHr} ${t('common:units.bpm')}` : '--' })
                : latest
                ? formatRecordDate(latest.createdAt)
                : loadingRecent
                ? t('common:state.loading')
                : t('common:state.noData')
            }
            onPress={latest ? () => router.push(`/health-record/${latest.id}` as any) : undefined}
          />
          <StatCard
            label={t('home.overview.spo2.title')}
            icon={<Droplets size={16} color="#1CA3C8" />}
            iconBg="#E7F8FD"
            borderColor="#BCEAF7"
            scope="live"
            value={liveSpo2 ? String(liveSpo2) : '--'}
            unit={t('common:units.percent')}
            hint={
              !isConnected
                ? t('home.overview.noDevice')
                : liveSpo2
                ? liveSpo2 >= 95 ? t('home.overview.spo2.normal') : t('home.overview.spo2.low')
                : t('home.overview.waitingSignal')
            }
            onPress={
              isConnected
                ? () => router.push({ pathname: '/afib-measure', params: { mode: 'spot_check' } } as any)
                : () => router.push('/(public)/scan' as any)
            }
          />
          <StatCard
            label={t('home.overview.afib.title')}
            icon={<Activity size={16} color="#1877D2" />}
            iconBg="#E8F4FE"
            borderColor="#C4E0FB"
            scope="latest"
            hint={totalScreenings > 0 ? t('home.overview.afib.screenings', { total: totalScreenings, normal: totalNormal }) : t('home.overview.afib.noScreenings')}
            onPress={() => router.push('/(tabs)/history' as any)}
          >
            {latestMeta ? (
              <View className="flex-row items-center mt-1.5" style={{ gap: 6 }}>
                <PredictionBadge meta={latestMeta} size="sm" />
                {latest?.confidence !== null && latest?.confidence !== undefined ? (
                  <Text className="text-sm font-bold text-slate-900">{(latest.confidence * 100).toFixed(1)}%</Text>
                ) : null}
              </View>
            ) : (
              <Text className="text-sm font-semibold text-slate-400 mt-1.5">{t('home.overview.afib.noAssessment')}</Text>
            )}
          </StatCard>
          <StatCard
            label={t('home.overview.hrv.title')}
            icon={<Waves size={16} color="#8B74E8" />}
            iconBg="#F3F0FF"
            borderColor="#DCD3FC"
            scope="latest"
            value={latestRmssd ? formatHrvNumber(latestRmssd, 1) : '--'}
            unit={t('home.overview.hrv.unit')}
            hint={t('home.overview.hrv.sdnn', { value: latestSdnn ? formatHrvNumber(latestSdnn, 1) : '--' })}
            onPress={latest ? () => router.push(`/health-record/${latest.id}` as any) : undefined}
          />
          <StatCard
            label={t('home.overview.steps.title')}
            icon={<Footprints size={16} color="#16A37A" />}
            iconBg="#E6FAF2"
            borderColor="#BBEBD6"
            scope="today"
            value={dailySteps.toLocaleString(locale)}
            unit={t('common:units.steps')}
            hint={t('home.overview.steps.goal', { goal: stepGoal.toLocaleString(locale), percent: stepPercent })}
            onPress={() => router.push('/workout/steps' as any)}
          />
          <StatCard
            label={t('home.overview.calories.title')}
            icon={<Flame size={16} color="#E68A1E" />}
            iconBg="#FFF7E4"
            borderColor="#FCE0A6"
            scope="today"
            value={todayStats.caloriesBurned.toLocaleString(locale)}
            unit={t('common:units.kcal')}
            hint={todaySessionCount > 0 ? t('home.overview.calories.sessions', { count: todaySessionCount }) : t('home.overview.calories.noSessions')}
            onPress={() => router.push('/workout' as any)}
          />
        </View>

        {/* Chăm sóc hằng ngày */}
        <Text className="text-lg font-extrabold text-[#132A42] tracking-tight mb-3 mt-2">{t('home.dailyCare.title')}</Text>
        <View className="flex-row flex-wrap justify-between mb-2">
          <LifestyleNavCard
            art="familyMeal"
            tone="success"
            badge={t('common:lifestyle.cards.nutrition.badge')}
            title={t('common:lifestyle.cards.nutrition.title')}
            description={t('common:lifestyle.cards.nutrition.description')}
            cta={t('common:lifestyle.cards.nutrition.cta')}
            onPress={() => router.push('/nutrition' as any)}
          />
          <LifestyleNavCard
            art="friendsJogging"
            tone="cyan"
            badge={t('common:lifestyle.cards.workout.badge')}
            title={t('common:lifestyle.cards.workout.title')}
            description={t('common:lifestyle.cards.workout.description')}
            cta={t('common:lifestyle.cards.workout.cta')}
            onPress={() => router.push('/workout' as any)}
          />
          <LifestyleNavCard
            art="doctorFamilyCare"
            tone="lavender"
            badge={t('common:lifestyle.cards.care.badge')}
            title={t('common:lifestyle.cards.care.title')}
            description={t('common:lifestyle.cards.care.description')}
            cta={t('common:lifestyle.cards.care.cta')}
            onPress={() => router.push('/(tabs)/consultation' as any)}
          />
          <LifestyleNavCard
            art="seniorsMorning"
            tone="warning"
            badge={t('common:lifestyle.cards.reports.badge')}
            title={t('common:lifestyle.cards.reports.title')}
            description={t('common:lifestyle.cards.reports.description')}
            cta={t('common:lifestyle.cards.reports.cta')}
            onPress={() => router.push('/reports' as any)}
          />
        </View>

        {/* Tầm soát rung nhĩ */}
        <Text className="text-lg font-extrabold text-[#132A42] tracking-tight mb-3 mt-3">{t('home.afibSection')}</Text>
        <AFibScreeningCard />

        {/* Lịch sử đo gần đây (gọn 3 lần mới nhất để tránh lặp với tab Lịch sử) */}
        {loadingRecent && recentRecords.length === 0 ? (
          <View className="mt-2 rounded-3xl bg-white/95 border border-[#DEEDE8] py-8 items-center" style={cardShadow}>
            <ActivityIndicator color={THEME.colors.primary} />
          </View>
        ) : recentRecords.length === 0 ? (
          <View className="mt-2">
            <IllustratedEmptyState
              art="friendsParkTea"
              tone="warning"
              title={t('memberDashboard.recent.title')}
              description={t('memberDashboard.recent.empty')}
              ctaLabel={t('screening.card.cta.start')}
              onPressCta={() => router.push('/afib-measure' as any)}
            />
          </View>
        ) : (
          <View className="mt-2 rounded-3xl bg-white/95 border border-[#DEEDE8] overflow-hidden" style={cardShadow}>
            <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-[#EDF5F1]">
              <View className="flex-1">
                <Text className="text-base font-extrabold text-[#132A42]">{t('memberDashboard.recent.title')}</Text>
                <Text className="text-xs text-[#52697D] mt-0.5">{t('memberDashboard.recent.description')}</Text>
              </View>
              <Pressable onPress={() => router.push('/(tabs)/history' as any)} className="flex-row items-center active:opacity-70" style={{ gap: 2 }}>
                <Text className="text-xs font-bold" style={{ color: THEME.colors.primary }}>{t('common:actions.viewAll')}</Text>
                <ChevronRight size={14} color={THEME.colors.primary} />
              </Pressable>
            </View>
            {recentRecords.slice(0, 3).map((record, idx, list) => {
              const meta = getPredictionMeta(record.predictionLabel, record.status);
              const hr = record.hrvFeatures?.HR_mean ? Math.round(Number(record.hrvFeatures.HR_mean)) : null;
              const pct = record.confidence !== null && record.confidence !== undefined ? (record.confidence * 100).toFixed(1) : null;
              return (
                <Pressable
                  key={String(record.id)}
                  onPress={() => router.push(`/health-record/${record.id}` as any)}
                  className={`px-4 py-3 flex-row items-center active:bg-[#F5FBF8] ${idx < list.length - 1 ? 'border-b border-[#EDF5F1]' : ''}`}
                  style={{ gap: 10 }}
                >
                  <View className="w-1.5 h-9 rounded-full" style={{ backgroundColor: meta.dot }} />
                  <View className="flex-1">
                    <Text className="text-xs font-semibold text-[#132A42]">{formatRecordDate(record.createdAt)}</Text>
                    <View className="flex-row items-center mt-1" style={{ gap: 6 }}>
                      <PredictionBadge meta={meta} size="sm" />
                      <Text className="text-[11px] text-[#52697D]">{pct !== null ? `${pct}%` : '--'}{hr ? ` • ${hr} ${t('common:units.bpm')}` : ''}</Text>
                    </View>
                  </View>
                  <Eye size={16} color="#94A3B8" />
                </Pressable>
              );
            })}
          </View>
        )}
        <View className="h-6" />
      </View>
    </ScreenWrapper>
  );
}
