import type { PpgSample } from "@/services/ppg-management/ppgRecorder";
import {
  BLE_SOS_PREFIX,
  HUY_WATCH_CHARACTERISTIC_UUID,
  HUY_WATCH_DEVICE_NAME,
  HUY_WATCH_REPORT_CHARACTERISTIC_UUID,
  HUY_WATCH_SERVICE_UUID,
  HUY_WATCH_WRITE_CHARACTERISTIC_UUID,
} from "../bleConstants";
import {
  matchesBleUuid,
  type WearableAdapter,
  type WearableEncodedCommand,
  type WearableNotifySpec,
  type WearablePacketEvent,
  type WearableScanCandidate,
} from "./wearableAdapter";

/**
 * Adapter cho dòng vòng đeo HuyWatch (ESP32-C3 / XIAO nRF52840 / ProMicro nRF52840).
 * Hỗ trợ đầy đủ 10/10 lệnh BLE, sóng PPG thô 100 Hz, Workout, Resync offline và cảnh báo té ngã SOS.
 */
export class HuyWatchAdapter implements WearableAdapter {
  readonly id = "huywatch" as const;
  readonly displayName = "HuyWatch PPG";
  readonly capabilities = {
    rawPpg: true,
    nominalFsHz: 100,
    commands: true,
    workout: true,
    sos: true,
    rrIntervals: false,
  } as const;

  private ppgLineBuffer = "";

  matchesDiscovery(peripheral: WearableScanCandidate): boolean {
    const localName = (peripheral.advertising?.localName ?? "").toLowerCase();
    const peripheralName = (peripheral.name ?? "").toLowerCase();
    const target = HUY_WATCH_DEVICE_NAME.toLowerCase();
    const serviceUuids = peripheral.advertising?.serviceUUIDs ?? [];

    const byName =
      localName.includes(target) ||
      peripheralName.includes(target) ||
      localName.includes("healthsense") ||
      peripheralName.includes("healthsense");
    const byUuid = serviceUuids.some((uuid) =>
      matchesBleUuid(uuid, HUY_WATCH_SERVICE_UUID),
    );
    return byName || byUuid;
  }

  matchesServices(serviceUuids: string[]): boolean {
    return serviceUuids.some((uuid) => matchesBleUuid(uuid, HUY_WATCH_SERVICE_UUID));
  }

  getNotifyCharacteristics(): WearableNotifySpec[] {
    return [
      {
        serviceUuid: HUY_WATCH_SERVICE_UUID,
        characteristicUuid: HUY_WATCH_CHARACTERISTIC_UUID,
      },
      {
        serviceUuid: HUY_WATCH_SERVICE_UUID,
        characteristicUuid: HUY_WATCH_REPORT_CHARACTERISTIC_UUID,
        optional: true,
      },
    ];
  }

  handlesCharacteristic(serviceUuid: string, characteristicUuid: string): boolean {
    if (!matchesBleUuid(serviceUuid, HUY_WATCH_SERVICE_UUID)) {
      return false;
    }
    return (
      matchesBleUuid(characteristicUuid, HUY_WATCH_CHARACTERISTIC_UUID) ||
      matchesBleUuid(characteristicUuid, HUY_WATCH_REPORT_CHARACTERISTIC_UUID)
    );
  }

  parseNotification(
    serviceUuid: string,
    characteristicUuid: string,
    bytes: number[],
  ): WearablePacketEvent[] {
    if (!matchesBleUuid(serviceUuid, HUY_WATCH_SERVICE_UUID) || bytes.length === 0) {
      return [];
    }

    const raw = String.fromCharCode(...bytes);
    const isReportChar = matchesBleUuid(
      characteristicUuid,
      HUY_WATCH_REPORT_CHARACTERISTIC_UUID,
    );

    if (isReportChar) {
      return this.parseReportLines(raw);
    }

    if (matchesBleUuid(characteristicUuid, HUY_WATCH_CHARACTERISTIC_UUID)) {
      return this.parseRawPpgChunk(raw);
    }

    return [];
  }

  encodeCommand(command: string): WearableEncodedCommand {
    const bytes: number[] = [];
    for (let i = 0; i < command.length; i++) {
      bytes.push(command.charCodeAt(i));
    }
    bytes.push(10); // newline (\n)
    return {
      serviceUuid: HUY_WATCH_SERVICE_UUID,
      characteristicUuid: HUY_WATCH_WRITE_CHARACTERISTIC_UUID,
      bytes,
      maxByteSize: 32,
    };
  }

  resetState(): void {
    this.ppgLineBuffer = "";
  }

