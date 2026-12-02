import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ChevronLeft, FileText, RefreshCw, Send, Share2, User, X } from 'lucide-react-native';
import { useConsultationChat } from '@/hooks/useConsultationChat';
import { useConsultationsLogic, type AlertState } from '@/hooks/useConsultationsLogic';
import { ShareHealthRecordModal } from '@/components/features/consultation/ShareHealthRecordModal';
import { MemberFinalSummaryModal } from '@/components/features/consultation/MemberFinalSummaryModal';
import { RenewalModal } from '@/components/features/consultation/RenewalModal';
import { SessionContinuationBanner } from '@/components/features/consultation/SessionContinuationBanner';
import { StatusPill } from '@/components/features/consultation/ConsultationSessionsList';
import { isQueueFlow } from '@/constants/consultation';
import { getStoredUser } from '@/services/authentication';
import { currentIntlLocale } from '@/i18n';
import { formatDateTime } from '@/utils/formatters';
import type { ConsultationMessageItem, ConsultationSessionItem } from '@/types/consultation';
import type { TFunction } from 'i18next';

function getDoctorName(session: ConsultationSessionItem | null, t: TFunction<'consultation'>): string {
  if (session?.doctorDisplayName) return session.doctorDisplayName;
  if (session?.doctorId) return t('workspace.doctorFallback', { id: session.doctorId });
  return t('workspace.doctorInCharge');
}

function getReadOnlyReason(
  session: ConsultationSessionItem | null,
  outsideSupportHours: boolean,
  t: TFunction<'consultation'>
): string | null {
  if (!session) return null;
  if (session.status === 'COMPLETED') return t('workspace.readOnly.completed');
  if (session.status === 'CANCELLED') return t('workspace.readOnly.cancelled');
  if (session.status === 'SCHEDULED') return t('workspace.readOnly.notStarted');
  if (session.status !== 'ACTIVE') return t('chat.composer.sessionInactive');
  if (outsideSupportHours) return t('workspace.readOnly.outsideHours');
  return null;
}

function getConnectionMeta(
  loadingSession: boolean,
  socketStatus: string,
  isActive: boolean,
  t: TFunction<'consultation'>
): { label: string; dotClass: string } {
  if (loadingSession) return { label: t('common:state.loading'), dotClass: 'bg-amber-400' };
  if (socketStatus === 'connecting') return { label: t('chat.header.connecting'), dotClass: 'bg-amber-400' };
  if (socketStatus === 'error') return { label: t('chat.header.realtimeLost'), dotClass: 'bg-rose-500' };
  if (isActive) return { label: t('chat.header.online'), dotClass: 'bg-emerald-500' };
  return { label: t('chat.header.ended'), dotClass: 'bg-muted-foreground' };
}

function formatMessageTime(createdAt?: string | null): string {
  if (!createdAt) return '';
  return new Date(createdAt).toLocaleTimeString(currentIntlLocale(), { hour: '2-digit', minute: '2-digit' });
}

function MessageAttachmentLink({
  url,
  name,
  isMine,
}: {
  url: string;
  name?: string | null;
  isMine: boolean;
}) {
  const { t } = useTranslation('consultation');
  return (
    <Pressable onPress={() => void Linking.openURL(url)} className="mt-2 pt-2 border-t border-white/20 active:opacity-70">
      <Text className={`text-xs underline ${isMine ? 'text-white/90' : 'text-primary'}`}>{name || t('chat.bubble.viewAttachment')}</Text>
    </Pressable>
  );
}

