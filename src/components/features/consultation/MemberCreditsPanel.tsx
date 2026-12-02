import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { Trans, useTranslation } from 'react-i18next';
import { AlertCircle, ChevronLeft, ChevronRight, Coins, History, Package, RefreshCw, ShoppingBag, ShoppingCart } from 'lucide-react-native';
import { useCreditsData, PAYMENT_DATE_PRESETS, type PaymentDatePreset } from '@/hooks/useCreditsData';
import { useCreditPurchase } from '@/hooks/useCreditPurchase';
import {
  CREDIT_ORDER_STATUS_CONFIG,
  formatCreditQuantity,
  getCreditOperationConfig,
  getCreditOrderStatusConfig,
  getCreditSourceTypeLabel,
} from '@/constants/credits';
import { currentIntlLocale } from '@/i18n';
import { formatDateTime, formatVND } from '@/utils/formatters';
import { IllustratedEmptyState } from '@/components/illustrations/LifestyleShowcase';
import { PurchaseCreditsModal } from './PurchaseCreditsModal';
import { OrderDetailModal } from './OrderDetailModal';
import type { PageResponse } from '@/types/base';
import type {
  CreditLedgerEntry,
  CreditOrderStatus,
  CreditOrderSummary,
  CreditPackage,
  CreditWallet,
  MemberCreditPaymentOverview,
} from '@/types/credits';

type SubTab = 'packages' | 'orders' | 'ledger';
type StatusFilterItem = CreditOrderStatus | 'ALL';

const ORDER_STATUS_FILTER_ITEMS: StatusFilterItem[] = [
  'ALL',
  ...(Object.keys(CREDIT_ORDER_STATUS_CONFIG) as CreditOrderStatus[]),
];

interface MemberCreditsPanelProps {
  onWalletChanged?: (wallet: CreditWallet) => void;
}

