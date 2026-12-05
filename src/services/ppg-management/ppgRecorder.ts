import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { HealthRecordResponse } from "@/types/response";
import { useBleStore } from "@/services/ble-management/bleStore";
import { useAuthStore } from "@/services/authentication/authStore";
import { selectPendingForUser, usePendingPpgStore } from "./pendingPpgStore";
import i18n from "@/i18n";

export type PpgSample = {
  deviceMillis: number | null;
  red: number;
  ir: number;
  bpm?: number | null;
  spo2?: number | null;
  /** Cờ cử động từ IMU (1 = đang cử động, 0 = yên); null nếu firmware không gửi */
  motion?: number | null;
};

export type PpgRecordingResult = {
  uri: string;
  fileName: string;
  sampleCount: number;
};

// Motion: cờ cử động từ IMU của vòng tay, lưu kèm để đối chiếu; mô hình AI không dùng cột này.
const CSV_HEADER = "Time(ms),Red,IR,Bpm,SpO2,Motion";

const pad = (value: number) => value.toString().padStart(2, "0");

const buildTimestampFileName = (date: Date) => {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  const second = pad(date.getSeconds());

  return `healthsense-ppg-${year}${month}${day}-${hour}${minute}${second}.csv`;
};

class PpgRecorder {
  private rows: string[] = [];
  private sampleIndex = 0;
  private lastCountUpdateAt = 0;
  private isExporting = false;

  /**
   * Khoảng cách giữa 2 mẫu PPG (ms). Thiết bị lấy mẫu mỗi ~10ms = 100Hz.
   */
  private static readonly SAMPLE_INTERVAL_MS = 10;

  /**
   * Số mẫu tối thiểu để AI Service phân tích được ít nhất 1 cửa sổ: 2 giây đầu bị bỏ
   * (nhiễu khởi động) + 1 cửa sổ 30 giây = 32 giây = 3200 mẫu ở 100Hz.
   * Một lần đo đủ 72 giây cho 5 cửa sổ (xem AFIB_MEASUREMENT_SECONDS).
   */
  private static readonly MIN_VALID_SAMPLES = 3200;

  public getSampleCount(): number {
    return this.sampleIndex;
  }

  start() {
    const now = Date.now();

    this.rows = [];
    this.sampleIndex = 0;
    this.lastCountUpdateAt = 0;
    this.isExporting = false;
    useBleStore.getState().resetLivePpgData();

    useBleStore.getState().setRecordingState({
      isRecordingPpg: true,
      isExportingRecording: false,
      recordingStartedAt: now,
      recordingSampleCount: 0,
      lastRecordingFileUri: null,
      lastRecordingFileName: null,
      recordingError: null,
      aiAnalysisResult: null, // Xóa kết quả cũ khi đo lại
    });
  }

  appendSamples(samples: PpgSample[]) {
    const store = useBleStore.getState();

    if (!store.isRecordingPpg || samples.length === 0) {
      return;
    }

    samples.forEach((sample) => {
      // Lọc bỏ mẫu rác / giai đoạn cảm biến chưa ổn định (AGC warm-up hoặc tháo thiết bị)
      if (!sample.red || !sample.ir || sample.red < 10000 || sample.ir < 30000 || sample.red > 250000 || sample.ir > 250000) {
        return;
      }

      // Timestamp tương đối liên tục: 0, 10, 20, 30, ... (ms)
      const normalizedTimestamp = this.sampleIndex * PpgRecorder.SAMPLE_INTERVAL_MS;

      this.rows.push(
        [
          normalizedTimestamp,
          sample.red,
          sample.ir,
          sample.bpm ?? "",
          sample.spo2 ?? "",
          sample.motion ?? "",
        ].join(","),
      );
      this.sampleIndex += 1;
    });

    // Chỉ cập nhật recordingSampleCount vào store tối đa 1 lần/giây để không làm nghẽn JS thread
    const now = Date.now();
    if (now - this.lastCountUpdateAt >= 1000) {
      this.lastCountUpdateAt = now;
      store.setRecordingState({
        recordingSampleCount: this.sampleIndex,
      });
    }
  }

