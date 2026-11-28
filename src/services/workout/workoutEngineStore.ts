import { create } from 'zustand';
import { createMMKV } from 'react-native-mmkv';
import {
  Exercise,
  WorkoutTargetType,
  WorkoutSession,
  GpsCoordinate,
} from './workoutTypes';
import { useWorkoutCatalogStore } from './workoutCatalogStore';
import { useBleStore } from '@/services/ble-management/bleStore';
import { encodePolyline } from '@/utils/polylineEncoder';
import i18n from '@/i18n';
import {
  EMPTY_HR_ZONE_SECONDS,
  HrZoneSeconds,
  computeMaxHeartRate,
  evaluateHeartRateZone,
  getTotalHrZoneSeconds,
} from './heartRateZones';

const runtimeStorage = createMMKV({
  id: 'healthsense-workout-storage',
});

const ACTIVE_RUNTIME_STORAGE_KEY = 'workout_active_runtime_v1';
const MAX_RESTORE_AGE_MS = 6 * 60 * 60 * 1000; // 6 giờ

interface PersistedWorkoutRuntime {
  status: 'ACTIVE' | 'PAUSED' | 'IDLE';
  exercise: Exercise | null;
  targetType: WorkoutTargetType;
  targetValue: number;
  pauseOnTarget: boolean;
  hasAutoPausedForTarget: boolean;
  elapsedSeconds: number;
  currentCalories: number;
  totalCalories: number;
  currentHeartRate: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  hrZoneSeconds: HrZoneSeconds;
  currentDistanceKm: number;
  currentSpeedKmh: number;
  currentSteps: number;
  currentCadenceSpm: number;
  currentSet: number;
  completedSets: number;
  userWeightKg: number;
  userHeightCm: number;
  userAge: number;
  userGender: 'MALE' | 'FEMALE';
  startedAt: number | null;
  lastTickAt: number;
  lastWorkoutEndedAt: number | null;
}

