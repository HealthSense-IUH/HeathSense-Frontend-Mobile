import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  TextInput,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { safeRouter } from '@/utils/safeNavigation';
import { ArrowLeft, Search, X, Plus } from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { ExerciseIcon } from '@/components/features/workout/ExerciseIcon';
import { CreateExerciseModal } from '@/components/features/workout/CreateExerciseModal';
import { useWorkoutCatalogStore } from '@/services/workout/workoutCatalogStore';
import { ExerciseCategory, Exercise } from '@/services/workout/workoutTypes';
import { getCategoryLabel, getExerciseName } from '@/services/workout/workoutI18n';
import { THEME } from '@/constants/theme';
import { useTranslation } from 'react-i18next';

const CATEGORY_ORDER: ExerciseCategory[] = [
  'GENERAL',
  'AEROBIC',
  'FREE_WEIGHT',
  'WATER',
  'BALL',
  'MACHINE_WEIGHT',
  'WILDERNESS',
  'WINTER',
];

type CategoryFilter = ExerciseCategory | 'ALL';

export default function SelectExerciseScreen() {
  const { t } = useTranslation('workout');
  const params = useLocalSearchParams<{ mode?: string }>();
  const isRoutinePicker = params.mode === 'routine';

  const exercises = useWorkoutCatalogStore((state) => state.exercises);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const categories = useMemo<CategoryFilter[]>(
    () => [
      'ALL',
      ...CATEGORY_ORDER.filter((cat) => exercises.some((ex) => ex.category === cat)),
    ],
    [exercises]
  );

  const filteredExercises = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return exercises.filter((ex) => {
      const matchesCategory = selectedCategory === 'ALL' || ex.category === selectedCategory;
      const matchesSearch =
        query.length === 0 ||
        getExerciseName(ex).toLowerCase().includes(query) ||
        ex.name.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [exercises, selectedCategory, searchQuery]);

  const handleSelect = useCallback(
    (exercise: Exercise) => {
      if (isRoutinePicker) {
        safeRouter.back();
        return;
      }
      safeRouter.navigate({
        pathname: '/workout/pre-workout' as any,
        params: { exerciseId: exercise.id },
      });
    },
    [isRoutinePicker]
  );

  const renderCategoryChip = useCallback(
    ({ item: cat }: { item: CategoryFilter }) => {
      const isSelected = selectedCategory === cat;
      const label = cat === 'ALL' ? t('common.all') : getCategoryLabel(cat);

      return (
        <Pressable
          onPress={() => setSelectedCategory(cat)}
          className={`px-4 py-2 rounded-full items-center justify-center ${
            isSelected ? 'bg-[#E5E7EB]' : 'bg-transparent'
          }`}
        >
          <Text
            className={`text-sm ${
              isSelected ? 'font-bold text-slate-900' : 'font-medium text-slate-500'
            }`}
          >
            {label}
          </Text>
        </Pressable>
      );
    },
    [selectedCategory, t]
  );

  const renderExerciseItem = useCallback(
    ({ item: exercise, index }: { item: Exercise; index: number }) => {
      const isFirst = index === 0;
      const isLast = index === filteredExercises.length - 1;
      const cornerClass = `${isFirst ? 'rounded-t-3xl border-t' : ''} ${
        isLast ? 'rounded-b-3xl border-b' : 'border-b border-b-slate-100'
      }`;

      return (
        <Pressable
          onPress={() => handleSelect(exercise)}
          className={`flex-row items-center px-4 py-3.5 bg-white border-x border-slate-200/80 active:bg-slate-50 ${cornerClass}`}
        >
          <View className="w-5 h-5 rounded-full border-2 border-slate-300 mr-3.5 items-center justify-center" />
          <ExerciseIcon
            name={exercise.iconName}
            size={20}
            color="#10B981"
            bgColor="rgba(16, 185, 129, 0.1)"
            className="mr-3.5"
          />
          <Text className="text-base font-semibold text-slate-800 flex-1" numberOfLines={1}>
            {getExerciseName(exercise)}
          </Text>
        </Pressable>
      );
    },
    [filteredExercises.length, handleSelect]
  );

  return (
    <ScreenWrapper
      title={t('select.title')}
      headerLeft={
        <Pressable
          onPress={() => safeRouter.back()}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
        >
          <ArrowLeft color={THEME.colors.textPrimary} size={22} />
        </Pressable>
      }
      headerRight={
        <Pressable
          onPress={() => setIsSearchVisible(!isSearchVisible)}
          className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
        >
          <Search color={THEME.colors.textPrimary} size={22} />
        </Pressable>
      }
    >
      <View className="flex-1">
        {isSearchVisible && (
          <View className="px-5 mb-2">
            <View className="flex-row items-center bg-white px-4 py-2.5 rounded-2xl border border-slate-200 shadow-sm">
              <Search color="#94A3B8" size={18} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t('select.searchPlaceholder')}
                placeholderTextColor="#94A3B8"
                autoFocus
                className="flex-1 ml-2.5 text-slate-800 text-base font-medium"
              />
              {searchQuery.length > 0 && (
                <Pressable onPress={() => setSearchQuery('')} className="active:opacity-60">
                  <X color="#94A3B8" size={18} />
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* HORIZONTALLY SCROLLABLE FILTER CHIPS */}
        <View className="py-2.5">
          <FlatList
            horizontal
            data={categories}
            keyExtractor={(cat) => cat}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
            renderItem={renderCategoryChip}
          />
        </View>

        {/* LIST OF EXERCISES */}
        <FlatList
          data={filteredExercises}
          keyExtractor={(item) => item.id}
          className="flex-1 px-5 pt-2"
          contentContainerStyle={{ paddingBottom: 96 }}
          showsVerticalScrollIndicator={false}
          renderItem={renderExerciseItem}
          ListEmptyComponent={
            <View className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-8 items-center justify-center">
              <Text className="text-slate-400 text-sm font-medium">{t('select.empty')}</Text>
            </View>
          }
        />

        {/* STICKY BOTTOM BUTTON */}
        <View className="absolute bottom-6 left-5 right-5 items-center">
          <Pressable
            onPress={() => setShowCreateModal(true)}
            className="flex-row items-center justify-center bg-slate-900/95 py-3.5 px-6 rounded-full shadow-lg border border-slate-700/80 active:opacity-85"
            style={{ boxShadow: '0 4px 14px rgba(0, 0, 0, 0.25)' }}
          >
            <Plus color="#10B981" size={20} className="mr-2" />
            <Text className="text-white font-bold text-base">
              {t('catalog.createExercise')}
            </Text>
          </Pressable>
        </View>
      </View>

      <CreateExerciseModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={(id) => {
          const created = useWorkoutCatalogStore.getState().getExerciseById(id);
          if (created) handleSelect(created);
        }}
      />
    </ScreenWrapper>
  );
}
