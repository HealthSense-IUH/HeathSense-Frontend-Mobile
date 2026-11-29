import {
  STANDARD_HRM_CHARACTERISTIC_UUID,
  STANDARD_HRM_SERVICE_UUID,
} from "../bleConstants";
import {
  matchesBleUuid,
  type WearableAdapter,
  type WearableNotifySpec,
  type WearablePacketEvent,
  type WearableScanCandidate,
} from "./wearableAdapter";

/**
 * Adapter chuẩn quốc tế Bluetooth SIG Heart Rate Service (0x180D / 0x2A37).
 * Tương thích với dây đeo ngực & đồng hồ mở chuẩn HRM (Polar, Garmin HRM, Wahoo, Coospo...).
 * Giải mã nhịp tim (UINT8/UINT16) và chuỗi khoảng nhịp RR-intervals (đơn vị 1/1024s -> ms).
 */
export class StandardHrmAdapter implements WearableAdapter {
  readonly id = "standard-hrm" as const;
  readonly displayName = "Standard BLE HRM (0x180D)";
  readonly capabilities = {
    rawPpg: false,
    nominalFsHz: null,
    commands: false,
    workout: false,
    sos: false,
    rrIntervals: true,
  } as const;

  matchesDiscovery(peripheral: WearableScanCandidate): boolean {
    const serviceUuids = peripheral.advertising?.serviceUUIDs ?? [];
    return serviceUuids.some((uuid) =>
      matchesBleUuid(uuid, STANDARD_HRM_SERVICE_UUID),
    );
  }

  matchesServices(serviceUuids: string[]): boolean {
    return serviceUuids.some((uuid) =>
      matchesBleUuid(uuid, STANDARD_HRM_SERVICE_UUID),
    );
  }

  getNotifyCharacteristics(): WearableNotifySpec[] {
    return [
      {
        serviceUuid: STANDARD_HRM_SERVICE_UUID,
        characteristicUuid: STANDARD_HRM_CHARACTERISTIC_UUID,
      },
    ];
  }

  handlesCharacteristic(serviceUuid: string, characteristicUuid: string): boolean {
    return (
      matchesBleUuid(serviceUuid, STANDARD_HRM_SERVICE_UUID) &&
      matchesBleUuid(characteristicUuid, STANDARD_HRM_CHARACTERISTIC_UUID)
    );
  }

  parseNotification(
    serviceUuid: string,
    characteristicUuid: string,
    bytes: number[],
  ): WearablePacketEvent[] {
    if (!this.handlesCharacteristic(serviceUuid, characteristicUuid) || bytes.length < 2) {
      return [];
    }

    const flags = bytes[0];
    const isUint16Hr = (flags & 0x01) !== 0;
    const hasEnergyExpended = (flags & 0x08) !== 0;
    const hasRrIntervals = (flags & 0x10) !== 0;

    let offset = 1;
    let bpm = 0;

    if (isUint16Hr) {
      if (bytes.length < offset + 2) return [];
      bpm = bytes[offset] | (bytes[offset + 1] << 8);
      offset += 2;
    } else {
      bpm = bytes[offset];
      offset += 1;
    }

    if (hasEnergyExpended) {
      offset += 2;
    }

    const rrIntervalsMs: number[] = [];
    if (hasRrIntervals) {
      while (offset + 1 < bytes.length) {
        const rawRr = bytes[offset] | (bytes[offset + 1] << 8);
        offset += 2;
        if (rawRr > 0) {
          rrIntervalsMs.push(Math.round((rawRr / 1024) * 1000));
        }
      }
    }

    if (bpm <= 0) {
      return [];
    }

    return [
      {
        kind: "vitals",
        bpm,
        ...(rrIntervalsMs.length > 0 ? { rrIntervalsMs } : {}),
      },
    ];
  }

  resetState(): void {
    // Stateless binary GATT parser
  }
}