const savePersistedRuntime = (snapshot: PersistedWorkoutRuntime) => {
  try {
    runtimeStorage.set(ACTIVE_RUNTIME_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {}
};

const loadPersistedRuntime = (): PersistedWorkoutRuntime | null => {
  try {
    const raw = runtimeStorage.getString(ACTIVE_RUNTIME_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedWorkoutRuntime;
  } catch {
    return null;
  }
};

// Decouple bleService to avoid require cycle (bleService <-> workoutEngineStore)
const sendBleWorkoutCommand = (cmd: string) => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { bleService } = require('@/services/ble-management/bleService');
    if (bleService && typeof bleService.sendCommand === 'function') {
      void bleService.sendCommand(cmd).catch(() => {});
    }
  } catch {}
};

export type WorkoutRuntimeStatus =
  | 'IDLE'
  | 'READY'
  | 'COUNTDOWN'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED';

export interface UserFitnessProfile {
  weightKg?: number;
  heightCm?: number;
  age?: number;
  gender?: 'MALE' | 'FEMALE';
}

interface WorkoutEngineState {
  status: WorkoutRuntimeStatus;
  exercise: Exercise | null;
  targetType: WorkoutTargetType;
  targetValue: number;
  countdownValue: number;

  // Real-time metrics
  elapsedSeconds: number;
  currentCalories: number; // Active burned calories (kcal)
  totalCalories: number;   // Active + BMR (Total energy expenditure)
  currentHeartRate: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  hrZoneSeconds: HrZoneSeconds;
  currentDistanceKm: number;
  currentSpeedKmh: number;
  currentSteps: number;
  currentCadenceSpm: number;
  gpsTrack: GpsCoordinate[];

  // Sets & Rest metrics (For gym / calisthenics)
  currentSet: number;
  completedSets: number;
  isResting: boolean;
  restSecondsLeft: number;

  isScreenLocked: boolean;
  pauseOnTarget: boolean;
  hasAutoPausedForTarget: boolean;
  lastBleStepSyncAt: number;
  userWeightKg: number;
  userHeightCm: number;
  userAge: number;
  userGender: 'MALE' | 'FEMALE';
  startedAt: number | null;
  endedAt: number | null;
  lastCompletedSession: WorkoutSession | null;
  lastWorkoutEndedAt: number | null;
  /** True khi đồng hồ vẫn gửi gói W:... (đang ở MODE_WORKOUT) dù app đang IDLE */
  watchWorkoutDetected: boolean;
  hasRehydrated: boolean;

  // Actions
  setupWorkout: (
    exercise: Exercise,
    targetType?: WorkoutTargetType,
    targetValue?: number,
    profileOrWeight?: UserFitnessProfile | number,
    pauseOnTarget?: boolean
  ) => void;
  setTarget: (targetType: WorkoutTargetType, targetValue: number) => void;
  setPauseOnTarget: (pause: boolean) => void;
  startCountdown: () => void;
  startActiveWorkout: (sendStartBleCmd?: boolean) => void;
  pauseWorkout: () => void;
  resumeWorkout: () => void;
  finishWorkout: () => WorkoutSession | null;
  resetWorkout: () => void;
  clearCooldown: () => void;
  setWatchWorkoutDetected: (active: boolean) => void;
  stopWatchWorkout: () => void;
  persistRuntimeSnapshot: () => void;
  rehydrateWorkoutState: () => void;
  toggleScreenLock: () => void;
  completeSetAndRest: (restDurationSec?: number) => void;
  skipRest: () => void;
  markBleStepSourceActive: () => void;
  updateGpsLocation: (coord: Omit<GpsCoordinate, 'timestamp'>) => void;
  addSteps: (
    steps: number,
    derivedSpeedKmh?: number,
    cadenceSpm?: number,
    customStrideKm?: number
  ) => void;
}

// Timer handles maintained outside store state to avoid serialization issues
let workoutIntervalTimer: ReturnType<typeof setInterval> | null = null;
let countdownIntervalTimer: ReturnType<typeof setInterval> | null = null;
let restIntervalTimer: ReturnType<typeof setInterval> | null = null;
let heartRateSamples: number[] = [];
let lastMovementTimestamp = 0;

export const useWorkoutEngineStore = create<WorkoutEngineState>((set, get) => ({
  status: 'IDLE',
  exercise: null,
  targetType: 'NONE',
  targetValue: 0,
  countdownValue: 3,

  elapsedSeconds: 0,
  currentCalories: 0,
  totalCalories: 0,
  currentHeartRate: 0,
  avgHeartRate: undefined,
  maxHeartRate: undefined,
  hrZoneSeconds: [...EMPTY_HR_ZONE_SECONDS] as HrZoneSeconds,
  currentDistanceKm: 0,
  currentSpeedKmh: 0,
  currentSteps: 0,
  currentCadenceSpm: 0,
  gpsTrack: [],

  currentSet: 1,
  completedSets: 0,
  isResting: false,
  restSecondsLeft: 0,

  isScreenLocked: false,
  pauseOnTarget: false,
  hasAutoPausedForTarget: false,
  lastBleStepSyncAt: 0,
  userWeightKg: 65,
  userHeightCm: 170,
  userAge: 25,
  userGender: 'MALE',
  startedAt: null,
  endedAt: null,
  lastCompletedSession: null,
  lastWorkoutEndedAt: null,
  watchWorkoutDetected: false,
  hasRehydrated: false,

  setupWorkout: (
    exercise,
    targetType = 'NONE',
    targetValue = 0,
    profileOrWeight?: UserFitnessProfile | number,
    pauseOnTarget = false
  ) => {
    // Clear any previous running timers
    if (workoutIntervalTimer) clearInterval(workoutIntervalTimer);
    if (countdownIntervalTimer) clearInterval(countdownIntervalTimer);
    if (restIntervalTimer) clearInterval(restIntervalTimer);

    heartRateSamples = [];
    lastMovementTimestamp = 0;

    const isWeightNum = typeof profileOrWeight === 'number';
    const weight = isWeightNum
      ? profileOrWeight
      : profileOrWeight?.weightKg || get().userWeightKg || 65;
    const height =
      !isWeightNum && profileOrWeight?.heightCm
        ? profileOrWeight.heightCm
        : get().userHeightCm || 170;
    const age =
      !isWeightNum && profileOrWeight?.age
        ? profileOrWeight.age
        : get().userAge || 25;
    const gender =
      !isWeightNum && profileOrWeight?.gender
        ? profileOrWeight.gender
        : get().userGender || 'MALE';

    const resolvedTargetType = targetType || exercise.defaultTargetType || 'NONE';
    let resolvedTargetValue = targetValue || 0;
    if (!resolvedTargetValue && exercise.defaultTargetValue) {
      resolvedTargetValue =
        resolvedTargetType === 'TIME'
          ? exercise.defaultTargetValue * 60
          : exercise.defaultTargetValue;
    }

    set({
      status: 'READY',
      exercise,
      targetType: resolvedTargetType,
      targetValue: resolvedTargetValue,
      pauseOnTarget,
      userWeightKg: weight,
      userHeightCm: height,
      userAge: age,
      userGender: gender,
      countdownValue: 3,
      elapsedSeconds: 0,
      currentCalories: 0,
      totalCalories: 0,
      currentHeartRate: 0,
      avgHeartRate: undefined,
      maxHeartRate: undefined,
      hrZoneSeconds: [...EMPTY_HR_ZONE_SECONDS] as HrZoneSeconds,
      currentDistanceKm: 0,
      currentSpeedKmh: 0,
      currentSteps: 0,
      currentCadenceSpm: 0,
      gpsTrack: [],
      currentSet: 1,
      completedSets: 0,
      isResting: false,
      restSecondsLeft: 0,
      isScreenLocked: false,
      hasAutoPausedForTarget: false,
      lastBleStepSyncAt: 0,
      startedAt: null,
      endedAt: null,
      lastCompletedSession: null,
      lastWorkoutEndedAt: null, // Reset cooldown timer when a new workout is started
    });
  },

  setTarget: (targetType, targetValue) => {
    set({ targetType, targetValue });
  },

  setPauseOnTarget: (pause) => {
    set({ pauseOnTarget: pause });
  },

  startCountdown: () => {
    if (countdownIntervalTimer) clearInterval(countdownIntervalTimer);

    set({ status: 'COUNTDOWN', countdownValue: 3 });

    let count = 3;
    countdownIntervalTimer = setInterval(() => {
      count -= 1;
      if (count > 0) {
        set({ countdownValue: count });
      } else {
        if (countdownIntervalTimer) clearInterval(countdownIntervalTimer);
        get().startActiveWorkout();
      }
    }, 1000);
  },

  startActiveWorkout: (sendStartBleCmd = true) => {
    if (workoutIntervalTimer) clearInterval(workoutIntervalTimer);

    const now = Date.now();
    set({
      status: 'ACTIVE',
      startedAt: get().startedAt || now,
      watchWorkoutDetected: false,
    });
    get().persistRuntimeSnapshot();

    // Chỉ gửi CMD:WORKOUT_START khi bắt đầu buổi tập mới (tránh reset bước chân lúc Resume)
    if (sendStartBleCmd) {
      sendBleWorkoutCommand('CMD:WORKOUT_START');
    }

    workoutIntervalTimer = setInterval(() => {
      const {
        elapsedSeconds,
        exercise,
        userWeightKg,
        userHeightCm,
        userAge,
        userGender,
        currentCalories: prevActiveCalories,
        currentDistanceKm,
      } = get();
      const nextSeconds = elapsedSeconds + 1;

      // 1. Nhận nhịp tim thời gian thực từ BLE Wearable Sensor
      const currentBPM = useBleStore.getState().currentBPM;
      let activeBurnRatePerSec = 0;

      if (currentBPM >= 50) {
        heartRateSamples.push(currentBPM);
        // Công thức Keytel et al. (2005) chuẩn y học thể thao
        // kcal/phút chuyển đổi sang kcal/giây (/ 60)
        // Lưu ý: mẫu số 4.184 * 60 = 251.04
        if (userGender === 'FEMALE') {
          activeBurnRatePerSec =
            (-20.4022 + 0.4472 * currentBPM - 0.1263 * userWeightKg + 0.074 * userAge) /
            251.04;
        } else {
          activeBurnRatePerSec =
            (-55.0969 + 0.6309 * currentBPM + 0.1988 * userWeightKg + 0.2017 * userAge) /
            251.04;
        }
        // Giới hạn biên độ an toàn sinh học (0.005 kcal/s ~ 18 kcal/h, tối đa 0.6 kcal/s)
        activeBurnRatePerSec = Math.max(0.005, Math.min(activeBurnRatePerSec, 0.6));
      } else {
        // Fallback: ACSM 2011 METs (Khi chưa kết nối hoặc không có nhịp tim)
        // Calo/giây = (MET * Weight) / 3600
        const met = exercise?.met || 4.0;
        activeBurnRatePerSec = (met * userWeightKg) / 3600;
      }

      const nextActiveCalories = prevActiveCalories + activeBurnRatePerSec;

      // 2. Chuyển hóa cơ bản BMR theo giây (Công thức chuẩn Mifflin-St Jeor)
      const bmrDaily =
        userGender === 'FEMALE'
          ? 10 * userWeightKg + 6.25 * userHeightCm - 5 * userAge - 161
          : 10 * userWeightKg + 6.25 * userHeightCm - 5 * userAge + 5;
      const bmrPerSec = bmrDaily / 86400;
      const nextTotalCalories = nextActiveCalories + bmrPerSec * nextSeconds;

      // 3. Thống kê nhịp tim & tích lũy thời gian theo vùng nhịp tim (Z1–Z5)
      let avgHeartRate: number | undefined;
      let maxHeartRate: number | undefined;
      if (heartRateSamples.length > 0) {
        avgHeartRate = Math.round(
          heartRateSamples.reduce((sum, h) => sum + h, 0) / heartRateSamples.length
        );
        maxHeartRate = Math.max(...heartRateSamples);
      }

      const prevZones = get().hrZoneSeconds;
      let nextHrZoneSeconds = prevZones;
      if (currentBPM >= 40) {
        const evalZone = evaluateHeartRateZone(currentBPM, userAge);
        const updated: HrZoneSeconds = [
          prevZones[0],
          prevZones[1],
          prevZones[2],
          prevZones[3],
          prevZones[4],
        ];
        updated[evalZone.zone - 1] += 1;
        nextHrZoneSeconds = updated;
      }

      // Speed & Cadence decay: If user hasn't moved in > 2.5s, decay speed to 0 and reset cadence
      const nowMs = Date.now();
      const existingSpeed = get().currentSpeedKmh;
      let finalSpeed = existingSpeed;
      let finalCadence = get().currentCadenceSpm;

      if (lastMovementTimestamp > 0 && nowMs - lastMovementTimestamp > 2500) {
        // Stopped moving
        finalSpeed = existingSpeed > 0.8 ? Math.round((existingSpeed * 0.5) * 10) / 10 : 0;
        finalCadence = 0;
      } else if (existingSpeed === 0 && currentDistanceKm > 0.01) {
        const avgSessionSpeed = nextSeconds > 0 ? currentDistanceKm / (nextSeconds / 3600) : 0;
        if (avgSessionSpeed > 0.5) {
          finalSpeed = Math.round(avgSessionSpeed * 10) / 10;
        }
      }

      set({
        elapsedSeconds: nextSeconds,
        currentCalories: Math.round(nextActiveCalories * 10) / 10,
        totalCalories: Math.round(nextTotalCalories * 10) / 10,
        currentHeartRate: currentBPM > 0 ? currentBPM : 0,
        avgHeartRate,
        maxHeartRate,
        hrZoneSeconds: nextHrZoneSeconds,
        currentSpeedKmh: finalSpeed,
        currentCadenceSpm: finalCadence,
      });

      // Lưu snapshot vào MMKV mỗi 5 giây để không mất trạng thái khi đóng/mở lại app
      if (nextSeconds % 5 === 0) {
        get().persistRuntimeSnapshot();
      }

      // Check target goal completion for automatic pause ONCE if requested (avoid infinite pause after Resume)
      const { pauseOnTarget, hasAutoPausedForTarget, targetType, targetValue } = get();
      if (pauseOnTarget && !hasAutoPausedForTarget && targetType !== 'NONE' && targetValue > 0) {
        let reached = false;
        if (targetType === 'TIME' && nextSeconds >= targetValue) reached = true;
        if (targetType === 'CALORIES' && nextActiveCalories >= targetValue) reached = true;
        if (targetType === 'DISTANCE' && currentDistanceKm >= targetValue) reached = true;
        if (reached) {
          set({ hasAutoPausedForTarget: true });
          get().pauseWorkout();
        }
      }
    }, 1000);
  },

  pauseWorkout: () => {
    if (workoutIntervalTimer) {
      clearInterval(workoutIntervalTimer);
      workoutIntervalTimer = null;
    }
    if (restIntervalTimer) {
      clearInterval(restIntervalTimer);
      restIntervalTimer = null;
    }
    set({ status: 'PAUSED' });
    get().persistRuntimeSnapshot();
    sendBleWorkoutCommand('CMD:WORKOUT_PAUSE');
  },

  resumeWorkout: () => {
    get().startActiveWorkout(false);
    sendBleWorkoutCommand('CMD:WORKOUT_RESUME');
  },

  finishWorkout: () => {
    if (workoutIntervalTimer) {
      clearInterval(workoutIntervalTimer);
      workoutIntervalTimer = null;
    }
    if (restIntervalTimer) {
      clearInterval(restIntervalTimer);
      restIntervalTimer = null;
    }
    sendBleWorkoutCommand('CMD:WORKOUT_STOP');

    const {
      exercise,
      startedAt,
      elapsedSeconds,
      currentCalories,
      totalCalories,
      currentDistanceKm,
      currentSpeedKmh,
      currentSteps,
      completedSets,
      targetType,
      targetValue,
      gpsTrack,
      avgHeartRate,
      maxHeartRate,
      hrZoneSeconds,
      userAge,
    } = get();

    if (!exercise) return null;

    const endedAt = Date.now();
    const activeCal = Math.max(Math.round(currentCalories), 1);
    const totCal = Math.max(Math.round(totalCalories), activeCal);

    const calculatedAvgSpeed =
      elapsedSeconds > 0 && currentDistanceKm > 0
        ? Math.round((currentDistanceKm / (elapsedSeconds / 3600)) * 10) / 10
        : currentSpeedKmh;

    const session: WorkoutSession = {
      id: `session_${Date.now()}`,
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      category: exercise.category,
      trackingType: exercise.trackingType,
      iconName: exercise.iconName,
      startedAt: startedAt || endedAt - elapsedSeconds * 1000,
      endedAt,
      durationSeconds: Math.max(elapsedSeconds, 1),
      caloriesBurned: activeCal,
      totalCalories: totCal,
      distanceKm: currentDistanceKm > 0 ? Math.round(currentDistanceKm * 100) / 100 : undefined,
      avgSpeedKmh: calculatedAvgSpeed > 0 ? calculatedAvgSpeed : undefined,
      totalSteps: currentSteps > 0 ? currentSteps : undefined,
      completedSets: completedSets > 0 ? completedSets : undefined,
      targetType,
      targetValue,
      gpsTrack: gpsTrack.length > 0 ? gpsTrack : undefined,
      encodedPolyline: gpsTrack.length > 0 ? encodePolyline(gpsTrack) : undefined,
      isHeartRateMonitored: heartRateSamples.length > 0,
      avgHeartRate,
      maxHeartRate,
      hrZoneSeconds: getTotalHrZoneSeconds(hrZoneSeconds) > 0 ? hrZoneSeconds : undefined,
      maxHrUsed: getTotalHrZoneSeconds(hrZoneSeconds) > 0 ? computeMaxHeartRate(userAge) : undefined,
    };

    // Auto-save to workout history storage
    useWorkoutCatalogStore.getState().saveSession(session);

    set({
      status: 'COMPLETED',
      endedAt,
      lastWorkoutEndedAt: endedAt, // Starts 10-minute cardiac stabilization cooldown
      lastCompletedSession: session,
      watchWorkoutDetected: false,
    });
    get().persistRuntimeSnapshot();

    return session;
  },

  resetWorkout: () => {
    const prevStatus = get().status;
    if (workoutIntervalTimer) {
      clearInterval(workoutIntervalTimer);
      workoutIntervalTimer = null;
    }
    if (countdownIntervalTimer) {
      clearInterval(countdownIntervalTimer);
      countdownIntervalTimer = null;
    }
    if (restIntervalTimer) {
      clearInterval(restIntervalTimer);
      restIntervalTimer = null;
    }
    lastMovementTimestamp = 0;

    // Nếu thoát giữa chừng khi vòng tay đang ở MODE_WORKOUT -> gửi STOP để tắt LED tiết kiệm pin
    if (prevStatus === 'ACTIVE' || prevStatus === 'PAUSED' || prevStatus === 'COUNTDOWN') {
      sendBleWorkoutCommand('CMD:WORKOUT_STOP');
    }

    // Note: lastWorkoutEndedAt is preserved so the 10-minute cooldown
    // remains active even after leaving the workout summary screen.
    set({
      status: 'IDLE',
      exercise: null,
      elapsedSeconds: 0,
      currentCalories: 0,
      totalCalories: 0,
      currentHeartRate: 0,
      avgHeartRate: undefined,
      maxHeartRate: undefined,
      hrZoneSeconds: [...EMPTY_HR_ZONE_SECONDS] as HrZoneSeconds,
      currentDistanceKm: 0,
      currentSpeedKmh: 0,
      currentSteps: 0,
      currentCadenceSpm: 0,
      gpsTrack: [],
      currentSet: 1,
      completedSets: 0,
      isResting: false,
      restSecondsLeft: 0,
      isScreenLocked: false,
      hasAutoPausedForTarget: false,
      lastBleStepSyncAt: 0,
      startedAt: null,
      endedAt: null,
      watchWorkoutDetected: false,
    });
    get().persistRuntimeSnapshot();
  },

  clearCooldown: () => {
    set({ lastWorkoutEndedAt: null });
    get().persistRuntimeSnapshot();
  },

  setWatchWorkoutDetected: (active: boolean) => {
    if (get().watchWorkoutDetected !== active) {
      set({ watchWorkoutDetected: active });
    }
  },

  stopWatchWorkout: () => {
    sendBleWorkoutCommand('CMD:WORKOUT_STOP');
    const now = Date.now();
    set({
      watchWorkoutDetected: false,
      lastWorkoutEndedAt: now,
    });
    get().persistRuntimeSnapshot();
  },

  persistRuntimeSnapshot: () => {
    const s = get();
    const persistedStatus: 'ACTIVE' | 'PAUSED' | 'IDLE' =
      s.status === 'ACTIVE' || s.status === 'PAUSED' ? s.status : 'IDLE';
    savePersistedRuntime({
      status: persistedStatus,
      exercise: persistedStatus === 'IDLE' ? null : s.exercise,
      targetType: s.targetType,
      targetValue: s.targetValue,
      pauseOnTarget: s.pauseOnTarget,
      hasAutoPausedForTarget: s.hasAutoPausedForTarget,
      elapsedSeconds: s.elapsedSeconds,
      currentCalories: s.currentCalories,
      totalCalories: s.totalCalories,
      currentHeartRate: s.currentHeartRate,
      avgHeartRate: s.avgHeartRate,
      maxHeartRate: s.maxHeartRate,
      hrZoneSeconds: s.hrZoneSeconds,
      currentDistanceKm: s.currentDistanceKm,
      currentSpeedKmh: s.currentSpeedKmh,
      currentSteps: s.currentSteps,
      currentCadenceSpm: s.currentCadenceSpm,
      currentSet: s.currentSet,
      completedSets: s.completedSets,
      userWeightKg: s.userWeightKg,
      userHeightCm: s.userHeightCm,
      userAge: s.userAge,
      userGender: s.userGender,
      startedAt: s.startedAt,
      lastTickAt: Date.now(),
      lastWorkoutEndedAt: s.lastWorkoutEndedAt,
    });
  },

  rehydrateWorkoutState: () => {
    if (get().hasRehydrated) return;
    set({ hasRehydrated: true });
    const saved = loadPersistedRuntime();
    if (!saved) return;

    const now = Date.now();
    const validCooldown =
      saved.lastWorkoutEndedAt && now - saved.lastWorkoutEndedAt < AFIB_POST_WORKOUT_COOLDOWN_MS
        ? saved.lastWorkoutEndedAt
        : null;

    if (
      (saved.status === 'ACTIVE' || saved.status === 'PAUSED') &&
      saved.exercise &&
      now - saved.lastTickAt < MAX_RESTORE_AGE_MS
    ) {
      const extraSec =
        saved.status === 'ACTIVE'
          ? Math.max(0, Math.floor((now - saved.lastTickAt) / 1000))
          : 0;
      const met = saved.exercise.met || 4.0;
      const extraActiveCal = extraSec > 0 ? (met * (saved.userWeightKg || 65) * extraSec) / 3600 : 0;
      const nextActiveCal = Math.round(((saved.currentCalories || 0) + extraActiveCal) * 10) / 10;
      const nextTotalCal = Math.round(((saved.totalCalories || 0) + extraActiveCal) * 10) / 10;

      if (saved.avgHeartRate && saved.avgHeartRate > 0) {
        heartRateSamples = [saved.avgHeartRate];
      }

      set({
        status: saved.status,
        exercise: saved.exercise,
        targetType: saved.targetType || 'NONE',
        targetValue: saved.targetValue || 0,
        pauseOnTarget: Boolean(saved.pauseOnTarget),
        hasAutoPausedForTarget: Boolean(saved.hasAutoPausedForTarget),
        elapsedSeconds: (saved.elapsedSeconds || 0) + extraSec,
        currentCalories: nextActiveCal,
        totalCalories: Math.max(nextTotalCal, nextActiveCal),
        currentHeartRate: saved.currentHeartRate || 0,
        avgHeartRate: saved.avgHeartRate,
        maxHeartRate: saved.maxHeartRate,
        hrZoneSeconds:
          Array.isArray(saved.hrZoneSeconds) && saved.hrZoneSeconds.length === 5
            ? (saved.hrZoneSeconds as HrZoneSeconds)
            : ([...EMPTY_HR_ZONE_SECONDS] as HrZoneSeconds),
        currentDistanceKm: saved.currentDistanceKm || 0,
        currentSpeedKmh: saved.currentSpeedKmh || 0,
        currentSteps: saved.currentSteps || 0,
        currentCadenceSpm: saved.currentCadenceSpm || 0,
        currentSet: saved.currentSet || 1,
        completedSets: saved.completedSets || 0,
        userWeightKg: saved.userWeightKg || 65,
        userHeightCm: saved.userHeightCm || 170,
        userAge: saved.userAge || 25,
        userGender: saved.userGender || 'MALE',
        startedAt: saved.startedAt || now,
        lastWorkoutEndedAt: validCooldown,
      });

      if (saved.status === 'ACTIVE') {
        // Khôi phục bộ đếm mà không gửi lại CMD:WORKOUT_START (tránh reset bước chân trên đồng hồ)
        get().startActiveWorkout(false);
      }
      return;
    }

    if (validCooldown) {
      set({ lastWorkoutEndedAt: validCooldown });
    }
  },

  toggleScreenLock: () => {
    set((state) => ({ isScreenLocked: !state.isScreenLocked }));
  },

  markBleStepSourceActive: () => {
    set({ lastBleStepSyncAt: Date.now() });
  },

  completeSetAndRest: (restDurationSec = 30) => {
    if (get().status !== 'ACTIVE') return;
    if (restIntervalTimer) {
      clearInterval(restIntervalTimer);
      restIntervalTimer = null;
    }

    const { completedSets, currentSet, pauseOnTarget, hasAutoPausedForTarget, targetType, targetValue } = get();
    const nextCompletedSets = completedSets + 1;
    const nextCurrentSet = currentSet + 1;

    // Kiểm tra đạt mục tiêu số hiệp (nếu người dùng bật tạm dừng khi đạt mục tiêu)
    if (
      pauseOnTarget &&
      !hasAutoPausedForTarget &&
      targetType === 'SETS' &&
      targetValue > 0 &&
      nextCompletedSets >= targetValue
    ) {
      set({
        completedSets: nextCompletedSets,
        currentSet: nextCurrentSet,
        isResting: false,
        restSecondsLeft: 0,
        hasAutoPausedForTarget: true,
      });
      get().pauseWorkout();
      return;
    }

    set({
      completedSets: nextCompletedSets,
      currentSet: nextCurrentSet,
      isResting: restDurationSec > 0,
      restSecondsLeft: Math.max(0, restDurationSec),
    });

    if (restDurationSec <= 0) return;

    restIntervalTimer = setInterval(() => {
      const { restSecondsLeft } = get();
      if (restSecondsLeft <= 1) {
        if (restIntervalTimer) {
          clearInterval(restIntervalTimer);
          restIntervalTimer = null;
        }
        set({ isResting: false, restSecondsLeft: 0 });
      } else {
        set({ restSecondsLeft: restSecondsLeft - 1 });
      }
    }, 1000);
  },

  skipRest: () => {
    if (restIntervalTimer) {
      clearInterval(restIntervalTimer);
      restIntervalTimer = null;
    }
    set({ isResting: false, restSecondsLeft: 0 });
  },

  updateGpsLocation: (coord) => {
    if (get().status !== 'ACTIVE') return;
    const timestamp = Date.now();
    const newCoord: GpsCoordinate = { ...coord, timestamp };

    const { gpsTrack, currentDistanceKm } = get();

    if (gpsTrack.length === 0) {
      set({ gpsTrack: [newCoord] });
      return;
    }

    const prevCoord = gpsTrack[gpsTrack.length - 1];

    // Haversine formula to calculate delta distance in km
    const R = 6371; // Earth radius in km
    const dLat = ((newCoord.latitude - prevCoord.latitude) * Math.PI) / 180;
    const dLon = ((newCoord.longitude - prevCoord.longitude) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((prevCoord.latitude * Math.PI) / 180) *
        Math.cos((newCoord.latitude * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const deltaKm = R * c;

    // Filter out GPS jump noise (> 100 km/h)
    if (deltaKm > 0.001 && deltaKm < 0.1) {
      const nextDistance = currentDistanceKm + deltaKm;

      // 1. Tính tốc độ tức thời từ GPS speed (m/s) hoặc từ deltaKm / deltaHours
      let speedKmh = 0;
      if (typeof coord.speed === 'number' && coord.speed >= 0.3) {
        speedKmh = Math.round(coord.speed * 3.6 * 10) / 10;
      } else {
        const deltaHours = Math.max((timestamp - prevCoord.timestamp) / 3600000, 0.0001);
        speedKmh = Math.round((deltaKm / deltaHours) * 10) / 10;
      }
      if (speedKmh > 45) speedKmh = get().currentSpeedKmh;

      lastMovementTimestamp = Date.now();

      // 2. Tự động đồng bộ số bước chân theo quãng đường di chuyển thực tế (phòng trường hợp pedometer của điện thoại chưa nhạy)
      const { currentSteps, userHeightCm, userGender, elapsedSeconds } = get();
      const currentCadence = elapsedSeconds > 2 ? Math.round((currentSteps / elapsedSeconds) * 60) : 0;
      const strideM = getDynamicStrideLengthMeters(userHeightCm, userGender, currentCadence);
      const estimatedSteps = Math.round((nextDistance * 1000) / Math.max(strideM, 0.45));
      const nextSteps = Math.max(currentSteps, estimatedSteps);

      set({
        gpsTrack: [...gpsTrack, newCoord],
        // Giữ nguyên độ chính xác thực tế, không round 2 chữ số ở store tránh mất tích lũy quãng đường nhỏ
        currentDistanceKm: nextDistance,
        currentSpeedKmh: speedKmh > 0 ? speedKmh : get().currentSpeedKmh,
        currentSteps: nextSteps,
      });
    }
  },

  addSteps: (steps, derivedSpeedKmh, cadenceSpm, customStrideKm) => {
    if (steps <= 0 || get().status !== 'ACTIVE') return;
    const {
      exercise,
      userHeightCm,
      userGender,
      elapsedSeconds,
      currentSteps,
      currentDistanceKm,
    } = get();
    const nextSteps = currentSteps + steps;

    // Tính cadence (spm)
    const effectiveCadence =
      cadenceSpm && cadenceSpm > 0
        ? cadenceSpm
        : elapsedSeconds > 2
        ? Math.round((nextSteps / elapsedSeconds) * 60)
        : 100;

    const strideKm =
      customStrideKm && customStrideKm > 0
        ? customStrideKm
        : getDynamicStrideLengthKm(userHeightCm, userGender, effectiveCadence);

    const stepDeltaDistanceKm = steps * strideKm;
    const stepEstimatedDistanceKm = nextSteps * strideKm;

    let nextDistanceKm = currentDistanceKm;
    const isIndoor = exercise?.trackingType === 'INDOOR_STEP';
    const isOutdoor = exercise?.trackingType === 'DISTANCE_GPS';

    if (isIndoor) {
      nextDistanceKm = currentDistanceKm + stepDeltaDistanceKm;
    } else if (isOutdoor) {
      // Sensor Fusion: Khi mới tập hoặc GPS chưa tích lũy đủ,
      // dùng max giữa quãng đường GPS và quãng đường ước lượng từ bước chân để không bị đơ 0.00 km
      nextDistanceKm = Math.max(currentDistanceKm + stepDeltaDistanceKm * 0.95, stepEstimatedDistanceKm);
    } else {
      nextDistanceKm = currentDistanceKm + stepDeltaDistanceKm;
    }

    // Tốc độ di chuyển tức thời (km/h)
    let speedKmh = derivedSpeedKmh && derivedSpeedKmh > 0 ? derivedSpeedKmh : get().currentSpeedKmh;
    if (speedKmh <= 0 && effectiveCadence > 0) {
      const speedMs = (strideKm * 1000) * (effectiveCadence / 60);
      speedKmh = Math.round(speedMs * 3.6 * 10) / 10;
    }

    lastMovementTimestamp = Date.now();

    set({
      currentSteps: nextSteps,
      currentDistanceKm: nextDistanceKm,
      currentSpeedKmh: speedKmh,
      currentCadenceSpm: effectiveCadence,
    });
  },
}));

/**
 * Tính chiều dài sải chân động (Dynamic Stride Length) dựa trên chiều cao, giới tính
 * và nhịp bước chân (Cadence - SPM).
 * Sải chân kéo dài tự nhiên khi tốc độ và nhịp bước tăng (từ đi bộ đến chạy nước rút).
 */
export function getDynamicStrideLengthMeters(
  heightCm: number = 170,
  gender: 'MALE' | 'FEMALE' = 'MALE',
  cadenceSpm: number = 0
): number {
  const baseRatio = gender === 'FEMALE' ? 0.413 : 0.415;
  const baseStrideM = (heightCm * baseRatio) / 100;

  if (cadenceSpm <= 0) {
    return Math.round(baseStrideM * 100) / 100;
  }

  // Điều chỉnh hệ số sải chân theo nhịp bước
  let cadenceFactor = 1.0;
  if (cadenceSpm < 120) {
    // Đi bộ chậm / bình thường
    cadenceFactor = 0.95;
  } else if (cadenceSpm < 145) {
    // Đi bộ nhanh
    cadenceFactor = 1.02;
  } else if (cadenceSpm < 165) {
    // Chạy chậm / Jogging nhẹ
    cadenceFactor = 1.15;
  } else if (cadenceSpm < 180) {
    // Chạy bền (Pace thông thường trên máy)
    cadenceFactor = 1.25;
  } else {
    // Chạy nước rút (Sprint)
    cadenceFactor = 1.35;
  }

  return Math.round(baseStrideM * cadenceFactor * 100) / 100;
}

export function getDynamicStrideLengthKm(
  heightCm: number = 170,
  gender: 'MALE' | 'FEMALE' = 'MALE',
  cadenceSpm: number = 0
): number {
  return getDynamicStrideLengthMeters(heightCm, gender, cadenceSpm) / 1000;
}

/**
 * 10-minute cardiac stabilization window post-exercise (600,000 ms).
 * Essential to avoid false positive AFib alerts caused by post-exercise sinus recovery
 * and sympathetic nervous system reactivation.
 */
export const AFIB_POST_WORKOUT_COOLDOWN_MS = 10 * 60 * 1000;

export interface AFibScreeningAvailability {
  canScreen: boolean;
  reason?: 'WORKOUT_IN_PROGRESS' | 'COOLDOWN_ACTIVE';
  remainingSeconds: number;
  formattedRemainingTime: string;
  /** Tiêu đề/nội dung giải thích lý do chặn đo, đã dịch theo ngôn ngữ đang chọn (chỉ có khi canScreen = false). */
  reasonTitle?: string;
  reasonMessage?: string;
}

/**
 * Calculates current AFib screening availability based on workout status
 * and post-exercise 10-minute stabilization cooldown.
 */
export const getAFibScreeningAvailability = (): AFibScreeningAvailability => {
  const { status, lastWorkoutEndedAt, watchWorkoutDetected } = useWorkoutEngineStore.getState();

  // 1. In workout (app or watch): strictly blocked until workout is stopped
  if (
    status === 'COUNTDOWN' ||
    status === 'ACTIVE' ||
    status === 'PAUSED' ||
    watchWorkoutDetected
  ) {
    return {
      canScreen: false,
      reason: 'WORKOUT_IN_PROGRESS',
      remainingSeconds: 0,
      formattedRemainingTime: '00:00',
      reasonTitle: i18n.t('workout:afib.workoutInProgress.title'),
      reasonMessage: i18n.t('workout:afib.workoutInProgress.message'),
    };
  }

  // 2. 10-minute post-exercise recovery window (warning only — user may still choose to proceed)
  if (lastWorkoutEndedAt) {
    const elapsedMs = Date.now() - lastWorkoutEndedAt;
    if (elapsedMs < AFIB_POST_WORKOUT_COOLDOWN_MS) {
      const remainingSeconds = Math.ceil((AFIB_POST_WORKOUT_COOLDOWN_MS - elapsedMs) / 1000);
      const minutes = Math.floor(remainingSeconds / 60);
      const seconds = remainingSeconds % 60;
      const formattedRemainingTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
      return {
        canScreen: true,
        reason: 'COOLDOWN_ACTIVE',
        remainingSeconds,
        formattedRemainingTime,
        reasonTitle: i18n.t('workout:afib.cooldown.title'),
        reasonMessage: i18n.t('workout:afib.cooldown.message', { time: formattedRemainingTime }),
      };
    }
  }

  // 3. Fully available
  return {
    canScreen: true,
    remainingSeconds: 0,
    formattedRemainingTime: '00:00',
  };
};
