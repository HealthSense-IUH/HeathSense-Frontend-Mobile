import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { Check, ChevronLeft, Database, Plus, Scale } from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { nutritionApi } from '@/services/nutrition.service';
import { extractNutrientsForLog, useFoodLogStore } from '@/services/nutrition/foodLogStore';
import { REFERENCE_SOURCES, formatNutrientAmount } from '@/constants/nutrition';
import { DietAdviceNote, FoodPhoto } from '@/components/features/nutrition/NutritionBadges';
import type { ReferenceFood, ReferenceFoodPortion } from '@/types/nutrition';

const PER_100 = -1;

type ReferenceSourceInfo = (typeof REFERENCE_SOURCES)[keyof typeof REFERENCE_SOURCES];

interface PortionOption {
  idx: number;
  label: string;
}

const PORTION_LIST_CONTENT_STYLE = { gap: 8 };

function PortionChip({
  option,
  active,
  onSelect,
}: {
  option: PortionOption;
  active: boolean;
  onSelect: (idx: number) => void;
}) {
  const handlePress = useCallback(() => onSelect(option.idx), [onSelect, option.idx]);

  return (
    <Pressable
      onPress={handlePress}
      className={`px-3 py-1.5 rounded-xl border ${active ? 'bg-primary border-primary' : 'bg-white border-slate-200'}`}
    >
      <Text className={`text-xs font-medium ${active ? 'text-white' : 'text-slate-600'}`}>{option.label}</Text>
    </Pressable>
  );
}

