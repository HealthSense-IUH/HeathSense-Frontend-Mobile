import notifee, {
  AndroidCategory,
  AndroidForegroundServiceType,
  AndroidImportance,
} from "@notifee/react-native";
import type { EventSubscription, Permission } from "react-native";
import { PermissionsAndroid, Platform } from "react-native";
import BleManager, {
  BleDisconnectPeripheralEvent,
  BleDiscoverPeripheralEvent,
  BleManagerDidUpdateValueForCharacteristicEvent,
} from "react-native-ble-manager";
import { requestBluetoothPermissions } from "@/utils/blePermissions";
import i18n from "@/i18n";
import { ppgRecorder, PpgSample } from "@/services/ppg-management/ppgRecorder";
import {
  BATTERY_SERVICE_UUID,
  BATTERY_LEVEL_CHARACTERISTIC_UUID,
  BATTERY_READ_INTERVAL_MS,
  BLE_SOS_COMMAND_CANCEL,
  BLE_SOS_COMMAND_TEST,
  BLE_SOS_PREFIX,
  DIRECT_CONNECT_TIMEOUT_MS,
  DIRECT_RECONNECT_DELAY_MS,
  HUY_WATCH_CHANNEL_ID,
  HUY_WATCH_CHARACTERISTIC_UUID,
  HUY_WATCH_REPORT_CHARACTERISTIC_UUID,
  HUY_WATCH_DEVICE_NAME,
  HUY_WATCH_NOTIFICATION_ID,
  HUY_WATCH_SERVICE_UUID,
  HUY_WATCH_SOS_CHANNEL_ID,
  HUY_WATCH_SOS_INFO_NOTIFICATION_ID,
  HUY_WATCH_SOS_NOTIFICATION_ID,
  NOTIFICATION_UPDATE_INTERVAL_MS,
  RECONNECT_SCAN_INTERVAL_MS,
  RECONNECT_SCAN_WINDOW_SECONDS,
  REQUESTED_BLE_MTU,
  STORE_HEALTH_UPDATE_INTERVAL_MS,
} from "./bleConstants";
import { bleStorage, KnownBleDevice } from "./bleStorage";
import { useBleStore, BleEmergencyType } from "./bleStore";
import { useWorkoutEngineStore } from "@/services/workout/workoutEngineStore";

type TimerHandle = ReturnType<typeof setTimeout>;

type ConnectOptions = {
  persistDevice?: boolean;
  deviceName?: string | null;
  reconnecting?: boolean;
};

const normalize = (value?: string | null) => (value ?? "").toLowerCase();

const matchesUuid = (a?: string | null, b?: string | null) =>
  normalize(a).replace(/-/g, "") === normalize(b).replace(/-/g, "");

const getPeripheralName = (peripheral: BleDiscoverPeripheralEvent) =>
  peripheral.name || peripheral.advertising?.localName || null;

const isTargetPeripheral = (
  peripheral: BleDiscoverPeripheralEvent,
  knownDevice: KnownBleDevice | null,
) => {
  const deviceName = getPeripheralName(peripheral);
  const serviceUUIDs = peripheral.advertising?.serviceUUIDs ?? [];

  return (
    normalize(peripheral.id) === normalize(knownDevice?.id) ||
    normalize(deviceName) === normalize(knownDevice?.name) ||
    normalize(deviceName).startsWith(normalize(HUY_WATCH_DEVICE_NAME)) ||
    serviceUUIDs.some((uuid) => matchesUuid(uuid, HUY_WATCH_SERVICE_UUID))
  );
};

const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> => {
  let timeout: TimerHandle | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
};

class HuyWatchBleService {
  private started = false;
  private isConnecting = false;
  private manualDisconnect = false;
  private reconnectTimer: TimerHandle | null = null;
  private reconnectScanTimer: TimerHandle | null = null;
  private scanningForReconnect = false;
  private notificationUpdateAt = 0;
  private storeUpdateAt = 0;
  private ppgLineBuffer = "";
  private livePpgSamples: PpgSample[] = [];
  private pendingPpgSampleCount = 0;
  private listeners: EventSubscription[] = [];
  private batteryTimer: TimerHandle | null = null;
  private lastBleWorkoutSteps: number | null = null;
  private emergencyStateTimer: TimerHandle | null = null;
  private lastEmergencyLine: string | null = null;
  private lastEmergencyLineAt: number = 0;
  private foregroundChannelId: string | null = null;
  private cachedFgsTypes: AndroidForegroundServiceType[] | undefined = undefined;
  private cachedFgsCheckedAt = 0;

