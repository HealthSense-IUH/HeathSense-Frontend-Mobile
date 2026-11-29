import { HuyWatchAdapter } from "./huyWatchAdapter";
import { StandardHrmAdapter } from "./standardHrmAdapter";
import type {
  WearableAdapter,
  WearableAdapterId,
  WearableScanCandidate,
} from "./wearableAdapter";

const ADAPTERS: readonly WearableAdapter[] = [
  new HuyWatchAdapter(),
  new StandardHrmAdapter(),
];

export const getWearableAdapterById = (
  adapterId?: WearableAdapterId | null,
): WearableAdapter | null => {
  if (!adapterId) return null;
  return ADAPTERS.find((adapter) => adapter.id === adapterId) ?? null;
};

/** Nhận diện thiết bị có được bất kỳ adapter nào hỗ trợ hay không trong lúc quét BLE. */
export const matchDiscoveryAdapter = (
  peripheral: WearableScanCandidate,
): WearableAdapter | null => {
  return ADAPTERS.find((adapter) => adapter.matchesDiscovery(peripheral)) ?? null;
};

/** Chọn adapter phù hợp nhất dựa trên danh sách GATT Service UUID sau khi retrieveServices(). */
export const resolveAdapterForServices = (
  serviceUuids: string[],
  preferredAdapterId?: WearableAdapterId | null,
): WearableAdapter => {
  const byServices = ADAPTERS.find((adapter) => adapter.matchesServices(serviceUuids));
  if (byServices) {
    return byServices;
  }
  const preferred = getWearableAdapterById(preferredAdapterId);
  if (preferred) {
    return preferred;
  }
  return ADAPTERS[0];
};
