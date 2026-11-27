export type HrZoneId = 1 | 2 | 3 | 4 | 5;

export type HrZoneSeconds = [number, number, number, number, number];

export interface HrZoneMeta {
  id: HrZoneId;
  code: `Z${HrZoneId}`;
  minPct: number;
  maxPct: number;
  color: string;
  softBg: string;
  borderColor: string;
  textColor: string;
  labelKey: `hrZones.names.z${HrZoneId}`;
  rangeLabel: string;
}

export const HR_ZONES_META: readonly HrZoneMeta[] = [
  {
    id: 1,
    code: 'Z1',
    minPct: 0,
    maxPct: 60,
    color: '#94A3B8',
    softBg: '#F1F5F9',
    borderColor: '#CBD5E1',
    textColor: '#475569',
    labelKey: 'hrZones.names.z1',
    rangeLabel: '<60%',
  },
  {
    id: 2,
    code: 'Z2',
    minPct: 60,
    maxPct: 70,
    color: '#22C55E',
    softBg: '#DCFCE7',
    borderColor: '#86EFAC',
    textColor: '#15803D',
    labelKey: 'hrZones.names.z2',
    rangeLabel: '60–70%',
  },
  {
    id: 3,
    code: 'Z3',
    minPct: 70,
    maxPct: 80,
    color: '#0EA5E9',
    softBg: '#E0F2FE',
    borderColor: '#7DD3FC',
    textColor: '#0369A1',
    labelKey: 'hrZones.names.z3',
    rangeLabel: '70–80%',
  },
  {
    id: 4,
    code: 'Z4',
    minPct: 80,
    maxPct: 90,
    color: '#F59E0B',
    softBg: '#FEF3C7',
    borderColor: '#FCD34D',
    textColor: '#B45309',
    labelKey: 'hrZones.names.z4',
    rangeLabel: '80–90%',
  },
  {
    id: 5,
    code: 'Z5',
    minPct: 90,
    maxPct: 100,
    color: '#EF4444',
    softBg: '#FEE2E2',
    borderColor: '#FCA5A5',
    textColor: '#B91C1C',
    labelKey: 'hrZones.names.z5',
    rangeLabel: '≥90%',
  },
] as const;

export const EMPTY_HR_ZONE_SECONDS: HrZoneSeconds = [0, 0, 0, 0, 0];

/**
 * Fox formula (220 - age), clamped to realistic clinical limits [120, 210].
 * Defaults to age 35 (185 bpm) when user age is not configured.
 */
export function computeMaxHeartRate(age?: number): number {
  const validAge = typeof age === 'number' && Number.isFinite(age) && age >= 10 && age <= 100 ? age : 35;
  return Math.max(120, Math.min(210, Math.round(220 - validAge)));
}

export interface HeartRateZoneEvaluation {
  zone: HrZoneId;
  meta: HrZoneMeta;
  percentMax: number;
  maxHr: number;
  safeUpperBpm: number;
  isHighAlert: boolean;
}

export function evaluateHeartRateZone(bpm: number, age?: number): HeartRateZoneEvaluation {
  const maxHr = computeMaxHeartRate(age);
  const safeUpperBpm = Math.round(maxHr * 0.9);
  const percentMax = Math.max(0, Math.round((bpm / maxHr) * 100));

  let zone: HrZoneId = 1;
  if (percentMax >= 90) zone = 5;
  else if (percentMax >= 80) zone = 4;
  else if (percentMax >= 70) zone = 3;
  else if (percentMax >= 60) zone = 2;

  return {
    zone,
    meta: HR_ZONES_META[zone - 1],
    percentMax,
    maxHr,
    safeUpperBpm,
    isHighAlert: zone === 5,
  };
}

export function getTotalHrZoneSeconds(zones?: HrZoneSeconds): number {
  if (!zones || zones.length !== 5) return 0;
  return zones.reduce((acc, s) => acc + Math.max(0, s || 0), 0);
}

export function formatHrZoneDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
