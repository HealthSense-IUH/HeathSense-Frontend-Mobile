import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { HealthRecordResponse } from "@/types/response";
import { useBleStore } from "@/services/ble-management/bleStore";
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

    try {
      // Xuất file CSV âm thầm (enableSharing = false)
      const recording = await this.stopAndExport({ enableSharing: false });
      let record: HealthRecordResponse | undefined;

      // Dynamic import ppgApi để tránh phụ thuộc vòng
      const { uploadPpgRecord } = await import("./ppgApi");
      record = await uploadPpgRecord(recording);
      console.log("[PpgRecorder] Upload & Confirm thành công, Record ID:", record?.id);
      
      // Invalidate React Query cache to automatically refresh UI graphs
      const { queryClient } = await import("@/utils/queryClient");
      const { QUERY_KEYS } = await import("@/constants/queryKeys");
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_STATS] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_RECORDS] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_HISTORY_DATES] });
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.HEALTH_HISTORY_BY_DATE] });

      // Dọn các tệp CSV PPG cũ đã tải lên (giữ 10 tệp gần nhất) để tránh phình bộ nhớ máy
      this.pruneOldRecordings(10);

      store.setRecordingState({
        isAnalyzing: false,
        isExportingRecording: false,
        aiAnalysisResult: record,
      });

      return { recording, record };
    } catch (err: any) {
      console.warn("[PpgRecorder] Lỗi khi xuất file hoặc upload AI:", err);
      store.setRecordingState({
        isRecordingPpg: false,
        isExportingRecording: false,
        isAnalyzing: false,
        recordingError: err instanceof Error ? err.message : i18n.t("health:ppg.analysisError"),
      });
      throw err;
    } finally {
      this.isExporting = false;
    }
  }

  private pruneOldRecordings(keepCount: number) {
    try {
      const directory = new Directory(Paths.document, "huywatch-recordings");
      if (!directory.exists) return;
      const entries = directory
        .list()
        .filter((entry): entry is File => entry instanceof File && entry.name.endsWith(".csv"))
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
