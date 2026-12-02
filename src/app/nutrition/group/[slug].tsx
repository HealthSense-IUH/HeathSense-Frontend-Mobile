import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, HeartPulse, Search } from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { nutritionApi } from '@/services/nutrition.service';
import { GUIDANCE_STYLE, REFERENCE_SOURCES, formatNutrientAmount, getGroupIcon } from '@/constants/nutrition';
import { DietAdviceBadge, FoodCard, FoodPhoto } from '@/components/features/nutrition/NutritionBadges';
import { currentIntlLocale } from '@/i18n';
import type { Food, FoodGroup, GuidanceType, ReferenceFoodSource, ReferenceFoodSummary } from '@/types/nutrition';

const PAGE_SIZE = 20;
type ReferenceColumn = 'energyKcal' | 'proteinG' | 'carbohydrateG' | 'fatTotalG';
type GuidanceFilterKey = 'ALL' | GuidanceType;

function ReferenceSourceFilters({
  source,
  hasFilters,
  onSelectSource,
  onClear,
}: {
  source: ReferenceFoodSource | undefined;
  hasFilters: boolean;
  onSelectSource: (next: ReferenceFoodSource | undefined) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation('nutrition');
  const sources: { key?: ReferenceFoodSource; label: string }[] = [
    { key: undefined, label: t('referenceBrowser.allSources') },
    { key: 'VN_FCT', label: REFERENCE_SOURCES.VN_FCT.short },
    { key: 'USDA_FNDDS', label: REFERENCE_SOURCES.USDA_FNDDS.short },
  ];

  return (
    <View className="flex-row" style={{ gap: 8 }}>
      {sources.map((s) => {
        const active = source === s.key;
        return (
          <Pressable
            key={s.key ?? 'ALL'}
            onPress={() => onSelectSource(s.key)}
            className={`px-3 py-1.5 rounded-full border ${active ? 'bg-slate-800 border-slate-800' : 'bg-white border-slate-200'}`}
          >
            <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-600'}`}>{s.label}</Text>
          </Pressable>
        );
      })}
      {hasFilters ? (
        <Pressable onPress={onClear} className="px-3 py-1.5">
          <Text className="text-xs font-semibold text-primary">{t('common:actions.clearFilters')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ReferenceFoodRow({ item, onPress }: { item: ReferenceFoodSummary; onPress: () => void }) {
  const { t } = useTranslation('nutrition');
  const columns: { column: ReferenceColumn; value: number | null | undefined; unit: string }[] = [
    { column: 'energyKcal', value: item.energyKcal, unit: 'kcal' },
    { column: 'proteinG', value: item.proteinG, unit: 'g' },
    { column: 'carbohydrateG', value: item.carbohydrateG, unit: 'g' },
    { column: 'fatTotalG', value: item.fatTotalG, unit: 'g' },
  ];

  return (
    <Pressable onPress={onPress} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 active:opacity-80" style={{ gap: 8 }}>
      <View className="flex-row items-start justify-between" style={{ gap: 10 }}>
        <FoodPhoto uri={item.imageUrl} className="rounded-xl" style={{ width: 46, height: 46 }} />
        <View className="flex-1">
          <Text className="text-sm font-semibold text-slate-900" numberOfLines={2}>{item.displayName}</Text>
          {item.localName && item.localName !== item.displayName ? (
            <Text className="text-[11px] text-slate-500" numberOfLines={1}>{item.localName}</Text>
          ) : null}
        </View>
        <View className="items-end" style={{ gap: 4 }}>
          <View className="px-1.5 py-0.5 rounded-md bg-slate-100">
            <Text className="text-[10px] font-semibold text-slate-600">{REFERENCE_SOURCES[item.source]?.short ?? item.source}</Text>
          </View>
          <DietAdviceBadge advice={item.advice} />
        </View>
      </View>
      <View className="flex-row" style={{ gap: 6 }}>
        {columns.map((c) => (
          <View key={c.column} className="flex-1 rounded-lg bg-slate-50 px-2 py-1.5">
            <Text className="text-[10px] text-slate-500">{t(`referenceBrowser.columns.${c.column}`)}</Text>
            <Text className="text-xs font-semibold text-slate-800">
              {formatNutrientAmount(c.value)} <Text className="text-[9px] font-normal text-slate-500">{c.unit}</Text>
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function ReferenceFoodResults({
  isLoading,
  error,
  items,
  onSelect,
}: {
  isLoading: boolean;
  error: unknown;
  items: ReferenceFoodSummary[];
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation('nutrition');
  if (isLoading) {
    return <View className="py-10 items-center"><ActivityIndicator color="#0D6EFD" /></View>;
  }
  if (error) {
    return <Text className="text-xs text-rose-700">{t('referenceBrowser.loadError')}</Text>;
  }
  if (items.length === 0) {
    return (
      <View className="rounded-2xl border border-dashed border-slate-200 p-6 items-center" style={{ gap: 4 }}>
        <Text className="text-sm font-semibold text-slate-700">{t('referenceBrowser.empty')}</Text>
        <Text className="text-xs text-slate-500 text-center">{t('referenceBrowser.emptyHint')}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {items.map((item) => (
        <ReferenceFoodRow key={item.id} item={item} onPress={() => onSelect(item.id)} />
      ))}
    </View>
  );
}

function ReferencePagination({
  page,
  totalPages,
  onPrev,
  onNext,
}: {
  page: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation('nutrition');
  if (totalPages <= 1) return null;
  return (
    <View className="flex-row items-center justify-between mt-1">
      <Text className="text-xs text-slate-500">{t('common:pagination.pageOf', { page, total: totalPages })}</Text>
      <View className="flex-row" style={{ gap: 8 }}>
        <Pressable
          onPress={onPrev}
          disabled={page <= 1}
          className="h-9 w-9 rounded-xl border border-slate-200 bg-white items-center justify-center"
          style={{ opacity: page <= 1 ? 0.4 : 1 }}
          aria-label={t('common:actions.prev')}
        >
          <ChevronLeft size={16} color="#334155" />
        </Pressable>
        <Pressable
          onPress={onNext}
          disabled={page >= totalPages}
          className="h-9 w-9 rounded-xl border border-slate-200 bg-white items-center justify-center"
          style={{ opacity: page >= totalPages ? 0.4 : 1 }}
          aria-label={t('common:actions.next')}
        >
          <ChevronRight size={16} color="#334155" />
        </Pressable>
      </View>
    </View>
  );
}

/** Toàn bộ thực phẩm tham chiếu (Việt Nam + USDA) của nhóm, có tìm theo tên và phân trang (giống web ReferenceFoodBrowser). */
function ReferenceFoodBrowser({ groupId }: { groupId: string }) {
  const { t } = useTranslation('nutrition');
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<ReferenceFoodSource | undefined>(undefined);
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['nutrition', 'reference', groupId, query, source, page],
    queryFn: () => nutritionApi.searchReferenceFoods({ q: query || undefined, group: groupId, source, page, size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const items = data?.content ?? [];
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const total = data?.totalElements ?? 0;

  const submitSearch = () => {
    setPage(1);
    setQuery(keyword.trim());
  };

  const statusText = isFetching
    ? t('common:state.loading')
    : `${t('referenceBrowser.resultCount', { value: total.toLocaleString(currentIntlLocale()), count: total })}${query ? ` ${t('referenceBrowser.forQuery')} “${query}”` : ''}`;

  return (
    <View style={{ gap: 10 }}>
      <View className="flex-row items-center bg-white rounded-xl border border-slate-200/70 px-3 h-11" style={{ gap: 8 }}>
        <Search size={15} color="#0D6EFD" />
        <TextInput
          value={keyword}
          onChangeText={setKeyword}
          onSubmitEditing={submitSearch}
          returnKeyType="search"
          placeholder={t('referenceBrowser.placeholder')}
          placeholderTextColor="#94A3B8"
          className="flex-1 text-xs font-medium text-slate-900 h-full p-0"
          autoCorrect={false}
        />
        <Pressable onPress={submitSearch} className="px-2.5 h-8 rounded-lg bg-primary items-center justify-center active:opacity-90">
          <Text className="text-[11px] font-semibold text-white">{t('referenceBrowser.search')}</Text>
        </Pressable>
      </View>

      <ReferenceSourceFilters
        source={source}
        hasFilters={Boolean(query || source)}
        onSelectSource={(next) => {
          setSource(next);
          setPage(1);
        }}
        onClear={() => {
          setKeyword('');
          setQuery('');
          setSource(undefined);
          setPage(1);
        }}
      />

      <Text className="text-[11px] text-slate-500">{statusText}</Text>

      <ReferenceFoodResults
        isLoading={isLoading}
        error={error}
        items={items}
        onSelect={(id) => router.push(`/nutrition/reference/${id}` as any)}
      />

      <ReferencePagination
        page={page}
        totalPages={totalPages}
        onPrev={() => setPage((p) => Math.max(1, p - 1))}
        onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
      />
    </View>
  );
}

const CHIP_ROW_GAP = { gap: 4 };
const FILTER_LIST_CONTENT_STYLE = { gap: 8 };

function GuidanceTypeChip({
  guidance,
  active,
  count,
  onSelect,
}: {
  guidance: GuidanceType;
  active: boolean;
  count: number;
  onSelect: (next: GuidanceFilterKey) => void;
}) {
  const st = GUIDANCE_STYLE[guidance];
  const handlePress = useCallback(() => onSelect(guidance), [onSelect, guidance]);
  const chipStyle = useMemo(
    () => [CHIP_ROW_GAP, { backgroundColor: active ? st.text : st.bg, borderColor: active ? st.text : st.border }],
    [active, st.bg, st.border, st.text],
  );
  const labelStyle = useMemo(() => ({ color: active ? '#FFFFFF' : st.text }), [active, st.text]);

  return (
    <Pressable onPress={handlePress} className="px-3 py-1.5 rounded-xl border flex-row items-center" style={chipStyle}>
      <st.Icon size={12} color={active ? '#FFFFFF' : st.text} />
      <Text className="text-xs font-medium" style={labelStyle}>
        {st.label} ({count})
      </Text>
    </Pressable>
  );
}

function GuidanceFilterChip({
  filterKey,
  active,
  variantsCount,
  counts,
  onSelect,
}: {
  filterKey: GuidanceFilterKey;
  active: boolean;
  variantsCount: number;
  counts: Record<GuidanceType, number>;
  onSelect: (next: GuidanceFilterKey) => void;
}) {
  const { t } = useTranslation('nutrition');
  const handlePressAll = useCallback(() => onSelect('ALL'), [onSelect]);

  if (filterKey === 'ALL') {
    return (
      <Pressable
        onPress={handlePressAll}
        className={`px-3 py-1.5 rounded-xl border ${active ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'}`}
      >
        <Text className={`text-xs font-medium ${active ? 'text-white' : 'text-slate-600'}`}>
          {t('category.allWithCount', { count: variantsCount })}
        </Text>
      </Pressable>
    );
  }

  return <GuidanceTypeChip guidance={filterKey} active={active} count={counts[filterKey]} onSelect={onSelect} />;
}

function GuidanceFilterBar({
  filter,
  variantsCount,
  counts,
  onSelect,
}: {
  filter: GuidanceFilterKey;
  variantsCount: number;
  counts: Record<GuidanceType, number>;
  onSelect: (next: GuidanceFilterKey) => void;
}) {
  const keys = useMemo<GuidanceFilterKey[]>(
    () => ['ALL', ...(['PRIORITIZE', 'CAUTION', 'LIMIT'] as GuidanceType[]).filter((k) => counts[k] > 0)],
    [counts],
  );

  const renderFilterItem = useCallback(
    ({ item }: { item: GuidanceFilterKey }) => (
      <GuidanceFilterChip
        filterKey={item}
        active={filter === item}
        variantsCount={variantsCount}
        counts={counts}
        onSelect={onSelect}
      />
    ),
    [filter, variantsCount, counts, onSelect],
  );

  return (
    <FlatList
      horizontal
      data={keys}
      keyExtractor={(k) => k}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={FILTER_LIST_CONTENT_STYLE}
      renderItem={renderFilterItem}
    />
  );
}

function SelectedTypeVariantsView({
  selectedType,
  variants,
  filter,
  onSelectFilter,
  onClearType,
  onSelectFood,
}: {
  selectedType: string;
  variants: Food[];
  filter: GuidanceFilterKey;
  onSelectFilter: (next: GuidanceFilterKey) => void;
  onClearType: () => void;
  onSelectFood: (id: string) => void;
}) {
  const { t } = useTranslation('nutrition');
  const shown = filter === 'ALL' ? variants : variants.filter((v) => v.guidance === filter);
  const counts: Record<GuidanceType, number> = {
    PRIORITIZE: variants.filter((v) => v.guidance === 'PRIORITIZE').length,
    CAUTION: variants.filter((v) => v.guidance === 'CAUTION').length,
    LIMIT: variants.filter((v) => v.guidance === 'LIMIT').length,
  };

  return (
    <>
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-bold text-slate-900 flex-1">{t('category.optionsTitle', { food: selectedType })}</Text>
        <Pressable onPress={onClearType} className="flex-row items-center h-8 px-2.5 rounded-lg border border-slate-200 bg-white active:opacity-80" style={{ gap: 4 }}>
          <ArrowLeft size={12} color="#334155" />
          <Text className="text-[11px] font-medium text-slate-700">{t('category.otherTypesShort')}</Text>
        </Pressable>
      </View>
      <GuidanceFilterBar filter={filter} variantsCount={variants.length} counts={counts} onSelect={onSelectFilter} />
      {shown.length === 0 ? (
        <Text className="text-sm text-slate-500 text-center py-6">{t('category.noVariants')}</Text>
      ) : (
        shown.map((food) => <FoodCard key={food.id} food={food} onPress={() => onSelectFood(food.id)} />)
      )}
    </>
  );
}

function RecommendedFoodTypesCard({
  isLoading,
  foodNames,
  list,
  onSelectType,
}: {
  isLoading: boolean;
  foodNames: string[];
  list: Food[];
  onSelectType: (name: string) => void;
}) {
  const { t } = useTranslation('nutrition');
  if (!isLoading && foodNames.length === 0) return null;

  return (
    <View className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4" style={{ gap: 12 }}>
      <View className="flex-row items-start" style={{ gap: 10 }}>
        <View className="p-2 rounded-xl bg-emerald-100">
          <HeartPulse size={18} color="#047857" />
        </View>
        <View className="flex-1">
          <Text className="text-sm font-semibold text-emerald-900">{t('category.recommendedTitle', { count: foodNames.length })}</Text>
          <Text className="text-xs text-emerald-800/80">{t('category.recommendedDescription')}</Text>
        </View>
      </View>
      {isLoading ? (
        <ActivityIndicator color="#047857" />
      ) : (
        foodNames.map((fn) => {
          const vs = list.filter((f) => f.foodName === fn);
          const sample = vs.map((v) => v.foodNameSpecific).slice(0, 3).join(', ');
          const thumb = vs.find((v) => v.imageUrl)?.imageUrl;
          return (
            <Pressable key={fn} onPress={() => onSelectType(fn)} className="rounded-2xl border border-emerald-200 bg-white p-4 active:opacity-80" style={{ gap: 8 }}>
              <View className="flex-row items-center" style={{ gap: 10 }}>
                <FoodPhoto uri={thumb} className="rounded-xl" style={{ width: 44, height: 44 }} />
                <View className="flex-1" style={{ gap: 2 }}>
                  <View className="flex-row items-start justify-between" style={{ gap: 8 }}>
                    <Text className="font-semibold text-slate-900 text-sm flex-1">{fn}</Text>
                    <View className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
                      <Text className="text-[11px] font-medium text-emerald-700">{t('category.itemCount', { count: vs.length })}</Text>
                    </View>
                  </View>
                  {sample ? (
                    <Text className="text-xs text-slate-500 leading-4" numberOfLines={2}>
                      {t('category.includes', { items: `${sample}${vs.length > 3 ? '...' : ''}` })}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View className="pt-2 border-t border-emerald-100 flex-row items-center justify-between">
                <Text className="text-xs text-emerald-700 font-medium">{t('category.viewOptions')}</Text>
                <ArrowRight size={13} color="#047857" />
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

function GroupOverviewContent({
  group,
  foodsLoading,
  foodNames,
  list,
  onSelectType,
  onBackToGroups,
}: {
  group: FoodGroup;
  foodsLoading: boolean;
  foodNames: string[];
  list: Food[];
  onSelectType: (name: string) => void;
  onBackToGroups: () => void;
}) {
  const { t } = useTranslation('nutrition');
  return (
    <>
      <View>
        <Text className="text-base font-bold text-slate-900">{t('category.allFoodsTitle', { value: (group.foodCount ?? 0).toLocaleString(currentIntlLocale()) })}</Text>
        <Text className="text-xs text-slate-500">{t('category.allFoodsDescription')}</Text>
      </View>

      <RecommendedFoodTypesCard isLoading={foodsLoading} foodNames={foodNames} list={list} onSelectType={onSelectType} />

      <ReferenceFoodBrowser groupId={group.id} />

      <Pressable onPress={onBackToGroups} className="self-center h-10 px-4 rounded-xl border border-slate-200 bg-white flex-row items-center active:opacity-80" style={{ gap: 6 }}>
        <ArrowLeft size={14} color="#334155" />
        <Text className="text-xs font-semibold text-slate-700">{t('category.otherGroups')}</Text>
      </Pressable>
    </>
  );
}

/** Một nhóm thực phẩm (giống web CategoryView): các loại có khuyến nghị → biến thể; và toàn bộ thực phẩm tham chiếu của nhóm. */
export default function NutritionGroupScreen() {
  const { t } = useTranslation('nutrition');
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [filter, setFilter] = useState<GuidanceFilterKey>('ALL');

  const group = useQuery({ queryKey: ['nutrition', 'group', slug], queryFn: () => nutritionApi.getGroup(slug), enabled: !!slug });
  const foods = useQuery({ queryKey: ['nutrition', 'group-foods', slug], queryFn: () => nutritionApi.getGroupFoods(slug), enabled: !!slug });
  const list = useMemo(() => foods.data ?? [], [foods.data]);
  const foodNames = useMemo(() => Array.from(new Set(list.map((f) => f.foodName))), [list]);
  const variants = useMemo(() => (selectedType ? list.filter((f) => f.foodName === selectedType) : []), [list, selectedType]);
  const g = group.data;
  const { Icon, color } = getGroupIcon(g?.icon);

  const navigateBack = () => (router.canGoBack() ? router.back() : router.replace('/nutrition' as any));
  const handleHeaderBack = () => (selectedType ? setSelectedType(null) : navigateBack());

  return (
    <ScreenWrapper
      title={selectedType ?? g?.name ?? t('category.allGroups')}
      description={
        selectedType
          ? t('category.variantsSubtitle', { food: selectedType, group: g?.name?.toLowerCase() ?? '' })
          : g?.description || t('category.defaultDescription')
      }
      headerLeft={
        <Pressable onPress={handleHeaderBack} className="h-10 w-10 items-center justify-center bg-muted rounded-full active:opacity-70" aria-label={t('common:actions.back')}>
          <ChevronLeft size={24} color="#0F172A" />
        </Pressable>
      }
      headerRight={
        <View className="h-10 w-10 rounded-xl items-center justify-center" style={{ backgroundColor: `${color}1A` }}>
          <Icon size={20} color={color} />
        </View>
      }
    >
      <View className="px-5 pb-10 mt-2" style={{ gap: 16 }}>
        {group.isLoading ? (
          <View className="py-16 items-center"><ActivityIndicator size="large" color="#0D6EFD" /></View>
        ) : !g ? (
          <View className="items-center py-10" style={{ gap: 10 }}>
            <Text className="text-sm text-slate-500">{t('category.notFound')}</Text>
            <Pressable onPress={() => router.replace('/nutrition' as any)} className="h-10 px-4 rounded-xl bg-primary items-center justify-center">
              <Text className="text-white text-xs font-bold">{t('category.backToGroups')}</Text>
            </Pressable>
          </View>
        ) : selectedType ? (
          <SelectedTypeVariantsView
            selectedType={selectedType}
            variants={variants}
            filter={filter}
            onSelectFilter={setFilter}
            onClearType={() => setSelectedType(null)}
            onSelectFood={(id) => router.push(`/nutrition/food/${id}` as any)}
          />
        ) : (
          <GroupOverviewContent
            group={g}
            foodsLoading={foods.isLoading}
            foodNames={foodNames}
            list={list}
            onSelectType={(fn) => {
              setSelectedType(fn);
              setFilter('ALL');
            }}
            onBackToGroups={navigateBack}
          />
        )}
      </View>
    </ScreenWrapper>
  );
}
