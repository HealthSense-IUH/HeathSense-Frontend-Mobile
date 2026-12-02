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
  DIRECT_CONNECT_TIMEOUT_MS,
  DIRECT_RECONNECT_DELAY_MS,
  HUY_WATCH_CHANNEL_ID,
  HUY_WATCH_DEVICE_NAME,
  HUY_WATCH_NOTIFICATION_ID,
  HUY_WATCH_SOS_CHANNEL_ID,
  HUY_WATCH_SOS_INFO_NOTIFICATION_ID,
  HUY_WATCH_SOS_NOTIFICATION_ID,
  isHealthSenseDeviceName,
  NOTIFICATION_UPDATE_INTERVAL_MS,
  RECONNECT_SCAN_INTERVAL_MS,
  RECONNECT_SCAN_WINDOW_SECONDS,
  REQUESTED_BLE_MTU,
  STORE_HEALTH_UPDATE_INTERVAL_MS,
} from "./bleConstants";
import {
  resolveAdapterForServices,
} from "./adapters/adapterRegistry";
import type {
  WearableAdapter,
  WearablePacketEvent,
} from "./adapters/wearableAdapter";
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

const getPeripheralName = (peripheral: BleDiscoverPeripheralEvent) =>
  peripheral.name || peripheral.advertising?.localName || null;

const isTargetPeripheral = (
  peripheral: BleDiscoverPeripheralEvent,
  knownDevice: KnownBleDevice | null,
) => {
  const hasValidName =
    isHealthSenseDeviceName(peripheral.name) ||
    isHealthSenseDeviceName(peripheral.advertising?.localName);
  if (!hasValidName) {
    return false;
  }

  const deviceName = getPeripheralName(peripheral);
  if (knownDevice?.id) {
    return (
      normalize(peripheral.id) === normalize(knownDevice.id) ||
      (Boolean(knownDevice.name) && normalize(deviceName) === normalize(knownDevice.name))
    );
  }
  return true;
};

