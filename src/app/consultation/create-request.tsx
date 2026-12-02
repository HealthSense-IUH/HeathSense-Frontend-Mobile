import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Trans, useTranslation } from 'react-i18next';
import { Activity, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Send, Stethoscope } from 'lucide-react-native';
import { ScreenWrapper } from '@/components/layout/ScreenWrapper';
import { IllustratedMiniBanner } from '@/components/illustrations/LifestyleShowcase';
import { useConsultationsLogic, hasActiveQueue, type RequestFormData } from '@/hooks/useConsultationsLogic';
import { getPredictionMeta } from '@/constants/healthRecords';
import { PredictionBadge } from '@/components/features/health/PredictionBadge';
import { formatDateTime } from '@/utils/formatters';
import type { ConsultationQueueStatisticsResponse, HealthRecordItem } from '@/types/consultation';
import type { TFunction } from 'i18next';

function getCreditPolicyText(queueStatistics: ConsultationQueueStatisticsResponse | null, t: TFunction<'consultation'>): string {
  if (queueStatistics?.creditPolicy === 'PER_SESSION_CONFIRM_V2') {
    return t('createRequestPanel.policy.perSessionConfirm', { count: queueStatistics.creditCost ?? 1 });
  }
  if (queueStatistics?.creditPolicy === 'PER_SESSION_V1') {
    return t('createRequestPanel.policy.perSession', { count: queueStatistics.creditCost ?? 1 });
  }
  if (queueStatistics?.creditPolicy === 'FREE_EXISTING' || queueStatistics?.creditPolicy === 'FREE_DISABLED') {
    return t('createRequestPanel.policy.free');
  }
  return t('createRequestPanel.policy.default');
}

