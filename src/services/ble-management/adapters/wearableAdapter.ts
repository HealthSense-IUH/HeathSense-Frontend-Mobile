import type { PpgSample } from "@/services/ppg-management/ppgRecorder";

export type WearableAdapterId = "huywatch" | "standard-hrm";

export type WearableCapabilities = {
  /** Thiết bị có phát sóng PPG thô (>= 25 Hz) để gửi AI Service V6 phân tích AFib hay không. */
  rawPpg: boolean;
  /** Tần số lấy mẫu danh định (Hz); AI Service sẽ tự dùng SciPy resample về chuẩn 100 Hz. */
  nominalFsHz: number | null;
  /** Hỗ trợ gửi lệnh điều khiển CMD:* hai chiều (Start/Stop/Workout/SOS). */
  commands: boolean;
  /** Hỗ trợ gói bước chân / nhịp tim tập luyện đồng bộ. */
  workout: boolean;
  /** Hỗ trợ cảnh báo té ngã khẩn cấp SOS. */
  sos: boolean;
  /** Có xuất khoảng nhịp RR-intervals (ms) theo chuẩn BLE GATT 0x180D. */
  rrIntervals: boolean;
};

export type WearableScanCandidate = {
  id: string;
  name?: string | null;
  advertising?: {
    localName?: string | null;
    serviceUUIDs?: string[];
  };
};

export type WearableNotifySpec = {
  serviceUuid: string;
  characteristicUuid: string;
  optional?: boolean;
};

export type WearableEncodedCommand = {
  serviceUuid: string;
  characteristicUuid: string;
  bytes: number[];
  maxByteSize?: number;
};

export type WearablePacketEvent =
  | { kind: "ppg"; samples: PpgSample[] }
  | { kind: "vitals"; bpm: number; spo2?: number; rrIntervalsMs?: number[] }
  | { kind: "phase1Report"; bpm?: number; spo2?: number }
  | { kind: "phase2Report"; bpm?: number; spo2?: number }
  | { kind: "workout"; bpm?: number; steps?: number }
  | { kind: "resync"; bpm?: number; steps?: number }
  | { kind: "sos"; line: string }
  | { kind: "ackWorkoutStop" }
  | { kind: "deviceCommand"; line: string };

export interface WearableAdapter {
  readonly id: WearableAdapterId;
  readonly displayName: string;
  readonly capabilities: WearableCapabilities;
  matchesDiscovery(peripheral: WearableScanCandidate): boolean;
  matchesServices(serviceUuids: string[]): boolean;
  getNotifyCharacteristics(): WearableNotifySpec[];
  handlesCharacteristic(serviceUuid: string, characteristicUuid: string): boolean;
  parseNotification(
    serviceUuid: string,
    characteristicUuid: string,
    bytes: number[],
  ): WearablePacketEvent[];
  encodeCommand?(command: string): WearableEncodedCommand | null;
  resetState(): void;
}

const BLUETOOTH_BASE_SUFFIX = "00001000800000805f9b34fb";

/** Chuẩn hóa cả 16-bit UUID rút gọn (vd "180d") lẫn 128-bit Bluetooth Base UUID về cùng một dạng để so sánh trên Android/iOS. */
export const normalizeBleUuid = (uuid?: string | null): string => {
  const clean = (uuid ?? "").trim().toLowerCase().replace(/-/g, "");
  if (clean.length === 4) {
    return `0000${clean}${BLUETOOTH_BASE_SUFFIX}`;
  }
  if (clean.length === 8) {
    return `${clean}${BLUETOOTH_BASE_SUFFIX}`;
  }
  return clean;
};

export const matchesBleUuid = (a?: string | null, b?: string | null): boolean => {
  const normA = normalizeBleUuid(a);
  const normB = normalizeBleUuid(b);
  return normA.length > 0 && normA === normB;
};
