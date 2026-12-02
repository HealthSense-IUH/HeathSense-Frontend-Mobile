import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Trans, useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, CheckCircle2, Clock, CreditCard, History, RefreshCw, Shield, X } from 'lucide-react-native';
import { consultationApi } from '@/services/consultation.service';
import i18n from '@/i18n';
import type { ConsultationRenewalResponse, ConsultationSessionItem, SessionExtensionResponse } from '@/types/consultation';
import type { TFunction } from 'i18next';
import { formatDateTime, formatVND } from '@/utils/formatters';

interface RenewalAgreementPayload {
  id?: string | number;
  agreementId?: string | number;
  packageName?: string;
  priceAmount?: number;
  durationDays?: number;
  validUntil?: string;
}

const CANCELLABLE_RENEWAL_STATUSES = ['REQUESTED', 'UNDER_REVIEW', 'PENDING_ACCEPTANCE', 'WAITING_PAYMENT'];

function buildAgreementMessage(
  agreement: RenewalAgreementPayload,
  renewal: ConsultationRenewalResponse,
  t: TFunction<'consultation'>
): string {
  const packageName = agreement.packageName || renewal.packageNameSnapshot || t('renewalAgreementDialog.packageFallback');
  const price = formatVND(agreement.priceAmount ?? renewal.priceAmount ?? renewal.packagePriceSnapshot ?? 0);
  const duration = t('renewalAgreementDialog.packageCard.duration', { count: agreement.durationDays ?? renewal.durationDays ?? 0 });
  const validity = agreement.validUntil ? `\n${t('renewalAgreementDialog.validity.label')} ${formatDateTime(agreement.validUntil)}` : '';
  return `${t('renewalDialog.packageLabel')} ${packageName}\n${t('renewalAgreementDialog.feeLabel')} ${price} ${duration}${validity}\n\n${t('renewalAgreementDialog.acceptTerms')}`;
}

function getRenewalPackageLabel(renewal: ConsultationRenewalResponse, t: TFunction<'consultation'>): string | null {
  if (!renewal.packageNameSnapshot && !renewal.durationDays) return null;
  const baseName = renewal.packageNameSnapshot || t('renewalDialog.packageFallback', { count: renewal.durationDays ?? 0 });
  const amount = renewal.packagePriceSnapshot || renewal.priceAmount;
  return amount ? `${baseName} (${formatVND(amount)})` : baseName;
}

interface RenewalModalProps {
  visible: boolean;
  session: ConsultationSessionItem | null;
  onClose: () => void;
  onRequestRenewal: (sessionId: string | number) => Promise<boolean>;
  onAcceptRenewalAgreement: (renewalId: string | number, agreementId: string | number) => Promise<boolean>;
  onInitiateRenewalPayment: (renewalId: string | number) => Promise<boolean>;
  onCancelRenewal: (renewalId: string | number) => Promise<boolean>;
}

type PillConfig = { label: string; bg: string; text: string; border: string };

const renewalStatus = (key: string, colors: Omit<PillConfig, 'label'>): PillConfig => ({
  get label() {
    return i18n.t(`consultation:renewalDialog.renewalStatus.${key}`);
  },
  ...colors,
});

