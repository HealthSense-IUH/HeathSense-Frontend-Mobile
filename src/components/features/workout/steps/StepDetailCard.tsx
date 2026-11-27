import React from 'react';
import { View, Text } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { RunningShoeIllustration } from './RunningShoeIllustration';
import { DayStepItem } from './Step7DaysCard';
import { useTranslation } from 'react-i18next';
import { currentIntlLocale } from '@/i18n';

interface StepDetailCardProps {
  activeTab: 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS';
  currentSteps: number;
  distanceKm: string;
  caloriesBurned: number;
  hourlyData: { hour: number; steps: number }[];
  past7DaysData: { items: DayStepItem[]; avgSteps: number };
}

export const StepDetailCard: React.FC<StepDetailCardProps> = ({
  activeTab,
  currentSteps,
  distanceKm,
  caloriesBurned,
  hourlyData,
  past7DaysData,
}) => {
  const { t } = useTranslation('workout');
  const rangeTitle =
    activeTab === 'HOURS'
      ? t('steps.detail.range.hours')
      : activeTab === 'DAYS'
      ? t('steps.detail.range.days')
      : activeTab === 'WEEKS'
      ? t('steps.detail.range.weeks')
      : t('steps.detail.range.months');

  // Tính thang trục Y động theo dữ liệu thực tế (chia hết cho 3 mốc đẹp)
  const rawMax =
    activeTab === 'HOURS'
      ? Math.max(0, ...hourlyData.map((item) => item.steps))
      : Math.max(0, ...past7DaysData.items.map((item) => item.steps));
  const stepUnit = activeTab === 'HOURS' ? 300 : 1500;
  const maxY = Math.max(stepUnit * 2, Math.ceil(rawMax / stepUnit) * stepUnit);
  const midHighY = Math.round((maxY * 2) / 3);
  const midLowY = Math.round(maxY / 3);

  return (
    <View
      className="mb-5 rounded-3xl bg-white border border-slate-100 p-6 shadow-xs"
      style={{
        shadowColor: 'rgba(15, 23, 42, 0.04)',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 1,
        shadowRadius: 10,
        elevation: 2,
      }}
    >
      {/* Range Title + Running Shoe Illustration Icon */}
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row items-center">
          <Text className="text-sm font-semibold text-slate-600 mr-1.5">
            {rangeTitle}
          </Text>
          <ChevronRight size={16} color="#94A3B8" />
        </View>

        {/* Running Shoe Vector Artwork */}
        <RunningShoeIllustration />
      </View>

      {/* Large Step Stats */}
      <View className="mt-1 mb-4">
        <View className="flex-row items-baseline gap-2">
          <Text className="text-4xl font-extrabold text-slate-900 tracking-tight">
            {currentSteps.toLocaleString(currentIntlLocale())}
          </Text>
          <Text className="text-base font-bold text-slate-700">{t('common:units.steps')}</Text>
        </View>

        <View className="flex-row items-center gap-3 mt-1.5">
          <Text className="text-xs font-semibold text-slate-500">
            {distanceKm} km
          </Text>
          <Text className="text-xs text-slate-300">|</Text>
          <Text className="text-xs font-semibold text-slate-500">
            {caloriesBurned} kcal
          </Text>
        </View>
      </View>

      {/* DETAILED BAR CHART (Dynamic Y-axis scale) */}
      <View className="pt-4 pb-2 relative">
        {/* Horizontal Gridlines & Y-axis labels on Right */}
        <View className="relative h-44 w-full">
          {/* Top line */}
          <View className="absolute left-0 right-12 top-0 border-b border-slate-100" />
          <Text className="absolute right-0 top-[-6px] text-xs font-medium text-slate-400">
            {maxY.toLocaleString(currentIntlLocale())}
          </Text>

          {/* 2/3 line */}
          <View className="absolute left-0 right-12 top-14 border-b border-slate-100" />
          <Text className="absolute right-0 top-[48px] text-xs font-medium text-slate-400">
            {midHighY.toLocaleString(currentIntlLocale())}
          </Text>

          {/* 1/3 line */}
          <View className="absolute left-0 right-12 top-28 border-b border-slate-100" />
          <Text className="absolute right-0 top-[104px] text-xs font-medium text-slate-400">
            {midLowY.toLocaleString(currentIntlLocale())}
          </Text>

          {/* Baseline 0 */}
          <View className="absolute left-0 right-12 bottom-4 border-b border-slate-200" />
          <Text className="absolute right-0 bottom-2 text-xs font-medium text-slate-400">0</Text>

          {/* Chart Bars according to active tab */}
          {activeTab === 'HOURS' ? (
            <View className="absolute left-2 right-14 bottom-4 h-36 flex-row items-end justify-between">
              {hourlyData.map((item) => {
                const barHeight =
                  item.steps > 0
                    ? Math.min(136, Math.max(8, (item.steps / maxY) * 136))
                    : 0;

                return (
                  <View key={item.hour} className="items-center flex-1">
                    {item.steps > 0 && (
                      <View
                        className="w-1.5 rounded-full bg-[#22C55E]"
                        style={{ height: barHeight }}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          ) : (
            <View className="absolute left-4 right-14 bottom-4 h-36 flex-row items-end justify-between">
              {past7DaysData.items.map((item) => {
                const barH =
                  item.steps > 0
                    ? Math.min(136, Math.max(8, (item.steps / maxY) * 136))
                    : 0;
                return (
                  <View key={`bar-${item.date.toISOString()}`} className="items-center flex-1">
                    {barH > 0 ? (
                      <View
                        className="w-3 rounded-full bg-[#22C55E]"
                        style={{ height: barH }}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* X-axis labels (0, 6, 12, 18 for HOURS; dates for DAYS) */}
        <View className="flex-row items-center justify-between pr-14 pl-2 pt-2">
          {activeTab === 'HOURS' ? (
            <>
              <Text className="text-[11px] text-slate-400 font-medium">0</Text>
              <Text className="text-[11px] text-slate-400 font-medium">6</Text>
              <Text className="text-[11px] text-slate-400 font-medium">12</Text>
              <Text className="text-[11px] text-slate-400 font-medium">18</Text>
            </>
          ) : (
            past7DaysData.items.map((item) => (
              <Text
                key={`lbl-${item.date.toISOString()}`}
                className={`text-[11px] font-bold ${
                  item.isSunday ? 'text-red-500' : 'text-slate-500'
                }`}
              >
                {item.dayNum}
              </Text>
            ))
          )}
        </View>
      </View>
    </View>
  );
};
