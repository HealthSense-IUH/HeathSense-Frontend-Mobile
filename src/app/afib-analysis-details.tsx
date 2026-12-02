import React, { useState, useMemo } from 'react';
import { View, Text, ActivityIndicator, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft, Info, Plus } from 'lucide-react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BarChart } from 'react-native-gifted-charts';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { TimeFilterTabs } from '@/components/features/health/statistics/TimeFilterTabs';
import { PeriodSelector } from '@/components/features/health/statistics/PeriodSelector';
import { ChartLegend } from '@/components/features/health/statistics/ChartLegend';
import { SummaryDonutChart } from '@/components/features/health/statistics/SummaryDonutChart';
import { useHealthStatistics, type StatisticsPeriod } from '@/hooks/useHealthStatistics';
import type { HealthStatisticsResponse } from '@/types/health-records';
import { currentIntlLocale } from '@/i18n';

const STAT_COLORS = {
  NORMAL: '#10B981',
  UNCERTAIN: '#94A3B8',
  AFIB_SUSPECTED: '#F59E0B',
  AFIB_RISK: '#EF4444',
};

interface ChartMetrics {
  plotWidth: number;
  yAxisWidth: number;
  barWidth: number;
  spacing: number;
  initialSpacing: number;
}

interface StackedBarItem {
  stacks: { value: number; color: string; borderTopLeftRadius?: number; borderTopRightRadius?: number }[];
  label: string;
}

function getMondayTime(x: Date): number {
  const m = new Date(x.getFullYear(), x.getMonth(), x.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m.getTime();
}

function canNavigateNext(activeFilter: StatisticsPeriod, referenceDate: Date): boolean {
  const now = new Date();
  if (activeFilter === 'DAY') {
    const refDay = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate()).getTime();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return refDay < today;
  }
  if (activeFilter === 'WEEK') {
    return getMondayTime(referenceDate) < getMondayTime(now);
  }
  if (activeFilter === 'MONTH') {
    return referenceDate.getFullYear() * 12 + referenceDate.getMonth() < now.getFullYear() * 12 + now.getMonth();
  }
  return referenceDate.getFullYear() < now.getFullYear();
}

function shiftReferenceDate(activeFilter: StatisticsPeriod, referenceDate: Date, delta: 1 | -1): Date {
  const next = new Date(referenceDate);
  if (activeFilter === 'DAY') next.setDate(next.getDate() + delta);
  else if (activeFilter === 'WEEK') next.setDate(next.getDate() + 7 * delta);
  else if (activeFilter === 'MONTH') next.setMonth(next.getMonth() + delta);
  else next.setFullYear(next.getFullYear() + delta);
  return next;
}

function formatPeriodText(activeFilter: StatisticsPeriod, d: Date, t: TFunction<'health'>): string {
  const locale = currentIntlLocale();
  const dayMonth = (x: Date) => x.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });
  if (activeFilter === 'DAY') return t('analysis.period.day', { date: dayMonth(d) });
  if (activeFilter === 'WEEK') {
    const monday = new Date(d);
    monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return `${dayMonth(monday)} - ${dayMonth(sunday)}`;
  }
  if (activeFilter === 'MONTH') {
    return t('analysis.period.month', {
      month: d.getMonth() + 1,
      year: d.getFullYear(),
      monthName: t(`heatmap.months.${d.getMonth()}`),
    });
  }
  return t('analysis.period.year', { year: d.getFullYear() });
}

function formatBadgeLabel(
  activeFilter: StatisticsPeriod,
  d: Date,
  periodText: string,
  t: TFunction<'health'>
): string {
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  const sameMonth = sameYear && d.getMonth() === now.getMonth();
  if (activeFilter === 'DAY') return sameMonth && d.getDate() === now.getDate() ? t('common:date.today') : periodText;
  if (activeFilter === 'WEEK') return getMondayTime(d) === getMondayTime(now) ? t('analysis.badge.thisWeek') : periodText;
  if (activeFilter === 'MONTH') return sameMonth ? t('analysis.badge.thisMonth') : periodText;
  return sameYear ? t('analysis.badge.thisYear') : periodText;
}