function WarningBox({ icon, title, text, actionLabel, onAction }: { icon: React.ReactNode; title: string; text: React.ReactNode; actionLabel: string; onAction: () => void }) {
  return (
    <View className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl" style={{ gap: 10 }}>
      <View className="flex-row items-start" style={{ gap: 10 }}>
        {icon}
        <View className="flex-1">
          <Text className="font-semibold text-sm text-foreground">{title}</Text>
          <Text className="text-xs text-muted-foreground mt-0.5 leading-5">{text}</Text>
        </View>
      </View>
      <Pressable onPress={onAction} className="self-start h-9 px-4 rounded-xl bg-primary flex-row items-center active:opacity-90" style={{ gap: 6 }}>
        <Text className="text-white text-xs font-semibold">{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

function AttachedHealthRecordSection({
  loading,
  hasNoRecords,
  latestRecord,
  onMeasureNow,
}: {
  loading: boolean;
  hasNoRecords: boolean;
  latestRecord: HealthRecordItem | null;
  onMeasureNow: () => void;
}) {
  const { t } = useTranslation('consultation');
  return (
    <View className="pt-4 border-t border-border" style={{ gap: 10 }}>
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <Activity size={16} color="#0D6EFD" />
        <Text className="text-sm font-semibold text-foreground">{t('createRequestPanel.records.label')}</Text>
      </View>
      {loading && !latestRecord ? (
        <ActivityIndicator color="#0D6EFD" />
      ) : hasNoRecords ? (
        <View className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl" style={{ gap: 10 }}>
          <View className="flex-row items-start" style={{ gap: 10 }}>
            <AlertCircle size={20} color="#DC2626" />
            <View className="flex-1">
              <Text className="font-semibold text-sm text-foreground">{t('createRequestPanel.records.emptyTitle')}</Text>
              <Text className="text-xs text-muted-foreground mt-1 leading-5">{t('createRequestPanel.records.emptyDescription')}</Text>
            </View>
          </View>
          <Pressable onPress={onMeasureNow} className="self-start h-9 px-3 rounded-xl border border-rose-300 bg-white flex-row items-center active:opacity-80" style={{ gap: 4 }}>
            <Text className="text-xs font-medium text-foreground">{t('createRequestPanel.records.measureNow')}</Text>
            <ChevronRight size={14} color="#0F172A" />
          </Pressable>
        </View>
      ) : latestRecord ? (
        <View className="p-3.5 rounded-xl border border-primary/20 bg-primary/5" style={{ gap: 8 }}>
          <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
            <View className="flex-row items-center flex-1 flex-wrap" style={{ gap: 6 }}>
              <Text className="font-semibold text-sm text-foreground">#{latestRecord.id}</Text>
              <PredictionBadge meta={getPredictionMeta(latestRecord.predictionLabel, latestRecord.status)} size="sm" />
            </View>
            <View className="flex-row items-center rounded-full bg-emerald-600/15 px-2 py-0.5" style={{ gap: 4 }}>
              <CheckCircle2 size={12} color="#047857" />
              <Text className="text-[11px] font-semibold text-emerald-700">{t('createRequestPanel.records.autoAttached')}</Text>
            </View>
          </View>
          <View className="pt-2 border-t border-primary/10">
            <Text className="text-xs text-muted-foreground">{t('createRequestPanel.records.measuredAt', { time: formatDateTime(latestRecord.createdAt) })}</Text>
            <Text className="text-xs text-muted-foreground italic mt-0.5">{t('createRequestPanel.records.shareNotice')}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ClinicalInfoForm({
  requestForm,
  onChange,
}: {
  requestForm: RequestFormData;
  onChange: (next: RequestFormData) => void;
}) {
  const { t } = useTranslation('consultation');
  return (
    <View className="pt-4 border-t border-border" style={{ gap: 14 }}>
      <View style={{ gap: 6 }}>
        <Text className="text-sm font-semibold text-foreground">
          {t('createRequestPanel.form.reasonLabel')} <Text className="text-rose-500">*</Text>
        </Text>
        <TextInput
          className="border border-border rounded-xl px-4 h-12 text-foreground bg-card text-sm"
          placeholder={t('createRequestPanel.form.reasonPlaceholder')}
          placeholderTextColor="#94a3b8"
          value={requestForm.reasonForCare}
          onChangeText={(v) => onChange({ ...requestForm, reasonForCare: v })}
          maxLength={1000}
        />
      </View>
      <View style={{ gap: 6 }}>
        <Text className="text-sm font-semibold text-foreground">
          {t('createRequestPanel.form.concernLabel')} <Text className="text-rose-500">*</Text>
        </Text>
        <TextInput
          className="border border-border rounded-xl p-4 text-foreground bg-card min-h-[96px] text-sm leading-relaxed"
          multiline
          textAlignVertical="top"
          placeholder={t('createRequestPanel.form.concernPlaceholder')}
          placeholderTextColor="#94a3b8"
          value={requestForm.currentConcern}
          onChangeText={(v) => onChange({ ...requestForm, currentConcern: v })}
          maxLength={2000}
        />
      </View>
    </View>
  );
}

function CreateRequestConfirmModal({
  visible,
  reasonForCare,
  latestRecord,
  availableCredits,
  actionLoading,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  reasonForCare: string;
  latestRecord: HealthRecordItem | null;
  availableCredits?: number;
  actionLoading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation('consultation');
  const attachedLabel = latestRecord?.predictionLabel
    ? `[${getPredictionMeta(latestRecord.predictionLabel, latestRecord.status).label}]`
    : '';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 justify-center bg-black/60 px-5">
        <View className="bg-background rounded-3xl p-5" style={{ gap: 14 }}>
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <Stethoscope size={20} color="#0D6EFD" />
            <Text className="text-base font-bold text-foreground flex-1">{t('createRequestPanel.confirmDialog.title')}</Text>
          </View>
          <Text className="text-xs text-muted-foreground">{t('createRequestPanel.confirmDialog.description')}</Text>
          <View className="rounded-xl border border-border bg-muted/20 p-3.5" style={{ gap: 8 }}>
            <View className="flex-row items-start justify-between" style={{ gap: 8 }}>
              <Text className="text-xs text-muted-foreground">{t('createRequestPanel.confirmDialog.reason')}</Text>
              <Text className="text-xs font-semibold text-foreground text-right flex-1" numberOfLines={2}>{reasonForCare}</Text>
            </View>
            {latestRecord ? (
              <View className="flex-row items-center justify-between pt-2 border-t border-border/50" style={{ gap: 8 }}>
                <Text className="text-xs text-muted-foreground">{t('createRequestPanel.confirmDialog.attachedEcg')}</Text>
                <Text className="text-xs font-medium text-foreground">#{latestRecord.id} {attachedLabel}</Text>
              </View>
            ) : null}
            <View className="flex-row items-center justify-between pt-2 border-t border-border/50">
              <Text className="text-xs text-muted-foreground">{t('createRequestPanel.confirmDialog.availableCredits')}</Text>
              <Text className="text-xs font-bold text-emerald-600">{t('createRequestPanel.creditsCount', { count: availableCredits ?? 1 })}</Text>
            </View>
          </View>
          <View className="flex-row items-start p-3.5 bg-primary/10 border border-primary/20 rounded-xl" style={{ gap: 8 }}>
            <AlertCircle size={16} color="#2563EB" />
            <Text className="text-xs text-slate-800 flex-1 leading-5">
              <Trans t={t} i18nKey="createRequestPanel.confirmDialog.minimumCredits" components={{ strong: <Text className="font-bold" /> }} />
              {'\n'}
              <Trans
                t={t}
                i18nKey="createRequestPanel.confirmDialog.deductionRule"
                components={{ label: <Text className="font-medium" />, strong: <Text className="font-bold" /> }}
              />
            </Text>
          </View>
          <View className="flex-row" style={{ gap: 10 }}>
            <Pressable onPress={onClose} disabled={actionLoading} className="flex-1 h-11 rounded-xl border border-border bg-white items-center justify-center active:opacity-80">
              <Text className="text-xs font-semibold text-foreground">{t('createRequestPanel.confirmDialog.review')}</Text>
            </Pressable>
            <Pressable onPress={onConfirm} disabled={actionLoading} className="flex-1 h-11 rounded-xl bg-primary flex-row items-center justify-center active:opacity-90" style={{ gap: 6 }}>
              <Send size={14} color="#FFFFFF" />
              <Text className="text-xs font-bold text-white">{actionLoading ? t('createRequestPanel.confirmDialog.sending') : t('createRequestPanel.confirmDialog.confirm')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function canSubmitConsultationRequest(params: {
  reasonForCare: string;
  currentConcern: string;
  hasNoRecords: boolean;
  hasInsufficientCredits: boolean;
  queueActive: boolean;
}): boolean {
  if (!params.reasonForCare.trim() || !params.currentConcern.trim()) return false;
  return !params.hasNoRecords && !params.hasInsufficientCredits && !params.queueActive;
}

function CreateRequestAlerts({
  errorText,
  queueActive,
  hasInsufficientCredits,
  availableCredits,
  onGoToQueue,
  onGoToCredits,
}: {
  errorText?: string;
  queueActive: boolean;
  hasInsufficientCredits: boolean;
  availableCredits?: number;
  onGoToQueue: () => void;
  onGoToCredits: () => void;
}) {
  const { t } = useTranslation('consultation');
  return (
    <>
      {errorText ? (
        <View className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20">
          <Text className="text-xs font-semibold text-red-800">{errorText}</Text>
        </View>
      ) : null}

      {queueActive ? (
        <WarningBox
          icon={<Clock size={20} color="#D97706" />}
          title={t('createRequestPanel.activeQueue.title')}
          text={t('createRequestPanel.activeQueue.description')}
          actionLabel={t('createRequestPanel.activeQueue.viewQueue')}
          onAction={onGoToQueue}
        />
      ) : null}

      {hasInsufficientCredits ? (
        <WarningBox
          icon={<AlertCircle size={20} color="#D97706" />}
          title={t('createRequestPanel.insufficient.title')}
          text={
            <Trans
              t={t}
              i18nKey="createRequestPanel.insufficient.description"
              count={availableCredits ?? 0}
              components={{ strong: <Text className="font-bold" /> }}
            />
          }
          actionLabel={t('createRequestPanel.insufficient.buyCredits')}
          onAction={onGoToCredits}
        />
      ) : null}
    </>
  );
}

function SubmitRequestButton({
  actionLoading,
  canPress,
  onPress,
}: {
  actionLoading: boolean;
  canPress: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation('consultation');
  const disabled = actionLoading || !canPress;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`h-12 rounded-xl flex-row items-center justify-center ${disabled ? 'bg-muted' : 'bg-primary active:opacity-90'}`}
      style={{ gap: 8 }}
    >
      {actionLoading ? <ActivityIndicator color="#ffffff" /> : <Send size={16} color={canPress ? '#FFFFFF' : '#94A3B8'} />}
      <Text className={`font-bold text-sm ${canPress ? 'text-white' : 'text-muted-foreground'}`}>
        {actionLoading ? t('createRequestPanel.submitting') : t('createRequestPanel.submit')}
      </Text>
    </Pressable>
  );
}

/** Đăng ký tư vấn (luồng hàng đợi, giống web CreateRequestPanel): lý do + triệu chứng, tự đính kèm bản ghi đo mới nhất. */
export default function CreateRequestScreen() {
  const { t } = useTranslation('consultation');
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const {
    alert,
    actionLoading,
    loading,
    healthRecords,
    wallet,
    currentQueueState,
    queueStatistics,
    insufficientCredits,
    requestForm,
    setRequestForm,
    handleCreateRequest,
  } = useConsultationsLogic();

  const latestRecord = healthRecords[0] ?? null;
  const hasNoRecords = !loading && healthRecords.length === 0;
  const availableCredits = wallet?.available;
  const hasInsufficientCredits = insufficientCredits || (availableCredits !== undefined && availableCredits <= 0);
  const queueActive = hasActiveQueue(currentQueueState);
  const isValid = canSubmitConsultationRequest({
    reasonForCare: requestForm.reasonForCare,
    currentConcern: requestForm.currentConcern,
    hasNoRecords,
    hasInsufficientCredits,
    queueActive,
  });

  const goToQueue = () => router.replace({ pathname: '/(tabs)/consultation', params: { tab: 'queue' } } as any);
  const goToCredits = () => router.replace({ pathname: '/(tabs)/consultation', params: { tab: 'credits' } } as any);

  const showPendingConflict = () => {
    const body = currentQueueState?.queueNumber
      ? t('pendingConflictDialog.alertBodyWithNumber', { number: String(currentQueueState.queueNumber).padStart(3, '0') })
      : t('pendingConflictDialog.alertBody');
    Alert.alert(t('pendingConflictDialog.title'), body, [
      { text: t('pendingConflictDialog.close'), style: 'cancel' },
      { text: t('pendingConflictDialog.viewQueue'), onPress: goToQueue },
    ]);
  };

  const handlePressSubmit = () => {
    if (queueActive) showPendingConflict();
    else if (isValid) setConfirmOpen(true);
  };

  const submit = async () => {
    setConfirmOpen(false);
    const result = await handleCreateRequest();
    if (result === 'ok') goToQueue();
    else if (result === 'conflict') showPendingConflict();
  };

  return (
    <ScreenWrapper
      title={t('createRequestPanel.screenTitle')}
      withKeyboardHandling
      headerLeft={
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center bg-muted rounded-full active:opacity-70" aria-label={t('common:actions.back')}>
          <ChevronLeft size={24} color="#0F172A" />
        </Pressable>
      }
    >
      <View className="px-5 pb-12" style={{ gap: 16 }}>
        <IllustratedMiniBanner
          art="doctorTeamCare"
          tone="cyan"
          title={t('createRequestPanel.screenDescription')}
          description={t('createRequestPanel.description')}
        />

        <CreateRequestAlerts
          errorText={alert?.type === 'error' ? alert.text : undefined}
          queueActive={queueActive}
          hasInsufficientCredits={hasInsufficientCredits}
          availableCredits={availableCredits}
          onGoToQueue={goToQueue}
          onGoToCredits={goToCredits}
        />

        <AttachedHealthRecordSection
          loading={loading}
          hasNoRecords={hasNoRecords}
          latestRecord={latestRecord}
          onMeasureNow={() => router.push('/afib-measure' as any)}
        />

        <ClinicalInfoForm requestForm={requestForm} onChange={setRequestForm} />

        <View className="flex-row items-start p-3.5 bg-primary/5 border border-primary/20 rounded-xl" style={{ gap: 8 }}>
          <AlertCircle size={16} color="#0D6EFD" />
          <Text className="text-xs text-muted-foreground flex-1 leading-5">{getCreditPolicyText(queueStatistics, t)}</Text>
        </View>

        <SubmitRequestButton actionLoading={actionLoading} canPress={isValid || queueActive} onPress={handlePressSubmit} />
      </View>

      <CreateRequestConfirmModal
        visible={confirmOpen}
        reasonForCare={requestForm.reasonForCare}
        latestRecord={latestRecord}
        availableCredits={availableCredits}
        actionLoading={actionLoading}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void submit()}
      />
    </ScreenWrapper>
  );
}