function PortionSelector({
  portions,
  portionIndex,
  onSelectPortion,
}: {
  portions: ReferenceFoodPortion[];
  portionIndex: number;
  onSelectPortion: (idx: number) => void;
}) {
  const { t } = useTranslation('nutrition');
  const options = useMemo<PortionOption[]>(
    () => [
      { idx: PER_100, label: '100 g' },
      ...portions.map((p, i) => ({
        idx: i,
        label: `${p.isDefault ? t('databaseFood.defaultPortion') : p.description} (${formatNutrientAmount(p.gramWeight)} g)`,
      })),
    ],
    [portions, t],
  );

  const renderPortionItem = useCallback(
    ({ item }: { item: PortionOption }) => (
      <PortionChip option={item} active={portionIndex === item.idx} onSelect={onSelectPortion} />
    ),
    [portionIndex, onSelectPortion],
  );

  return (
    <FlatList
      horizontal
      data={options}
      keyExtractor={(opt) => String(opt.idx)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={PORTION_LIST_CONTENT_STYLE}
      renderItem={renderPortionItem}
    />
  );
}

function ReferenceNutrientsCard({
  food,
  portionIndex,
  onSelectPortion,
  logged,
  onLog,
}: {
  food: ReferenceFood;
  portionIndex: number;
  onSelectPortion: (idx: number) => void;
  logged: boolean;
  onLog: (grams: number, factor: number) => void;
}) {
  const { t } = useTranslation('nutrition');
  const portion = portionIndex >= 0 ? food.portions[portionIndex] : undefined;
  const grams = portion ? portion.gramWeight : 100;
  const factor = grams / 100;
  const keyNutrients = food.nutrients.filter((n) => n.isKey);
  const otherNutrients = food.nutrients.filter((n) => !n.isKey);
  const portionLabel = portion ? (portion.isDefault ? t('databaseFood.defaultPortion') : portion.description) : null;

  return (
    <View className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
      <View className="bg-slate-50/60 border-b border-slate-100 p-4" style={{ gap: 10 }}>
        <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <Scale size={15} color="#0D6EFD" />
            <Text className="text-base font-bold text-slate-900">{t('databaseFood.nutritionTitle')}</Text>
          </View>
          <Pressable
            onPress={() => onLog(grams, factor)}
            className={`px-3 py-1.5 rounded-xl flex-row items-center active:opacity-80 ${
              logged ? 'bg-emerald-50 border border-emerald-200' : 'bg-primary'
            }`}
            style={{ gap: 4 }}
          >
            {logged ? <Check size={13} color="#16A34A" /> : <Plus size={13} color="#FFFFFF" />}
            <Text className={`text-xs font-bold ${logged ? 'text-emerald-700' : 'text-white'}`}>
              {logged
                ? t('foodLog.loggedButton')
                : t('foodLog.addWithGrams', { grams: formatNutrientAmount(grams) })}
            </Text>
          </Pressable>
        </View>
        <PortionSelector portions={food.portions} portionIndex={portionIndex} onSelectPortion={onSelectPortion} />
        <Text className="text-xs text-slate-600">
          {portionLabel ? (
            <Trans
              t={t}
              i18nKey="databaseFood.calculatingForPortion"
              values={{ grams: formatNutrientAmount(grams), portion: portionLabel }}
              components={{ strong: <Text className="font-semibold" /> }}
            />
          ) : (
            <Trans t={t} i18nKey="databaseFood.calculatingFor" values={{ grams: formatNutrientAmount(grams) }} components={{ strong: <Text className="font-semibold" /> }} />
          )}
        </Text>
      </View>
      <View className="p-4" style={{ gap: 10 }}>
        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
          {keyNutrients.map((n) => (
            <View key={n.nutrientCode} className="rounded-2xl bg-slate-50 border border-slate-100 p-3" style={{ width: '48%', flexGrow: 1 }}>
              <Text className="text-[11px] text-slate-500" numberOfLines={1}>{n.name}</Text>
              <Text className="text-lg font-bold text-slate-900 mt-0.5">
                {formatNutrientAmount(n.amount * factor)} <Text className="text-xs font-medium text-slate-500">{n.unit}</Text>
              </Text>
            </View>
          ))}
        </View>
        {otherNutrients.length > 0 ? (
          <View className="pt-2 border-t border-slate-100" style={{ gap: 6 }}>
            {otherNutrients.map((n) => (
              <View key={n.nutrientCode} className="rounded-xl bg-slate-50/70 border border-slate-100 px-3 py-2 flex-row items-center justify-between">
                <Text className="text-xs text-slate-500 flex-1">{n.name}</Text>
                <Text className="text-xs font-semibold text-slate-800">{formatNutrientAmount(n.amount * factor)} {n.unit}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ReferenceFoodContent({
  food,
  sourceInfo,
  portionIndex,
  onSelectPortion,
  logged,
  onLog,
  onPressGroup,
}: {
  food: ReferenceFood;
  sourceInfo: ReferenceSourceInfo;
  portionIndex: number;
  onSelectPortion: (idx: number) => void;
  logged: boolean;
  onLog: (grams: number, factor: number) => void;
  onPressGroup: () => void;
}) {
  const { t } = useTranslation('nutrition');
  return (
    <>
      <FoodPhoto uri={food.imageUrl} className="rounded-2xl border border-slate-200/80" style={{ width: '100%', height: 175 }} />

      <View className="flex-row flex-wrap items-center" style={{ gap: 6 }}>
        <Pressable onPress={onPressGroup} className="px-2.5 py-0.5 rounded-md bg-primary/10">
          <Text className="text-xs font-semibold text-primary">{food.groupName}</Text>
        </Pressable>
        <View className="flex-row items-center px-2.5 py-0.5 rounded-md bg-slate-100" style={{ gap: 4 }}>
          <Database size={11} color="#475569" />
          <Text className="text-xs font-medium text-slate-600">{t('databaseFood.sourceCode', { source: sourceInfo.label, code: food.sourceFoodCode })}</Text>
        </View>
      </View>
      {food.sourceCategory ? <Text className="text-xs text-slate-500">{t('databaseFood.sourceCategory', { category: food.sourceCategory })}</Text> : null}

      <DietAdviceNote advice={food.advice} />

      {food.wastePct != null && food.wastePct > 0 ? (
        <Text className="text-xs text-slate-600">
          <Trans t={t} i18nKey="databaseFood.wastePct" values={{ value: formatNutrientAmount(food.wastePct) }} components={{ strong: <Text className="font-semibold" /> }} />
        </Text>
      ) : null}

      <ReferenceNutrientsCard
        food={food}
        portionIndex={portionIndex}
        onSelectPortion={onSelectPortion}
        logged={logged}
        onLog={onLog}
      />

      <Text className="text-[11px] text-slate-500 leading-4">
        {`${food.source === 'VN_FCT' ? t('databaseFood.footer.vnFct') : t('databaseFood.footer.usda')} ${t('databaseFood.footer.disclaimer')}`}
        {'\n'}
        <Text className="italic">{t('databaseFood.citation', { citation: sourceInfo.citation })}</Text>
      </Text>
    </>
  );
}

/** Chi tiết một thực phẩm tham chiếu (giống web ReferenceFoodDialog): số liệu tính lại theo khẩu phần chọn. */
export default function ReferenceFoodScreen() {
  const { t } = useTranslation('nutrition');
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [portionIndex, setPortionIndex] = useState(PER_100);
  const [logged, setLogged] = useState(false);
  const addEntry = useFoodLogStore((s) => s.addEntry);
  const { data: food, isLoading } = useQuery({ queryKey: ['nutrition', 'reference-food', id], queryFn: () => nutritionApi.getReferenceFood(id), enabled: !!id });
  const sourceInfo = food ? REFERENCE_SOURCES[food.source] : null;

  const handleLog = (grams: number, factor: number) => {
    if (!food) return;
    const vals = extractNutrientsForLog(food.nutrients, factor);
    addEntry({
      name: food.displayName,
      grams,
      ...vals,
      source: 'reference',
    });
    setLogged(true);
  };

  return (
    <ScreenWrapper
      title={food?.displayName ?? t('databaseFood.title')}
      description={food?.localName && food.localName !== food.displayName ? food.localName : undefined}
      headerLeft={
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/nutrition' as any))} className="h-10 w-10 items-center justify-center bg-muted rounded-full active:opacity-70" aria-label={t('common:actions.back')}>
          <ChevronLeft size={24} color="#0F172A" />
        </Pressable>
      }
    >
      <View className="px-5 pb-10 mt-2" style={{ gap: 14 }}>
        {isLoading ? (
          <View className="py-16 items-center"><ActivityIndicator size="large" color="#0D6EFD" /></View>
        ) : !food || !sourceInfo ? (
          <View className="items-center py-10" style={{ gap: 6 }}>
            <Text className="text-sm font-semibold text-slate-700">{t('databaseFood.notFoundTitle')}</Text>
            <Text className="text-xs text-slate-500 text-center">{t('databaseFood.notFoundDescription')}</Text>
          </View>
        ) : (
          <ReferenceFoodContent
            food={food}
            sourceInfo={sourceInfo}
            portionIndex={portionIndex}
            onSelectPortion={setPortionIndex}
            logged={logged}
            onLog={handleLog}
            onPressGroup={() => router.push(`/nutrition/group/${food.group}` as any)}
          />
        )}
      </View>
    </ScreenWrapper>
  );
}
