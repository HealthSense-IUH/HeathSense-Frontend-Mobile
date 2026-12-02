import React from 'react';
import { View, Text, Modal, Pressable, Switch } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { WheelPicker } from '@/components/ui/WheelPicker';
import type { WorkoutTargetType } from '@/services/workout/workoutTypes';
import {
  WHOLE_KM_DATA,
  DECIMAL_KM_DATA,
  CALORIE_DATA,
  HOURS_DATA,
  MINUTES_DATA,
  SECONDS_DATA,
  SETS_DATA,
  getAvailableTargetOptions,
  type TargetValuesState,
} from './preWorkoutHelpers';

interface TargetWheelSelectorProps {
  variant: 'gps' | 'standard';
  targetType: WorkoutTargetType;
  values: TargetValuesState;
  onChangeWholeKm: (val: number) => void;
  onChangeDecimalKm: (val: number) => void;
  onChangeCalorie: (val: number) => void;
  onChangeHours: (val: number) => void;
  onChangeMinutes: (val: number) => void;
  onChangeSeconds: (val: number) => void;
  onChangeSets: (val: number) => void;
}

function DistanceWheelPicker({
  isGps,
  wholeKm,
  decimalKm,
  decimalSeparator,
  onChangeWholeKm,
  onChangeDecimalKm,
}: {
  isGps: boolean;
  wholeKm: number;
  decimalKm: number;
  decimalSeparator: string;
  onChangeWholeKm: (val: number) => void;
  onChangeDecimalKm: (val: number) => void;
}) {
  return (
    <View className={`items-center justify-center w-full py-1 ${isGps ? '' : 'my-auto'}`}>
      <View className="flex-row items-center justify-center">
        <WheelPicker
          data={WHOLE_KM_DATA}
          selectedValue={wholeKm}
          onValueChange={onChangeWholeKm}
          itemHeight={46}
          width={64}
          fontSize={34}
        />
        <Text className="text-3xl font-extrabold text-slate-900 mx-2 -mt-1">
          {decimalSeparator}
        </Text>
        <WheelPicker
          data={DECIMAL_KM_DATA}
          selectedValue={decimalKm}
          onValueChange={onChangeDecimalKm}
          itemHeight={46}
          width={64}
          fontSize={34}
        />
        <Text
          className={
            isGps
              ? 'text-base font-bold text-slate-900 ml-4'
              : 'text-sm font-semibold text-slate-700 ml-2'
          }
        >
          km
        </Text>
      </View>
    </View>
  );
}

function TimeWheelPicker({
  isGps,
  hours,
  minutes,
  seconds,
  onChangeHours,
  onChangeMinutes,
  onChangeSeconds,
}: {
  isGps: boolean;
  hours: number;
  minutes: number;
  seconds: number;
  onChangeHours: (val: number) => void;
  onChangeMinutes: (val: number) => void;
  onChangeSeconds: (val: number) => void;
}) {
  const colWidth = isGps ? 64 : 68;
  return (
    <View className={`flex-row items-center justify-center w-full ${isGps ? 'py-1' : 'my-auto'}`}>
      <WheelPicker
        data={HOURS_DATA}
        selectedValue={hours}
        onValueChange={onChangeHours}
        itemHeight={46}
        width={colWidth}
        fontSize={32}
      />
      <Text className="text-2xl font-bold text-slate-900 mx-1">:</Text>
      <WheelPicker
        data={MINUTES_DATA}
        selectedValue={minutes}
        onValueChange={onChangeMinutes}
        itemHeight={46}
        width={colWidth}
        fontSize={32}
      />
      <Text className="text-2xl font-bold text-slate-900 mx-1">:</Text>
      <WheelPicker
        data={SECONDS_DATA}
        selectedValue={seconds}
        onValueChange={onChangeSeconds}
        itemHeight={46}
        width={colWidth}
        fontSize={32}
      />
    </View>
  );
}

function NoTargetHint({ isGps, hint }: { isGps: boolean; hint: string }) {
  const wrapperClass = isGps
    ? 'items-center justify-center py-4 px-6'
    : 'items-center justify-center px-6 my-auto';
  const textSizeClass = isGps ? 'text-sm' : 'text-xs';

  return (
    <View className={wrapperClass}>
      <Text className={`text-slate-400 font-normal text-center leading-relaxed ${textSizeClass}`}>
        {hint}
      </Text>
    </View>
  );
}

