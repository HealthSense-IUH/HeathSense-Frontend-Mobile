import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react-native';
import { consultationApi } from '@/services/consultation.service';
import { isQueueFlow } from '@/constants/consultation';
import { readError } from '@/hooks/useConsultationsLogic';
import type { ConsultationSessionItem, ContinuationDecisionResponse } from '@/types/consultation';
import type { TFunction } from 'i18next';

interface Props {
  session: ConsultationSessionItem;
  onSessionRefreshed: () => void;
}

const unwrap = <T,>(res: unknown): T => {
  const body = (res as { data?: { data?: T } })?.data;
  return (body?.data ?? body) as T;
};

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00';
  const total = Math.floor(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Mã lỗi nghiệp vụ khi gửi quyết định tiếp tục → khóa i18n (giống web). */
const DECISION_ERROR_KEYS: Record<number, string> = {
  4031: 'chat.continuation.errors.blockNotEnded',
  4032: 'chat.continuation.errors.graceExpired',
  4033: 'chat.continuation.errors.decisionLocked',
  4034: 'chat.continuation.errors.stateChanged',
};

function getDecisionErrorMessage(err: unknown, t: TFunction<'consultation'>): string {
  const code = (err as { response?: { data?: { code?: number } } })?.response?.data?.code;
  const key = code ? DECISION_ERROR_KEYS[code] : undefined;
  return key ? t(key) : readError(err, t('chat.continuation.errors.submitFailed'));
}

function ActiveBlockBanner({ round, remainingMs }: { round: number; remainingMs: number }) {
  const { t } = useTranslation('consultation');
  return (
    <View className="flex-row items-center justify-between px-4 py-2 bg-muted/40 border-b border-border/60">
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <Clock size={14} color="#0D6EFD" />
        <Text className="text-xs text-muted-foreground">{t('chat.continuation.blockTime', { round })}</Text>
        <Text className="text-xs font-semibold text-foreground">{formatCountdown(remainingMs)}</Text>
      </View>
      <View className="px-2 py-0.5 rounded-full bg-primary/5 border border-primary/20">
        <Text className="text-[10px] font-semibold text-primary">{t('chat.continuation.blockBadge')}</Text>
      </View>
    </View>
  );
}

function ContinuationDecisionStatus({ myDecision, isGraceExpired }: { myDecision?: string; isGraceExpired: boolean }) {
  const { t } = useTranslation('consultation');
  if (myDecision === 'CONTINUE') {
    return (
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <CheckCircle2 size={16} color="#047857" />
        <Text className="text-xs font-medium text-emerald-700 flex-1">{t('chat.continuation.waitingOther')}</Text>
      </View>
    );
  }
  if (myDecision === 'STOP') {
    return (
      <View className="flex-row items-center" style={{ gap: 6 }}>
        <XCircle size={16} color="#475569" />
        <Text className="text-xs font-medium text-slate-600 flex-1">{t('chat.continuation.stopping')}</Text>
      </View>
    );
  }
  if (isGraceExpired) {
    return <Text className="text-xs font-medium text-rose-600">{t('chat.continuation.graceExpiredUpdating')}</Text>;
  }
  return <Text className="text-[11px] text-muted-foreground">{t('chat.continuation.confirmBeforeExpiry')}</Text>;
}

function ContinuationGraceBanner({
  myDecision,
  graceRemainingMs,
  isGraceExpired,
  actionLoading,
  onDecision,
}: {
  myDecision?: string;
  graceRemainingMs: number;
  isGraceExpired: boolean;
  actionLoading: boolean;
  onDecision: (decision: 'CONTINUE' | 'STOP') => void;
}) {
  const { t } = useTranslation('consultation');
  const disabled = isGraceExpired || actionLoading || myDecision === 'CONTINUE' || myDecision === 'STOP';
  return (
    <View className="p-4 bg-amber-50 border-b border-amber-200" style={{ gap: 10 }}>
      <View className="flex-row items-start justify-between" style={{ gap: 10 }}>
        <View className="flex-row items-start flex-1" style={{ gap: 8 }}>
          <AlertCircle size={18} color="#D97706" />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-amber-950">{t('chat.continuation.endedTitle')}</Text>
            <Text className="text-xs text-amber-800 mt-0.5 leading-4">{t('chat.continuation.endedDescription')}</Text>
          </View>
        </View>
        <View className="flex-row items-center px-2.5 py-1 rounded-full bg-amber-200/60" style={{ gap: 4 }}>
          <Clock size={13} color="#78350F" />
          <Text className="text-xs font-medium text-amber-900">{formatCountdown(graceRemainingMs)}</Text>
        </View>
      </View>

      <View className="flex-row items-center justify-between pt-2 border-t border-amber-200/60" style={{ gap: 8 }}>
        <View className="flex-1">
          <ContinuationDecisionStatus myDecision={myDecision} isGraceExpired={isGraceExpired} />
        </View>
        {myDecision === 'PENDING' && !isGraceExpired ? (
          <View className="flex-row" style={{ gap: 8 }}>
            <Pressable
              onPress={() => onDecision('STOP')}
              disabled={disabled}
              className="h-8 px-3 rounded-lg border border-amber-300 bg-white items-center justify-center active:opacity-80"
              style={{ opacity: disabled ? 0.5 : 1 }}
            >
              <Text className="text-xs font-medium text-amber-900">{t('chat.continuation.stop')}</Text>
            </Pressable>
            <Pressable
              onPress={() => onDecision('CONTINUE')}
              disabled={disabled}
              className="h-8 px-3 rounded-lg bg-emerald-600 flex-row items-center justify-center active:opacity-90"
              style={{ gap: 4, opacity: disabled ? 0.5 : 1 }}
            >
              {actionLoading ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
              <Text className="text-xs font-bold text-white">{t('chat.continuation.continue')}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function CheckingContinuationBanner({ onRefresh }: { onRefresh: () => void }) {
  const { t } = useTranslation('consultation');
  return (
    <View className="flex-row items-center justify-between px-4 py-2.5 bg-amber-50/70 border-b border-amber-200/50">
      <View className="flex-row items-center flex-1" style={{ gap: 6 }}>
        <RefreshCw size={13} color="#D97706" />
        <Text className="text-xs text-amber-900 flex-1">{t('chat.continuation.checking')}</Text>
      </View>
      <Pressable onPress={onRefresh} hitSlop={6}>
        <Text className="text-[11px] font-semibold text-amber-800">{t('chat.continuation.refresh')}</Text>
      </Pressable>
    </View>
  );
}

function useContinuationPolling(session: ConsultationSessionItem, enabled: boolean, onRefreshSession: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const [continuation, setContinuation] = useState<ContinuationDecisionResponse | null>(null);
  const refreshRef = useRef(onRefreshSession);
  useEffect(() => {
    refreshRef.current = onRefreshSession;
  }, [onRefreshSession]);

  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [enabled]);

  const endsAtMs = session.endsAt ? new Date(session.endsAt).getTime() : 0;
  const isBlockEnded = endsAtMs > 0 && now >= endsAtMs;
  const graceExpiresAtMs = continuation?.graceExpiresAt ? new Date(continuation.graceExpiresAt).getTime() : 0;
  const isGraceExpired = graceExpiresAtMs > 0 && now >= graceExpiresAtMs;

  const fetchContinuation = useCallback(async () => {
    if (!enabled) return;
    try {
      const data = unwrap<ContinuationDecisionResponse | null>(await consultationApi.getCurrentContinuation(session.id));
      setContinuation(data ?? null);
      const shouldRefresh =
        Boolean(data?.sessionStatus && data.sessionStatus !== 'ACTIVE') ||
        (typeof data?.round === 'number' && data.round > (session.continuationRound || 0));
      if (shouldRefresh) refreshRef.current();
    } catch {
      // lỗi tạm thời, lần poll sau thử lại
    }
  }, [enabled, session.id, session.continuationRound]);

  const fetchRef = useRef(fetchContinuation);
  useEffect(() => {
    fetchRef.current = fetchContinuation;
  }, [fetchContinuation]);

  // Hết khối mà phiên vẫn ACTIVE → hỏi trạng thái tiếp tục mỗi 4 giây
  useEffect(() => {
    if (!enabled || !isBlockEnded) return;
    const first = setTimeout(() => void fetchRef.current(), 0);
    const interval = setInterval(() => void fetchRef.current(), 4000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [enabled, isBlockEnded]);

  const graceRefreshed = useRef(false);
  useEffect(() => {
    if (isGraceExpired && !graceRefreshed.current) {
      graceRefreshed.current = true;
      refreshRef.current();
    } else if (!isGraceExpired) {
      graceRefreshed.current = false;
    }
  }, [isGraceExpired]);

  return { now, endsAtMs, isBlockEnded, graceExpiresAtMs, isGraceExpired, continuation, setContinuation, fetchContinuation, refreshRef };
}

/**
 * Khối 15 phút của phiên hàng đợi (giống web SessionContinuationBanner): đếm ngược khối hiện tại;
 * hết khối thì hỏi hai bên có tiếp tục 15 phút nữa không (5 phút để quyết định).
 */
export function SessionContinuationBanner({ session, onSessionRefreshed }: Props) {
  const { t } = useTranslation('consultation');
  const queueV1 = isQueueFlow(session.flowType);
  const isActive = session.status === 'ACTIVE';
  const [actionLoading, setActionLoading] = useState(false);

  const {
    now,
    endsAtMs,
    isBlockEnded,
    graceExpiresAtMs,
    isGraceExpired,
    continuation,
    setContinuation,
    fetchContinuation,
    refreshRef,
  } = useContinuationPolling(session, queueV1 && isActive, onSessionRefreshed);

  if (!queueV1 || !isActive) return null;

  const handleDecision = async (decision: 'CONTINUE' | 'STOP') => {
    if (!continuation || actionLoading) return;
    setActionLoading(true);
    try {
      const data = unwrap<ContinuationDecisionResponse>(
        await consultationApi.submitContinuationDecision(session.id, continuation.round, { decision })
      );
      setContinuation(data);
      refreshRef.current();
    } catch (err) {
      Alert.alert(t('chat.continuation.errors.submitFailedTitle'), getDecisionErrorMessage(err, t));
      refreshRef.current();
    } finally {
      setActionLoading(false);
    }
  };

  if (!isBlockEnded) {
    return <ActiveBlockBanner round={session.continuationRound || 0} remainingMs={Math.max(0, endsAtMs - now)} />;
  }

  if (continuation) {
    return (
      <ContinuationGraceBanner
        myDecision={continuation.memberDecision}
        graceRemainingMs={Math.max(0, graceExpiresAtMs - now)}
        isGraceExpired={isGraceExpired}
        actionLoading={actionLoading}
        onDecision={(decision) => void handleDecision(decision)}
      />
    );
  }

  return (
    <CheckingContinuationBanner
      onRefresh={() => {
        void fetchContinuation();
        refreshRef.current();
      }}
    />
  );
}