  async bootstrap() {
    if (this.started) {
      return;
    }

    this.started = true;
    this.registerListeners();

    const knownDevice = bleStorage.getKnownDevice();
    const store = useBleStore.getState();
    store.setKnownDevice(knownDevice);
    store.setInitialized(true);

    try {
      await BleManager.start({ showAlert: false });
      const state = await BleManager.checkState();

      if (state !== "on") {
        store.resetLivePpgData();
        this.livePpgSamples = [];
        this.pendingPpgSampleCount = 0;
        store.setStatus("bluetoothOff", `Bluetooth: ${state}`);
        return;
      }
    } catch {
      store.setStatus("error", i18n.t("settings:ble.errors.initFailed"));
      return;
    }

    if (knownDevice) {
      this.manualDisconnect = false;
      store.setStatus("reconnecting");
      void this.displayForegroundNotification(
        knownDevice.id,
        i18n.t("settings:ble.notification.restoring"),
      );
      this.scheduleReconnect(DIRECT_RECONNECT_DELAY_MS);
    } else {
      store.setStatus("unpaired");
    }
  }

  dispose() {
    this.clearReconnectTimer();
    this.stopBatteryPeriodicRead();
    if (this.emergencyStateTimer) {
      clearTimeout(this.emergencyStateTimer);
      this.emergencyStateTimer = null;
    }
    this.listeners.forEach((listener) => listener.remove());
    this.listeners = [];
    this.started = false;
  }

  async connectToDevice(id: string, options: ConnectOptions = {}) {
    if (this.isConnecting) {
      return;
    }

    const store = useBleStore.getState();
    this.clearReconnectTimer();
    this.isConnecting = true;
    this.manualDisconnect = false;
    store.setStatus(options.reconnecting ? "reconnecting" : "connecting");

    try {
      const permission = await requestBluetoothPermissions();
      if (!permission.ok) {
        throw new Error(i18n.t("settings:ble.errors.permissionMissing"));
      }

      const alreadyConnected = await BleManager.isPeripheralConnected(id).catch(
        () => false,
      );

      if (!alreadyConnected) {
        await withTimeout(
          BleManager.connect(id),
          DIRECT_CONNECT_TIMEOUT_MS,
          i18n.t("settings:ble.errors.connectTimeout"),
        );
      }

      if (Platform.OS === "android") {
        const negotiatedMtu = await BleManager.requestMTU(
          id,
          REQUESTED_BLE_MTU,
        ).catch((error) => {
          console.warn("Không thể request BLE MTU 512:", error);
          return null;
        });

        store.setNegotiatedMtu(negotiatedMtu);
      }

      await BleManager.retrieveServices(id);
      await BleManager.startNotification(
        id,
        HUY_WATCH_SERVICE_UUID,
        HUY_WATCH_CHARACTERISTIC_UUID,
      );
      await BleManager.startNotification(
        id,
        HUY_WATCH_SERVICE_UUID,
        HUY_WATCH_REPORT_CHARACTERISTIC_UUID,
      ).catch((err) => {
        console.warn("Không thể đăng ký notify report characteristic:", err);
      });

      const knownDevice: KnownBleDevice = {
        id,
        name: options.deviceName ?? HUY_WATCH_DEVICE_NAME,
        connectedAt: Date.now(),
      };

      if (options.persistDevice !== false) {
        bleStorage.setKnownDevice(knownDevice);
        store.setKnownDevice(knownDevice);
      }

      store.setConnectedDevice(id);
      store.setStatus("connected");
      store.resetReconnectAttempt();

      // Đọc thời lượng pin ngay khi vừa kết nối và bắt đầu đếm giờ 5 phút đọc lại 1 lần
      void this.readBatteryLevel();
      this.startBatteryPeriodicRead();

      await this.displayForegroundNotification(id);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : i18n.t("settings:ble.errors.connectFailed");
      store.setConnectedDevice(null);
      store.setStatus("error", message);

      if (options.reconnecting && !this.manualDisconnect) {
        this.scheduleReconnect(RECONNECT_SCAN_INTERVAL_MS);
      }

      throw error;
    } finally {
      this.isConnecting = false;
    }
  }

  async readBatteryLevel(): Promise<number | null> {
    const store = useBleStore.getState();
    const deviceId = store.connectedDeviceId;
    if (!deviceId) return null;

    try {
      const bytes = await BleManager.read(
        deviceId,
        BATTERY_SERVICE_UUID,
        BATTERY_LEVEL_CHARACTERISTIC_UUID
      );
      if (bytes && bytes.length > 0) {
        const level = Math.min(100, Math.max(0, bytes[0]));
        store.setBatteryLevel(level);
        console.log(`[BLE] Dung lượng pin thiết bị: ${level}%`);
        return level;
      }
    } catch (error) {
      console.warn("Không thể đọc dung lượng pin qua BLE (0x180F):", error);
    }
    return null;
  }

