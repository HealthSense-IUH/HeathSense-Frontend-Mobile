import React from 'react';
import { View, Text, ScrollView, Pressable, Modal } from 'react-native';
import {
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Timer,
  Footprints,
  Zap,
  Check,
  Dumbbell,
  MapPin,
} from 'lucide-react-native';
import Svg, { Path, Circle, Line } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { safeRouter } from '@/utils/safeNavigation';
import { getExerciseIconComponent } from '@/components/features/workout/workoutThemeUtils';
import { MiniRoutePreview } from '@/components/features/workout/MiniRoutePreview';
import { formatWorkoutDecimal, getExerciseName } from '@/services/workout/workoutI18n';
import { currentIntlLocale } from '@/i18n';
import type { WorkoutSession } from '@/services/workout/workoutTypes';
import {
  computeBarHeight,
  formatChartAxisDuration,
  formatHistoryDuration,
  hasSessionGpsRoute,
  type ChartColumnItem,
  type FilterOption,
  type GroupedSessionDay,
  type PeriodStats,
  type TabView,
} from './historyHelpers';

function MilestoneTentGraphic() {
  return (
    <View className="w-12 h-12 rounded-full overflow-hidden items-center justify-center shadow-xs">
      <Svg width={48} height={48} viewBox="0 0 48 48">
        <Circle cx={24} cy={24} r={22} fill="#F1F5F9" />
        <Path d="M24 10 L36 34 L12 34 Z" fill="#3B82F6" opacity={0.15} />
        <Path d="M12 34 L18 34 L24 20 L20 28 Z" fill="#10B981" />
        <Path d="M18 34 L24 34 L24 16 L22 22 Z" fill="#06B6D4" />
        <Path d="M24 34 L30 34 L26 22 L24 16 Z" fill="#F43F5E" />
        <Path d="M30 34 L36 34 L28 28 L24 20 Z" fill="#84CC16" />
        <Line x1={24} y1={10} x2={24} y2={18} stroke="#1E293B" strokeWidth={1.5} />
        <Path d="M24 10 L29 12.5 L24 15 Z" fill="#EF4444" />
      </Svg>
    </View>
  );
}

interface HistoryTabSwitcherProps {
  activeTab: TabView;
  onSelectTab: (tab: TabView) => void;
}

export function HistoryTabSwitcher({ activeTab, onSelectTab }: HistoryTabSwitcherProps) {
  const { t } = useTranslation('workout');
  const tabs: { key: TabView; label: string }[] = [
    { key: 'DAYS', label: t('history.tabs.days') },
    { key: 'WEEKS', label: t('history.tabs.weeks') },
    { key: 'MONTHS', label: t('history.tabs.months') },
  ];

  return (
    <View className="px-6 py-2.5">
      <View className="flex-row items-center justify-between">
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelectTab(tab.key)}
              className={`px-5 py-2 rounded-full items-center justify-center ${
                isSelected ? 'bg-[#E5E7EB]' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-sm ${
                  isSelected ? 'font-bold text-slate-900' : 'font-medium text-slate-500'
                }`}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ChartColumnBar({
  item,
  isSelected,
  activeTab,
  maxDuration,
  onPress,
}: {
  item: ChartColumnItem;
  isSelected: boolean;
  activeTab: TabView;
  maxDuration: number;
  onPress: () => void;
}) {
  const hasAct = item.durationSeconds > 0;
  const barHeight = computeBarHeight(item.durationSeconds, maxDuration);
  const labelClass = isSelected
    ? 'text-slate-900 font-extrabold'
    : hasAct
      ? 'text-slate-700 font-bold'
      : 'text-slate-400 font-medium';

  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }}
      className="items-center flex-1 active:opacity-75"
    >
      <View className="h-16 justify-end items-center w-full">
        {hasAct && activeTab === 'MONTHS' && (
          <View className="w-2.5 h-2.5 rounded-full bg-amber-400 mb-1" />
        )}
        {hasAct && activeTab !== 'MONTHS' && (
          <View className="w-3 rounded-full bg-[#00C8FF]" style={{ height: barHeight }} />
        )}
      </View>

      <Text className={`text-[11px] mt-2 ${labelClass}`}>{item.label}</Text>
      {isSelected && <View className="w-1.5 h-1.5 rounded-full bg-slate-800 mt-1" />}
    </Pressable>
  );
}