function formatAxisLabel(label: string, activeFilter: StatisticsPeriod): string {
  if (activeFilter === 'MONTH') {
    const day = parseInt(label, 10);
    return day === 1 || day % 5 === 0 ? label : '';
  }
  if (activeFilter === 'DAY') {
    const hour = parseInt(label, 10);
    return hour === 0 || hour === 6 || hour === 12 || hour === 18 || hour === 23 ? label : '';
  }
  return label;
}

function buildStackedChartData(
  data: HealthStatisticsResponse | null | undefined,
  activeFilter: StatisticsPeriod
): { chartData: StackedBarItem[]; maxValue: number } {
  if (!data?.chartData || data.chartData.length === 0) {
    return { chartData: [], maxValue: 10 };
  }

  let max = 0;
  const mapped: StackedBarItem[] = data.chartData.map((item) => {
    const stacks: StackedBarItem['stacks'] = [];
    let stackSum = 0;
    if (item.normalCount > 0) {
      stacks.push({ value: item.normalCount, color: STAT_COLORS.NORMAL });
      stackSum += item.normalCount;
    }
    if (item.uncertainCount > 0) {
      stacks.push({ value: item.uncertainCount, color: STAT_COLORS.UNCERTAIN, borderTopLeftRadius: 2, borderTopRightRadius: 2 });
      stackSum += item.uncertainCount;
    }
    if (item.afibSuspectedCount > 0) {
      stacks.push({ value: item.afibSuspectedCount, color: STAT_COLORS.AFIB_SUSPECTED, borderTopLeftRadius: 2, borderTopRightRadius: 2 });
      stackSum += item.afibSuspectedCount;
    }
    if (item.afibRiskCount > 0) {
      stacks.push({ value: item.afibRiskCount, color: STAT_COLORS.AFIB_RISK, borderTopLeftRadius: 2, borderTopRightRadius: 2 });
      stackSum += item.afibRiskCount;
    }
    if (stacks.length === 0) {
      stacks.push({ value: 0, color: 'transparent' });
    }
    if (stackSum > max) max = stackSum;

    return {
      stacks,
      label: formatAxisLabel(item.label, activeFilter),
    };
  });

  const calcMax = Math.max(10, Math.ceil((max * 1.2) / 4) * 4);
  return { chartData: mapped, maxValue: calcMax };
}

function computeChartMetrics(
  chartContainerWidth: number,
  windowWidth: number,
  barCount: number,
  activeFilter: StatisticsPeriod
): ChartMetrics {
  const fallbackWidth = Math.max(220, windowWidth - 80); // mx-5 (40) + p-5 (40)
  const availableWidth = chartContainerWidth > 0 ? chartContainerWidth : fallbackWidth;
  const yAxisWidth = 34;
  const plotWidth = Math.max(180, availableWidth - yAxisWidth);
  const count = Math.max(1, barCount);
  const step = plotWidth / count;
  const ratio = activeFilter === 'WEEK' ? 0.48 : activeFilter === 'YEAR' ? 0.52 : 0.56;
  const barWidth = Math.max(3, Math.min(22, Math.floor(step * ratio)));
  const spacing = Math.max(2, Math.floor((plotWidth - barWidth * count) / count));
  const initialSpacing = Math.max(2, Math.floor(spacing / 2));
  return { plotWidth, yAxisWidth, barWidth, spacing, initialSpacing };
}

