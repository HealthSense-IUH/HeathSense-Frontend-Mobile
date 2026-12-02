import type { TFunction } from 'i18next';
import type { WheelPickerItem } from '@/components/ui/WheelPicker';
import type { WorkoutTargetType } from '@/services/workout/workoutTypes';

export const WHOLE_KM_DATA: WheelPickerItem[] = Array.from({ length: 100 }, (_, i) => ({
  label: String(i),
  value: i,
}));

export const DECIMAL_KM_DATA: WheelPickerItem[] = Array.from({ length: 100 }, (_, i) => ({
  label: i.toString().padStart(2, '0'),
  value: i,
}));

export const CALORIE_DATA: WheelPickerItem[] = Array.from({ length: 1951 }, (_, i) => {
  const val = 50 + i;
  return { label: String(val), value: val };
});

export const HOURS_DATA: WheelPickerItem[] = Array.from({ length: 24 }, (_, i) => ({
  label: i.toString().padStart(2, '0'),
  value: i,
}));

export const MINUTES_DATA: WheelPickerItem[] = Array.from({ length: 60 }, (_, i) => ({
  label: i.toString().padStart(2, '0'),
  value: i,
}));

export const SECONDS_DATA: WheelPickerItem[] = Array.from({ length: 60 }, (_, i) => ({
  label: i.toString().padStart(2, '0'),
  value: i,
}));

export const SETS_DATA: WheelPickerItem[] = Array.from({ length: 20 }, (_, i) => ({
  label: String(i + 1),
  value: i + 1,
}));

export function getTargetDropdownLabel(
  targetType: WorkoutTargetType,
  t: TFunction<'workout'>
): string {
  switch (targetType) {
    case 'DISTANCE':
      return t('preWorkout.target.distance');
    case 'TIME':
      return t('preWorkout.target.time');
    case 'CALORIES':
      return t('preWorkout.target.calories');
    case 'SETS':
      return t('preWorkout.target.sets');
    case 'NONE':
    default:
      return t('preWorkout.target.none');
  }
}

export interface TargetValuesState {
  wholeKm: number;
  decimalKm: number;
  calorieValue: number;
  hours: number;
  minutes: number;
  seconds: number;
  setsValue: number;
}

export function computeTargetFinalValue(
  targetType: WorkoutTargetType,
  values: TargetValuesState
): number {
  switch (targetType) {
    case 'DISTANCE':
      return values.wholeKm + values.decimalKm / 100;
    case 'TIME':
      return values.hours * 3600 + values.minutes * 60 + values.seconds;
    case 'CALORIES':
      return values.calorieValue;
    case 'SETS':
      return values.setsValue;
    default:
      return 0;
  }
}

export interface TargetOptionItem {
  type: WorkoutTargetType;
  labelKey:
    | 'preWorkout.target.none'
    | 'preWorkout.target.distance'
    | 'preWorkout.target.sets'
    | 'preWorkout.target.time'
    | 'preWorkout.target.calories';
}

export function getAvailableTargetOptions(
  canUseDistance: boolean,
  isSetsSport: boolean
): TargetOptionItem[] {
  const options: TargetOptionItem[] = [{ type: 'NONE', labelKey: 'preWorkout.target.none' }];
  if (canUseDistance) {
    options.push({ type: 'DISTANCE', labelKey: 'preWorkout.target.distance' });
  }
  if (isSetsSport) {
    options.push({ type: 'SETS', labelKey: 'preWorkout.target.sets' });
  }
  options.push(
    { type: 'TIME', labelKey: 'preWorkout.target.time' },
    { type: 'CALORIES', labelKey: 'preWorkout.target.calories' }
  );
  return options;
}