interface HistorySummaryChartCardProps {
  activeTab: TabView;
  rangeLabel: string;
  canGoNext: boolean;
  currentFilterLabel: string;
  activeColumn: ChartColumnItem | undefined;
  columns: ChartColumnItem[];
  activeColumnIndex: number;
  isDistanceSport: boolean;
  maxDurationAcrossColumns: number;
  maxDistanceAcrossColumns: number;
  onOpenCalendar: () => void;
  onShiftPeriod: (dir: -1 | 1) => void;
  onOpenFilterMenu: () => void;
  onSelectColumn: (idx: number) => void;
}

export function HistorySummaryChartCard({
  activeTab,
  rangeLabel,
  canGoNext,
  currentFilterLabel,
  activeColumn,
  columns,
  activeColumnIndex,
  isDistanceSport,
  maxDurationAcrossColumns,
  maxDistanceAcrossColumns,
  onOpenCalendar,
  onShiftPeriod,
  onOpenFilterMenu,
  onSelectColumn,
}: HistorySummaryChartCardProps) {
  const { t } = useTranslation('workout');
  const activeDuration = activeColumn?.durationSeconds || 0;
  const topAxisText = isDistanceSport
    ? formatWorkoutDecimal(maxDistanceAcrossColumns, 2)
    : formatChartAxisDuration(maxDurationAcrossColumns);
  const midAxisText = isDistanceSport
    ? formatWorkoutDecimal(maxDistanceAcrossColumns / 2, 2)
    : formatChartAxisDuration(Math.round(maxDurationAcrossColumns / 2));

  return (
    <View
      className="mx-4 mt-1 mb-5 rounded-3xl bg-white border border-slate-200/80 p-5 shadow-sm relative overflow-hidden"
      style={{ boxShadow: '0px 4px 12px rgba(15, 23, 42, 0.05)' }}
    >
      <View className="flex-row items-center justify-between mb-2">
        <Pressable
          onPress={onOpenCalendar}
          className="flex-row items-center gap-1.5 py-0.5 active:opacity-70"
        >
          <Text className="text-xs font-bold text-slate-700">{rangeLabel}</Text>
          <ChevronDown color="#64748B" size={13} />
        </Pressable>

        <View className="flex-row items-center gap-1">
          <Pressable
            onPress={() => onShiftPeriod(-1)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="w-7 h-7 rounded-full bg-slate-100 items-center justify-center active:opacity-70"
          >
            <ChevronLeft color="#475569" size={15} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            onPress={() => onShiftPeriod(1)}
            disabled={!canGoNext}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className={`w-7 h-7 rounded-full bg-slate-100 items-center justify-center active:opacity-70 ${
              !canGoNext ? 'opacity-35' : ''
            }`}
          >
            <ChevronRight color="#475569" size={15} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>

      <View className="flex-row items-center justify-between mb-3">
        <Pressable
          onPress={onOpenFilterMenu}
          className="flex-row items-center bg-slate-100 px-3.5 py-1.5 rounded-full border border-slate-200/60 active:opacity-75"
        >
          <Text className="text-xs font-bold text-slate-700 mr-1.5">{currentFilterLabel}</Text>
          <ChevronDown color="#64748B" size={13} />
        </Pressable>

        <MilestoneTentGraphic />
      </View>

      {activeDuration > 0 && activeColumn ? (
        <View className="mb-4">
          <Text className="text-4xl font-black text-slate-900 tracking-tight font-sans">
            {formatHistoryDuration(activeColumn.durationSeconds)}
          </Text>
          <View className="flex-row items-center gap-2 mt-1">
            <Text className="text-xs font-semibold text-slate-500">
              {t('history.caloriesLabel')}{' '}
              <Text className="text-purple-600 font-bold">
                {(activeColumn.calories || 0).toLocaleString(currentIntlLocale())} kcal
              </Text>
            </Text>
            <Text className="text-xs text-slate-300">|</Text>
            <Text className="text-xs font-semibold text-slate-500">
              {t('history.sessionsLabel')}{' '}
              <Text className="text-slate-800 font-bold">{activeColumn.count || 0}</Text>
            </Text>
          </View>
        </View>
      ) : (
        <View className="h-6" />
      )}

      <View className="pt-2 pb-1 relative">
        <View className="absolute left-0 right-12 top-0 border-b border-dashed border-slate-200" />
        <View className="absolute left-0 right-12 top-8 border-b border-dashed border-slate-200" />
        <View className="absolute left-0 right-12 top-16 border-b border-dashed border-slate-200" />

        <View className="absolute right-0 top-[-4px] items-end">
          <Text className="text-[10px] text-slate-400 font-medium">
            {isDistanceSport ? t('history.axisDistance') : t('history.axisDuration')}
          </Text>
          <Text className="text-[10px] text-slate-400 font-medium mt-3.5">{topAxisText}</Text>
          <Text className="text-[10px] text-slate-400 font-medium mt-3.5">{midAxisText}</Text>
        </View>

        <View className="flex-row items-end justify-between pr-14 pt-4">
          {columns.map((item, idx) => (
            <ChartColumnBar
              key={item.id}
              item={item}
              isSelected={idx === activeColumnIndex}
              activeTab={activeTab}
              maxDuration={maxDurationAcrossColumns}
              onPress={() => onSelectColumn(idx)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function HistorySessionRow({ session }: { session: WorkoutSession }) {
  const { t } = useTranslation('workout');
  const sessionTimeStr = new Date(session.startedAt).toLocaleTimeString(currentIntlLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const iconElement = React.createElement(
    getExerciseIconComponent(session.iconName || session.exerciseId),
    { color: '#475569', size: 22 }
  );
  const hasGps = hasSessionGpsRoute(session);
  const hasDistance = typeof session.distanceKm === 'number' && session.distanceKm > 0;

  return (
    <Pressable
      onPress={() => {
        safeRouter.navigate({
          pathname: '/workout/summary',
          params: {
            sessionId: session.id,
            exerciseId: session.exerciseId,
            exerciseName: session.exerciseName,
            durationSeconds: session.durationSeconds,
            caloriesBurned: session.caloriesBurned,
            totalCalories: session.totalCalories,
            distanceKm: session.distanceKm,
            avgHeartRate: session.avgHeartRate,
            startedAt: session.startedAt,
            note: session.note,
          },
        } as any);
      }}
      className="bg-white rounded-2xl p-4 mb-2.5 border border-slate-200/70 shadow-xs flex-row items-center justify-between active:opacity-80"
    >
      <View className="w-11 h-11 rounded-2xl bg-slate-100 items-center justify-center mr-3 border border-slate-200/60">
        {iconElement}
      </View>

      <View className="flex-1 pr-2">
        <View className="flex-row items-center gap-2">
          {hasDistance && (
            <Text className="text-sm font-bold text-amber-500">
              {formatWorkoutDecimal(session.distanceKm!, 2)} km
            </Text>
          )}
          <Text className="text-sm font-bold text-[#00C8FF]">
            {formatHistoryDuration(session.durationSeconds)}
          </Text>
          {session.caloriesBurned > 0 && (
            <Text className="text-sm font-bold text-purple-600">
              {session.caloriesBurned} kcal
            </Text>
          )}
        </View>

        <View className="flex-row items-center gap-1.5 mt-1">
          <Text className="text-xs font-semibold text-slate-500">
            {getExerciseName({ id: session.exerciseId, name: session.exerciseName })}
          </Text>
          {hasGps && (
            <View className="flex-row items-center bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-200/60">
              <MapPin color="#059669" size={10} className="mr-0.5" />
              <Text className="text-[10px] font-bold text-emerald-700">{t('map.gpsBadge')}</Text>
            </View>
          )}
        </View>
      </View>

      <View className="items-end gap-1">
        <Text className="text-xs font-semibold text-slate-400">{sessionTimeStr}</Text>
        {hasGps && (
          <MiniRoutePreview
            gpsTrack={session.gpsTrack}
            encodedPolyline={session.encodedPolyline}
            size={36}
            strokeWidth={2.2}
          />
        )}
      </View>
    </Pressable>
  );
}

interface HistorySessionListProps {
  groupedSessions: GroupedSessionDay[];
  activeTab: TabView;
}

export function HistorySessionList({ groupedSessions, activeTab }: HistorySessionListProps) {
  if (groupedSessions.length === 0) {
    return (
      <View
        key="workout-sessions-empty"
        className="mx-4 mb-6 p-6 rounded-3xl bg-white border border-slate-200/80 items-center justify-center shadow-xs"
      >
        <View className="w-13 h-13 rounded-2xl bg-slate-100 items-center justify-center mb-3">
          <Dumbbell color="#94A3B8" size={26} />
        </View>
        <Text className="text-sm font-bold text-slate-800 mb-1">Không có buổi tập nào</Text>
        <Text className="text-xs text-slate-500 text-center mb-4 max-w-[260px] leading-relaxed">
          Chưa có dữ liệu vận động được ghi nhận trong{' '}
          {activeTab === 'DAYS' ? 'ngày này' : 'khoảng thời gian này'}. Hãy bắt đầu buổi tập ngay!
        </Text>
        <Pressable
          onPress={() => safeRouter.navigate('/workout/select')}
          className="px-5 py-2.5 rounded-full bg-[#00C8FF] active:opacity-85 shadow-xs"
        >
          <Text className="text-xs font-bold text-white">Bắt đầu bài tập</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View key="workout-sessions-list" className="px-4">
      {groupedSessions.map((group) => (
        <View key={group.dateKey} className="mb-4">
          <View className="flex-row items-center justify-between mb-2 px-1">
            <Text className="text-sm font-bold text-slate-800">{group.headerLabel}</Text>
            <View className="flex-row items-center">
              <Text className="text-xs font-bold text-[#00C8FF]">
                {formatHistoryDuration(group.totalDayDurationSec)}
              </Text>
              {group.totalDayCalories > 0 && (
                <Text className="text-xs font-bold text-purple-600 ml-2">
                  {group.totalDayCalories} kcal
                </Text>
              )}
            </View>
          </View>

          {group.items.map((session) => (
            <HistorySessionRow key={session.id} session={session} />
          ))}
        </View>
      ))}
    </View>
  );
}

function OtherDataTile({
  label,
  value,
  bgClass,
  icon,
}: {
  label: string;
  value: string;
  bgClass: string;
  icon: React.ReactNode;
}) {
  return (
    <View className="bg-white rounded-2xl p-4 mr-3 w-36 border border-slate-200/70 shadow-xs">
      <View className={`w-9 h-9 rounded-xl ${bgClass} items-center justify-center mb-3`}>
        {icon}
      </View>
      <Text className="text-xs font-bold text-slate-700 leading-tight mb-1">{label}</Text>
      <Text className="text-[11px] font-semibold text-slate-500 mt-auto">{value}</Text>
    </View>
  );
}

export function HistoryOtherDataStrip({ periodStats }: { periodStats: PeriodStats }) {
  const { t } = useTranslation('workout');
  const locale = currentIntlLocale();

  return (
    <View className="mt-2 mb-10 px-4">
      <Text className="text-xs font-bold text-slate-500 mb-3 px-1">{t('history.otherData')}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row">
        <OtherDataTile
          label={t('history.avgHeartRate')}
          value={periodStats.avgHeartRate ? `${periodStats.avgHeartRate} bpm` : '--'}
          bgClass="bg-blue-50"
          icon={<Timer color="#3B82F6" size={18} />}
        />
        <OtherDataTile
          label={t('history.steps')}
          value={periodStats.steps > 0 ? periodStats.steps.toLocaleString(locale) : '--'}
          bgClass="bg-emerald-50"
          icon={<Footprints color="#10B981" size={18} />}
        />
        <OtherDataTile
          label={t('history.caloriesBurned')}
          value={
            periodStats.calories > 0 ? `${periodStats.calories.toLocaleString(locale)} kcal` : '--'
          }
          bgClass="bg-amber-50"
          icon={<Zap color="#F59E0B" size={18} />}
        />
      </ScrollView>
    </View>
  );
}

interface HistoryFilterModalProps {
  visible: boolean;
  filterOptions: FilterOption[];
  selectedSportFilter: string;
  onSelect: (sportId: string) => void;
  onClose: () => void;
}

export function HistoryFilterModal({
  visible,
  filterOptions,
  selectedSportFilter,
  onSelect,
  onClose,
}: HistoryFilterModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 bg-black/10" onPress={onClose}>
        <View
          className="absolute bg-white rounded-[26px] py-2.5 px-1 border border-slate-100 shadow-2xl"
          style={{
            top: 155,
            left: 24,
            minWidth: 220,
            boxShadow: '0px 8px 18px rgba(0, 0, 0, 0.16)',
          }}
        >
          {filterOptions.map((opt) => {
            const isSelected = selectedSportFilter === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => onSelect(opt.id)}
                className="flex-row items-center justify-between px-5 py-3 rounded-2xl active:bg-slate-100"
              >
                <Text
                  className={`text-[15px] ${
                    isSelected ? 'font-bold text-[#00C8FF]' : 'font-semibold text-slate-800'
                  }`}
                >
                  {opt.name}
                </Text>
                {isSelected && <Check color="#00C8FF" size={20} strokeWidth={2.5} />}
              </Pressable>
            );
          })}
        </View>
      </Pressable>
    </Modal>
  );
}