function AnalysisChartCard({
  activeFilter,
  chartData,
  maxValue,
  chartMetrics,
  chartContainerWidth,
  onContainerWidthChange,
  year,
  emptyLabel,
}: {
  activeFilter: StatisticsPeriod;
  chartData: StackedBarItem[];
  maxValue: number;
  chartMetrics: ChartMetrics;
  chartContainerWidth: number;
  onContainerWidthChange: (width: number) => void;
  year: number;
  emptyLabel: string;
}) {
  return (
    <View
      className="bg-white rounded-3xl p-5 border border-slate-100 mx-5 mt-2"
      style={{
        boxShadow: '0px 4px 20px rgba(13, 110, 253, 0.05)',
      }}
    >
      <View
        className="relative w-full pb-2"
        onLayout={(e) => {
          const nextWidth = Math.round(e.nativeEvent.layout.width);
          if (nextWidth > 0 && nextWidth !== chartContainerWidth) {
            onContainerWidthChange(nextWidth);
          }
        }}
      >
        {chartData.length > 0 ? (
          <BarChart
            key={`${activeFilter}-${chartMetrics.plotWidth}`}
            isAnimated
            animationDuration={450}
            stackData={chartData}
            width={chartMetrics.plotWidth}
            yAxisLabelWidth={chartMetrics.yAxisWidth}
            barWidth={chartMetrics.barWidth}
            spacing={chartMetrics.spacing}
            initialSpacing={chartMetrics.initialSpacing}
            endSpacing={4}
            disableScroll
            xAxisThickness={1}
            xAxisColor="#CBD5E1"
            yAxisThickness={0}
            rulesType="dashed"
            rulesColor="#E2E8F0"
            dashWidth={3}
            dashGap={3}
            yAxisTextStyle={{ color: '#94A3B8', fontSize: 10, fontWeight: '600' }}
            xAxisLabelTextStyle={{ color: '#94A3B8', fontSize: 10, textAlign: 'center' }}
            noOfSections={4}
            maxValue={maxValue}
            height={180}
          />
        ) : (
          <View style={{ height: 180, justifyContent: 'center', alignItems: 'center' }}>
            <View className="w-full h-0.5 border-b border-dashed border-slate-300 mb-3" />
            <Text className="text-slate-400 font-medium text-xs">{emptyLabel}</Text>
          </View>
        )}
        <Text className="text-slate-600 font-bold text-[10px] mt-1 pl-1">{year}</Text>
      </View>

      <ChartLegend />
    </View>
  );
}

function AnalysisContent({
  loading,
  error,
  data,
  activeFilter,
  chartData,
  maxValue,
  chartMetrics,
  chartContainerWidth,
  onContainerWidthChange,
  year,
  badgeLabel,
  onMeasureNow,
  t,
}: {
  loading: boolean;
  error: string | null;
  data: HealthStatisticsResponse | null | undefined;
  activeFilter: StatisticsPeriod;
  chartData: StackedBarItem[];
  maxValue: number;
  chartMetrics: ChartMetrics;
  chartContainerWidth: number;
  onContainerWidthChange: (width: number) => void;
  year: number;
  badgeLabel: string;
  onMeasureNow: () => void;
  t: TFunction<'health'>;
}) {
  if (loading) {
    return (
      <View className="py-20 justify-center items-center">
        <ActivityIndicator size="large" color="#0D6EFD" />
        <Text className="mt-4 text-slate-500 font-medium text-sm">{t('common:state.loading')}</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View className="py-12 justify-center items-center px-6">
        <View className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex-row items-center">
          <Text className="text-rose-700 font-semibold text-sm">{error}</Text>
        </View>
      </View>
    );
  }

  const totalResults =
    (data?.totalNormal || 0) +
    (data?.totalAfibRisk || 0) +
    (data?.totalAfibSuspected || 0) +
    (data?.totalUncertain || 0);

  return (
    <>
      <View className="px-5 pt-2 pb-1">
        <View className="flex-row items-baseline flex-wrap">
          <Text className="text-3xl font-extrabold text-slate-900 leading-none tracking-tight mr-1.5">
            {totalResults}
          </Text>
          <Text className="text-sm font-medium text-slate-700">
            <Trans
              t={t}
              i18nKey="analysis.summary"
              values={{ riskCount: data?.totalAfibRisk || 0 }}
              components={{ b: <Text className="font-bold text-slate-900" /> }}
            />
          </Text>
        </View>
      </View>

      <AnalysisChartCard
        activeFilter={activeFilter}
        chartData={chartData}
        maxValue={maxValue}
        chartMetrics={chartMetrics}
        chartContainerWidth={chartContainerWidth}
        onContainerWidthChange={onContainerWidthChange}
        year={year}
        emptyLabel={t('analysis.emptyRange')}
      />

      <SummaryDonutChart
        total={totalResults}
        stats={{
          normal: data?.totalNormal || 0,
          uncertain: data?.totalUncertain || 0,
          afibSuspected: data?.totalAfibSuspected || 0,
          afibRisk: data?.totalAfibRisk || 0,
        }}
        badgeLabel={badgeLabel}
      />

      <View className="mx-5 mt-3 mb-4 bg-blue-50/70 border border-blue-100 rounded-2xl p-4 flex-row items-start space-x-3">
        <View className="w-6 h-6 rounded-full bg-[#0D6EFD] items-center justify-center shrink-0 mt-0.5 shadow-sm">
          <Info color="#FFFFFF" size={14} strokeWidth={3} />
        </View>
        <Text className="flex-1 text-xs text-blue-900 leading-relaxed ml-2">
          {t('analysis.clinicalNote')}
        </Text>
      </View>

      <View className="px-5 mt-1 mb-6">
        <Pressable
          onPress={onMeasureNow}
          className="w-full py-3.5 px-4 bg-medical-500 active:bg-medical-600 rounded-2xl flex-row items-center justify-center active:opacity-80"
          style={{
            boxShadow: '0px 6px 16px rgba(13, 110, 253, 0.35)',
          }}
        >
          <Plus color="#FFFFFF" size={20} strokeWidth={2.5} />
          <Text className="text-white font-bold text-base tracking-wide ml-2">
            {t('analysis.measureNowCta')}
          </Text>
        </Pressable>
      </View>
    </>
  );
}

