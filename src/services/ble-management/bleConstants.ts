export const HUY_WATCH_DEVICE_NAME = "HealthSense";
export const HEALTHSENSE_DEVICE_NAME_PATTERN = /^HealthSense_V[12]_[0-9A-F]{4}$/i;
export const isHealthSenseDeviceName = (name?: string | null): boolean =>
  Boolean(name && HEALTHSENSE_DEVICE_NAME_PATTERN.test(name.trim()));
export const HUY_WATCH_SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
export const HUY_WATCH_CHARACTERISTIC_UUID =
  "beb5483e-36e1-4688-b7f5-ea07361b26a8";
export const HUY_WATCH_WRITE_CHARACTERISTIC_UUID =
  "beb5483e-36e1-4688-b7f5-ea07361b26a9";
export const HUY_WATCH_REPORT_CHARACTERISTIC_UUID =
  "beb5483e-36e1-4688-b7f5-ea07361b26aa";

export const BLE_SOS_COMMAND_CANCEL = "CMD:CANCEL_SOS";
export const BLE_SOS_COMMAND_TEST = "CMD:TEST_SOS";
export const BLE_SOS_PREFIX = "SOS:";

export const BATTERY_SERVICE_UUID = "180f";
export const BATTERY_LEVEL_CHARACTERISTIC_UUID = "2a19";
export const STANDARD_HRM_SERVICE_UUID = "180d";
export const STANDARD_HRM_CHARACTERISTIC_UUID = "2a37";
export const BATTERY_READ_INTERVAL_MS = 5 * 60 * 1000;

export const HUY_WATCH_NOTIFICATION_ID = "huywatch_service";
export const HUY_WATCH_CHANNEL_ID = "huywatch-health-channel";
export const HUY_WATCH_SOS_NOTIFICATION_ID = "huywatch_sos_alert";
export const HUY_WATCH_SOS_CHANNEL_ID = "huywatch-sos-channel";
export const HUY_WATCH_SOS_INFO_NOTIFICATION_ID = "huywatch_sos_info";

export const NOTIFICATION_UPDATE_INTERVAL_MS = 5000;
export const STORE_HEALTH_UPDATE_INTERVAL_MS = 250;
export const REQUESTED_BLE_MTU = 512;
export const DIRECT_RECONNECT_DELAY_MS = 5000;
export const RECONNECT_SCAN_INTERVAL_MS = 60000;
export const RECONNECT_SCAN_WINDOW_SECONDS = 30;
export const DIRECT_CONNECT_TIMEOUT_MS = 12000;

