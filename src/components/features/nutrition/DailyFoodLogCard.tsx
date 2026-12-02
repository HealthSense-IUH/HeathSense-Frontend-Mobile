import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Flame,
  ShieldAlert,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import {
  DAILY_CALORIE_TARGET,
  DAILY_SODIUM_CAUTION_MG,
  DAILY_SODIUM_LIMIT_MG,
  useFoodLogStore,
} from '@/services/nutrition/foodLogStore';

import type { FoodLogEntry } from '@/types/nutrition';

interface DailyTotals {
  energyKcal: number;
  proteinG: number;
  carbohydrateG: number;
  fatTotalG: number;
  sodiumMg: number;
  potassiumMg: number;
}

function computeDailyTotals(entries: FoodLogEntry[]): DailyTotals {
  return entries.reduce(
    (acc, item) => ({
      energyKcal: acc.energyKcal + item.energyKcal,
      proteinG: acc.proteinG + item.proteinG,
      carbohydrateG: acc.carbohydrateG + item.carbohydrateG,
      fatTotalG: acc.fatTotalG + item.fatTotalG,
      sodiumMg: acc.sodiumMg + item.sodiumMg,
      potassiumMg: acc.potassiumMg + item.potassiumMg,
    }),
    { energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatTotalG: 0, sodiumMg: 0, potassiumMg: 0 }
  );
}

function formatLogTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getSodiumStatus(sodiumMg: number) {
  if (sodiumMg > DAILY_SODIUM_LIMIT_MG) {
    return {
      level: 'danger' as const,
      color: '#DC2626',
      valueColor: '#DC2626',
      boxClass: 'bg-red-50/70 border-red-200',
      hintClass: 'text-red-700',
      hintKey: 'foodLog.sodiumDangerHint',
    };
  }
  if (sodiumMg > DAILY_SODIUM_CAUTION_MG) {
    return {
      level: 'caution' as const,
      color: '#D97706',
      valueColor: '#D97706',
      boxClass: 'bg-amber-50/70 border-amber-200',
      hintClass: 'text-amber-700',
      hintKey: 'foodLog.sodiumCautionHint',
    };
  }
  return {
    level: 'normal' as const,
    color: '#16A34A',
    valueColor: '#0F172A',
    boxClass: 'bg-slate-50 border-slate-100',
    hintClass: '',
    hintKey: null,
  };
}

function SodiumProgressBar({ sodiumMg }: { sodiumMg: number }) {
  const { t } = useTranslation('nutrition');
  const sodiumPct = Math.min(100, Math.round((sodiumMg / DAILY_SODIUM_LIMIT_MG) * 100));
  const tone = getSodiumStatus(sodiumMg);

  return (
    <View className={`rounded-xl border p-3 ${tone.boxClass}`} style={{ gap: 6 }}>
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center" style={{ gap: 5 }}>
          {tone.level === 'danger' ? <ShieldAlert size={13} color="#DC2626" /> : null}
          {tone.level === 'caution' ? <AlertTriangle size={13} color="#D97706" /> : null}
          <Text className="text-xs font-semibold text-slate-700">{t('foodLog.sodiumLabel')}</Text>
        </View>
        <Text className="text-xs font-bold" style={{ color: tone.valueColor }}>
          {Math.round(sodiumMg)} / {DAILY_SODIUM_LIMIT_MG} mg
        </Text>
      </View>
      <View className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
        <View className="h-full rounded-full" style={{ width: `${sodiumPct}%`, backgroundColor: tone.color }} />
      </View>
      {tone.hintKey ? (
        <Text className={`text-[11px] font-medium ${tone.hintClass}`}>{t(tone.hintKey)}</Text>
      ) : null}
    </View>
  );
}

function MacroSummaryChips({ totals }: { totals: DailyTotals }) {
  const { t } = useTranslation('nutrition');
  return (
    <View className="flex-row flex-wrap" style={{ gap: 6 }}>
      <View className="px-2.5 py-1 rounded-lg bg-slate-100">
        <Text className="text-[11px] text-slate-700">
          {t('foodLog.protein')}: <Text className="font-bold">{totals.proteinG.toFixed(1)} g</Text>
        </Text>
      </View>
      <View className="px-2.5 py-1 rounded-lg bg-slate-100">
        <Text className="text-[11px] text-slate-700">
          {t('foodLog.carbs')}: <Text className="font-bold">{totals.carbohydrateG.toFixed(1)} g</Text>
        </Text>
      </View>
      <View className="px-2.5 py-1 rounded-lg bg-slate-100">
        <Text className="text-[11px] text-slate-700">
          {t('foodLog.fat')}: <Text className="font-bold">{totals.fatTotalG.toFixed(1)} g</Text>
        </Text>
      </View>
      <View className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/70">
        <Text className="text-[11px] text-emerald-800">
          {t('foodLog.potassium')}: <Text className="font-bold">{Math.round(totals.potassiumMg)} mg</Text>
        </Text>
      </View>
    </View>
  );
}