  /**
   * Hủy phiên ghi PPG hiện tại mà không tạo file CSV hay upload S3
   */
  cancelRecording(reason?: string) {
    const store = useBleStore.getState();

    this.rows = [];
    this.sampleIndex = 0;
    this.isExporting = false;

    store.setRecordingState({
      isRecordingPpg: false,
      isExportingRecording: false,
      isAnalyzing: false,
      recordingStartedAt: null,
      recordingSampleCount: 0,
      lastRecordingFileUri: null,
      lastRecordingFileName: null,
      recordingError: reason || i18n.t("health:ppg.cancelled"),
    });

    console.log("[PpgRecorder] Hủy phiên ghi PPG:", reason);
  }

  /**
   * Đóng gói dữ liệu PPG và lưu file CSV âm thầm vào bộ nhớ máy (mặc định không mở popup Share của Hệ điều hành)
   */
  async stopAndExport(options?: { enableSharing?: boolean }): Promise<PpgRecordingResult> {
    const store = useBleStore.getState();

    if (!store.isRecordingPpg && !this.isExporting) {
      throw new Error(i18n.t("health:ppg.noActiveSession"));
    }

    // Kiểm tra đủ số lượng mẫu tối thiểu cho Pha 1 hợp lệ
    if (this.sampleIndex < PpgRecorder.MIN_VALID_SAMPLES) {
      const msg = i18n.t("health:ppg.notEnoughData", { samples: this.sampleIndex, required: PpgRecorder.MIN_VALID_SAMPLES });
      this.cancelRecording(msg);
      throw new Error(msg);
    }

    store.setRecordingState({
      isExportingRecording: true,
      recordingError: null,
    });

    const fileName = buildTimestampFileName(new Date());

    try {
      const directory = new Directory(Paths.document, "huywatch-recordings");
      directory.create({ idempotent: true, intermediates: true });

      const file = new File(directory, fileName);
      file.create({ overwrite: true, intermediates: true });
      file.write([CSV_HEADER, ...this.rows].join("\n") + "\n");

      // Chỉ mở Popup Share nếu người dùng bật tùy chọn enableSharing = true
      if (options?.enableSharing) {
        const canShare = await Sharing.isAvailableAsync().catch(() => false);
        if (canShare) {
          await Sharing.shareAsync(file.uri, {
            mimeType: "text/csv",
            UTI: "public.comma-separated-values-text",
            dialogTitle: i18n.t("health:ppg.shareTitle"),
          }).catch(() => undefined);
        }
      }

      const result = {
        uri: file.uri,
        fileName,
        sampleCount: this.sampleIndex,
      };

      store.setRecordingState({
        isRecordingPpg: false,
        isExportingRecording: false,
        lastRecordingFileUri: result.uri,
        lastRecordingFileName: result.fileName,
        recordingError: null,
      });

      this.rows = [];
      this.sampleIndex = 0;

      return result;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : i18n.t("health:ppg.exportFailed");

      store.setRecordingState({
        isRecordingPpg: false,
        isExportingRecording: false,
        recordingError: message,
      });

      throw error;
    }
  }

