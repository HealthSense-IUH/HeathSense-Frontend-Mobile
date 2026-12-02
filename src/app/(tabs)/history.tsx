import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronLeft, ChevronRight, HeartPulse, Search } from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { THEME } from '@/constants/theme';
import { useMyRecords } from '@/hooks/useHealthHistory';
import {
  getPredictionMeta,
  matchesRecordStatusFilter,
  RECORD_STATUS_FILTERS,
  RecordStatusFilter,
} from '@/constants/healthRecords';
import { formatRecordDate } from '@/utils/formatters';
import { PredictionBadge } from '@/components/features/health/PredictionBadge';
import { PendingPpgBanner } from '@/components/features/health/PendingPpgBanner';
import { IllustratedEmptyState, LifestyleStripBanner } from '@/components/illustrations/LifestyleShowcase';
import type { HealthRecordResponse } from '@/types/health-records';

const PAGE_SIZE = 10;

const shadow = { boxShadow: '0 4px 14px rgba(19, 42, 66, 0.05)' };

/** Thẻ một bản ghi đo gọn nhẹ: ngày đo, huy hiệu AI, nhịp tim & xác suất — chạm để xem đầy đủ chi tiết. */
const RecordCard = React.memo(function RecordCard({
  record,
  onSelect,
}: {
  record: HealthRecordResponse;
  onSelect: (id: HealthRecordResponse['id']) => void;
}) {
  const { t } = useTranslation('health');
  const meta = getPredictionMeta(record.predictionLabel, record.status);
  const hr = record.hrvFeatures?.HR_mean ? Math.round(Number(record.hrvFeatures.HR_mean)) : null;
  const pct = record.confidence !== null && record.confidence !== undefined ? (record.confidence * 100).toFixed(1) : null;
  const bpm = t('common:units.bpm');
  const handlePress = useCallback(() => onSelect(record.id), [onSelect, record.id]);

  return (
    <Pressable
      onPress={handlePress}
      className="bg-white rounded-3xl border border-[#DEEDE8] overflow-hidden mb-3 active:opacity-80"
      style={shadow}
    >
      <View style={{ height: 4, backgroundColor: meta.dot }} />
      <View className="px-4 py-3.5">
        <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
          <Text className="text-sm font-extrabold text-[#132A42] flex-1" numberOfLines={1}>
            {formatRecordDate(record.createdAt)}
          </Text>
          <PredictionBadge meta={meta} size="sm" />
        </View>
        <View className="flex-row items-center justify-between mt-2.5" style={{ gap: 8 }}>
          <View className="flex-row items-center flex-1" style={{ gap: 6 }}>
            <HeartPulse size={15} color="#F26B5B" />
            <Text className="text-xs font-semibold text-[#334E68]" numberOfLines={1}>
              {hr ? `${hr} ${bpm}` : `-- ${bpm}`}
              {pct !== null ? `  •  ${t('afibHistory.card.afibProbability', { value: pct })}` : ''}
            </Text>
          </View>
          <ChevronRight size={16} color="#94A3B8" />
        </View>
      </View>
    </Pressable>
  );
});