  private parseReportLines(raw: string): WearablePacketEvent[] {
    const events: WearablePacketEvent[] = [];
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      if (line.startsWith(BLE_SOS_PREFIX)) {
        events.push({ kind: "sos", line });
        continue;
      }

      if (line.startsWith("R1:") || line.startsWith("R:")) {
        const parts = line.slice(line.indexOf(":") + 1).split(",");
        const bpm = parts.length >= 1 ? parseInt(parts[0], 10) : NaN;
        const spo2 = parts.length >= 2 ? parseInt(parts[1], 10) : NaN;
        events.push({
          kind: "phase1Report",
          bpm: Number.isFinite(bpm) ? bpm : undefined,
          spo2: Number.isFinite(spo2) ? spo2 : undefined,
        });
        continue;
      }

      if (line.startsWith("R2:")) {
        const parts = line.slice(3).split(",");
        const bpm = parts.length >= 1 ? parseInt(parts[0], 10) : NaN;
        const spo2 = parts.length >= 2 ? parseInt(parts[1], 10) : NaN;
        events.push({
          kind: "phase2Report",
          bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : undefined,
          spo2: Number.isFinite(spo2) ? spo2 : undefined,
        });
        continue;
      }

      if (line.startsWith("W:")) {
        const parts = line.slice(2).split(",");
        if (parts.length >= 3) {
          const bpm = parseInt(parts[1], 10);
          const steps = parseInt(parts[2], 10);
          events.push({
            kind: "workout",
            bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : undefined,
            steps: Number.isFinite(steps) && steps >= 0 ? steps : undefined,
          });
        }
        continue;
      }

      if (line.startsWith("CMD:RESYNC_DATA")) {
        const parts = line.split(",");
        if (parts.length >= 4) {
          const bpm = parseInt(parts[2], 10);
          const steps = parseInt(parts[3], 10);
          events.push({
            kind: "resync",
            bpm: Number.isFinite(bpm) && bpm > 0 ? bpm : undefined,
            steps: Number.isFinite(steps) && steps > 0 ? steps : undefined,
          });
        }
      }
    }

    return events;
  }

  private parseRawPpgChunk(raw: string): WearablePacketEvent[] {
    const lines = this.extractLines(raw);
    if (lines.length === 0) return [];

    const events: WearablePacketEvent[] = [];
    const ppgSamples: PpgSample[] = [];

    for (const line of lines) {
      if (line.startsWith(BLE_SOS_PREFIX)) {
        events.push({ kind: "sos", line });
        continue;
      }
      if (line.startsWith("ACK:WORKOUT_STOP")) {
        events.push({ kind: "ackWorkoutStop" });
        continue;
      }
      if (line.startsWith("CMD:")) {
        events.push({ kind: "deviceCommand", line });
        continue;
      }
      const sample = this.parsePpgLine(line);
      if (sample) {
        ppgSamples.push(sample);
      }
    }

    if (ppgSamples.length > 0) {
      events.push({ kind: "ppg", samples: ppgSamples });
    }

    return events;
  }

  private extractLines(raw: string): string[] {
    const text = this.ppgLineBuffer + raw;
    const lines = text.split(/\r?\n/);
    const trailing =
      text.endsWith("\n") || text.endsWith("\r\n") ? "" : (lines.pop() ?? "");
    this.ppgLineBuffer = trailing.length > 4096 ? trailing.slice(-512) : trailing;
    return lines.flatMap((l) => {
      const trimmed = l.trim();
      return trimmed ? [trimmed] : [];
    });
  }

  private parsePpgLine(line: string): PpgSample | null {
    const cols = line.split(",");
    if (cols.length < 3) return null;

    const deviceMillis = parseInt(cols[0], 10);
    const red = parseInt(cols[1], 10);
    const ir = parseInt(cols[2], 10);

    if (!Number.isFinite(red) || !Number.isFinite(ir)) return null;

    const bpm = cols.length >= 5 ? parseInt(cols[3], 10) : null;
    const spo2 = cols.length >= 5 ? parseInt(cols[4], 10) : null;
    const motion = cols.length >= 6 ? parseInt(cols[5], 10) : null;

    return {
      deviceMillis: Number.isFinite(deviceMillis) ? deviceMillis : null,
      red,
      ir,
      bpm: bpm !== null && Number.isFinite(bpm) ? bpm : null,
      spo2: spo2 !== null && Number.isFinite(spo2) ? spo2 : null,
      motion: motion !== null && Number.isFinite(motion) ? motion : null,
    };
  }
}
