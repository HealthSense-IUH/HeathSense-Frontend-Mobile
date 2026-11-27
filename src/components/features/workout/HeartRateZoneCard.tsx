import React from 'react';
import { View, Text } from 'react-native';
import { Heart, AlertTriangle, Activity } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import {
  HR_ZONES_META,
  HrZoneSeconds,
  evaluateHeartRateZone,
  formatHrZoneDuration,
  getTotalHrZoneSeconds,
} from '@/services/workout/heartRateZones';

interface LiveHeartRateZoneStripProps {
  bpm: number;
  userAge?: number;
  theme?: 'light' | 'dark';
}

export function LiveHeartRateZoneStrip({
  bpm,
  userAge,
  theme = 'light',
}: LiveHeartRateZoneStripProps) {
  const { t } = useTranslation('workout');
  if (bpm <= 0) return null;

  const evalZone = evaluateHeartRateZone(bpm, userAge);
  const isDark = theme === 'dark';

  return (
    <View
      className={`rounded-2xl px-3.5 py-2.5 mb-2 border ${
        evalZone.isHighAlert
          ? isDark
            ? 'bg-red-950/75 border-red-500/70'
            : 'bg-red-50 border-red-300'
          : isDark
            ? 'bg-[#18181A] border-slate-800'
            : 'bg-white border-slate-200/80'
      }`}
    >
      {/* Top row: BPM + Zone badge + % HR_max */}
      <View className="flex-row items-center justify-between mb-2">
        <View className="flex-row items-center gap-2">
          <View
            className="w-6 h-6 rounded-full items-center justify-center"
            style={{ backgroundColor: `${evalZone.meta.color}22` }}
          >
            <Heart color={evalZone.meta.color} fill={evalZone.meta.color} size={13} />
          </View>
          <View className="flex-row items-baseline gap-1">
            <Text
              className={`text-lg font-extrabold tracking-tight ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              {bpm}
            </Text>
            <Text className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              bpm
            </Text>
          </View>
          <View
            className="px-2 py-0.5 rounded-full"
            style={{
              backgroundColor: isDark ? `${evalZone.meta.color}28` : evalZone.meta.softBg,
              borderWidth: 1,
              borderColor: isDark ? `${evalZone.meta.color}66` : evalZone.meta.borderColor,
            }}
          >
            <Text
              className="text-[11px] font-bold"
              style={{ color: isDark ? evalZone.meta.color : evalZone.meta.textColor }}
            >
              {evalZone.meta.code} • {t(evalZone.meta.labelKey)}
            </Text>
          </View>
        </View>

        <Text className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {evalZone.percentMax}% {t('hrZones.hrMaxShort')}
        </Text>
      </View>

      {/* 5-segment zone progress bar */}
      <View className="flex-row items-center gap-1">
        {HR_ZONES_META.map((z) => {
          const isActive = z.id === evalZone.zone;
          const isReached = z.id <= evalZone.zone;
          return (
            <View key={z.id} className="flex-1 items-center">
              <View
                className="w-full rounded-full"
                style={{
                  height: isActive ? 8 : 5,
                  backgroundColor: isReached
                    ? z.color
                    : isDark
                      ? '#27282B'
                      : '#E2E8F0',
                  opacity: isActive ? 1 : isReached ? 0.6 : 0.7,
                }}
              />
              <Text
                className="text-[9px] font-bold mt-1"
                style={{
                  color: isActive
                    ? z.color
                    : isDark
                      ? '#64748B'
                      : '#94A3B8',
                }}
              >
                {z.code}
              </Text>
            </View>
          );
        })}
      </View>

      {/* High-HR Safety Warning Banner (Zone 5 >= 90% HR_max) */}
      {evalZone.isHighAlert && (
        <View
          className={`flex-row items-center gap-2 mt-2 px-2.5 py-1.5 rounded-xl ${
            isDark ? 'bg-red-900/50' : 'bg-red-100/90'
          }`}
        >
          <AlertTriangle color={isDark ? '#FCA5A5' : '#DC2626'} size={14} />
          <Text
            className={`flex-1 text-[11px] font-semibold leading-4 ${
              isDark ? 'text-red-200' : 'text-red-700'
            }`}
          >
            {t('hrZones.highHrAlert', { limit: evalZone.safeUpperBpm })}
          </Text>
        </View>
      )}
    </View>
  );
}

interface HeartRateZoneSummaryCardProps {
  hrZoneSeconds?: HrZoneSeconds;
  maxHeartRate?: number;
  maxHrUsed?: number;
}

export function HeartRateZoneSummaryCard({
  hrZoneSeconds,
  maxHeartRate,
  maxHrUsed,
}: HeartRateZoneSummaryCardProps) {
  const { t } = useTranslation('workout');
  const totalSeconds = getTotalHrZoneSeconds(hrZoneSeconds);
  if (!hrZoneSeconds || totalSeconds <= 0) return null;

  return (
    <View className="mb-4 bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
      <View className="flex-row items-center justify-between mb-3">
        <View className="flex-row items-center gap-2">
          <View className="w-7 h-7 rounded-lg bg-rose-100 items-center justify-center">
            <Activity color="#E11D48" size={16} />
          </View>
          <View>
            <Text className="text-sm font-bold text-slate-900">
              {t('hrZones.summaryTitle')}
            </Text>
            {maxHrUsed ? (
              <Text className="text-[11px] text-slate-500">
                {t('hrZones.hrMaxCaption', { maxHr: maxHrUsed })}
                {maxHeartRate && maxHeartRate > 0
                  ? ` • ${t('hrZones.peakHr', { peak: maxHeartRate })}`
                  : ''}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      <View className="gap-2.5">
        {HR_ZONES_META.map((z, idx) => {
          const secs = hrZoneSeconds[idx] || 0;
          const pct = totalSeconds > 0 ? Math.round((secs / totalSeconds) * 100) : 0;
          return (
            <View key={z.id} className="gap-1">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <View
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: z.color }}
                  />
                  <Text className="text-xs font-bold text-slate-800">
                    {z.code} • {t(z.labelKey)}
                  </Text>
                  <Text className="text-[10px] font-medium text-slate-400">
                    ({z.rangeLabel})
                  </Text>
                </View>
                <Text className="text-xs font-bold text-slate-700">
                  {formatHrZoneDuration(secs)}{' '}
                  <Text className="text-[11px] font-medium text-slate-400">({pct}%)</Text>
                </Text>
              </View>

              <View className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
                <View
                  className="h-full rounded-full"
                  style={{
                    width: `${pct > 0 ? Math.max(pct, 3) : 0}%`,
                    backgroundColor: z.color,
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