function Pill({ label, bg, text, border }: { label: string; bg: string; text: string; border: string }) {
  return (
    <View className="px-2 py-0.5 rounded-full border self-start" style={{ backgroundColor: bg, borderColor: border }}>
      <Text className="text-[11px] font-bold" style={{ color: text }}>{label}</Text>
    </View>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation('common');
  return (
    <View className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 items-center" style={{ gap: 8 }}>
      <AlertCircle size={32} color="#DC2626" />
      <Text className="text-xs text-rose-700 text-center">{message}</Text>
      <Pressable onPress={onRetry} className="flex-row items-center h-9 px-3 rounded-xl border border-border bg-white active:opacity-80" style={{ gap: 6 }}>
        <RefreshCw size={14} color="#334155" />
        <Text className="text-xs font-semibold text-foreground">{t('actions.retry')}</Text>
      </Pressable>
    </View>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  i18nKey,
  onChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  i18nKey: 'ordersTable.pagination' | 'ledgerTable.pagination';
  onChange: (p: number) => void;
}) {
  const { t } = useTranslation('credits');
  if (total === 0 || totalPages <= 1) return null;
  return (
    <View className="flex-row items-center justify-between mt-2">
      <Text className="text-xs text-muted-foreground">
        <Trans t={t} i18nKey={i18nKey} values={{ page, totalPages, total }} components={{ strong: <Text className="font-bold text-foreground" /> }} />
      </Text>
      <View className="flex-row" style={{ gap: 8 }}>
        <Pressable
          onPress={() => onChange(page - 1)}
          disabled={page <= 1}
          className="h-9 w-9 rounded-xl border border-border bg-white items-center justify-center"
          style={{ opacity: page <= 1 ? 0.4 : 1 }}
          accessibilityLabel={t('common:actions.prev')}
        >
          <ChevronLeft size={16} color="#334155" />
        </Pressable>
        <Pressable
          onPress={() => onChange(page + 1)}
          disabled={page >= totalPages}
          className="h-9 w-9 rounded-xl border border-border bg-white items-center justify-center"
          style={{ opacity: page >= totalPages ? 0.4 : 1 }}
          accessibilityLabel={t('common:actions.next')}
        >
          <ChevronRight size={16} color="#334155" />
        </Pressable>
      </View>
    </View>
  );
}

function CreditsWalletCard({
  wallet,
  loading,
  error,
  onRetry,
}: {
  wallet: CreditWallet | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const { t } = useTranslation('credits');
  if (loading && !wallet) {
    return (
      <View className="rounded-2xl border border-border bg-card p-5 items-center">
        <ActivityIndicator color="#0D6EFD" />
      </View>
    );
  }
  if (error && !wallet) {
    return <ErrorBox message={`${t('wallet.loadError')}. ${error}`} onRetry={onRetry} />;
  }
  const available = wallet?.available ?? 0;
  const reserved = wallet?.reserved ?? 0;
  return (
    <View className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-5 overflow-hidden">
      <View className="absolute right-4 top-4 opacity-10">
        <Coins size={96} color="#059669" />
      </View>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View className="p-1.5 rounded-md bg-emerald-100">
          <Coins size={16} color="#047857" />
        </View>
        <Text className="text-sm font-semibold text-emerald-900">{t('wallet.availableTitle')}</Text>
      </View>
      <View className="flex-row items-end mt-2" style={{ gap: 6 }}>
        <Text className="text-4xl font-extrabold text-emerald-700 tracking-tight">{available.toLocaleString(currentIntlLocale())}</Text>
        <Text className="text-base font-semibold text-emerald-600 mb-1.5">{t('wallet.unit', { count: available })}</Text>
      </View>
      <Text className="text-xs text-muted-foreground mt-1">{t('wallet.readyHint')}</Text>
      {reserved > 0 ? (
        <View className="self-start mt-2 rounded-full bg-amber-100 px-2 py-0.5">
          <Text className="text-[11px] font-medium text-amber-800">{t('wallet.reservedHint', { count: reserved })}</Text>
        </View>
      ) : null}
    </View>
  );
}

function CreditsPackagesTab({
  packages,
  loading,
  isFeatureDisabled,
  error,
  onRetry,
  onSelectPackage,
}: {
  packages: CreditPackage[];
  loading: boolean;
  isFeatureDisabled: boolean;
  error: string | null;
  onRetry: () => void;
  onSelectPackage: (pkg: CreditPackage) => void;
}) {
  const { t } = useTranslation('credits');
  if (loading) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator color="#0D6EFD" />
      </View>
    );
  }
  if (isFeatureDisabled) {
    return (
      <View className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 items-center" style={{ gap: 8 }}>
        <AlertCircle size={36} color="#D97706" />
        <Text className="text-sm font-semibold text-amber-800 text-center">{t('packagesGrid.disabledTitle')}</Text>
        <Text className="text-xs text-amber-700 text-center leading-5">{t('packagesGrid.disabledDescription')}</Text>
        <Pressable onPress={onRetry} className="flex-row items-center h-9 px-3 rounded-xl border border-border bg-white active:opacity-80" style={{ gap: 6 }}>
          <RefreshCw size={14} color="#334155" />
          <Text className="text-xs font-semibold text-foreground">{t('packagesGrid.checkAgain')}</Text>
        </Pressable>
      </View>
    );
  }
  if (error) return <ErrorBox message={`${t('packagesGrid.loadError')}. ${error}`} onRetry={onRetry} />;
  if (packages.length === 0) {
    return (
      <IllustratedEmptyState
        art="familyCycling"
        tone="warning"
        title={t('packagesGrid.emptyTitle')}
        description={t('packagesGrid.emptyDescription')}
      />
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {packages.map((pkg) => (
        <View key={pkg.id} className="rounded-2xl border border-border bg-card p-5" style={{ gap: 12 }}>
          <View className="flex-row items-start justify-between">
            <Pill label={pkg.code || t('packagesGrid.defaultCode')} bg="#EFF6FF" text="#1D4ED8" border="#BFDBFE" />
            <Text className="text-[11px] text-muted-foreground">#{pkg.id}</Text>
          </View>
          <View>
            <Text className="text-lg font-bold text-foreground" numberOfLines={1}>{pkg.name}</Text>
            <Text className="text-xs text-muted-foreground mt-0.5" numberOfLines={2}>
              {pkg.description || t('packagesGrid.defaultDescription')}
            </Text>
          </View>
          <View className="pt-2 border-t border-border/60" style={{ gap: 6 }}>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-muted-foreground">{t('packagesGrid.creditsReceived')}</Text>
              <Text className="text-base font-extrabold text-emerald-700">{formatCreditQuantity(pkg.creditQuantity)}</Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-muted-foreground">{t('packagesGrid.price')}</Text>
              <Text className="text-xl font-black text-foreground">{formatVND(pkg.priceVnd)}</Text>
            </View>
          </View>
          <Pressable onPress={() => onSelectPackage(pkg)} className="h-11 rounded-xl bg-primary flex-row items-center justify-center active:opacity-90" style={{ gap: 8 }}>
            <ShoppingCart size={16} color="#FFFFFF" />
            <Text className="text-white font-bold text-sm">{t('packagesGrid.buy')}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function OrdersKpiGrid({
  overview,
  loadingOverview,
  available,
}: {
  overview: MemberCreditPaymentOverview | null;
  loadingOverview: boolean;
  available: number;
}) {
  const { t } = useTranslation('credits');
  const successfulOrders = overview?.successfulOrderCount ?? 0;
  const items = [
    { label: t('memberKpi.totalPaid'), value: formatVND(overview?.totalPaidVnd ?? 0), bg: '#FFE6E1', border: '#FFC4B8', titleColor: '#B83B2E' },
    { label: t('memberKpi.totalPurchasedCredits'), value: formatCreditQuantity(overview?.totalPurchasedCredits ?? 0), bg: '#DFEEFF', border: '#B3D3FA', titleColor: '#1659A8' },
    {
      label: t('memberKpi.successfulOrders'),
      value: `${successfulOrders} ${t('memberKpi.orderUnit', { count: successfulOrders })}`,
      bg: '#DDF7EB',
      border: '#A5E4C8',
      titleColor: '#0D7556',
    },
    {
      label: t('memberKpi.availableCreditsNow'),
      value: formatCreditQuantity(available),
      bg: '#FFEFC9',
      border: '#F8D283',
      titleColor: '#A85A0B',
    },
  ];
  return (
    <View className="flex-row flex-wrap" style={{ gap: 10 }}>
      {items.map((kpi) => (
        <View
          key={kpi.label}
          className="rounded-2xl border p-3.5"
          style={{ width: '48%', flexGrow: 1, backgroundColor: kpi.bg, borderColor: kpi.border }}
        >
          <Text className="text-[11px] font-bold" style={{ color: kpi.titleColor }} numberOfLines={1}>{kpi.label}</Text>
          <Text className="text-base font-extrabold text-[#132A42] mt-1">{loadingOverview && !overview ? '...' : kpi.value}</Text>
        </View>
      ))}
    </View>
  );
}

const FILTER_LIST_CONTENT_STYLE = { gap: 8 } as const;

const DatePresetChip = React.memo(function DatePresetChip({
  preset,
  active,
  onSelect,
}: {
  preset: { key: PaymentDatePreset; label: string };
  active: boolean;
  onSelect: (preset: PaymentDatePreset) => void;
}) {
  const handlePress = useCallback(() => onSelect(preset.key), [onSelect, preset.key]);
  return (
    <Pressable
      onPress={handlePress}
      className={`px-3 py-1.5 rounded-full border ${active ? 'bg-primary border-primary' : 'bg-white border-border'}`}
    >
      <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-muted-foreground'}`}>{preset.label}</Text>
    </Pressable>
  );
});

const OrderStatusChip = React.memo(function OrderStatusChip({
  item,
  active,
  onSelect,
}: {
  item: StatusFilterItem;
  active: boolean;
  onSelect: (status?: CreditOrderStatus) => void;
}) {
  const { t } = useTranslation('credits');
  const handlePress = useCallback(() => onSelect(item === 'ALL' ? undefined : item), [item, onSelect]);
  const cfg = item === 'ALL' ? null : CREDIT_ORDER_STATUS_CONFIG[item];
  const containerStyle = useMemo(
    () => (cfg ? { backgroundColor: active ? cfg.text : '#FFFFFF', borderColor: active ? cfg.text : '#E2E8F0' } : undefined),
    [active, cfg]
  );
  const labelStyle = useMemo(
    () => (cfg ? { color: active ? '#FFFFFF' : '#64748B' } : undefined),
    [active, cfg]
  );

  if (!cfg) {
    return (
      <Pressable
        onPress={handlePress}
        className={`px-3 py-1.5 rounded-full border ${active ? 'bg-slate-800 border-slate-800' : 'bg-white border-border'}`}
      >
        <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-muted-foreground'}`}>{t('filters.allStatuses')}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={handlePress} className="px-3 py-1.5 rounded-full border" style={containerStyle}>
      <Text className="text-xs font-semibold" style={labelStyle}>{cfg.label}</Text>
    </Pressable>
  );
});

function OrdersFilterBar({
  datePreset,
  orderStatus,
  onChangeDatePreset,
  onChangeOrderStatus,
}: {
  datePreset: PaymentDatePreset;
  orderStatus?: CreditOrderStatus;
  onChangeDatePreset: (preset: PaymentDatePreset) => void;
  onChangeOrderStatus: (status?: CreditOrderStatus) => void;
}) {
  const renderDatePreset = useCallback(
    ({ item }: { item: { key: PaymentDatePreset; label: string } }) => (
      <DatePresetChip preset={item} active={datePreset === item.key} onSelect={onChangeDatePreset} />
    ),
    [datePreset, onChangeDatePreset]
  );

  const renderStatusChip = useCallback(
    ({ item }: { item: StatusFilterItem }) => (
      <OrderStatusChip item={item} active={item === 'ALL' ? !orderStatus : orderStatus === item} onSelect={onChangeOrderStatus} />
    ),
    [orderStatus, onChangeOrderStatus]
  );

  return (
    <View style={{ gap: 14 }}>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={PAYMENT_DATE_PRESETS}
        keyExtractor={(item) => item.key}
        contentContainerStyle={FILTER_LIST_CONTENT_STYLE}
        renderItem={renderDatePreset}
      />
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={ORDER_STATUS_FILTER_ITEMS}
        keyExtractor={(item) => item}
        contentContainerStyle={FILTER_LIST_CONTENT_STYLE}
        renderItem={renderStatusChip}
      />
    </View>
  );
}

function OrdersListBody({
  ordersPageData,
  loading,
  error,
  hasFilters,
  onRetry,
  onSelectOrder,
}: {
  ordersPageData: PageResponse<CreditOrderSummary> | null;
  loading: boolean;
  error: string | null;
  hasFilters: boolean;
  onRetry: () => void;
  onSelectOrder: (orderId: string) => void;
}) {
  const { t } = useTranslation('credits');
  const orders = ordersPageData?.content ?? [];
  if (loading && !ordersPageData) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator color="#0D6EFD" />
      </View>
    );
  }
  if (error) return <ErrorBox message={error} onRetry={onRetry} />;
  if (orders.length === 0) {
    return (
      <IllustratedEmptyState
        art="familyPicnic"
        tone="cyan"
        title={hasFilters ? t('ordersTable.filteredEmptyTitle') : t('ordersTable.emptyTitle')}
        description={hasFilters ? t('ordersTable.filteredEmptyDescription') : t('ordersTable.emptyDescription')}
      />
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {orders.map((order) => {
        const cfg = getCreditOrderStatusConfig(order.status);
        return (
          <Pressable key={order.id} onPress={() => onSelectOrder(String(order.id))} className="rounded-2xl border border-border bg-card p-4 active:opacity-80" style={{ gap: 6 }}>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-bold text-foreground">{t('ordersTable.orderNumber', { id: order.id })}</Text>
              <Pill {...cfg} />
            </View>
            <Text className="text-sm font-semibold text-foreground">{order.packageName}</Text>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-muted-foreground">{formatCreditQuantity(order.creditQuantity)} • {formatVND(order.amountVnd)}</Text>
              <Text className="text-[11px] text-muted-foreground">{formatDateTime(order.createdAt)}</Text>
            </View>
            {order.status === 'PENDING_PAYMENT' ? <Text className="text-xs font-semibold text-primary">{t('ordersTable.resumePayment')} →</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function CreditsOrdersTab({
  overview,
  loadingOverview,
  available,
  datePreset,
  orderStatus,
  orders,
  ordersPage,
  loadingOrders,
  ordersError,
  onChangeDatePreset,
  onChangeOrderStatus,
  onChangeOrdersPage,
  onSelectOrder,
}: {
  overview: MemberCreditPaymentOverview | null;
  loadingOverview: boolean;
  available: number;
  datePreset: PaymentDatePreset;
  orderStatus?: CreditOrderStatus;
  orders: PageResponse<CreditOrderSummary> | null;
  ordersPage: number;
  loadingOrders: boolean;
  ordersError: string | null;
  onChangeDatePreset: (preset: PaymentDatePreset) => void;
  onChangeOrderStatus: (status?: CreditOrderStatus) => void;
  onChangeOrdersPage: (page: number) => void;
  onSelectOrder: (orderId: string) => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <OrdersKpiGrid overview={overview} loadingOverview={loadingOverview} available={available} />
      <OrdersFilterBar
        datePreset={datePreset}
        orderStatus={orderStatus}
        onChangeDatePreset={onChangeDatePreset}
        onChangeOrderStatus={onChangeOrderStatus}
      />
      <OrdersListBody
        ordersPageData={orders}
        loading={loadingOrders}
        error={ordersError}
        hasFilters={datePreset !== 'all' || Boolean(orderStatus)}
        onRetry={() => onChangeOrdersPage(ordersPage)}
        onSelectOrder={onSelectOrder}
      />
      <Pagination
        page={ordersPage}
        totalPages={orders?.totalPages ?? 1}
        total={orders?.totalElements ?? 0}
        i18nKey="ordersTable.pagination"
        onChange={onChangeOrdersPage}
      />
    </View>
  );
}

function LedgerEntryCard({ entry, onViewOrder }: { entry: CreditLedgerEntry; onViewOrder: (orderId: string) => void }) {
  const { t } = useTranslation('credits');
  const op = getCreditOperationConfig(entry.operation);
  const availableDelta = entry.deltaBalance - entry.deltaReserved;
  const isOrder = entry.sourceType === 'PURCHASE_ORDER';
  const deltaLabel = (n: number) => t('ledgerTable.deltaCredits', { value: `${n > 0 ? '+' : ''}${n}`, count: Math.abs(n) });
  return (
    <View className="rounded-2xl border border-border bg-card p-4" style={{ gap: 8 }}>
      <View className="flex-row items-center justify-between">
        <Pill {...op} />
        <Text className="text-[11px] text-muted-foreground">{formatDateTime(entry.createdAt)}</Text>
      </View>
      <Text className="text-xs text-muted-foreground">{op.description}</Text>
      <View className="flex-row" style={{ gap: 10 }}>
        <View className="flex-1 rounded-xl bg-muted/40 p-2.5">
          <Text className="text-[10px] text-muted-foreground">{t('ledgerTable.columns.available')}</Text>
          <Text className="text-sm font-bold" style={{ color: availableDelta >= 0 ? '#047857' : '#B91C1C' }}>{deltaLabel(availableDelta)}</Text>
        </View>
        <View className="flex-1 rounded-xl bg-muted/40 p-2.5">
          <Text className="text-[10px] text-muted-foreground">{t('ledgerTable.columns.total')}</Text>
          <Text className="text-sm font-bold text-foreground">{deltaLabel(entry.deltaBalance)}</Text>
        </View>
        <View className="flex-1 rounded-xl bg-muted/40 p-2.5">
          <Text className="text-[10px] text-muted-foreground">{t('ledgerTable.columns.balanceAfter')}</Text>
          <Text className="text-sm font-bold text-foreground">{entry.balanceAfter}</Text>
          <Text className="text-[10px] text-muted-foreground">{t('ledgerTable.availableAfter', { value: entry.balanceAfter - entry.reservedAfter })}</Text>
        </View>
      </View>
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] text-muted-foreground">
          {t('ledgerTable.columns.source')}: {getCreditSourceTypeLabel(entry.sourceType)} #{entry.sourceId}
        </Text>
        {isOrder ? (
          <Pressable onPress={() => onViewOrder(String(entry.sourceId))} hitSlop={6}>
            <Text className="text-[11px] font-semibold text-primary">{t('ledgerTable.viewOrder')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function CreditsLedgerTab({
  ledger,
  ledgerPage,
  loading,
  error,
  onLoadPage,
  onViewOrder,
}: {
  ledger: PageResponse<CreditLedgerEntry> | null;
  ledgerPage: number;
  loading: boolean;
  error: string | null;
  onLoadPage: (page: number) => void;
  onViewOrder: (orderId: string) => void;
}) {
  const { t } = useTranslation('credits');
  const entries = ledger?.content ?? [];
  if (loading && !ledger) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator color="#0D6EFD" />
      </View>
    );
  }
  if (error) return <ErrorBox message={error} onRetry={() => onLoadPage(ledgerPage)} />;
  if (entries.length === 0) {
    return (
      <IllustratedEmptyState
        art="familyGardening"
        tone="success"
        title={t('ledgerTable.emptyTitle')}
        description={t('ledgerTable.emptyDescription')}
      />
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {entries.map((entry) => (
        <LedgerEntryCard key={entry.id} entry={entry} onViewOrder={onViewOrder} />
      ))}
      <Pagination
        page={ledgerPage}
        totalPages={ledger?.totalPages ?? 1}
        total={ledger?.totalElements ?? 0}
        i18nKey="ledgerTable.pagination"
        onChange={onLoadPage}
      />
    </View>
  );
}

/** Ví lượt tư vấn của hội viên (giống web MemberCreditsPanel): ví, gói lượt, lịch sử đơn mua, biến động lượt. */
export function MemberCreditsPanel({ onWalletChanged }: MemberCreditsPanelProps) {
  const { t } = useTranslation('credits');
  const data = useCreditsData();
  const purchase = useCreditPurchase();
  const [subTab, setSubTab] = useState<SubTab>('packages');
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);

  const handleWalletUpdated = (wallet: CreditWallet) => {
    data.setWallet(wallet);
    onWalletChanged?.(wallet);
  };

  const handleSelectPackage = (pkg: CreditPackage) => {
    purchase.selectPackage(pkg);
    setPurchaseOpen(true);
  };

  const handlePurchased = () => {
    if (purchase.successResult?.wallet) handleWalletUpdated(purchase.successResult.wallet);
    void data.refreshAll();
  };

  const tabs: { key: SubTab; label: string; Icon: typeof Package }[] = [
    { key: 'packages', label: t('page.tabsShort.packages'), Icon: Package },
    { key: 'orders', label: t('page.tabsShort.orders'), Icon: ShoppingBag },
    { key: 'ledger', label: t('page.tabsShort.ledger'), Icon: History },
  ];

  return (
    <View style={{ gap: 14 }} className="pb-6">
      <CreditsWalletCard
        wallet={data.wallet}
        loading={data.loadingWallet}
        error={data.walletError}
        onRetry={() => void data.loadWallet()}
      />

      <View className="flex-row bg-muted/60 p-1 rounded-xl">
        {tabs.map((tab) => {
          const active = subTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setSubTab(tab.key)}
              className={`flex-1 py-2 rounded-lg flex-row items-center justify-center ${active ? 'bg-background shadow-xs' : ''}`}
              style={{ gap: 6 }}
            >
              <tab.Icon size={14} color={active ? '#1877D2' : '#64748B'} />
              <Text className={`text-xs font-bold ${active ? 'text-foreground' : 'text-muted-foreground'}`}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {subTab === 'packages' ? (
        <CreditsPackagesTab
          packages={data.packages}
          loading={data.loadingPackages}
          isFeatureDisabled={data.isFeatureDisabled}
          error={data.packagesError}
          onRetry={() => void data.loadPackages()}
          onSelectPackage={handleSelectPackage}
        />
      ) : subTab === 'orders' ? (
        <CreditsOrdersTab
          overview={data.overview}
          loadingOverview={data.loadingOverview}
          available={data.wallet?.available ?? 0}
          datePreset={data.datePreset}
          orderStatus={data.orderStatus}
          orders={data.orders}
          ordersPage={data.ordersPage}
          loadingOrders={data.loadingOrders}
          ordersError={data.ordersError}
          onChangeDatePreset={data.changeDatePreset}
          onChangeOrderStatus={data.changeOrderStatus}
          onChangeOrdersPage={data.changeOrdersPage}
          onSelectOrder={setDetailOrderId}
        />
      ) : (
        <CreditsLedgerTab
          ledger={data.ledger}
          ledgerPage={data.ledgerPage}
          loading={data.loadingLedger}
          error={data.ledgerError}
          onLoadPage={(p) => void data.loadLedger(p)}
          onViewOrder={setDetailOrderId}
        />
      )}

      <PurchaseCreditsModal
        visible={purchaseOpen}
        purchase={purchase}
        onClose={() => setPurchaseOpen(false)}
        onPurchased={handlePurchased}
        onViewOrder={(id) => setDetailOrderId(id)}
      />
      <OrderDetailModal orderId={detailOrderId} onClose={() => setDetailOrderId(null)} onWalletUpdated={handleWalletUpdated} />
    </View>
  );
}