  async sendCommand(command: string) {
    const store = useBleStore.getState();
    const deviceId = store.connectedDeviceId;
    if (!deviceId) throw new Error(i18n.t("settings:ble.errors.notConnected"));

    try {
      // Characteristic WRITE: beb5483e-36e1-4688-b7f5-ea07361b26a9
      const RX_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a9";
      
      const buffer = [];
      for (let i = 0; i < command.length; i++) {
        buffer.push(command.charCodeAt(i));
      }
      buffer.push(10); // Thêm ký tự newline (\n)

      await BleManager.write(
        deviceId,
        HUY_WATCH_SERVICE_UUID,
        RX_UUID,
        buffer,
        32 // max byte size per write is usually 20, but react-native-ble-manager handles chunks or we can set it higher
      );
      console.log(`[BLE-TX] Đã gửi lệnh: ${command}`);

      if (command.includes('WORKOUT_START') || command.includes('WORKOUT_STOP')) {
        this.lastBleWorkoutSteps = null;
        if (command.includes('WORKOUT_STOP')) {
          useWorkoutEngineStore.getState().setWatchWorkoutDetected(false);
        }
      }
      if (command === BLE_SOS_COMMAND_CANCEL) {
        void this.clearEmergency();
      }
    } catch (error) {
      console.warn("Lỗi khi gửi lệnh BLE:", error);
      throw error;
    }
  }

  /**
   * Bắt đầu đo tức thời (Spot-check sinh hiệu BPM, SpO2)
   * Gửi CMD:START_MEASURE tới thiết bị đeo, KHÔNG bị chặn bởi 10 phút hồi phục tim (cooldown) sau tập
   */
  async startSpotCheck() {
    await this.sendCommand("CMD:START_MEASURE");
    useBleStore.getState().setIsSpotChecking(true);
  }

  /**
   * Dừng đo tức thời và đưa thiết bị về IDLE
   */
  async stopSpotCheck() {
    const store = useBleStore.getState();
    store.setIsSpotChecking(false);
    if (store.connectedDeviceId) {
      await this.sendCommand("CMD:IDLE");
    }
  }

  async cancelEmergency() {
    await this.sendCommand(BLE_SOS_COMMAND_CANCEL);
    await this.clearEmergency();
  }

  async sendTestSos() {
    await this.sendCommand(BLE_SOS_COMMAND_TEST);
  }

  async clearEmergency() {
    useBleStore.getState().resetEmergencyState();
    if (Platform.OS === "android") {
      try {
        await notifee.cancelNotification(HUY_WATCH_SOS_NOTIFICATION_ID);
      } catch (err) {
        console.warn("Failed to cancel SOS notification:", err);
      }
    }
  }

  private startBatteryPeriodicRead() {
    this.stopBatteryPeriodicRead();
    this.batteryTimer = setInterval(() => {
      void this.readBatteryLevel();
    }, BATTERY_READ_INTERVAL_MS);
  }

  private stopBatteryPeriodicRead() {
    if (this.batteryTimer) {
      clearInterval(this.batteryTimer);
      this.batteryTimer = null;
    }
  }

  async disconnectDevice() {
    const store = useBleStore.getState();
    const deviceId = store.connectedDeviceId ?? store.knownDevice?.id;

    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.stopBatteryPeriodicRead();

    if (deviceId) {
      try {
        await BleManager.disconnect(deviceId);
      } catch (error) {
        console.warn("Không thể ngắt BLE hoặc thiết bị đã ngắt:", error);
      }
    }

    store.setConnectedDevice(null);
    store.setStatus(store.knownDevice ? "disconnected" : "unpaired");
    store.resetHealthData();
    void this.clearEmergency();
    await this.stopForegroundService();
  }

  async forgetDevice() {
    const store = useBleStore.getState();
    const deviceId = store.connectedDeviceId ?? store.knownDevice?.id;

    await this.disconnectDevice();
    
    // Clear OS-level Bluetooth pairing/bonding cache (Very important after Firmware update)
    if (deviceId) {
      if (Platform.OS === "android") {
        // Fire and forget, don't await to prevent hanging if Android BLE stack is unresponsive
        BleManager.removeBond(deviceId)
          .then(() => console.log("[BLE] Đã xóa lịch sử ghép đôi (Bond) trên Android."))
          .catch((e) => console.log("[BLE] Không thể xóa Bond hoặc thiết bị chưa được Bond:", e));
      }
      
      BleManager.removePeripheral(deviceId)
        .then(() => console.log("[BLE] Đã xóa peripheral cache."))
        .catch((e) => console.log("[BLE] Lỗi removePeripheral:", e));
    }

    bleStorage.clearKnownDevice();

    store.setKnownDevice(null);
    store.setStatus("unpaired");
    store.resetReconnectAttempt();
  }

