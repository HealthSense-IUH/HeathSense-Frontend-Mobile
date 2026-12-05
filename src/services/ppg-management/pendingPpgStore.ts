import { create } from "zustand";
import { Directory, File, Paths } from "expo-file-system";

export type PendingPpgUpload = {
  id: string;
  /** Tài khoản đã đo: chỉ được tải lên dưới đúng tài khoản này (máy có thể dùng chung). */
  ownerUserId: number;
  uri: string;
  fileName: string;
  sampleCount: number;
  recordedAt: number;
  attempts: number;
  lastError: string | null;
};

const RECORDINGS_DIR_NAME = "huywatch-recordings";

/** Bản đo chờ tải lên của đúng tài khoản đang đăng nhập; không đăng nhập thì không có bản nào. */
export function selectPendingForUser(
  items: PendingPpgUpload[],
  userId: number | null | undefined,
): PendingPpgUpload[] {
  if (userId == null) return [];
  return items.filter((item) => item.ownerUserId === userId);
}
const MANIFEST_FILE_NAME = "pending-uploads.json";

function getRecordingsDirectory(): Directory {
  const directory = new Directory(Paths.document, RECORDINGS_DIR_NAME);
  directory.create({ idempotent: true, intermediates: true });
  return directory;
}

function getManifestFile(): File {
  return new File(getRecordingsDirectory(), MANIFEST_FILE_NAME);
}

function readManifestFromDisk(): PendingPpgUpload[] {
  try {
    const manifestFile = getManifestFile();
    if (!manifestFile.exists) {
      return [];
    }
    const raw = manifestFile.textSync();
    if (!raw || !raw.trim()) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((item): item is PendingPpgUpload => {
      if (!item || typeof item.uri !== "string" || typeof item.fileName !== "string") {
        return false;
      }
      // Bản đo từ phiên bản cũ không ghi chủ sở hữu: không biết của ai nên không tải lên nữa.
      if (typeof item.ownerUserId !== "number") {
        return false;
      }
      try {
        return new File(item.uri).exists;
      } catch {
        return false;
      }
    });
  } catch (err) {
    console.warn("[PendingPpgStore] Không thể đọc danh sách bản đo chờ tải lên:", err);
    return [];
  }
}

function writeManifestToDisk(items: PendingPpgUpload[]): void {
  try {
    const manifestFile = getManifestFile();
    if (items.length === 0) {
      if (manifestFile.exists) {
        manifestFile.delete();
      }
      return;
    }
    manifestFile.create({ overwrite: true, intermediates: true });
    manifestFile.write(JSON.stringify(items));
  } catch (err) {
    console.warn("[PendingPpgStore] Không thể lưu danh sách bản đo chờ tải lên:", err);
  }
}

type PendingPpgState = {
  items: PendingPpgUpload[];
  hydrated: boolean;
  isRetrying: boolean;
  retryingFileName: string | null;
  hydrate: () => PendingPpgUpload[];
  enqueue: (recording: {
    uri: string;
    fileName: string;
    sampleCount: number;
    ownerUserId: number;
  }) => PendingPpgUpload;
  markFailed: (fileName: string, errorMessage: string) => void;
  remove: (fileName: string, options?: { deleteFile?: boolean }) => void;
  setRetrying: (fileName: string | null) => void;
};

export const usePendingPpgStore = create<PendingPpgState>((set, get) => ({
  items: [],
  hydrated: false,
  isRetrying: false,
  retryingFileName: null,

  hydrate: () => {
    const validItems = readManifestFromDisk();
    writeManifestToDisk(validItems);
    set({ items: validItems, hydrated: true });
    return validItems;
  },

  enqueue: ({ uri, fileName, sampleCount, ownerUserId }) => {
    const current = get().hydrated ? get().items : readManifestFromDisk();
    const existing = current.find((entry) => entry.fileName === fileName);
    const entry: PendingPpgUpload = existing
      ? { ...existing, uri, sampleCount, ownerUserId }
      : {
          id: fileName,
          ownerUserId,
          uri,
          fileName,
          sampleCount,
          recordedAt: Date.now(),
          attempts: 0,
          lastError: null,
        };
    const next = [entry, ...current.filter((item) => item.fileName !== fileName)];
    writeManifestToDisk(next);
    set({ items: next, hydrated: true });
    return entry;
  },

  markFailed: (fileName, errorMessage) => {
    const current = get().hydrated ? get().items : readManifestFromDisk();
    const next = current.map((item) =>
      item.fileName === fileName
        ? {
            ...item,
            attempts: item.attempts + 1,
            lastError: errorMessage,
          }
        : item,
    );
    writeManifestToDisk(next);
    set({ items: next, hydrated: true });
  },

  remove: (fileName, options) => {
    const current = get().hydrated ? get().items : readManifestFromDisk();
    const target = current.find((item) => item.fileName === fileName);
    const next = current.filter((item) => item.fileName !== fileName);
    writeManifestToDisk(next);
    if (options?.deleteFile && target?.uri) {
      try {
        const file = new File(target.uri);
        if (file.exists) {
          file.delete();
        }
      } catch {
        // Bỏ qua lỗi dọn file cục bộ
      }
    }
    set({ items: next, hydrated: true });
  },

  setRetrying: (fileName) => {
    set({
      isRetrying: fileName !== null,
      retryingFileName: fileName,
    });
  },
}));