function CalorieWheelPicker({
  isGps,
  value,
  onChange,
}: {
  isGps: boolean;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <View className={`items-center justify-center w-full ${isGps ? 'py-1' : 'my-auto'}`}>
      <WheelPicker
        data={CALORIE_DATA}
        selectedValue={value}
        onValueChange={onChange}
        itemHeight={46}
        unit="kcal"
        width={isGps ? 180 : 200}
        fontSize={36}
      />
    </View>
  );
}

export function TargetWheelSelector({
  variant,
  targetType,
  values,
  onChangeWholeKm,
  onChangeDecimalKm,
  onChangeCalorie,
  onChangeHours,
  onChangeMinutes,
  onChangeSeconds,
  onChangeSets,
}: TargetWheelSelectorProps) {
  const { t } = useTranslation('workout');
  const isGps = variant === 'gps';

  switch (targetType) {
    case 'NONE':
      return <NoTargetHint isGps={isGps} hint={t('preWorkout.noTargetHint')} />;
    case 'DISTANCE':
      return (
        <DistanceWheelPicker
          isGps={isGps}
          wholeKm={values.wholeKm}
          decimalKm={values.decimalKm}
          decimalSeparator={t('common.decimalSeparator')}
          onChangeWholeKm={onChangeWholeKm}
          onChangeDecimalKm={onChangeDecimalKm}
        />
      );
    case 'TIME':
      return (
        <TimeWheelPicker
          isGps={isGps}
          hours={values.hours}
          minutes={values.minutes}
          seconds={values.seconds}
          onChangeHours={onChangeHours}
          onChangeMinutes={onChangeMinutes}
          onChangeSeconds={onChangeSeconds}
        />
      );
    case 'CALORIES':
      return (
        <CalorieWheelPicker
          isGps={isGps}
          value={values.calorieValue}
          onChange={onChangeCalorie}
        />
      );
    default:
      return (
        <View className="items-center justify-center w-full my-auto">
          <WheelPicker
            data={SETS_DATA}
            selectedValue={values.setsValue}
            onValueChange={onChangeSets}
            itemHeight={46}
            unit={t('preWorkout.setsUnit')}
            width={180}
            fontSize={36}
          />
        </View>
      );
  }
}

interface PauseOnTargetToggleProps {
  value: boolean;
  onChange: (next: boolean) => void;
  compact?: boolean;
}

export function PauseOnTargetToggle({ value, onChange, compact = false }: PauseOnTargetToggleProps) {
  const { t } = useTranslation('workout');
  return (
    <Pressable
      onPress={() => onChange(!value)}
      className={`flex-row items-center justify-between border-t border-slate-100 active:opacity-75 ${
        compact ? 'pt-3 mt-1' : 'pt-4'
      }`}
    >
      <Text className="text-sm font-medium text-slate-800">{t('preWorkout.pauseOnTarget')}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#CBD5E1', true: '#10B981' }}
        thumbColor="#FFFFFF"
      />
    </Pressable>
  );
}

interface TargetSelectionModalProps {
  visible: boolean;
  bottomInset: number;
  selectedTarget: WorkoutTargetType;
  canUseDistance: boolean;
  isSetsSport: boolean;
  onSelect: (target: WorkoutTargetType) => void;
  onClose: () => void;
}

export function TargetSelectionModal({
  visible,
  bottomInset,
  selectedTarget,
  canUseDistance,
  isSetsSport,
  onSelect,
  onClose,
}: TargetSelectionModalProps) {
  const { t } = useTranslation('workout');
  const options = getAvailableTargetOptions(canUseDistance, isSetsSport);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        className="flex-1 bg-black/40 justify-end px-4"
        style={{ paddingBottom: Math.max(bottomInset, 16) + 24 }}
        onPress={onClose}
      >
        <Pressable
          className="bg-white rounded-3xl p-5 shadow-2xl border border-slate-100"
          onPress={(e) => e.stopPropagation()}
        >
          {options.map((opt, idx) => {
            const isSelected = selectedTarget === opt.type;
            const isLast = idx === options.length - 1;
            return (
              <Pressable
                key={opt.type}
                onPress={() => {
                  onSelect(opt.type);
                  onClose();
                }}
                className={`flex-row items-center justify-between py-3.5 px-3 active:bg-slate-50 ${
                  isLast ? '' : 'border-b border-slate-100'
                }`}
              >
                <Text
                  className={`text-base ${
                    isSelected ? 'text-emerald-600 font-bold' : 'text-slate-800 font-medium'
                  }`}
                >
                  {t(opt.labelKey)}
                </Text>
                {isSelected && <Check color="#10B981" size={20} strokeWidth={2.6} />}
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
