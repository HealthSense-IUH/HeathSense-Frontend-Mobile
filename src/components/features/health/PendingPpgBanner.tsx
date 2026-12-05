import React from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { CloudOff, RefreshCw, Trash2 } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { selectPendingForUser, usePendingPpgStore } from "@/services/ppg-management/pendingPpgStore";
import { useAuthStore } from "@/services/authentication/authStore";
import { ppgRecorder } from "@/services/ppg-management/ppgRecorder";
import { useBleStore } from "@/services/ble-management/bleStore";

interface PendingPpgBannerProps {
  /** Khi đặt trên màn hình đo AFib, cập nhật thẳng kết quả phân tích lên vòng tròn đo */
  syncToMeasureScreen?: boolean;
  onUploaded?: () => void;
}

function formatSavedTime(timestamp: number): string {
  try {
    const d = new Date(timestamp);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  } catch {
    return "";
  }
}

export function PendingPpgBanner({
  syncToMeasureScreen = false,
  onUploaded,
}: PendingPpgBannerProps) {
  const { t } = useTranslation("health");
  const { allItems, isRetrying, remove } = usePendingPpgStore(
    useShallow((state) => ({
      allItems: state.items,
      isRetrying: state.isRetrying,
      remove: state.remove,
    })),
  );
  const userId = useAuthStore((state) => state.user?.userId);
  // Chỉ hiện bản đo của tài khoản đang đăng nhập (máy có thể dùng chung)
  const items = selectPendingForUser(allItems, userId);
  const isRecordingPpg = useBleStore((state) => state.isRecordingPpg);

  if (items.length === 0 || isRecordingPpg) {
    return null;
  }

  const latest = items[0];

  const handleRetryAll = async () => {
    const res = await ppgRecorder.retryAllPendingUploads({
      syncToMeasureScreen,
    });
    if (res.succeeded > 0) {
      onUploaded?.();
    } else if (res.failed > 0 && !syncToMeasureScreen) {
      Alert.alert(t("ppg.pending.retryFailedTitle"), t("ppg.pending.retryFailedMessage"));
    }
  };

  const handleDiscardLatest = () => {
    Alert.alert(
      t("ppg.pending.discardTitle"),
      t("ppg.pending.discardMessage"),
      [
        { text: t("common:actions.cancel"), style: "cancel" },
        {
          text: t("ppg.pending.discardConfirm"),
          style: "destructive",
          onPress: () => {
            remove(latest.fileName, { deleteFile: true });
            if (syncToMeasureScreen) {
              useBleStore.getState().setRecordingState({ recordingError: null });
            }
          },
        },
      ],
    );
  };

  return (
    <View className="rounded-2xl border border-amber-200 bg-amber-50/95 p-3.5">
      <View className="flex-row items-start" style={{ gap: 10 }}>
        <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-xl bg-amber-100">
          <CloudOff color="#B45309" size={17} />
        </View>

        <View className="flex-1 min-w-0">
          <Text className="text-xs font-extrabold text-amber-900">
            {items.length === 1
              ? t("ppg.pending.titleSingle")
              : t("ppg.pending.titleMultiple", { count: items.length })}
          </Text>
          <Text className="mt-0.5 text-[11px] leading-4 text-amber-800">
            {t("ppg.pending.savedHint", { time: formatSavedTime(latest.recordedAt) })}
          </Text>
          {latest.lastError ? (
            <Text className="mt-1 text-[11px] font-medium text-rose-700" numberOfLines={2}>
              {latest.lastError}
            </Text>
          ) : null}

          <View className="mt-2.5 flex-row items-center" style={{ gap: 8 }}>
            <Pressable
              onPress={handleRetryAll}
              disabled={isRetrying}
              className="flex-1 flex-row items-center justify-center rounded-xl bg-amber-600 px-3 py-2 active:opacity-85"
              style={{ gap: 6, opacity: isRetrying ? 0.75 : 1 }}
            >
              {isRetrying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <RefreshCw color="#FFFFFF" size={14} strokeWidth={2.4} />
              )}
              <Text className="text-xs font-bold text-white">
                {isRetrying ? t("ppg.pending.retrying") : t("ppg.pending.retryCta")}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleDiscardLatest}
              disabled={isRetrying}
              accessibilityLabel={t("ppg.pending.discardConfirm")}
              className="flex-row items-center justify-center rounded-xl border border-amber-300 bg-white px-2.5 py-2 active:opacity-75"
              style={{ opacity: isRetrying ? 0.5 : 1 }}
            >
              <Trash2 color="#B45309" size={14} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
