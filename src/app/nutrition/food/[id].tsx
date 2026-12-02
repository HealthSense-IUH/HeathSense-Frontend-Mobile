import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, ChevronLeft, ChevronUp, ExternalLink, FileText, Heart, Pill, Plus, Scale, Sparkles, Zap } from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { nutritionApi } from '@/services/nutrition.service';
import { extractNutrientsForLog, useFoodLogStore } from '@/services/nutrition/foodLogStore';
import { EVIDENCE_TYPE_LABEL, KEY_NUTRIENT_CODES, formatNutrientAmount } from '@/constants/nutrition';
import { FoodPhoto, GuidanceBadge } from '@/components/features/nutrition/NutritionBadges';

import type { EvidenceSource, Food } from '@/types/nutrition';

function ContextCard({ Icon, color, title, text }: { Icon: typeof Heart; color: string; title: string; text: string }) {
  return (
    <View className="rounded-2xl border p-4" style={{ gap: 6, borderColor: `${color}33`, backgroundColor: `${color}0D` }}>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <Icon size={15} color={color} />
        <Text className="text-sm font-semibold text-slate-900">{title}</Text>
      </View>
      <Text className="text-xs text-slate-600 leading-5">{text}</Text>
    </View>
  );
}

function FoodDescriptionSection({ food }: { food: Food }) {
  if (!food.description && !food.guidanceTitle && !food.guidanceReason) return null;
  return (
    <View className="rounded-2xl border border-slate-200/80 bg-white p-4" style={{ gap: 12 }}>
      {food.description ? <Text className="text-sm text-slate-600 leading-5">{food.description}</Text> : null}
      {food.guidanceTitle || food.guidanceReason ? (
        <View className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4" style={{ gap: 4 }}>
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <Sparkles size={15} color="#0D6EFD" />
            <Text className="text-sm font-semibold text-slate-900 flex-1">{food.guidanceTitle}</Text>
          </View>
          <Text className="text-xs text-slate-600 leading-5">{food.guidanceReason}</Text>
        </View>
      ) : null}
    </View>
  );
}