function FoodLogEntriesList({
  entries,
  onRemove,
  onClear,
}: {
  entries: FoodLogEntry[];
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation('nutrition');
  return (
    <View className="pt-2 border-t border-slate-100" style={{ gap: 8 }}>
      {entries.map((item) => (
        <View
          key={item.id}
          className="flex-row items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
          style={{ gap: 8 }}
        >
          <View className="flex-1">
            <Text className="text-xs font-semibold text-slate-800" numberOfLines={1}>
              {item.name}
            </Text>
            <Text className="text-[10px] text-slate-500">
              {formatLogTime(item.loggedAt)} • {Math.round(item.grams)} g • {Math.round(item.energyKcal)} kcal • Na {Math.round(item.sodiumMg)} mg
            </Text>
          </View>
          <Pressable onPress={() => onRemove(item.id)} hitSlop={8} className="p-1.5 active:opacity-70">
            <Trash2 size={14} color="#DC2626" />
          </Pressable>
        </View>
      ))}
      <Pressable onPress={onClear} className="self-end py-1 px-2 active:opacity-70">
        <Text className="text-[11px] font-semibold text-red-600">{t('foodLog.clearAll')}</Text>
      </Pressable>
    </View>
  );
}

export function DailyFoodLogCard() {
  const { t } = useTranslation('nutrition');
  const entries = useFoodLogStore((s) => s.entries);
  const syncToday = useFoodLogStore((s) => s.syncToday);
  const removeEntry = useFoodLogStore((s) => s.removeEntry);
  const clearToday = useFoodLogStore((s) => s.clearToday);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    syncToday();
  }, [syncToday]);

  const totals = computeDailyTotals(entries);
  const calPct = Math.min(100, Math.round((totals.energyKcal / DAILY_CALORIE_TARGET) * 100));

  return (
    <View className="rounded-2xl border border-slate-200/80 bg-white p-4" style={{ gap: 12 }}>
      <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
        <View className="flex-row items-center flex-1" style={{ gap: 10 }}>
          <View className="h-9 w-9 rounded-xl bg-primary/10 items-center justify-center">
            <UtensilsCrossed size={16} color="#0D6EFD" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-slate-900">{t('foodLog.title')}</Text>
            <Text className="text-[11px] text-slate-500">
              {entries.length > 0
                ? t('foodLog.subtitleCount', { count: entries.length })
                : t('foodLog.emptySubtitle')}
            </Text>
          </View>
        </View>
        {entries.length > 0 ? (
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            className="flex-row items-center px-2.5 py-1.5 rounded-lg bg-slate-100 active:opacity-70"
            style={{ gap: 4 }}
          >
            <Text className="text-[11px] font-semibold text-slate-700">
              {expanded ? t('foodLog.hideItems') : t('foodLog.showItems', { count: entries.length })}
            </Text>
            {expanded ? <ChevronUp size={13} color="#334155" /> : <ChevronDown size={13} color="#334155" />}
          </Pressable>
        ) : null}
      </View>

      {/* Calories Bar */}
      <View className="rounded-xl bg-slate-50 border border-slate-100 p-3" style={{ gap: 6 }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center" style={{ gap: 5 }}>
            <Flame size={13} color="#F59E0B" />
            <Text className="text-xs font-semibold text-slate-700">{t('foodLog.caloriesLabel')}</Text>
          </View>
          <Text className="text-xs font-bold text-slate-900">
            {Math.round(totals.energyKcal)} / {DAILY_CALORIE_TARGET} kcal
          </Text>
        </View>
        <View className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
          <View className="h-full rounded-full bg-primary" style={{ width: `${calPct}%` }} />
        </View>
      </View>

      {/* AHA Sodium Bar */}
      <SodiumProgressBar sodiumMg={totals.sodiumMg} />

      {/* Macro + Potassium chips */}
      <MacroSummaryChips totals={totals} />

      {expanded && entries.length > 0 ? (
        <FoodLogEntriesList entries={entries} onRemove={removeEntry} onClear={clearToday} />
      ) : null}
    </View>
  );
}