  async stopExportAndUpload(): Promise<{ recording?: PpgRecordingResult; record?: HealthRecordResponse }> {
    const store = useBleStore.getState();

    if (!store.isRecordingPpg && !this.isExporting) {
      return {};
    }
    if (this.isExporting) {
      return {};
    }
    this.isExporting = true;

    // Chuyển UI ngay sang trạng thái analyzing để người dùng biết máy đang xử lý, không bị treo ở 0s
    store.setRecordingState({
      isRecordingPpg: false,
      isExportingRecording: true,
      isAnalyzing: true,
      recordingError: null,
    });

    let exportedRecording: PpgRecordingResult | undefined;

    try {
      // Xuất file CSV âm thầm (enableSharing = false) và đưa ngay vào hàng đợi bền vững trước khi upload
      exportedRecording = await this.stopAndExport({ enableSharing: false });
      // Gắn bản đo với tài khoản đang đo, để nếu phải tải lại sau thì không bị gửi dưới tài khoản khác
      const ownerUserId = useAuthStore.getState().user?.userId;
      if (ownerUserId != null) {
        usePendingPpgStore.getState().enqueue({ ...exportedRecording, ownerUserId });
      }

      const record = await this.uploadAndRefreshCaches(exportedRecording);
      console.log("[PpgRecorder] Upload & Confirm thành công, Record ID:", record?.id);

      usePendingPpgStore.getState().remove(exportedRecording.fileName);
      this.pruneOldRecordings(10);

      store.setRecordingState({
        isAnalyzing: false,
        isExportingRecording: false,
        aiAnalysisResult: record,
      });

      return { recording: exportedRecording, record };
    } catch (err: unknown) {
      console.warn("[PpgRecorder] Lỗi khi xuất file hoặc upload AI:", err);
      const { PpgAnalysisRejectedError } = await import("./ppgApi");
      const message = err instanceof Error ? err.message : i18n.t("health:ppg.analysisError");

      if (exportedRecording) {
        if (err instanceof PpgAnalysisRejectedError) {
          // File đã lên server nhưng tín hiệu nhiễu bị AI từ chối -> không giữ trong hàng đợi upload lại
          usePendingPpgStore.getState().remove(exportedRecording.fileName);
        } else {
          // Mất mạng / lỗi máy chủ -> giữ nguyên file CSV trong bộ nhớ máy để thử tải lên lại
          usePendingPpgStore.getState().markFailed(exportedRecording.fileName, message);
        }
      }

      store.setRecordingState({
        isRecordingPpg: false,
        isExportingRecording: false,
        isAnalyzing: false,
        recordingError: message,
      });
      throw err;
    } finally {
      this.isExporting = false;
    }
  }

  /**
   * Thử tải lên lại một bản ghi PPG đã lưu tạm trên máy
   */
  async retryPendingUpload(
    fileName: string,
    options?: { syncToMeasureScreen?: boolean },
  ): Promise<HealthRecordResponse | null> {
    const pendingStore = usePendingPpgStore.getState();
    if (pendingStore.isRetrying || this.isExporting) {
      return null;
    }

    const items = pendingStore.hydrated ? pendingStore.items : pendingStore.hydrate();
    const ownItems = selectPendingForUser(items, useAuthStore.getState().user?.userId);
    const target = ownItems.find((item) => item.fileName === fileName);
    if (!target) {
      return null;
    }

    const file = new File(target.uri);
    if (!file.exists) {
      pendingStore.remove(fileName);
      return null;
    }

    const bleStore = useBleStore.getState();
    pendingStore.setRetrying(fileName);
    if (options?.syncToMeasureScreen) {
      bleStore.setRecordingState({
        isAnalyzing: true,
        recordingError: null,
      });
    }

    try {
      const record = await this.uploadAndRefreshCaches({
        uri: target.uri,
        fileName: target.fileName,
        sampleCount: target.sampleCount,
      });

      pendingStore.remove(fileName);
      this.pruneOldRecordings(10);

      if (options?.syncToMeasureScreen) {
        bleStore.setRecordingState({
          isAnalyzing: false,
          recordingError: null,
          aiAnalysisResult: record,
        });
      }
      return record;
    } catch (err: unknown) {
      const { PpgAnalysisRejectedError } = await import("./ppgApi");
      const message = err instanceof Error ? err.message : i18n.t("health:ppg.analysisError");

      if (err instanceof PpgAnalysisRejectedError) {
        pendingStore.remove(fileName);
      } else {
        pendingStore.markFailed(fileName, message);
      }

      if (options?.syncToMeasureScreen) {
        bleStore.setRecordingState({
          isAnalyzing: false,
          recordingError: message,
        });
      }
      throw err;
    } finally {
      usePendingPpgStore.getState().setRetrying(null);
    }
  }