const extractServiceUuids = (peripheralInfo: unknown): string[] => {
  if (!peripheralInfo || typeof peripheralInfo !== "object") {
    return [];
  }
  const info = peripheralInfo as {
    services?: { uuid?: string }[];
    characteristics?: { service?: string }[];
  };
  const uuids = new Set<string>();
  for (const svc of info.services ?? []) {
    if (svc?.uuid) uuids.add(svc.uuid);
  }
  for (const ch of info.characteristics ?? []) {
    if (ch?.service) uuids.add(ch.service);
  }
  return Array.from(uuids);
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
  private activeAdapter: WearableAdapter | null = null;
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

      const peripheralInfo = await BleManager.retrieveServices(id);
      const serviceUuids = extractServiceUuids(peripheralInfo);
      const adapter = resolveAdapterForServices(
        serviceUuids,
        store.knownDevice?.adapterId,
      );
      adapter.resetState();
      this.activeAdapter = adapter;

      await adapter.getNotifyCharacteristics().reduce<Promise<void>>(
        (chain, spec) =>
          chain.then(() => {
            const startPromise = BleManager.startNotification(
              id,
              spec.serviceUuid,
              spec.characteristicUuid,
            );
            return spec.optional
              ? startPromise.catch((err) => {
                  console.warn(
                    `[${adapter.id}] Không thể đăng ký notify optional ${spec.characteristicUuid}:`,
                    err,
                  );
                })
              : startPromise;
          }),
        Promise.resolve(),
      );

      const knownDevice: KnownBleDevice = {
        id,
        name: options.deviceName ?? (adapter.id === "huywatch" ? HUY_WATCH_DEVICE_NAME : adapter.displayName),
        adapterId: adapter.id,
        connectedAt: Date.now(),
      };

      if (options.persistDevice !== false) {
        bleStorage.setKnownDevice(knownDevice);
        store.setKnownDevice(knownDevice);
      }

      store.setConnectedDevice(id);
      store.setActiveAdapter(adapter.id, adapter.capabilities);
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

    const encoded = this.activeAdapter?.encodeCommand?.(command);
    if (!encoded) {
      throw new Error(
        `Thiết bị hiện tại (${this.activeAdapter?.displayName ?? "unknown"}) không hỗ trợ lệnh điều khiển ${command}.`,
      );
    }

    try {
      await BleManager.write(
        deviceId,
        encoded.serviceUuid,
        encoded.characteristicUuid,
        encoded.bytes,
        encoded.maxByteSize ?? 32,
      );
      console.log(`[BLE-TX:${this.activeAdapter?.id}] Đã gửi lệnh: ${command}`);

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

    this.activeAdapter?.resetState();
    this.activeAdapter = null;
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
    const adapter = this.activeAdapter;

    if (
      !adapter ||
      normalize(event.peripheral) !== normalize(store.connectedDeviceId) ||
      !adapter.handlesCharacteristic(event.service, event.characteristic)
    ) {
      return;
    }

    const packetEvents = adapter.parseNotification(
      event.service,
      event.characteristic,
      event.value,
    );
    if (packetEvents.length === 0) {
      return;
    }

    const now = Date.now();
    for (const packet of packetEvents) {
      this.dispatchAdapterEvent(packet, now);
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

  private dispatchAdapterEvent(packet: WearablePacketEvent, now: number) {
    const store = useBleStore.getState();

    switch (packet.kind) {
      case "sos":
        this.handleEmergencyLine(packet.line);
        return;

      case "ackWorkoutStop":
        useWorkoutEngineStore.getState().setWatchWorkoutDetected(false);
        return;

      case "deviceCommand": {
        console.log("[BLE-CMD]", packet.line);
        if (packet.line.includes("MOTION") || packet.line.includes("NOT_WEARING")) {
          if (store.isRecordingPpg) {
            const reason = packet.line.includes("MOTION")
              ? i18n.t("settings:ble.recording.interruptedMotion")
              : i18n.t("settings:ble.recording.interruptedRemoved");
            ppgRecorder.cancelRecording(reason);
          }
          if (packet.line.includes("NOT_WEARING") && store.isSpotChecking) {
            store.setIsSpotChecking(false);
          }
        }
        return;
      }

      case "vitals":
        store.setHealthData({
          bpm: packet.bpm,
          spo2: packet.spo2,
          receivedAt: now,
        });
        return;

      case "phase1Report":
        if (packet.bpm !== undefined && packet.spo2 !== undefined) {
          store.setHealthData({ bpm: packet.bpm, spo2: packet.spo2, receivedAt: now });
        }
        if (store.isRecordingPpg) {
          void ppgRecorder.stopExportAndUpload().catch((err) => {
            console.warn("Lỗi tự động xuất CSV & upload PPG khi hoàn tất Pha 1:", err);
          });
        }
        return;

      case "phase2Report":
        if (packet.bpm !== undefined && packet.spo2 !== undefined) {
          store.setHealthData({ bpm: packet.bpm, spo2: packet.spo2, receivedAt: now });
        }
        console.log("[BLE-Report] Đã nhận báo cáo Pha 2 (Chỉ cập nhật chỉ số, không lưu file PPG).");
        return;

      case "workout": {
        if (packet.bpm !== undefined) {
          store.setHealthData({ bpm: packet.bpm, receivedAt: now });
        }
        if (packet.steps !== undefined) {
          const workoutEngine = useWorkoutEngineStore.getState();
          if (workoutEngine.status === "ACTIVE") {
            workoutEngine.markBleStepSourceActive();
            if (this.lastBleWorkoutSteps === null || packet.steps < this.lastBleWorkoutSteps) {
              this.lastBleWorkoutSteps = packet.steps;
            } else {
              const delta = packet.steps - this.lastBleWorkoutSteps;
              if (delta > 0) {
                workoutEngine.addSteps(delta);
              }
              this.lastBleWorkoutSteps = packet.steps;
            }
          } else if (workoutEngine.status === "IDLE" || workoutEngine.status === "COMPLETED") {
            this.lastBleWorkoutSteps = null;
            workoutEngine.setWatchWorkoutDetected(true);
          }
        }
        return;
      }

      case "resync": {
        if (packet.bpm !== undefined) {
          store.setHealthData({ bpm: packet.bpm, receivedAt: now });
        }
        if (packet.steps !== undefined) {
          const workoutEngine = useWorkoutEngineStore.getState();
          if (this.lastBleWorkoutSteps === null) {
            this.lastBleWorkoutSteps = packet.steps;
          } else {
            const delta = packet.steps - this.lastBleWorkoutSteps;
            if (delta > 0) {
              workoutEngine.addSteps(delta);
            }
            this.lastBleWorkoutSteps = packet.steps;
          }
        }
        return;
      }

      case "ppg": {
        const ppgSamples = packet.samples;
        if (ppgSamples.length === 0) return;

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
        return;
      }
    }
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
    this.activeAdapter?.resetState();
    this.activeAdapter = null;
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
