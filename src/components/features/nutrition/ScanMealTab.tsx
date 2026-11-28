import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { nutritionApi } from '@/services/nutrition.service';
import { useFoodLogStore } from '@/services/nutrition/foodLogStore';
import { DailyFoodLogCard } from './DailyFoodLogCard';
import type { MealEstimate } from '@/types/nutrition';

export function ScanMealTab() {
  const { t } = useTranslation('nutrition');
  const router = useRouter();
  const addEntry = useFoodLogStore((s) => s.addEntry);

  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MealEstimate | null>(null);
  const [loggedCurrent, setLoggedCurrent] = useState(false);

  const examples = [
    t('scanMeal.examples.pho'),
    t('scanMeal.examples.salmonRice'),
    t('scanMeal.examples.banhMi'),
  ];

  const handleAnalyze = async () => {
    if (!description.trim()) {
      setError(t('scanMeal.errors.emptyInput'));
      return;
    }
    setError(null);
    setLoading(true);
    setLoggedCurrent(false);
    try {
      const estimate = await nutritionApi.estimateMeal(description);
      setResult(estimate);
    } catch (err: any) {
      const isTimeout = err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message ?? '');
      setError(
        isTimeout
          ? t('scanMeal.errors.timeout')
          : err?.response?.data?.message || err?.message || t('scanMeal.errors.failed')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogMeal = () => {
    if (!result) return;
    addEntry({
      name: result.mealName,
      grams: result.totalGrams || 100,
      energyKcal: result.energyKcal,
      proteinG: result.proteinG,
      carbohydrateG: result.carbohydrateG,
      fatTotalG: result.fatTotalG,
      sodiumMg: result.sodiumMg,
      potassiumMg: result.potassiumMg,
      sugarsG: result.sugarsG,
      source: 'scan',
    });
    setLoggedCurrent(true);
  };

  const cardiacTone =
    result?.cardiacLevel === 'LIMIT'
      ? { bg: 'bg-red-50 border-red-200', text: 'text-red-800', iconColor: '#DC2626', Icon: ShieldAlert }
      : result?.cardiacLevel === 'CAUTION'
        ? { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', iconColor: '#D97706', Icon: AlertTriangle }
        : result?.cardiacLevel === 'GOOD'
          ? { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', iconColor: '#16A34A', Icon: CheckCircle2 }
          : { bg: 'bg-slate-50 border-slate-200', text: 'text-slate-700', iconColor: '#475569', Icon: Sparkles };

  return (
    <View style={{ gap: 14 }}>
      {/* Input Card */}
      <View className="rounded-2xl border border-slate-200/80 bg-white p-4" style={{ gap: 12 }}>
        <View className="flex-row items-start" style={{ gap: 10 }}>
          <View className="h-10 w-10 rounded-xl bg-primary/10 items-center justify-center">
            <Sparkles size={19} color="#0D6EFD" />
          </View>
          <View className="flex-1">
            <Text className="text-base font-bold text-slate-900">{t('scanMeal.title')}</Text>
            <Text className="text-xs text-slate-500 leading-4 mt-0.5">{t('scanMeal.subtitle')}</Text>
          </View>
        </View>

        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('scanMeal.descriptionPlaceholder')}
          placeholderTextColor="#94A3B8"
          multiline
          maxLength={500}
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-900"
          style={{ minHeight: 82, textAlignVertical: 'top' }}
        />

        <View className="flex-row flex-wrap" style={{ gap: 6 }}>
          {examples.map((ex) => (
            <Pressable
              key={ex}
              onPress={() => setDescription(ex)}
              className="px-2.5 py-1.5 rounded-full bg-slate-100 active:opacity-75"
            >
              <Text className="text-[11px] font-medium text-slate-700">{ex}</Text>
            </Pressable>
          ))}
        </View>

        {error ? (
          <View className="rounded-xl bg-red-50 border border-red-200 px-3 py-2">
            <Text className="text-xs font-medium text-red-700">{error}</Text>
          </View>
        ) : null}

        <Pressable
          disabled={loading || !description.trim()}
          onPress={() => void handleAnalyze()}
          className={`h-11 rounded-xl flex-row items-center justify-center ${
            loading || !description.trim() ? 'bg-slate-200' : 'bg-primary active:opacity-85'
          }`}
          style={{ gap: 8 }}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Sparkles size={16} color={description.trim() ? '#FFFFFF' : '#94A3B8'} />
          )}
          <Text className={`text-sm font-bold ${description.trim() && !loading ? 'text-white' : 'text-slate-500'}`}>
            {loading ? t('scanMeal.analyzing') : t('scanMeal.analyzeButton')}
          </Text>
        </Pressable>

        <Text className="text-[11px] text-slate-500 leading-4">{t('home.scan.note')}</Text>
      </View>

      {/* Result Card */}
      {result ? (
        <View className="rounded-2xl border border-slate-200/80 bg-white p-4" style={{ gap: 12 }}>
          <View className="flex-row items-start justify-between" style={{ gap: 8 }}>
            <View className="flex-1">
              <Text className="text-base font-extrabold text-slate-900">{result.mealName}</Text>
              <Text className="text-[11px] text-slate-500 mt-0.5">
                ~{Math.round(result.totalGrams)} g • {t(`scanMeal.confidence.${result.confidence}`)}
              </Text>
            </View>
            <Pressable
              onPress={handleLogMeal}
              className={`px-3 py-2 rounded-xl flex-row items-center active:opacity-80 ${
                loggedCurrent ? 'bg-emerald-50 border border-emerald-200' : 'bg-primary'
              }`}
              style={{ gap: 5 }}
            >
              {loggedCurrent ? (
                <Check size={14} color="#16A34A" />
              ) : (
                <Plus size={14} color="#FFFFFF" />
              )}
              <Text className={`text-xs font-bold ${loggedCurrent ? 'text-emerald-700' : 'text-white'}`}>
                {loggedCurrent ? t('foodLog.loggedButton') : t('foodLog.addButton')}
              </Text>
            </Pressable>
          </View>

          <View className={`rounded-xl border p-3 flex-row items-start ${cardiacTone.bg}`} style={{ gap: 8 }}>
            <cardiacTone.Icon size={16} color={cardiacTone.iconColor} />
            <View className="flex-1">
              <Text className={`text-xs font-bold ${cardiacTone.text}`}>
                {t(`dietAdvice.level.${result.cardiacLevel}`)}
              </Text>
              <Text className={`text-xs leading-4 mt-0.5 ${cardiacTone.text}`}>{result.cardiacNote}</Text>
            </View>
          </View>

          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            <View className="rounded-xl bg-slate-50 border border-slate-100 p-3" style={{ width: '48%', flexGrow: 1 }}>
              <Text className="text-[11px] text-slate-500">{t('foodLog.caloriesLabel')}</Text>
              <Text className="text-lg font-extrabold text-slate-900 mt-0.5">
                {Math.round(result.energyKcal)} <Text className="text-xs font-medium text-slate-500">kcal</Text>
              </Text>
            </View>
            <View className="rounded-xl bg-slate-50 border border-slate-100 p-3" style={{ width: '48%', flexGrow: 1 }}>
              <Text className="text-[11px] text-slate-500">{t('nutrientShort.sodium')}</Text>
              <Text
                className={`text-lg font-extrabold mt-0.5 ${
                  result.sodiumMg >= 1000
                    ? 'text-red-600'
                    : result.sodiumMg >= 650
                      ? 'text-amber-600'
                      : 'text-slate-900'
                }`}
              >
                {Math.round(result.sodiumMg)} <Text className="text-xs font-medium text-slate-500">mg</Text>
              </Text>
            </View>
            <View className="rounded-xl bg-slate-50 border border-slate-100 p-3" style={{ width: '48%', flexGrow: 1 }}>
              <Text className="text-[11px] text-slate-500">{t('nutrientShort.potassium')}</Text>
              <Text className="text-lg font-extrabold text-emerald-700 mt-0.5">
                {Math.round(result.potassiumMg)} <Text className="text-xs font-medium text-slate-500">mg</Text>
              </Text>
            </View>
            <View className="rounded-xl bg-slate-50 border border-slate-100 p-3" style={{ width: '48%', flexGrow: 1 }}>
              <Text className="text-[11px] text-slate-500">{t('foodLog.protein')}</Text>
              <Text className="text-lg font-extrabold text-slate-900 mt-0.5">
                {result.proteinG.toFixed(1)} <Text className="text-xs font-medium text-slate-500">g</Text>
              </Text>
            </View>
          </View>

          {result.items.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text className="text-[11px] font-bold uppercase text-slate-500">{t('scanMeal.itemsBreakdown')}</Text>
              {result.items.map((item) => (
                <View
                  key={`${item.name}-${item.estimatedGrams}-${item.energyKcal}-${item.sodiumMg}`}
                  className="flex-row items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
                >
                  <Text className="text-xs font-semibold text-slate-800 flex-1" numberOfLines={1}>
                    {item.name} (~{Math.round(item.estimatedGrams)} g)
                  </Text>
                  <Text className="text-[11px] font-medium text-slate-600">
                    {Math.round(item.energyKcal)} kcal • Na {Math.round(item.sodiumMg)} mg
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {result.matchedFoods && result.matchedFoods.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text className="text-[11px] font-bold uppercase text-slate-500">{t('scanMeal.matchedFoods')}</Text>
              <View className="flex-row flex-wrap" style={{ gap: 6 }}>
                {result.matchedFoods.map((food) => (
                  <Pressable
                    key={food.id}
                    onPress={() => router.push(`/nutrition/reference/${food.id}` as any)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 active:opacity-75"
                  >
                    <Text className="text-xs font-semibold text-slate-800">{food.displayName}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      <DailyFoodLogCard />
    </View>
  );
}