  /**
   * Tự động hoặc thủ công tải lên lại toàn bộ các bản đo 72s đang lưu tạm trên máy
   */
  async retryAllPendingUploads(options?: {
    silent?: boolean;
    syncToMeasureScreen?: boolean;
  }): Promise<{ succeeded: number; failed: number; lastRecord: HealthRecordResponse | null }> {
    const pendingStore = usePendingPpgStore.getState();
    const bleStore = useBleStore.getState();
    if (pendingStore.isRetrying || this.isExporting || bleStore.isRecordingPpg || bleStore.isAnalyzing) {
      return { succeeded: 0, failed: 0, lastRecord: null };
    }

    const allItems = pendingStore.hydrated ? pendingStore.items : pendingStore.hydrate();
    const items = selectPendingForUser(allItems, useAuthStore.getState().user?.userId);
    if (items.length === 0) {
      return { succeeded: 0, failed: 0, lastRecord: null };
    }

    return this.retryPendingItemsSequentially(items, 0, options, {
      succeeded: 0,
      failed: 0,
      lastRecord: null,
    });
  }

  private async retryPendingItemsSequentially(
    items: { fileName: string }[],
    index: number,
    options: { silent?: boolean; syncToMeasureScreen?: boolean } | undefined,
    result: { succeeded: number; failed: number; lastRecord: HealthRecordResponse | null },
  ): Promise<{ succeeded: number; failed: number; lastRecord: HealthRecordResponse | null }> {
    if (index >= items.length) {
      return result;
    }

    const item = items[index];
    try {
      const record = await this.retryPendingUpload(item.fileName, {
        syncToMeasureScreen: options?.syncToMeasureScreen,
      });
      if (record) {
        result.succeeded += 1;
        result.lastRecord = record;
      }
    } catch (err) {
      result.failed += 1;
      if (!options?.silent) {
        console.warn("[PpgRecorder] Thử tải lên lại thất bại cho file:", item.fileName, err);
      }
      // Dừng sớm nếu vẫn mất mạng để tránh lặp liên tục nhiều file
      return result;
    }

    return this.retryPendingItemsSequentially(items, index + 1, options, result);
  }

  private async uploadAndRefreshCaches(recording: PpgRecordingResult): Promise<HealthRecordResponse> {
    const [{ uploadPpgRecord }, { queryClient }, { QUERY_KEYS }] = await Promise.all([
      import("./ppgApi"),
      import("@/utils/queryClient"),
      import("@/constants/queryKeys"),
    ]);
    const record = await uploadPpgRecord(recording);

    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_STATS] });
    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_RECORDS] });
    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_HISTORY_DATES] });
    queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_HISTORY_BY_DATE] });

    return record;
  }

  private pruneOldRecordings(keepCount: number) {
    try {
      const directory = new Directory(Paths.document, "huywatch-recordings");
      if (!directory.exists) return;
      const pendingNames = new Set(usePendingPpgStore.getState().items.map((item) => item.fileName));
      const entries = directory
        .list()
        .filter(
          (entry): entry is File =>
            entry instanceof File && entry.name.endsWith(".csv") && !pendingNames.has(entry.name),
        )
        .sort((a, b) => b.name.localeCompare(a.name));
      entries.slice(keepCount).forEach((oldFile) => {
        try {
          oldFile.delete();
        } catch {
          // ignore cleanup failure on individual file
        }
      });
    } catch {
      // ignore cleanup failure
    }
  }
}

export const ppgRecorder = new PpgRecorder();