  private registerListeners() {
    this.listeners.push(
      BleManager.onDidUpdateValueForCharacteristic((event) => {
        this.handleCharacteristicUpdate(event);
      }),
      BleManager.onDisconnectPeripheral((event) => {
        this.handleDisconnect(event);
      }),
      BleManager.onDiscoverPeripheral((peripheral) => {
        void this.handleReconnectDiscovery(peripheral);
      }),
      BleManager.onDidUpdateState(({ state }) => {
        const store = useBleStore.getState();

        if (state === "on") {
          if (store.knownDevice && !store.connectedDeviceId) {
            store.setStatus("reconnecting");
            this.scheduleReconnect(DIRECT_RECONNECT_DELAY_MS);
          }
          return;
        }

        this.clearReconnectTimer();
        this.stopBatteryPeriodicRead();
        if (store.isRecordingPpg) {
          ppgRecorder.cancelRecording(i18n.t("settings:ble.recording.interruptedBluetoothOff"));
        }
        if (store.isSpotChecking) {
          store.setIsSpotChecking(false);
        }
        this.lastBleWorkoutSteps = null;
        store.setConnectedDevice(null);
        store.resetLivePpgData();
        void this.clearEmergency();
        this.livePpgSamples = [];
        this.pendingPpgSampleCount = 0;
        store.setStatus("bluetoothOff", `Bluetooth: ${state}`);
      }),
    );
  }

  private handleCharacteristicUpdate(
    event: BleManagerDidUpdateValueForCharacteristicEvent,
  ) {
    const store = useBleStore.getState();

    if (
      normalize(event.peripheral) !== normalize(store.connectedDeviceId) ||
      !matchesUuid(event.service, HUY_WATCH_SERVICE_UUID)
    ) {
      return;
    }

    const isRawPpgChar = matchesUuid(event.characteristic, HUY_WATCH_CHARACTERISTIC_UUID);
    const isReportChar = matchesUuid(event.characteristic, HUY_WATCH_REPORT_CHARACTERISTIC_UUID);

    if (!isRawPpgChar && !isReportChar) {
      return;
    }

    const raw = String.fromCharCode(...event.value);
    const now = Date.now();

    // 1. XỬ LÝ CHARACTERISTIC 2 (BÁO CÁO TRUNG BÌNH & WORKOUT)
    if (isReportChar) {
      const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        if (line.startsWith(BLE_SOS_PREFIX)) {
          this.handleEmergencyLine(line);
          continue;
        }
        if (line.startsWith("R1:") || line.startsWith("R:")) {
          // Báo cáo hoàn tất Pha 1 (72 giây đo PPG)
          const parts = line.slice(line.indexOf(":") + 1).split(",");
          if (parts.length >= 2) {
            const bpm = parseInt(parts[0], 10);
            const spo2 = parseInt(parts[1], 10);
            if (Number.isFinite(bpm) && Number.isFinite(spo2)) {
              store.setHealthData({ bpm, spo2, receivedAt: now });
            }
          }

          // Hoàn tất Pha 1: Tự động dừng ghi, xuất file CSV, tải lên S3 và xác nhận với Backend
          if (store.isRecordingPpg) {
            void ppgRecorder.stopExportAndUpload().catch((err) => {
              console.warn("Lỗi tự động xuất CSV & upload PPG khi hoàn tất Pha 1:", err);
            });
          }
        } else if (line.startsWith("R2:")) {
          // Báo cáo hoàn tất Pha 2 (30 giây đo trung bình - CHỈ cập nhật BPM/SpO2, KHÔNG xuất/upload file PPG)
          const parts = line.slice(3).split(",");
          if (parts.length >= 2) {
            const bpm = parseInt(parts[0], 10);
            const spo2 = parseInt(parts[1], 10);
            if (Number.isFinite(bpm) && Number.isFinite(spo2) && bpm > 0) {
              store.setHealthData({ bpm, spo2, receivedAt: now });
            }
          }
          console.log("[BLE-Report] Đã nhận báo cáo Pha 2 (Chỉ cập nhật chỉ số, không lưu file PPG).");
        } else if (line.startsWith("W:")) {
          // Định dạng Workout vitals: W:millis,bpm,steps
          const parts = line.slice(2).split(",");
          if (parts.length >= 3) {
            const bpm = parseInt(parts[1], 10);
            const steps = parseInt(parts[2], 10);
            if (Number.isFinite(bpm) && bpm > 0) {
              store.setHealthData({ bpm, receivedAt: now });
            }
            if (Number.isFinite(steps) && steps >= 0) {
              const workoutEngine = useWorkoutEngineStore.getState();
              if (workoutEngine.status === 'ACTIVE') {
                workoutEngine.markBleStepSourceActive();
                if (this.lastBleWorkoutSteps === null || steps < this.lastBleWorkoutSteps) {
                  this.lastBleWorkoutSteps = steps;
                } else {
                  const delta = steps - this.lastBleWorkoutSteps;
                  if (delta > 0) {
                    workoutEngine.addSteps(delta);
                  }
                  this.lastBleWorkoutSteps = steps;
                }
              } else if (workoutEngine.status === 'IDLE' || workoutEngine.status === 'COMPLETED') {
                this.lastBleWorkoutSteps = null;
                // Đồng hồ vẫn đang phát gói W:... dù app ở IDLE -> đánh dấu để hiện banner cho người dùng tắt nhanh
                workoutEngine.setWatchWorkoutDetected(true);
              }
            }
          }
        } else if (line.startsWith("CMD:RESYNC_DATA")) {
          // Xử lý gói nhả bù dữ liệu offline: CMD:RESYNC_DATA,timestamp,bpm,steps
          const parts = line.split(",");
          if (parts.length >= 4) {
            const bpm = parseInt(parts[2], 10);
            const steps = parseInt(parts[3], 10);
            if (Number.isFinite(bpm) && bpm > 0) {
              store.setHealthData({ bpm, receivedAt: now });
            }
            if (Number.isFinite(steps) && steps > 0) {
              const workoutEngine = useWorkoutEngineStore.getState();
              if (this.lastBleWorkoutSteps === null) {
                this.lastBleWorkoutSteps = steps;
              } else {
                const delta = steps - this.lastBleWorkoutSteps;
                if (delta > 0) {
                  workoutEngine.addSteps(delta);
                }
                this.lastBleWorkoutSteps = steps;
              }
            }
          }
        }
      }
      return; // Kết thúc xử lý Report
    }

