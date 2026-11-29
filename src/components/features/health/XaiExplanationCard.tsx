import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, Sparkles } from 'lucide-react-native';
import type { HrvFeatures, XaiBaseModel, XaiExplanation } from '@/types/health-records';

const shadow = { boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)' };

const FEATURE_META: Record<string, { labelKey: string; unit: string; decimals: number }> = {
  PPG_AC: { labelKey: 'recordDetail.xai.features.PPG_AC', unit: '', decimals: 3 },
  RMSSD: { labelKey: 'recordDetail.xai.features.RMSSD', unit: 'ms', decimals: 1 },
  SDNN: { labelKey: 'recordDetail.xai.features.SDNN', unit: 'ms', decimals: 1 },
  SD1: { labelKey: 'recordDetail.xai.features.SD1', unit: 'ms', decimals: 1 },
  SD2: { labelKey: 'recordDetail.xai.features.SD2', unit: 'ms', decimals: 1 },
  SampEn: { labelKey: 'recordDetail.xai.features.SampEn', unit: '', decimals: 2 },
  pNN50: { labelKey: 'recordDetail.xai.features.pNN50', unit: '%', decimals: 1 },
  NN50: { labelKey: 'recordDetail.xai.features.NN50', unit: '', decimals: 0 },
  HR_mean: { labelKey: 'recordDetail.xai.features.HR_mean', unit: 'BPM', decimals: 0 },
  Mean_NN: { labelKey: 'recordDetail.xai.features.Mean_NN', unit: 'ms', decimals: 0 },
  CV: { labelKey: 'recordDetail.xai.features.CV', unit: '', decimals: 3 },
  HF: { labelKey: 'recordDetail.xai.features.HF', unit: '', decimals: 2 },
  HF_norm: { labelKey: 'recordDetail.xai.features.HF_norm', unit: '%', decimals: 1 },
  Total_Power: { labelKey: 'recordDetail.xai.features.Total_Power', unit: '', decimals: 1 },
};

const MODEL_DISPLAY_NAME: Record<string, string> = {
  ExtraTrees: 'ExtraTrees',
  RandomForest: 'Random Forest',
  XGBoost: 'XGBoost',
  LightGBM: 'LightGBM',
  CatBoost: 'CatBoost',
  et: 'ExtraTrees',
  rf: 'Random Forest',
  xgb: 'XGBoost',
  lgbm: 'LightGBM',
};

function resolveExplanation(features: HrvFeatures): XaiExplanation | null {
  const explicit = features.xaiExplanation ?? features.windowAnalysis?.xaiExplanation;
  if (explicit && (explicit.baseModels?.length > 0 || explicit.topFactors?.length > 0)) {
    return explicit;
  }

  // Fallback tương thích ngược cho bản ghi cũ đã có baseProbabilities trong windowAnalysis
  const windows = features.windowAnalysis?.windows?.filter(
    (w) => w.accepted && w.baseProbabilities && Object.keys(w.baseProbabilities).length > 0,
  );
  if (!windows || windows.length === 0) {
    return null;
  }

  const decisive = windows.reduce((best, cur) =>
    (cur.pMeta ?? 0) > (best.pMeta ?? 0) ? cur : best,
  );
  const baseModels: XaiBaseModel[] = Object.entries(decisive.baseProbabilities ?? {}).map(
    ([name, probability]) => ({ name, probability }),
  );
  const sigma = typeof decisive.sigmaDis === 'number' ? decisive.sigmaDis : null;
  const consensus =
    sigma === null ? null : sigma <= 0.05 ? 'high' : sigma <= 0.12 ? 'moderate' : 'low';

  return {
    method: 'ensemble_consensus',
    windowIndex: decisive.index,
    windowRangeS: [decisive.startS, decisive.endS],
    pMeta: decisive.pMeta ?? null,
    sigmaDis: sigma,
    consensus,
    baseModels,
    topFactors: [],
  };
}

interface XaiExplanationCardProps {
  features: HrvFeatures;
}

