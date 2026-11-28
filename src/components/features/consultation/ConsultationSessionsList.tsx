import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronRight, FileText, MessagesSquare, RefreshCw, User } from 'lucide-react-native';
import { IllustratedEmptyState } from '@/components/illustrations/LifestyleShowcase';
import type { ConsultationSessionItem } from '@/types/consultation';
import { getConsultationStatusConfig, isQueueFlow } from '@/constants/consultation';
import { formatDateTime } from '@/utils/formatters';

interface Props {
  sessions: ConsultationSessionItem[];
  loading: boolean;
  onSelectSession: (session: ConsultationSessionItem) => void;
  onViewSummary?: (sessionId: string | number) => void;
  onOpenRenewal?: (session: ConsultationSessionItem) => void;
}

export function StatusPill({ status }: { status?: string | null }) {
  const { i18n } = useTranslation('consultation');
  void i18n.language;
  const cfg = getConsultationStatusConfig(status);
  return (
    <View className="px-2.5 py-1 rounded-full border" style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}>
      <Text className="text-[11px] font-bold" style={{ color: cfg.text }}>{cfg.label}</Text>
    </View>
  );
}

/** Danh sách phiên tư vấn gọn nhẹ: chạm thẻ để mở phòng chat, giảm bớt nút chồng chéo. */
export function ConsultationSessionsList({ sessions, loading, onSelectSession, onViewSummary, onOpenRenewal }: Props) {
  const { t } = useTranslation('consultation');
  const activeSession = sessions.find((s) => s.status === 'ACTIVE');

  if (loading && sessions.length === 0) {
    return (
      <View className="py-12 items-center">
        <ActivityIndicator color="#1877D2" />
        <Text className="text-xs text-muted-foreground mt-2">{t('sessionsPanel.loading')}</Text>
      </View>
    );
  }

  return (
    <View className="pb-5" style={{ gap: 12 }}>
      {activeSession ? (
        <Pressable
          onPress={() => onSelectSession(activeSession)}
          className="p-4 rounded-3xl border border-[#A5E4C8] bg-[#E8FAF2] flex-row items-center active:opacity-85"
          style={{ gap: 12 }}
        >
          <View className="h-10 w-10 rounded-2xl bg-[#16A37A] items-center justify-center">
            <MessagesSquare size={18} color="#FFFFFF" />
          </View>
          <View className="flex-1">
            <Text className="font-extrabold text-[#0D5C43] text-sm" numberOfLines={1}>
              {t('sessionsPanel.activeBanner.title')}
            </Text>
            <Text className="text-xs text-[#2B6E57] mt-0.5" numberOfLines={1}>
              {activeSession.doctorDisplayName || `#${activeSession.doctorId}`}
            </Text>
          </View>
          <ChevronRight size={18} color="#16A37A" />
        </Pressable>
      ) : null}

      {sessions.length === 0 ? (
        <IllustratedEmptyState
          art="doctorTeamCare"
          tone="cyan"
          title={t('sessionsPanel.empty')}
          description={t('sessionsPanel.descriptionMember')}
        />
      ) : (
        sessions.map((item) => {
          const doctorName = item.doctorDisplayName || t('workspace.doctorFallback', { id: item.doctorId });
          const canRenew = !isQueueFlow(item.flowType) && (item.status === 'ACTIVE' || item.status === 'COMPLETED');
          const canSummary = item.status === 'COMPLETED' || item.status === 'CANCELLED';
          const hasSecondaryActions = (canSummary && Boolean(onViewSummary)) || (canRenew && Boolean(onOpenRenewal));
          return (
            <Pressable
              key={String(item.id)}
              onPress={() => onSelectSession(item)}
              className="bg-white border border-[#DEEDE8] rounded-3xl p-4 active:opacity-85"
              style={{ gap: 10, boxShadow: '0 4px 14px rgba(19, 42, 66, 0.05)' }}
            >
              <View className="flex-row justify-between items-center" style={{ gap: 8 }}>
                <View className="flex-row items-center flex-1" style={{ gap: 10 }}>
                  <View className="h-9 w-9 rounded-2xl bg-[#E6F3FE] items-center justify-center">
                    <User size={18} color="#1877D2" />
                  </View>
                  <View className="flex-1">
                    <Text className="font-extrabold text-[#132A42] text-sm" numberOfLines={1}>{doctorName}</Text>
                    <Text className="text-[11px] text-[#52697D]" numberOfLines={1}>
                      {formatDateTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
                <StatusPill status={item.status} />
              </View>

              <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
                <Text className="text-xs text-[#52697D] flex-1" numberOfLines={1}>
                  {item.lastMessagePreview || t('sessionsPanel.noMessages')}
                </Text>
                <ChevronRight size={16} color="#94A3B8" />
              </View>

              {hasSecondaryActions ? (
                <View className="flex-row flex-wrap pt-2 border-t border-[#EDF5F1]" style={{ gap: 8 }}>
                  {canSummary && onViewSummary ? (
                    <Pressable
                      onPress={() => onViewSummary(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#F2F7F5] active:opacity-75 flex-row items-center"
                      style={{ gap: 5 }}
                    >
                      <FileText size={13} color="#132A42" />
                      <Text className="text-[#132A42] text-xs font-semibold">{t('sessionsPanel.actions.viewSummary')}</Text>
                    </Pressable>
                  ) : null}
                  {canRenew && onOpenRenewal ? (
                    <Pressable
                      onPress={() => onOpenRenewal(item)}
                      className="px-3 py-1.5 rounded-xl border border-[#B7DAFB] bg-[#E6F3FE] active:opacity-75 flex-row items-center"
                      style={{ gap: 5 }}
                    >
                      <RefreshCw size={13} color="#1877D2" />
                      <Text className="text-[#1877D2] text-xs font-bold">{t('sessionsPanel.actions.renew')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}
    </View>
  );
}