    // 2. XỬ LÝ CHARACTERISTIC 1 (RAW PPG)
    // Chỉ lấy dữ liệu PPG ở Pha 1 để vẽ biểu đồ và ghi file
    const lines = this.extractLines(raw);
    if (lines.length === 0) return;

    const ppgSamples: PpgSample[] = [];

    for (const line of lines) {
      if (line.startsWith(BLE_SOS_PREFIX)) {
        this.handleEmergencyLine(line);
        continue;
      }
      if (line.startsWith("ACK:WORKOUT_STOP")) {
        useWorkoutEngineStore.getState().setWatchWorkoutDetected(false);
        continue;
      }
      if (line.startsWith("CMD:")) {
        console.log("[BLE-CMD]", line);
        if (line.includes("MOTION") || line.includes("NOT_WEARING")) {
          // Phát hiện chuyển động hoặc tháo thiết bị trong khi đo Pha 1 -> HỦY ngay phiên ghi PPG
          if (store.isRecordingPpg) {
            const reason = line.includes("MOTION")
              ? i18n.t("settings:ble.recording.interruptedMotion")
              : i18n.t("settings:ble.recording.interruptedRemoved");
            ppgRecorder.cancelRecording(reason);
          }
          if (line.includes("NOT_WEARING") && store.isSpotChecking) {
            store.setIsSpotChecking(false);
          }
        }
      } else {
        const sample = this.parsePpgLine(line);
        if (sample) ppgSamples.push(sample);
      }
    }

    if (ppgSamples.length > 0) {
      // Chỉ gom mẫu vào phiên ghi PPG nếu người dùng đã chủ động bấm đo
      if (store.isRecordingPpg) {
        ppgRecorder.appendSamples(ppgSamples);
      }
      this.livePpgSamples = [...this.livePpgSamples, ...ppgSamples].slice(-150);
      this.pendingPpgSampleCount += ppgSamples.length;

      if (now - this.storeUpdateAt >= STORE_HEALTH_UPDATE_INTERVAL_MS) {
        this.storeUpdateAt = now;
        const latest = ppgSamples[ppgSamples.length - 1];

        store.setPpgData({
          deviceMillis: latest.deviceMillis,
          red: latest.red,
          ir: latest.ir,
          samplesInPacket: this.pendingPpgSampleCount,
          samples: this.livePpgSamples,
          receivedAt: now,
        });
        this.pendingPpgSampleCount = 0;
        const bpm = latest.bpm;
        const spo2 = latest.spo2;
        if (typeof bpm === "number" && bpm > 0) {
          store.setHealthData({
            bpm,
            spo2: typeof spo2 === "number" && spo2 > 0 && spo2 <= 100 ? spo2 : undefined,
            receivedAt: now,
          });
        }
      }
    }

