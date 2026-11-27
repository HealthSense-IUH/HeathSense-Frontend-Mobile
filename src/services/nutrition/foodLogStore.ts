import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import type { FoodLogEntry, NutrientValue } from '@/types/nutrition';

export const DAILY_CALORIE_TARGET = 2000;
export const DAILY_SODIUM_LIMIT_MG = 2000;
export const DAILY_SODIUM_CAUTION_MG = 1500;

const storage = createMMKV({
  id: 'healthsense-food-log-storage',
});

function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStorageKey(): string {
  return `food_log:${getTodayDateKey()}`;
}

function readEntries(key: string): FoodLogEntry[] {
  try {
    const raw = storage.getString(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FoodLogEntry[]) : [];
  } catch {
    return [];
  }
}

function writeEntries(key: string, entries: FoodLogEntry[]) {
  try {
    storage.set(key, JSON.stringify(entries));
  } catch {}
}

export function extractNutrientsForLog(nutrients: NutrientValue[], factor = 1) {
  const pick = (code: string) => {
    const found = nutrients.find((n) => n.nutrientCode === code);
    return found ? Math.round(found.amount * factor * 10) / 10 : 0;
  };
  return {
    energyKcal: pick('energy'),
    proteinG: pick('protein'),
    carbohydrateG: pick('carbohydrate'),
    fatTotalG: pick('fat_total'),
    sodiumMg: pick('sodium'),
    potassiumMg: pick('potassium'),
    sugarsG: pick('sugars'),
  };
}

interface FoodLogState {
  storageKey: string;
  entries: FoodLogEntry[];
  syncToday: () => void;
  addEntry: (entry: Omit<FoodLogEntry, 'id' | 'loggedAt'>) => void;
  removeEntry: (id: string) => void;
  clearToday: () => void;
}

const initialKey = getStorageKey();

export const useFoodLogStore = create<FoodLogState>((set, get) => ({
  storageKey: initialKey,
  entries: readEntries(initialKey),

  syncToday: () => {
    const key = getStorageKey();
    if (key !== get().storageKey) {
      set({ storageKey: key, entries: readEntries(key) });
    }
  },

  addEntry: (entry) => {
    const key = getStorageKey();
    const current = key === get().storageKey ? get().entries : readEntries(key);
    const next: FoodLogEntry[] = [
      {
        ...entry,
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        loggedAt: Date.now(),
      },
      ...current,
    ];
    writeEntries(key, next);
    set({ storageKey: key, entries: next });
  },

  removeEntry: (id) => {
    const key = getStorageKey();
    const current = key === get().storageKey ? get().entries : readEntries(key);
    const next = current.filter((item) => item.id !== id);
    writeEntries(key, next);
    set({ storageKey: key, entries: next });
  },

  clearToday: () => {
    const key = getStorageKey();
    writeEntries(key, []);
    set({ storageKey: key, entries: [] });
  },
}));