/** Tab "Lịch sử đo": danh sách bản ghi gọn gàng, tìm kiếm, lọc trạng thái; kéo xuống để làm mới. */
export default function HistoryTab() {
  const { t } = useTranslation('health');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [filter, setFilter] = useState<RecordStatusFilter>('all');
  const { data, isLoading, isFetching, error, refetch } = useMyRecords(page, PAGE_SIZE);

  const records = useMemo(() => data?.content ?? [], [data?.content]);
  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const totalElements = data?.totalElements ?? 0;

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return records.filter((r) => {
      if (kw) {
        const matchFile = r.fileName?.toLowerCase().includes(kw);
        const matchDate = formatRecordDate(r.createdAt).toLowerCase().includes(kw) || r.createdAt?.toLowerCase().includes(kw);
        if (!matchFile && !matchDate) return false;
      }
      return matchesRecordStatusFilter(filter, r);
    });
  }, [records, keyword, filter]);

  const filterKeyExtractor = useCallback((item: (typeof RECORD_STATUS_FILTERS)[number]) => item.key, []);

  const renderFilterItem = useCallback(
    ({ item: f }: { item: (typeof RECORD_STATUS_FILTERS)[number] }) => {
      const active = filter === f.key;
      return (
        <Pressable
          onPress={() => setFilter(f.key)}
          className={`px-3.5 py-2 rounded-full border ${
            active ? 'bg-[#1877D2] border-[#1877D2]' : 'bg-white border-[#DEEDE8]'
          }`}
        >
          <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-[#52697D]'}`}>{f.label}</Text>
        </Pressable>
      );
    },
    [filter]
  );

  const header = (
    <View style={{ gap: 12 }} className="mb-3">
      <PendingPpgBanner onUploaded={() => void refetch()} />
      <LifestyleStripBanner
        art="seniorsMorning"
        tone="lavender"
        eyebrow={t('common:lifestyle.banners.afibHistory.eyebrow')}
        title={t('common:lifestyle.banners.afibHistory.title')}
        description={t('common:lifestyle.banners.afibHistory.description')}
      />

      <View className="flex-row items-center bg-white rounded-2xl border border-[#DEEDE8] px-3.5 h-11" style={{ gap: 8 }}>
        <Search size={16} color={THEME.colors.primary} />
        <TextInput
          value={keyword}
          onChangeText={setKeyword}
          placeholder={t('afibHistory.searchPlaceholder')}
          placeholderTextColor="#94A3B8"
          className="flex-1 text-xs font-medium text-[#132A42] h-full p-0"
          autoCorrect={false}
        />
      </View>

      <FlatList
        horizontal
        data={RECORD_STATUS_FILTERS}
        keyExtractor={filterKeyExtractor}
        renderItem={renderFilterItem}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      />
    </View>
  );

  const renderEmpty = () => {
    if (isLoading) {
      return (
        <View className="py-16 items-center">
          <ActivityIndicator size="large" color={THEME.colors.primary} />
          <Text className="mt-4 text-slate-500 font-medium text-sm">{t('afibHistory.loading')}</Text>
        </View>
      );
    }
    if (error) {
      return (
        <View className="py-12 items-center">
          <View className="bg-rose-50 border border-rose-200 rounded-2xl p-4 w-full">
            <Text className="text-rose-700 font-semibold text-sm text-center">{t('common:state.loadError')}</Text>
          </View>
        </View>
      );
    }
    return (
      <IllustratedEmptyState
        art="familyGardening"
        tone="success"
        title={t('afibHistory.empty.title')}
        description={t('afibHistory.empty.description')}
        ctaLabel={t('afibHistory.empty.measureNow')}
        onPressCta={() => router.push('/afib-measure' as any)}
      />
    );
  };

  const footer =
    totalPages > 1 ? (
      <View className="flex-row items-center justify-between mt-1 mb-2">
        <Text className="text-xs text-slate-500">
          {t('common:pagination.pageOfWithCount', { page, total: totalPages, count: totalElements, unit: t('common:pagination.records') })}
        </Text>
        <View className="flex-row" style={{ gap: 8 }}>
          <Pressable
            onPress={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || isFetching}
            className="flex-row items-center px-3 h-9 rounded-xl bg-white border border-[#DEEDE8] active:opacity-80"
            style={{ opacity: page <= 1 ? 0.5 : 1, gap: 4 }}
          >
            <ChevronLeft size={14} color="#334E68" />
            <Text className="text-xs font-semibold text-[#334E68]">{t('common:actions.prev')}</Text>
          </Pressable>
          <Pressable
            onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || isFetching}
            className="flex-row items-center px-3 h-9 rounded-xl bg-white border border-[#DEEDE8] active:opacity-80"
            style={{ opacity: page >= totalPages ? 0.5 : 1, gap: 4 }}
          >
            <Text className="text-xs font-semibold text-[#334E68]">{t('common:actions.next')}</Text>
            <ChevronRight size={14} color="#334E68" />
          </Pressable>
        </View>
      </View>
    ) : null;

  const handleOpenRecord = useCallback(
    (id: HealthRecordResponse['id']) => {
      router.push(`/health-record/${id}` as any);
    },
    [router]
  );

  const keyExtractor = useCallback((item: HealthRecordResponse) => String(item.id), []);

  const renderRecordItem = useCallback(
    ({ item }: { item: HealthRecordResponse }) => <RecordCard record={item} onSelect={handleOpenRecord} />,
    [handleOpenRecord]
  );

  const listContentStyle = useMemo(
    () => ({ paddingHorizontal: 20, paddingTop: 8, paddingBottom: THEME.layout.dockHeight + insets.bottom + 48 }),
    [insets.bottom]
  );

  return (
    <ScreenWrapper
      title={t('afibHistory.title')}
      withBottomNav
      scrollable={false}
      headerRight={
        <Pressable
          onPress={() => router.push('/history-dates' as any)}
          className="w-9 h-9 rounded-xl bg-white border border-[#DEEDE8] items-center justify-center active:opacity-80"
          style={shadow}
          aria-label={t('afibHistory.viewByDay')}
        >
          <CalendarDays color={THEME.colors.primary} size={18} strokeWidth={2} />
        </Pressable>
      }
    >
      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderRecordItem}
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={footer}
        contentContainerStyle={listContentStyle}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={() => refetch()} tintColor={THEME.colors.primary} />}
      />
    </ScreenWrapper>
  );
}