    if (now - this.notificationUpdateAt >= NOTIFICATION_UPDATE_INTERVAL_MS) {
      this.notificationUpdateAt = now;
      const s = useBleStore.getState();
      const bpm = s.currentBPM > 0 ? s.currentBPM : undefined;
      const spo2 = s.currentSpO2 > 0 ? s.currentSpO2 : undefined;
      void this.displayForegroundNotification(
        event.peripheral,
        s.isRecordingPpg
          ? i18n.t("settings:ble.notification.recording", { count: s.recordingSampleCount })
          : undefined,
        bpm,
        spo2,
      );
    }
  }

  // Tách raw bytes thành các dòng hoàn chỉnh, buffer dòng chưa kết thúc (giới hạn kích thước chống tràn bộ nhớ)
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

  // Parse 1 dòng PPG: 6 cột (millis,red,ir,bpm,spo2,motion), 5 cột (firmware cũ, không có cờ cử động)
  // hoặc 3 cột legacy (millis,red,ir)
  private parsePpgLine(line: string): PpgSample | null {
    const cols = line.split(",");
    if (cols.length < 3) return null;

    const deviceMillis = parseInt(cols[0], 10);
    const red = parseInt(cols[1], 10);
    const ir = parseInt(cols[2], 10);

    if (!Number.isFinite(red) || !Number.isFinite(ir)) return null;

    const bpm = cols.length >= 5 ? parseInt(cols[3], 10) : null;
    const spo2 = cols.length >= 5 ? parseInt(cols[4], 10) : null;
    // Cờ cử động từ IMU của vòng tay (1 = đang cử động), firmware nRF52840 gửi kèm từng mẫu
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

  private handleDisconnect(event: BleDisconnectPeripheralEvent) {
    const store = useBleStore.getState();
    const knownDevice = store.knownDevice;
    const isKnownDevice =
      normalize(event.peripheral) === normalize(store.connectedDeviceId) ||
      normalize(event.peripheral) === normalize(knownDevice?.id);

    if (!isKnownDevice) {
      return;
    }

    this.stopBatteryPeriodicRead();
    if (store.isRecordingPpg) {
      ppgRecorder.cancelRecording(i18n.t("settings:ble.recording.interruptedDisconnected"));
    }
    if (store.isSpotChecking) {
      store.setIsSpotChecking(false);
    }
    this.lastBleWorkoutSteps = null;

    store.setConnectedDevice(null);
    store.resetHealthData();
    void this.clearEmergency();
    store.setNegotiatedMtu(null);
    this.ppgLineBuffer = "";
    this.livePpgSamples = [];
    this.pendingPpgSampleCount = 0;

    if (this.manualDisconnect || !knownDevice) {
      store.setStatus(knownDevice ? "disconnected" : "unpaired");
      return;
    }

    store.setStatus("reconnecting");
    void this.displayForegroundNotification(
      knownDevice.id,
      i18n.t("settings:ble.notification.lostReconnecting"),
    );
    this.scheduleReconnect(DIRECT_RECONNECT_DELAY_MS);
  }

  private scheduleReconnect(delayMs: number) {
    const store = useBleStore.getState();

    if (this.manualDisconnect || !store.knownDevice) {
      return;
    }

    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      void this.reconnectCycle();
    }, delayMs);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.reconnectScanTimer) {
      clearTimeout(this.reconnectScanTimer);
      this.reconnectScanTimer = null;
    }
    this.scanningForReconnect = false;
  }

  private async reconnectCycle() {
    const store = useBleStore.getState();
    const knownDevice = store.knownDevice;

    if (this.manualDisconnect || !knownDevice || store.connectedDeviceId) {
      return;
    }

    store.bumpReconnectAttempt();
    store.setStatus("reconnecting");

    try {
      await this.connectToDevice(knownDevice.id, {
        deviceName: knownDevice.name,
        reconnecting: true,
      });
      return;
    } catch {
      console.log("Direct reconnect thất bại, chuyển sang scan 30 giây.");
    }

    await this.scanForReconnect();
  }

  private async scanForReconnect() {
    const store = useBleStore.getState();
    const knownDevice = store.knownDevice;

    if (this.manualDisconnect || !knownDevice || this.scanningForReconnect) {
      return;
    }

    this.scanningForReconnect = true;
    store.setStatus("scanning");

    try {
      await BleManager.scan({
        serviceUUIDs: [],
        seconds: RECONNECT_SCAN_WINDOW_SECONDS,
        allowDuplicates: true,
        scanMode: 2,
      });
    } catch {
      store.setStatus("error", i18n.t("settings:ble.errors.reconnectScanFailed"));
      this.scanningForReconnect = false;
      this.scheduleReconnect(RECONNECT_SCAN_INTERVAL_MS);
      return;
    }

    this.reconnectScanTimer = setTimeout(
      () => {
        this.reconnectScanTimer = null;
        this.scanningForReconnect = false;
        const current = useBleStore.getState();

        if (
          !this.manualDisconnect &&
          current.knownDevice &&
          !current.connectedDeviceId
        ) {
          current.setStatus("reconnecting");
          this.scheduleReconnect(RECONNECT_SCAN_INTERVAL_MS);
        }
      },
      RECONNECT_SCAN_WINDOW_SECONDS * 1000 + 500,
    );
  }

  private async handleReconnectDiscovery(
    peripheral: BleDiscoverPeripheralEvent,
  ) {
    const store = useBleStore.getState();
    const knownDevice = store.knownDevice;

    if (
      !this.scanningForReconnect ||
      this.manualDisconnect ||
      !knownDevice ||
      store.connectedDeviceId ||
      !isTargetPeripheral(peripheral, knownDevice)
    ) {
      return;
    }

    this.scanningForReconnect = false;

    try {
      await BleManager.stopScan();
    } catch (error) {
      console.warn("Không thể dừng scan reconnect:", error);
    }

    await this.connectToDevice(peripheral.id, {
      deviceName: getPeripheralName(peripheral) ?? knownDevice.name,
      reconnecting: true,
    }).catch(() => {
      this.scheduleReconnect(RECONNECT_SCAN_INTERVAL_MS);
    });
  }

  private async createForegroundChannel() {
    return notifee.createChannel({
      id: HUY_WATCH_CHANNEL_ID,
      name: i18n.t("settings:ble.channelName"),
      importance: AndroidImportance.HIGH,
    });
  }

  private async displayForegroundNotification(
    deviceId: string,
    message?: string,
    bpm?: number,
    spo2?: number,
  ) {
    if (Platform.OS !== "android") {
      return;
    }

    const now = Date.now();
    const sdk =
      typeof Platform.Version === "string"
        ? parseInt(Platform.Version, 10)
        : (Platform.Version as number);

    // Cache permission & channel setup for 60s instead of hitting Android Native Bridge every 2s during PPG stream
    if (!this.foregroundChannelId || now - this.cachedFgsCheckedAt > 60_000) {
      await notifee.requestPermission();
      const btPerm = await requestBluetoothPermissions();
      let foregroundServiceTypes: AndroidForegroundServiceType[] | undefined;
      try {
        if (btPerm.ok && sdk >= 34) {
          const hasConnected = await PermissionsAndroid.check(
            "android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" as Permission,
          );
          if (hasConnected) {
            foregroundServiceTypes = [
              AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE,
            ];
          }
        }
      } catch (err) {
        if (__DEV__) console.warn("Error checking connected device permission:", err);
      }
      this.cachedFgsTypes = foregroundServiceTypes;
      this.foregroundChannelId = await this.createForegroundChannel();
      this.cachedFgsCheckedAt = now;
    }

    const foregroundServiceTypes = this.cachedFgsTypes;
    const channelId = this.foregroundChannelId;

    // Android 14+: service connectedDevice cần quyền Bluetooth; thiếu quyền mà vẫn bật thì hệ điều hành đánh sập app.
    const runAsForegroundService = sdk < 34 || foregroundServiceTypes !== undefined;
    const hasHealthData =
      typeof bpm === "number" &&
      bpm > 0 &&
      typeof spo2 === "number" &&
      spo2 > 0;

    await notifee.displayNotification({
      id: HUY_WATCH_NOTIFICATION_ID,
      title: hasHealthData
        ? i18n.t("settings:ble.notification.titleVitals", { bpm, spo2 })
        : i18n.t("settings:ble.notification.titleIdle"),
      body:
        message ??
        (hasHealthData
          ? i18n.t("settings:ble.notification.receiving", { deviceId })
          : i18n.t("settings:ble.notification.monitoring", { deviceId })),
      android: {
        channelId,
        asForegroundService: runAsForegroundService,
        ...(foregroundServiceTypes ? { foregroundServiceTypes } : {}),
        color: "#7ee0d4",
        ongoing: true,
        onlyAlertOnce: true,
        pressAction: {
          id: "default",
          launchActivity: "default",
        },
      },
    });
  }

  private async stopForegroundService() {
    if (Platform.OS !== "android") {
      return;
    }

    await notifee.stopForegroundService();
  }

  private parseEmergencyType(raw?: string): BleEmergencyType {
    if (!raw) return "EMERGENCY";
    const upper = raw.trim().toUpperCase();
    if (upper === "FALL" || upper === "SYNCOPE" || upper === "CARDIAC") {
      return upper;
    }
    return "EMERGENCY";
  }

  private async createEmergencyChannel() {
    return notifee.createChannel({
      id: HUY_WATCH_SOS_CHANNEL_ID,
      name: i18n.t("settings:ble.emergency.channelName", { defaultValue: "HuyWatch SOS Alert" }),
      importance: AndroidImportance.HIGH,
      vibration: true,
      vibrationPattern: [300, 500, 300, 500],
      sound: "default",
    });
  }

  private handleEmergencyLine(line: string) {
    const now = Date.now();
    if (this.lastEmergencyLine === line && now - this.lastEmergencyLineAt < 400) {
      // Deduplicate identical SOS line sent across both report and raw characteristics
      return;
    }
    this.lastEmergencyLine = line;
    this.lastEmergencyLineAt = now;

    console.log("[BLE-SOS]", line);
    const store = useBleStore.getState();

    if (line.startsWith("SOS:COUNTDOWN,")) {
      const seconds = parseInt(line.slice("SOS:COUNTDOWN,".length), 10);
      if (Number.isFinite(seconds)) {
        const type = store.emergencyType ?? "EMERGENCY";
        store.setEmergencyState({
          active: true,
          type,
          countdownSeconds: seconds,
          emergencyPayload: line,
        });
        void this.displayEmergencyNotification(line, seconds, type);
      }
      return;
    }

    if (line.startsWith("SOS:ALERT")) {
      const parts = line.split(",");
      const type = this.parseEmergencyType(parts[1]);
      store.setEmergencyState({
        active: true,
        type,
        emergencyPayload: line,
      });
      void this.displayEmergencyNotification(line, store.emergencyCountdownSeconds, type);
      return;
    }

    if (line.startsWith("SOS:CANCELLED")) {
      const parts = line.split(",");
      const reason = parts[1]?.trim();
      void this.clearEmergency();

      if (reason === "NO_WEAR") {
        void this.displayEmergencyInfoNotification(
          i18n.t("settings:ble.emergency.cancelledNoWear.title", { defaultValue: "Fall Alert Cancelled" }),
          i18n.t("settings:ble.emergency.cancelledNoWear.body", {
            defaultValue: "Watch was not worn snugly. Fall alert automatically cancelled.",
          }),
        );
      }
      return;
    }

    if (line.startsWith("SOS:CONFIRMED")) {
      const parts = line.split(",");
      const type = parts[1] ? this.parseEmergencyType(parts[1]) : (store.emergencyType ?? "EMERGENCY");
      store.setEmergencyState({
        active: true,
        type,
        countdownSeconds: null,
        emergencyPayload: line,
      });
      void this.displayEmergencyNotification(line, null, type, true);
      return;
    }
  }

  private async displayEmergencyNotification(
    message: string,
    countdown: number | null,
    type: BleEmergencyType,
    confirmed = false,
  ) {
    if (Platform.OS !== "android") return;

    try {
      await notifee.requestPermission();
      const channelId = await this.createEmergencyChannel();

      const typeLabel = i18n.t(`settings:ble.emergency.types.${type}`, { defaultValue: type });
      const title = i18n.t("settings:ble.emergency.title", {
        type: typeLabel,
        defaultValue: `ALERT: ${typeLabel}`,
      });

      let body: string;
      if (confirmed) {
        body = i18n.t("settings:ble.emergency.bodyConfirmed", { defaultValue: "EMERGENCY CONFIRMED!" });
      } else if (typeof countdown === "number") {
        body = i18n.t("settings:ble.emergency.bodyCountdown", {
          seconds: countdown,
          defaultValue: `Countdown: ${countdown}s remaining!`,
        });
      } else {
        body = message;
      }

      await notifee.displayNotification({
        id: HUY_WATCH_SOS_NOTIFICATION_ID,
        title,
        body,
        android: {
          channelId,
          color: "#DC2626",
          category: AndroidCategory.ALARM,
          importance: AndroidImportance.HIGH,
          ongoing: !confirmed,
          onlyAlertOnce: typeof countdown === "number" && countdown < 15,
          pressAction: {
            id: "default",
            launchActivity: "default",
          },
        },
      });
    } catch (err) {
      console.warn("Failed to display emergency notification:", err);
    }
  }

  private async displayEmergencyInfoNotification(title: string, body: string) {
    if (Platform.OS !== "android") return;

    try {
      await notifee.requestPermission();
      const channelId = await this.createEmergencyChannel();

      await notifee.displayNotification({
        id: HUY_WATCH_SOS_INFO_NOTIFICATION_ID,
        title,
        body,
        android: {
          channelId,
          color: "#F59E0B",
          importance: AndroidImportance.HIGH,
          onlyAlertOnce: false,
          pressAction: {
            id: "default",
            launchActivity: "default",
          },
        },
      });
    } catch (err) {
      console.warn("Failed to display emergency info notification:", err);
    }
  }
}

export const bleService = new HuyWatchBleService();