function ChatMessageBubble({
  item,
  currentUserId,
  doctorName,
}: {
  item: ConsultationMessageItem;
  currentUserId: string | null;
  doctorName: string;
}) {
  const role = String(item.senderRole ?? '').toUpperCase();
  if (role === 'SYSTEM') {
    return (
      <View className="items-center my-3 px-4">
        <View className="bg-muted/70 px-3.5 py-1.5 rounded-full">
          <Text className="text-[11px] text-muted-foreground text-center font-medium">{item.content}</Text>
        </View>
      </View>
    );
  }
  const isMine = (currentUserId && String(item.senderId) === currentUserId) || role === 'MEMBER';
  const bubbleClass = isMine ? 'bg-primary rounded-br-xs' : 'bg-card border border-border rounded-bl-xs';
  const textClass = isMine ? 'text-white' : 'text-foreground';
  const timeClass = isMine ? 'text-white/70' : 'text-muted-foreground';

  return (
    <View className={`mb-3 flex-row ${isMine ? 'justify-end' : 'justify-start'}`}>
      {!isMine ? (
        <View className="h-7 w-7 rounded-full bg-primary/10 items-center justify-center mr-2 self-end mb-1">
          <User size={14} color="#0D6EFD" />
        </View>
      ) : null}
      <View className={`max-w-[80%] p-3.5 rounded-2xl ${bubbleClass}`}>
        {!isMine ? <Text className="text-[11px] font-bold text-primary mb-1">{doctorName}</Text> : null}
        {item.content ? <Text className={`text-sm leading-relaxed ${textClass}`}>{item.content}</Text> : null}
        {item.attachmentUrl ? (
          <MessageAttachmentLink url={item.attachmentUrl} name={item.attachmentName} isMine={isMine} />
        ) : null}
        <Text className={`text-[10px] mt-1 text-right ${timeClass}`}>{formatMessageTime(item.createdAt)}</Text>
      </View>
    </View>
  );
}