function FoodNutrientsCard({
  food,
  logged,
  onLog,
}: {
  food: Food;
  logged: boolean;
  onLog: () => void;
}) {
  const { t } = useTranslation('nutrition');
  const [showAll, setShowAll] = useState(false);
  const keyNutrients = food.nutrients.filter((n) => KEY_NUTRIENT_CODES.includes(n.nutrientCode));
  const otherNutrients = food.nutrients.filter((n) => !KEY_NUTRIENT_CODES.includes(n.nutrientCode));

  return (
    <View className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
      <View className="bg-slate-50/60 border-b border-slate-100 p-4 flex-row items-center justify-between" style={{ gap: 8 }}>
        <View className="flex-1">
          <Text className="text-base font-bold text-slate-900">{t('foodDetail.nutritionTitle')}</Text>
          <Text className="text-[11px] text-slate-500">{t('foodDetail.nutritionSubtitle')}</Text>
        </View>
        <Pressable
          onPress={onLog}
          className={`px-3 py-2 rounded-xl flex-row items-center active:opacity-80 ${
            logged ? 'bg-emerald-50 border border-emerald-200' : 'bg-primary'
          }`}
          style={{ gap: 4 }}
        >
          {logged ? <Check size={13} color="#16A34A" /> : <Plus size={13} color="#FFFFFF" />}
          <Text className={`text-xs font-bold ${logged ? 'text-emerald-700' : 'text-white'}`}>
            {logged ? t('foodLog.loggedButton') : t('foodLog.addButton')}
          </Text>
        </Pressable>
      </View>
      <View className="p-4" style={{ gap: 10 }}>
        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
          {keyNutrients.map((n) => (
            <View key={n.nutrientCode} className="rounded-2xl bg-slate-50 border border-slate-100 p-3" style={{ width: '48%', flexGrow: 1 }}>
              <Text className="text-[11px] text-slate-500" numberOfLines={1}>{n.name}</Text>
              <Text className="text-lg font-bold text-slate-900 mt-0.5">
                {formatNutrientAmount(n.amount)} <Text className="text-xs font-medium text-slate-500">{n.unit}</Text>
              </Text>
            </View>
          ))}
        </View>
        {otherNutrients.length > 0 ? (
          <View className="pt-2 border-t border-slate-100">
            <Pressable onPress={() => setShowAll((v) => !v)} className="flex-row items-center justify-center h-9 active:opacity-70" style={{ gap: 6 }}>
              <Text className="text-xs font-medium text-primary">
                {showAll ? t('foodDetail.collapseNutrients') : t('foodDetail.showMoreNutrients', { count: otherNutrients.length })}
              </Text>
              {showAll ? <ChevronUp size={15} color="#0D6EFD" /> : <ChevronDown size={15} color="#0D6EFD" />}
            </Pressable>
            {showAll ? (
              <View style={{ gap: 6 }}>
                {otherNutrients.map((n) => (
                  <View key={n.nutrientCode} className="rounded-xl bg-slate-50/70 border border-slate-100 px-3 py-2 flex-row items-center justify-between">
                    <Text className="text-xs text-slate-500 flex-1">{n.name}</Text>
                    <Text className="text-xs font-semibold text-slate-800">{formatNutrientAmount(n.amount)} {n.unit}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function FoodHealthContextSection({ food }: { food: Food }) {
  const { t } = useTranslation('nutrition');
  if (!food.cardiovascularContext && !food.afContext && !food.medicationContext) return null;
  return (
    <View style={{ gap: 10 }}>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <Heart size={18} color="#EF4444" fill="#EF4444" />
        <Text className="text-base font-bold text-slate-900">{t('foodDetail.healthMeaning')}</Text>
      </View>
      {food.cardiovascularContext ? <ContextCard Icon={Heart} color="#DC2626" title={t('foodDetail.cardiovascular')} text={food.cardiovascularContext} /> : null}
      {food.afContext ? <ContextCard Icon={Zap} color="#D97706" title={t('foodDetail.af')} text={food.afContext} /> : null}
      {food.medicationContext ? <ContextCard Icon={Pill} color="#2563EB" title={t('foodDetail.medication')} text={food.medicationContext} /> : null}
    </View>
  );
}

function FoodEvidenceSection({ sources }: { sources?: EvidenceSource[] }) {
  const { t } = useTranslation('nutrition');
  if (!sources?.length) return null;
  return (
    <View className="rounded-2xl border border-slate-200/80 bg-white p-4" style={{ gap: 10 }}>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <FileText size={16} color="#0D6EFD" />
        <Text className="text-sm font-bold text-slate-900">{t('foodDetail.evidenceTitle')}</Text>
      </View>
      <Text className="text-[11px] text-slate-500">{t('foodDetail.evidenceDescription')}</Text>
      {sources.map((ev) => (
        <View key={ev.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3" style={{ gap: 4 }}>
          <View className="self-start px-2 py-0.5 rounded-md bg-primary/10">
            <Text className="text-[10px] font-semibold text-primary">{EVIDENCE_TYPE_LABEL[ev.sourceType] || ev.sourceType}</Text>
          </View>
          <Text className="text-xs font-semibold text-slate-900">{ev.title}</Text>
          <Text className="text-[11px] text-slate-500">{[ev.authors, ev.journal, ev.year ? t('foodDetail.year', { year: ev.year }) : null].filter(Boolean).join(' • ')}</Text>
          {ev.summary ? <Text className="text-xs text-slate-600 leading-4">{ev.summary}</Text> : null}
          {ev.url ? (
            <Pressable onPress={() => void Linking.openURL(ev.url as string)} className="flex-row items-center self-start active:opacity-70" style={{ gap: 4 }}>
              <ExternalLink size={12} color="#0D6EFD" />
              <Text className="text-[11px] font-medium text-primary">{t('foodDetail.viewSource')}</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function GuidanceFoodContent({
  food,
  logged,
  onLog,
  onPressGroup,
}: {
  food: Food;
  logged: boolean;
  onLog: () => void;
  onPressGroup: () => void;
}) {
  const { t } = useTranslation('nutrition');
  return (
    <>
      <FoodPhoto uri={food.imageUrl} className="rounded-2xl border border-slate-200/80" style={{ width: '100%', height: 185 }} />

      <View className="flex-row flex-wrap items-center" style={{ gap: 6 }}>
        <Pressable onPress={onPressGroup} className="px-2.5 py-0.5 rounded-md bg-primary/10">
          <Text className="text-xs font-semibold text-primary">{food.groupName}</Text>
        </Pressable>
        {food.foodName !== food.foodNameSpecific ? (
          <View className="px-2.5 py-0.5 rounded-md bg-slate-100">
            <Text className="text-xs font-medium text-slate-600">{t('foodDetail.type', { name: food.foodName })}</Text>
          </View>
        ) : null}
        <GuidanceBadge type={food.guidance} size="md" />
        <View className="flex-row items-center px-2.5 py-0.5 rounded-md bg-slate-100" style={{ gap: 4 }}>
          <Scale size={11} color="#0D6EFD" />
          <Text className="text-xs font-medium text-slate-600">{t('foodDetail.standardServing')}</Text>
        </View>
      </View>

      <FoodDescriptionSection food={food} />
      <FoodNutrientsCard food={food} logged={logged} onLog={onLog} />
      <FoodHealthContextSection food={food} />
      <FoodEvidenceSection sources={food.evidenceSources} />

      <Text className="text-[11px] text-slate-500 leading-4">{t('foodDetail.footer')}</Text>
    </>
  );
}

/** Chi tiết món có khuyến nghị tim mạch (giống web GuidanceFoodDialog). */
export default function GuidanceFoodScreen() {
  const { t } = useTranslation('nutrition');
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [logged, setLogged] = useState(false);
  const addEntry = useFoodLogStore((s) => s.addEntry);
  const { data: food, isLoading } = useQuery({ queryKey: ['nutrition', 'food', id], queryFn: () => nutritionApi.getFood(id), enabled: !!id });

  const handleLog = () => {
    if (!food) return;
    const vals = extractNutrientsForLog(food.nutrients, 1);
    addEntry({
      name: food.foodNameSpecific,
      grams: 100,
      ...vals,
      source: 'guidance',
    });
    setLogged(true);
  };

  return (
    <ScreenWrapper
      title={food?.foodNameSpecific ?? t('foodDetail.title')}
      description={food?.sourceDescription ? t('foodDetail.fnddsSource', { source: food.sourceDescription }) : undefined}
      headerLeft={
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/nutrition' as any))} className="h-10 w-10 items-center justify-center bg-muted rounded-full active:opacity-70" aria-label={t('common:actions.back')}>
          <ChevronLeft size={24} color="#0F172A" />
        </Pressable>
      }
    >
      <View className="px-5 pb-10 mt-2" style={{ gap: 14 }}>
        {isLoading ? (
          <View className="py-16 items-center"><ActivityIndicator size="large" color="#0D6EFD" /></View>
        ) : !food ? (
          <View className="items-center py-10" style={{ gap: 6 }}>
            <Text className="text-sm font-semibold text-slate-700">{t('foodDetail.notFoundTitle')}</Text>
            <Text className="text-xs text-slate-500 text-center">{t('foodDetail.notFoundDescription')}</Text>
          </View>
        ) : (
          <GuidanceFoodContent
            food={food}
            logged={logged}
            onLog={handleLog}
            onPressGroup={() => router.push(`/nutrition/group/${food.group}` as any)}
          />
        )}
      </View>
    </ScreenWrapper>
  );
}