export default function AFibAnalysisDetailsScreen() {
  const { t } = useTranslation('health');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [activeFilter, setActiveFilter] = useState<StatisticsPeriod>('DAY');
  const [referenceDate, setReferenceDate] = useState(new Date());
  const [chartContainerWidth, setChartContainerWidth] = useState(0);

  const { data, loading, error } = useHealthStatistics(activeFilter, referenceDate);

  const canGoNext = useMemo(() => canNavigateNext(activeFilter, referenceDate), [activeFilter, referenceDate]);
  const periodText = useMemo(() => formatPeriodText(activeFilter, referenceDate, t), [activeFilter, referenceDate, t]);
  const badgeLabel = useMemo(
    () => formatBadgeLabel(activeFilter, referenceDate, periodText, t),
    [activeFilter, referenceDate, periodText, t]
  );
  const { chartData, maxValue } = useMemo(() => buildStackedChartData(data, activeFilter), [data, activeFilter]);
  const chartMetrics = useMemo(
    () => computeChartMetrics(chartContainerWidth, windowWidth, chartData.length, activeFilter),
    [chartContainerWidth, windowWidth, chartData.length, activeFilter]
  );

  const handlePrev = () => setReferenceDate((prev) => shiftReferenceDate(activeFilter, prev, -1));
  const handleNext = () => {
    if (canGoNext) {
      setReferenceDate((prev) => shiftReferenceDate(activeFilter, prev, 1));
    }
  };

  return (
    <View className="flex-1 bg-[#F4F7FC]">
      <StatusBar style="dark" animated />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right']}>
        <View className="px-5 py-3 flex-row items-center justify-between relative">
          <Pressable
            onPress={() => router.back()}
            className="w-10 h-10 rounded-full bg-white items-center justify-center border border-slate-100 active:opacity-80"
            style={{
              boxShadow: '0px 4px 12px rgba(13, 110, 253, 0.06)',
            }}
            aria-label={t('common:actions.back')}
          >
            <ChevronLeft color="#334155" size={20} strokeWidth={2.4} />
          </Pressable>

          <Text className="text-xl font-extrabold text-slate-900 tracking-tight text-center flex-1 pr-1">
            {t('analysis.title')}
          </Text>

          <View className="w-10 h-10" />
        </View>

        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          <TimeFilterTabs activeFilter={activeFilter} onChange={setActiveFilter} />

          <PeriodSelector
            year={referenceDate.getFullYear()}
            monthText={periodText}
            onPrev={handlePrev}
            onNext={handleNext}
            disableNext={!canGoNext}
          />

          <AnalysisContent
            loading={loading}
            error={error}
            data={data}
            activeFilter={activeFilter}
            chartData={chartData}
            maxValue={maxValue}
            chartMetrics={chartMetrics}
            chartContainerWidth={chartContainerWidth}
            onContainerWidthChange={setChartContainerWidth}
            year={referenceDate.getFullYear()}
            badgeLabel={badgeLabel}
            onMeasureNow={() => router.push('/afib-measure' as any)}
            t={t}
          />
          <View style={{ height: Math.max(insets.bottom, 24) }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