function ChatHeader({
  doctorName,
  connectionLabel,
  dotClass,
  session,
  isActive,
  queueFlow,
  insetTop,
  onBack,
  onOpenShare,
  onOpenSummary,
  onOpenRenewal,
}: {
  doctorName: string;
  connectionLabel: string;
  dotClass: string;
  session: ConsultationSessionItem | null;
  isActive: boolean;
  queueFlow: boolean;
  insetTop: number;
  onBack: () => void;
  onOpenShare: () => void;
  onOpenSummary: () => void;
  onOpenRenewal: () => void;
}) {
  const { t } = useTranslation('consultation');
  const sessionSuffix = session ? ` • ${t('chat.header.sessionNumber', { id: session.id })}` : '';
  return (
    <View className="bg-card border-b border-border px-4 pb-3 flex-row items-center justify-between z-10" style={{ paddingTop: insetTop + 6 }}>
      <View className="flex-row items-center flex-1 pr-2" style={{ gap: 8 }}>
        <Pressable onPress={onBack} className="h-9 w-9 rounded-full bg-muted items-center justify-center active:opacity-70" aria-label={t('common:actions.back')}>
          <ChevronLeft size={22} color="#0F172A" />
        </Pressable>
        <View className="h-9 w-9 rounded-full bg-primary/10 items-center justify-center">
          <User size={18} color="#0D6EFD" />
        </View>
        <View className="flex-1">
          <Text className="font-bold text-foreground text-sm" numberOfLines={1}>{doctorName}</Text>
          <View className="flex-row items-center mt-0.5" style={{ gap: 6 }}>
            <View className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            <Text className="text-[10px] text-muted-foreground font-medium">
              {connectionLabel}
              {sessionSuffix}
            </Text>
          </View>
        </View>
      </View>
      <View className="flex-row items-center" style={{ gap: 4 }}>
        {isActive ? (
          <Pressable onPress={onOpenShare} className="p-2 rounded-xl bg-muted active:opacity-70" accessibilityLabel={t('workspace.actions.shareRecord')}>
            <Share2 size={18} color="#0D6EFD" />
          </Pressable>
        ) : null}
        {session && session.status !== 'SCHEDULED' ? (
          <Pressable onPress={onOpenSummary} className="p-2 rounded-xl bg-muted active:opacity-70" accessibilityLabel={t('workspace.actions.medicalSummary')}>
            <FileText size={18} color="#0F172A" />
          </Pressable>
        ) : null}
        {isActive && !queueFlow ? (
          <Pressable onPress={onOpenRenewal} className="p-2 rounded-xl bg-muted active:opacity-70" accessibilityLabel={t('workspace.actions.renew')}>
            <RefreshCw size={18} color="#0F172A" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function ChatAlertBanner({ alert, onDismiss }: { alert: AlertState; onDismiss: () => void }) {
  const { t } = useTranslation('consultation');
  const isError = alert.type === 'error';
  return (
    <View
      className={`mx-4 mt-2 p-3 rounded-xl flex-row items-center ${isError ? 'bg-red-500/10 border border-red-500/20' : 'bg-emerald-500/10 border border-emerald-500/20'}`}
      style={{ gap: 8 }}
    >
      <AlertCircle size={16} color={isError ? '#dc2626' : '#16a34a'} />
      <Text className={`text-xs font-semibold flex-1 ${isError ? 'text-red-800' : 'text-emerald-800'}`}>{alert.text}</Text>
      <Pressable onPress={onDismiss} hitSlop={6} accessibilityLabel={t('page.dismissAlert')}>
        <X size={14} color="#64748B" />
      </Pressable>
    </View>
  );
}

function ChatReadOnlyBanner({
  reason,
  canRenew,
  onOpenRenewal,
}: {
  reason: string;
  canRenew: boolean;
  onOpenRenewal: () => void;
}) {
  const { t } = useTranslation('consultation');
  return (
    <View className="px-4 py-2.5 bg-amber-500/10 border-t border-amber-500/20 flex-row items-center justify-between" style={{ gap: 8 }}>
      <Text className="text-xs text-amber-800 flex-1 font-medium">{reason}</Text>
      {canRenew ? (
        <Pressable onPress={onOpenRenewal} className="px-3 py-1.5 rounded-xl bg-amber-600 active:opacity-80">
          <Text className="text-xs font-bold text-white">{t('workspace.actions.renew')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ChatComposer({
  draft,
  onChangeDraft,
  loadingSession,
  canChat,
  sending,
  insetBottom,
  onSend,
}: {
  draft: string;
  onChangeDraft: (value: string) => void;
  loadingSession: boolean;
  canChat: boolean;
  sending: boolean;
  insetBottom: number;
  onSend: () => void;
}) {
  const { t } = useTranslation('consultation');
  const sendDisabled = !draft.trim() || sending || !canChat;
  const placeholder = loadingSession
    ? t('chat.composer.loading')
    : canChat
      ? t('chat.composer.placeholder')
      : t('chat.composer.readOnlyDefault');
  return (
    <View className="flex-row items-center px-4 py-3 border-t border-border bg-card" style={{ paddingBottom: Math.max(insetBottom, 12) }}>
      <TextInput
        className="flex-1 bg-muted rounded-2xl px-4 py-3 text-foreground mr-2.5 max-h-28 text-sm"
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        editable={canChat}
        value={draft}
        onChangeText={onChangeDraft}
        multiline
      />
      <Pressable
        onPress={onSend}
        disabled={sendDisabled}
        className={`h-11 w-11 rounded-2xl items-center justify-center ${sendDisabled ? 'bg-muted' : 'bg-primary active:opacity-90'}`}
        accessibilityLabel={t('chat.composer.send')}
      >
        {sending ? <ActivityIndicator color="#ffffff" size="small" /> : <Send size={18} color="#ffffff" />}
      </Pressable>
    </View>
  );
}

function ChatEmptyState({ loadingSession }: { loadingSession: boolean }) {
  const { t } = useTranslation('consultation');
  if (loadingSession) {
    return (
      <View className="flex-1 items-center justify-center pt-20">
        <ActivityIndicator size="large" color="#0057cd" />
        <Text className="text-muted-foreground text-xs mt-3">{t('workspace.loading')}</Text>
      </View>
    );
  }
  return (
    <View className="flex-1 items-center justify-center pt-20 px-6">
      <User size={40} color="#CBD5E1" />
      <Text className="text-foreground font-semibold text-sm mt-2">{t('chat.messageList.empty')}</Text>
      <Text className="text-muted-foreground text-xs text-center mt-1">{t('chat.messageList.emptyHint')}</Text>
    </View>
  );
}

function LoadOlderFooter({ hasMore, loadingMore, onLoadMore }: { hasMore: boolean; loadingMore: boolean; onLoadMore: () => void }) {
  const { t } = useTranslation('consultation');
  if (!hasMore) return null;
  return (
    <Pressable onPress={onLoadMore} disabled={loadingMore} className="self-center my-2 px-3 py-1.5 rounded-full bg-muted active:opacity-70">
      {loadingMore ? (
        <ActivityIndicator size="small" color="#0D6EFD" />
      ) : (
        <Text className="text-[11px] font-semibold text-muted-foreground">{t('chat.messageList.loadOlder')}</Text>
      )}
    </Pressable>
  );
}

/** Phòng chat phiên tư vấn (giống web workspace: khối 15 phút, chia sẻ hồ sơ, tổng kết y khoa). */
export default function ChatScreen() {
  const { t } = useTranslation('consultation');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const activeSessionId = sessionId && sessionId !== 'undefined' ? String(sessionId) : undefined;

  const [draft, setDraft] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [renewalOpen, setRenewalOpen] = useState(false);

  useEffect(() => {
    void getStoredUser().then((user) => user?.userId && setCurrentUserId(String(user.userId)));
  }, []);

  const chat = useConsultationChat(activeSessionId);
  const { session, messages, loadingSession, hasMore, loadingMore, sending, socketStatus, outsideSupportHours } = chat;
  // Hồ sơ đo + thao tác gia hạn (phiên luồng gói cũ): không autoLoad 6 API hàng đợi trong phòng chat
  const logic = useConsultationsLogic({ autoLoad: false });
  const handleOpenShareModal = () => {
    setShareOpen(true);
    void logic.loadHealthRecords();
  };

  const isActive = session?.status === 'ACTIVE';
  const queueFlow = isQueueFlow(session?.flowType);
  const doctorName = getDoctorName(session, t);
  const readOnlyReason = getReadOnlyReason(session, outsideSupportHours, t);
  const canChat = Boolean(session) && isActive && !outsideSupportHours;
  const connection = getConnectionMeta(loadingSession, socketStatus, isActive, t);
  const canRenewFromBanner = Boolean(session) && !queueFlow && (session?.status === 'ACTIVE' || session?.status === 'COMPLETED');

  const handleSend = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    const ok = await chat.sendMessage(text);
    if (!ok) setDraft(text);
  };

  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/consultation' as any);
  };

  const renderMessage = useCallback(
    ({ item }: { item: ConsultationMessageItem }) => (
      <ChatMessageBubble item={item} currentUserId={currentUserId} doctorName={doctorName} />
    ),
    [currentUserId, doctorName]
  );

  return (
    <KeyboardAvoidingView className="flex-1 bg-background" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ChatHeader
        doctorName={doctorName}
        connectionLabel={connection.label}
        dotClass={connection.dotClass}
        session={session}
        isActive={isActive}
        queueFlow={queueFlow}
        insetTop={insets.top}
        onBack={handleBack}
        onOpenShare={handleOpenShareModal}
        onOpenSummary={() => setSummaryOpen(true)}
        onOpenRenewal={() => setRenewalOpen(true)}
      />

      {session ? (
        <View className="px-4 py-2 bg-card border-b border-border flex-row items-center justify-between">
          <StatusPill status={session.status} />
          <Text className="text-[11px] text-muted-foreground">{t('workspace.endsAt', { date: formatDateTime(session.endsAt) })}</Text>
        </View>
      ) : null}

      {session ? <SessionContinuationBanner session={session} onSessionRefreshed={() => void chat.refreshSession()} /> : null}
      {chat.alert ? <ChatAlertBanner alert={chat.alert} onDismiss={() => chat.setAlert(null)} /> : null}

      <FlatList
        data={messages}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderMessage}
        inverted
        contentContainerStyle={{ padding: 16, flexGrow: 1, justifyContent: 'flex-end' }}
        ListFooterComponent={<LoadOlderFooter hasMore={hasMore} loadingMore={loadingMore} onLoadMore={() => void chat.loadMore()} />}
        ListEmptyComponent={<ChatEmptyState loadingSession={loadingSession} />}
      />

      {readOnlyReason ? (
        <ChatReadOnlyBanner reason={readOnlyReason} canRenew={canRenewFromBanner} onOpenRenewal={() => setRenewalOpen(true)} />
      ) : null}

      <ChatComposer
        draft={draft}
        onChangeDraft={setDraft}
        loadingSession={loadingSession}
        canChat={canChat}
        sending={sending}
        insetBottom={insets.bottom}
        onSend={() => void handleSend()}
      />

      <ShareHealthRecordModal
        visible={shareOpen}
        sessionId={activeSessionId ?? null}
        healthRecords={logic.healthRecords}
        onClose={() => setShareOpen(false)}
        onShare={logic.handleShareHealthRecord}
      />
      <MemberFinalSummaryModal visible={summaryOpen} sessionId={activeSessionId ?? null} onClose={() => setSummaryOpen(false)} />
      <RenewalModal
        visible={renewalOpen}
        session={session}
        onClose={() => setRenewalOpen(false)}
        onRequestRenewal={logic.handleRequestRenewal}
        onAcceptRenewalAgreement={logic.handleAcceptRenewalAgreement}
        onInitiateRenewalPayment={logic.handleInitiateRenewalPayment}
        onCancelRenewal={logic.handleCancelRenewal}
      />
    </KeyboardAvoidingView>
  );
}