export function XaiExplanationCard({ features }: XaiExplanationCardProps) {
  const { t } = useTranslation('health');
  const xai = resolveExplanation(features);
  if (!xai) return null;

  const maxAbsContribution = Math.max(
    0.05,
    ...(xai.topFactors ?? []).map((f) => Math.abs(f.contribution)),
  );

  const consensusStyle =
    xai.consensus === 'high'
      ? { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', color: '#047857' }
      : xai.consensus === 'moderate'
        ? { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', color: '#B45309' }
        : { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-700', color: '#BE123C' };

  const consensusLabel =
    xai.consensus === 'high'
      ? t('recordDetail.xai.consensusHigh')
      : xai.consensus === 'moderate'
        ? t('recordDetail.xai.consensusModerate')
        : t('recordDetail.xai.consensusLow');

  return (
    <View className="rounded-2xl bg-white border border-slate-200 p-4" style={[shadow, { gap: 12 }]}>
      {/* Header */}
      <View style={{ gap: 6 }}>
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Sparkles size={14} color="#0D6EFD" />
          <Text className="text-xs font-bold text-slate-900 uppercase tracking-wider flex-1">
            {t('recordDetail.xai.title')}
          </Text>
        </View>
        <Text className="text-[11px] text-slate-500">
          {xai.windowRangeS
            ? t('recordDetail.xai.subtitleWindow', {
                start: Math.round(xai.windowRangeS[0]),
                end: Math.round(xai.windowRangeS[1]),
              })
            : t('recordDetail.xai.subtitle')}
        </Text>
        {xai.consensus && typeof xai.sigmaDis === 'number' ? (
          <View className="flex-row">
            <View
              className={`flex-row items-center rounded-full border px-2.5 py-1 ${consensusStyle.bg}`}
              style={{ gap: 5 }}
            >
              {xai.consensus === 'high' ? (
                <CheckCircle2 size={12} color={consensusStyle.color} />
              ) : (
                <AlertTriangle size={12} color={consensusStyle.color} />
              )}
              <Text className={`text-[11px] font-semibold ${consensusStyle.text}`}>
                {consensusLabel} (σ = {xai.sigmaDis.toFixed(3)})
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {/* 3 Base Learners */}
      {xai.baseModels && xai.baseModels.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text className="text-[11px] font-semibold text-slate-600">
            {t('recordDetail.xai.baseModelsTitle')}
          </Text>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {xai.baseModels.map((model) => {
              const pct = Math.min(100, Math.max(0, model.probability * 100));
              const barColor =
                pct >= 70 ? '#E11D48' : pct >= 40 ? '#D97706' : '#10B981';
              return (
                <View
                  key={model.name}
                  className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2"
                  style={{ minWidth: '30%', flexGrow: 1 }}
                >
                  <View className="flex-row items-center justify-between" style={{ gap: 4 }}>
                    <Text className="text-[11px] font-semibold text-slate-700" numberOfLines={1}>
                      {MODEL_DISPLAY_NAME[model.name] ?? model.name}
                    </Text>
                    <Text className="text-xs font-bold text-slate-900">
                      {pct.toFixed(1)}%
                    </Text>
                  </View>
                  <View className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <View
                      style={{
                        width: `${Number(pct.toFixed(1))}%`,
                        height: '100%',
                        borderRadius: 999,
                        backgroundColor: barColor,
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Top Factors (TreeSHAP) */}
      {xai.topFactors && xai.topFactors.length > 0 ? (
        <View style={{ gap: 8 }}>
          <View style={{ gap: 4 }}>
            <Text className="text-[11px] font-semibold text-slate-600">
              {t('recordDetail.xai.factorsTitle')}
            </Text>
            <View className="flex-row items-center flex-wrap" style={{ gap: 12 }}>
              <View className="flex-row items-center" style={{ gap: 4 }}>
                <View className="w-2 h-2 rounded-full bg-rose-500" />
                <Text className="text-[10px] text-slate-500">{t('recordDetail.xai.legendAfib')}</Text>
              </View>
              <View className="flex-row items-center" style={{ gap: 4 }}>
                <View className="w-2 h-2 rounded-full bg-emerald-500" />
                <Text className="text-[10px] text-slate-500">{t('recordDetail.xai.legendNormal')}</Text>
              </View>
            </View>
          </View>

          <View style={{ gap: 8 }}>
            {xai.topFactors.map((factor) => {
              const meta = FEATURE_META[factor.feature];
              const displayLabel = meta ? t(meta.labelKey) : factor.feature;
              const formattedVal = meta
                ? `${factor.value.toFixed(meta.decimals)}${meta.unit ? ` ${meta.unit}` : ''}`
                : factor.value.toFixed(2);
              const pctImpact = factor.contribution * 100;
              const widthPct = Math.max(
                6,
                Math.min(100, (Math.abs(factor.contribution) / maxAbsContribution) * 100),
              );
              const isAfib = factor.direction === 'afib';

              return (
                <View
                  key={factor.feature}
                  className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2"
                  style={{ gap: 6 }}
                >
                  <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
                    <View className="flex-1">
                      <Text className="text-xs font-semibold text-slate-900" numberOfLines={1}>
                        {displayLabel}
                      </Text>
                      <Text className="text-[10px] text-slate-500 mt-0.5">
                        {factor.feature} = {formattedVal}
                      </Text>
                    </View>
                    <View className="flex-row items-center" style={{ gap: 2 }}>
                      {isAfib ? (
                        <ArrowUpRight size={13} color="#E11D48" />
                      ) : (
                        <ArrowDownRight size={13} color="#047857" />
                      )}
                      <Text
                        className={`text-xs font-bold ${
                          isAfib ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {pctImpact >= 0 ? `+${pctImpact.toFixed(1)}%` : `${pctImpact.toFixed(1)}%`}
                      </Text>
                    </View>
                  </View>
                  <View className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <View
                      style={{
                        width: `${Number(widthPct.toFixed(1))}%`,
                        height: '100%',
                        borderRadius: 999,
                        backgroundColor: isAfib ? '#E11D48' : '#10B981',
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <Text className="text-[11px] text-slate-500 leading-4">{t('recordDetail.xai.note')}</Text>
    </View>
  );
}