/** Nhãn trạng thái gia hạn — giống web renewal-dialog getRenewalStatusBadge (nhãn đọc từ i18n lúc truy cập). */
const RENEWAL_STATUS: Record<string, PillConfig> = {
  REQUESTED: renewalStatus('requested', { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A' }),
  UNDER_REVIEW: renewalStatus('underReview', { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' }),
  PENDING_ACCEPTANCE: renewalStatus('pendingAcceptance', { bg: '#0D6EFD', text: '#FFFFFF', border: '#0D6EFD' }),
  WAITING_PAYMENT: renewalStatus('waitingPayment', { bg: '#F59E0B', text: '#FFFFFF', border: '#F59E0B' }),
  PAID: renewalStatus('paid', { bg: '#059669', text: '#FFFFFF', border: '#059669' }),
  REJECTED: renewalStatus('rejected', { bg: '#DC2626', text: '#FFFFFF', border: '#DC2626' }),
  CANCELLED: renewalStatus('cancelled', { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' }),
  EXPIRED: renewalStatus('expired', { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' }),
  REQUIRES_REVIEW: renewalStatus('requiresReview', { bg: '#F59E0B', text: '#0F172A', border: '#F59E0B' }),
};

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <Text className="text-xs text-muted-foreground">
      {label} <Text className="font-bold" style={{ color: color || '#0F172A' }}>{value}</Text>
    </Text>
  );
}

const UNRESOLVED = ['REQUESTED', 'UNDER_REVIEW', 'PENDING_ACCEPTANCE', 'WAITING_PAYMENT', 'REQUIRES_REVIEW'];

const unwrap = <T,>(res: unknown): T => {
  const body = (res as { data?: { data?: T } })?.data;
  return (body?.data ?? body) as T;
};

function RenewalPill({ status }: { status: string }) {
  const cfg = RENEWAL_STATUS[status] || { label: status, bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' };
  return (
    <View className="px-2 py-0.5 rounded-full border" style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}>
      <Text className="text-[11px] font-bold" style={{ color: cfg.text }}>{cfg.label}</Text>
    </View>
  );
}

function PendingRenewalCard({
  renewal,
  actionLoading,
  onAcceptAgreement,
  onPay,
  onCancel,
}: {
  renewal: ConsultationRenewalResponse;
  actionLoading: boolean;
  onAcceptAgreement: (renewal: ConsultationRenewalResponse) => void;
  onPay: (renewalId: string | number) => void;
  onCancel: (renewalId: string | number) => void;
}) {
  const { t } = useTranslation('consultation');
  const proposedEndsAt = renewal.proposedNewEndsAt || renewal.proposedEndsAt;
  const packageLabel = getRenewalPackageLabel(renewal, t);
  const canCancel = CANCELLABLE_RENEWAL_STATUSES.includes(renewal.status);
  const confirmCancel = () =>
    Alert.alert(t('renewalDialog.cancelConfirmTitle'), t('renewalDialog.cancelConfirmDescription'), [
      { text: t('common:actions.no'), style: 'cancel' },
      { text: t('renewalDialog.actions.cancelRequest'), style: 'destructive', onPress: () => onCancel(renewal.id) },
    ]);

  return (
    <View className="p-4 rounded-xl border border-amber-200 bg-amber-50/60" style={{ gap: 8 }}>
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center flex-1" style={{ gap: 6 }}>
          <Shield size={18} color="#D97706" />
          <Text className="font-semibold text-sm text-amber-950 flex-1">{t('renewalDialog.pendingRequestTitle', { id: renewal.id })}</Text>
        </View>
        <RenewalPill status={renewal.status} />
      </View>
      {proposedEndsAt ? <Row label={t('renewalDialog.proposedEndsAtLabel')} value={formatDateTime(proposedEndsAt)} /> : null}
      {packageLabel ? <Row label={t('renewalDialog.renewalPackageLabel')} value={packageLabel} /> : null}
      {renewal.paymentDeadline ? <Row label={t('renewalDialog.paymentDeadlineLabel')} value={formatDateTime(renewal.paymentDeadline)} color="#DC2626" /> : null}
      {renewal.rejectionReason ? <Row label={t('renewalDialog.rejectionReasonLabel')} value={renewal.rejectionReason} color="#B91C1C" /> : null}

      <View className="flex-row flex-wrap pt-1" style={{ gap: 8 }}>
        {renewal.status === 'PENDING_ACCEPTANCE' ? (
          <Pressable onPress={() => onAcceptAgreement(renewal)} disabled={actionLoading} className="h-9 px-3 rounded-xl bg-primary flex-row items-center active:opacity-90" style={{ gap: 6 }}>
            <Shield size={14} color="#FFFFFF" />
            <Text className="text-white text-xs font-bold">{t('renewalDialog.actions.viewAgreement')}</Text>
          </Pressable>
        ) : null}
        {renewal.status === 'WAITING_PAYMENT' ? (
          <Pressable onPress={() => onPay(renewal.id)} disabled={actionLoading} className="h-9 px-3 rounded-xl bg-emerald-600 flex-row items-center active:opacity-90" style={{ gap: 6 }}>
            <CreditCard size={14} color="#FFFFFF" />
            <Text className="text-white text-xs font-bold">{t('renewalDialog.actions.pay')}</Text>
          </Pressable>
        ) : null}
        {canCancel ? (
          <Pressable onPress={confirmCancel} disabled={actionLoading} className="h-9 px-3 rounded-xl border border-rose-200 bg-white flex-row items-center active:opacity-80">
            <Text className="text-rose-600 text-xs font-semibold">{t('renewalDialog.actions.cancelRequest')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function RenewalManageTab({
  session,
  doctorName,
  renewals,
  unresolved,
  isSessionActive,
  actionLoading,
  onAcceptAgreement,
  onPay,
  onCancel,
  onRequest,
}: {
  session: ConsultationSessionItem;
  doctorName: string;
  renewals: ConsultationRenewalResponse[];
  unresolved?: ConsultationRenewalResponse;
  isSessionActive: boolean;
  actionLoading: boolean;
  onAcceptAgreement: (renewal: ConsultationRenewalResponse) => void;
  onPay: (renewalId: string | number) => void;
  onCancel: (renewalId: string | number) => void;
  onRequest: () => void;
}) {
  const { t } = useTranslation('consultation');
  return (
    <>
      <View className="p-4 rounded-xl border border-border bg-card" style={{ gap: 8 }}>
        <View className="flex-row items-center justify-between">
          <Text className="text-xs font-semibold text-foreground">{t('renewalDialog.currentTermLabel')}</Text>
          <Text className="text-xs text-muted-foreground">{t('renewalDialog.startedAt', { date: formatDateTime(session.startedAt) })}</Text>
        </View>
        <View className="flex-row items-center p-2.5 rounded-lg bg-muted/30" style={{ gap: 8 }}>
          <Clock size={16} color="#0D6EFD" />
          <Text className="text-xs text-foreground">
            {t('renewalDialog.currentEndsAtLabel')} <Text className="font-bold text-primary">{formatDateTime(session.endsAt, t('renewalDialog.unknown'))}</Text>
          </Text>
        </View>
      </View>

      {unresolved ? (
        <PendingRenewalCard
          renewal={unresolved}
          actionLoading={actionLoading}
          onAcceptAgreement={onAcceptAgreement}
          onPay={onPay}
          onCancel={onCancel}
        />
      ) : isSessionActive ? (
        <View className="p-4 rounded-xl border border-dashed border-border bg-muted/10" style={{ gap: 10 }}>
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <CheckCircle2 size={18} color="#0D6EFD" />
            <Text className="font-semibold text-sm text-foreground">{t('renewalDialog.requestCard.title')}</Text>
          </View>
          <Text className="text-xs text-muted-foreground leading-5">
            <Trans
              t={t}
              i18nKey="renewalDialog.requestCard.description"
              values={{ doctor: doctorName }}
              components={{ strong: <Text className="font-bold text-foreground" /> }}
            />
          </Text>
          <Pressable onPress={onRequest} disabled={actionLoading} className="h-11 rounded-xl bg-primary flex-row items-center justify-center active:opacity-90" style={{ gap: 8 }}>
            {actionLoading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <RefreshCw size={16} color="#FFFFFF" />}
            <Text className="text-white font-bold text-sm">{actionLoading ? t('renewalDialog.requestCard.submitting') : t('renewalDialog.requestCard.submit')}</Text>
          </Pressable>
        </View>
      ) : (
        <View className="p-4 rounded-xl border border-border bg-muted/20">
          <Text className="text-xs text-muted-foreground">{t('renewalDialog.sessionInactive')}</Text>
        </View>
      )}

      <View className="pt-3 border-t border-border" style={{ gap: 8 }}>
        <Text className="text-xs font-semibold text-foreground">{t('renewalDialog.pastRequestsTitle')}</Text>
        {renewals.length === 0 ? (
          <Text className="text-xs text-muted-foreground italic">{t('renewalDialog.noRequests')}</Text>
        ) : (
          renewals.map((r) => {
            const proposed = r.proposedNewEndsAt || r.proposedEndsAt;
            return (
              <View key={String(r.id)} className="p-3 rounded-lg border border-border bg-card flex-row items-center justify-between" style={{ gap: 8 }}>
                <View className="flex-1">
                  <Text className="text-xs font-medium text-foreground">
                    {t('renewalDialog.requestNumber', { id: r.id })} <Text className="text-muted-foreground">({formatDateTime(r.requestedAt || r.createdAt)})</Text>
                  </Text>
                  {proposed ? (
                    <Text className="text-xs text-muted-foreground">
                      {t('renewalDialog.proposedDeadlineLabel')} <Text className="font-bold text-foreground">{formatDateTime(proposed)}</Text>
                    </Text>
                  ) : null}
                </View>
                <RenewalPill status={r.status} />
              </View>
            );
          })
        )}
      </View>
    </>
  );
}

function RenewalHistoryTab({ extensions }: { extensions: SessionExtensionResponse[] }) {
  const { t } = useTranslation('consultation');
  return (
    <>
      <Text className="text-xs text-muted-foreground">{t('renewalDialog.historyIntro')}</Text>
      {extensions.length === 0 ? (
        <View className="py-10 items-center border border-dashed border-border rounded-xl p-4">
          <History size={32} color="#CBD5E1" />
          <Text className="font-medium text-xs text-foreground mt-2">{t('renewalDialog.noExtensions')}</Text>
          <Text className="text-[11px] text-muted-foreground mt-0.5 text-center">{t('renewalDialog.noExtensionsHint')}</Text>
        </View>
      ) : (
        extensions.map((ext, idx) => (
          <View key={String(ext.id ?? `${ext.appliedAt}-${ext.newEndsAt}`)} className="p-3.5 rounded-xl border border-border bg-card" style={{ gap: 6 }}>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs font-semibold text-foreground">{t('renewalDialog.extensionNumber', { number: idx + 1 })}</Text>
              <View className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
                <Text className="text-[10px] font-semibold text-emerald-700">{t('renewalDialog.appliedAt', { date: formatDateTime(ext.appliedAt) })}</Text>
              </View>
            </View>
            <View className="flex-row items-center" style={{ gap: 6 }}>
              <Text className="text-xs text-muted-foreground">{formatDateTime(ext.previousEndsAt)}</Text>
              <ArrowRight size={14} color="#0D6EFD" />
              <Text className="text-xs font-bold text-foreground">{formatDateTime(ext.newEndsAt)}</Text>
            </View>
            {ext.packageNameSnapshot ? (
              <Text className="text-[11px] text-muted-foreground">
                {t('renewalDialog.packageLabel')} <Text className="font-bold text-foreground">{ext.packageNameSnapshot}</Text>
                {ext.packagePriceSnapshot ? ` • ${formatVND(ext.packagePriceSnapshot)}` : ''}
              </Text>
            ) : null}
          </View>
        ))
      )}
    </>
  );
}

/** Gia hạn phiên chăm sóc theo gói (luồng cũ) — giống web RenewalDialog: quản lý gia hạn + lịch sử thời hạn. */
export function RenewalModal({ visible, session, onClose, onRequestRenewal, onAcceptRenewalAgreement, onInitiateRenewalPayment, onCancelRenewal }: RenewalModalProps) {
  const { t } = useTranslation('consultation');
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'manage' | 'history'>('manage');
  const [loading, setLoading] = useState(false);
  const [renewals, setRenewals] = useState<ConsultationRenewalResponse[]>([]);
  const [extensions, setExtensions] = useState<SessionExtensionResponse[]>([]);
  const [actionLoading, setActionLoading] = useState(false);

  const sessionId = session?.id;
  const fetchData = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const [renRes, extRes] = await Promise.allSettled([
        consultationApi.listSessionRenewals(sessionId),
        consultationApi.getSessionExtensions(sessionId),
      ]);
      if (renRes.status === 'fulfilled') {
        const data = unwrap<ConsultationRenewalResponse[]>(renRes.value);
        setRenewals(Array.isArray(data) ? data : []);
      }
      if (extRes.status === 'fulfilled') {
        const data = unwrap<SessionExtensionResponse[]>(extRes.value);
        setExtensions(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  const fetchDataRef = useRef(fetchData);
  useEffect(() => {
    fetchDataRef.current = fetchData;
  }, [fetchData]);

  useEffect(() => {
    if (!visible || !sessionId) return;
    queueMicrotask(() => {
      setTab('manage');
      void fetchDataRef.current();
    });
  }, [visible, sessionId]);

  if (!session) return null;
  const isSessionActive = session.status === 'ACTIVE';
  const unresolved = renewals.find((r) => UNRESOLVED.includes(r.status));
  const doctorName = session.doctorDisplayName || t('renewalDialog.doctorFallback', { id: session.doctorId });

  const run = async (fn: () => Promise<boolean>) => {
    setActionLoading(true);
    try {
      if (await fn()) await fetchData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcceptAgreement = (renewal: ConsultationRenewalResponse) =>
    run(async () => {
      const agreement = unwrap<RenewalAgreementPayload>(await consultationApi.getRenewalAgreement(renewal.id));
      const agreementId = agreement?.id || agreement?.agreementId;
      if (!agreementId) return false;
      const message = buildAgreementMessage(agreement, renewal, t);
      return new Promise<boolean>((resolve) => {
        Alert.alert(t('renewalAgreementDialog.title'), message, [
          { text: t('renewalAgreementDialog.close'), style: 'cancel', onPress: () => resolve(false) },
          { text: t('renewalAgreementDialog.confirmAndPay'), onPress: () => onAcceptRenewalAgreement(renewal.id, agreementId).then(resolve) },
        ]);
      });
    });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View
          className="bg-background rounded-t-3xl max-h-[88%] px-5 pt-5"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 12 }}
        >
          <View className="flex-row justify-between items-center pb-3 border-b border-border">
            <View className="flex-row items-center flex-1" style={{ gap: 10 }}>
              <View className="p-2.5 rounded-full bg-primary/10">
                <RefreshCw size={20} color="#0D6EFD" />
              </View>
              <View className="flex-1">
                <Text className="font-bold text-foreground text-base">{t('renewalDialog.title')}</Text>
                <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                  {t('renewalDialog.sessionNumber', { id: session.id })} • {doctorName}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} className="h-8 w-8 rounded-full bg-muted items-center justify-center active:opacity-70" accessibilityLabel={t('common:actions.close')}>
              <X size={18} color="#0F172A" />
            </Pressable>
          </View>

          <View className="flex-row bg-muted/60 p-1 rounded-xl my-3">
            {(['manage', 'history'] as const).map((key) => (
              <Pressable key={key} onPress={() => setTab(key)} className={`flex-1 py-2 rounded-lg items-center ${tab === key ? 'bg-background shadow-xs' : ''}`}>
                <Text className={`text-xs font-bold ${tab === key ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {key === 'manage' ? t('renewalDialog.tabs.manage') : t('renewalDialog.tabs.history', { total: extensions.length })}
                </Text>
              </Pressable>
            ))}
          </View>

          {loading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="large" color="#0057cd" />
              <Text className="text-sm text-muted-foreground mt-3">{t('renewalDialog.loadingHistory')}</Text>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>
              {tab === 'manage' ? (
                <RenewalManageTab
                  session={session}
                  doctorName={doctorName}
                  renewals={renewals}
                  unresolved={unresolved}
                  isSessionActive={isSessionActive}
                  actionLoading={actionLoading}
                  onAcceptAgreement={(r) => void handleAcceptAgreement(r)}
                  onPay={(id) => void run(() => onInitiateRenewalPayment(id))}
                  onCancel={(id) => void run(() => onCancelRenewal(id))}
                  onRequest={() => void run(() => onRequestRenewal(session.id))}
                />
              ) : (
                <RenewalHistoryTab extensions={extensions} />
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
