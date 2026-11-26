import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, HeartPulse, MessageSquareHeart } from 'lucide-react-native';

const LIFESTYLE_ART = {
  familyPark: require('../../../assets/images/illustrations/family-park.jpg') as ImageSourcePropType,
  friendsJogging: require('../../../assets/images/illustrations/friends-jogging.jpg') as ImageSourcePropType,
  familyMeal: require('../../../assets/images/illustrations/family-meal.jpg') as ImageSourcePropType,
  kidsActive: require('../../../assets/images/illustrations/kids-active.jpg') as ImageSourcePropType,
  doctorFamilyCare: require('../../../assets/images/illustrations/doctor-family-care.jpg') as ImageSourcePropType,
  seniorsMorning: require('../../../assets/images/illustrations/seniors-morning.jpg') as ImageSourcePropType,
  familyPicnic: require('../../../assets/images/illustrations/family-picnic.jpg') as ImageSourcePropType,
  friendsYoga: require('../../../assets/images/illustrations/friends-yoga.jpg') as ImageSourcePropType,
  grandparentsGrandkids: require('../../../assets/images/illustrations/grandparents-grandkids.jpg') as ImageSourcePropType,
  familySleepPeace: require('../../../assets/images/illustrations/family-sleep-peace.jpg') as ImageSourcePropType,
  communityRun: require('../../../assets/images/illustrations/community-run.jpg') as ImageSourcePropType,
  doctorTeamCare: require('../../../assets/images/illustrations/doctor-team-care.jpg') as ImageSourcePropType,
  familyCycling: require('../../../assets/images/illustrations/family-cycling.jpg') as ImageSourcePropType,
  familyGardening: require('../../../assets/images/illustrations/family-gardening.jpg') as ImageSourcePropType,
  babyParentsLove: require('../../../assets/images/illustrations/baby-parents-love.jpg') as ImageSourcePropType,
  friendsParkTea: require('../../../assets/images/illustrations/friends-park-tea.jpg') as ImageSourcePropType,
} as const;

export type LifestyleArtKey = keyof typeof LIFESTYLE_ART;

const TONE_MAP = {
  primary: {
    bar: ['#0D6EFD', '#06B6D4'] as [string, string],
    tint: ['#EFF6FF', '#FFFFFF', '#ECFEFF'] as [string, string, string],
    border: '#DBEAFE',
    pillBg: '#EFF6FF',
    pillBorder: '#BFDBFE',
    pillText: '#1D4ED8',
    cta: '#0D6EFD',
  },
  success: {
    bar: ['#059669', '#06B6D4'] as [string, string],
    tint: ['#ECFDF5', '#FFFFFF', '#ECFEFF'] as [string, string, string],
    border: '#D1FAE5',
    pillBg: '#ECFDF5',
    pillBorder: '#A7F3D0',
    pillText: '#047857',
    cta: '#059669',
  },
  cyan: {
    bar: ['#0891B2', '#0D6EFD'] as [string, string],
    tint: ['#ECFEFF', '#FFFFFF', '#EFF6FF'] as [string, string, string],
    border: '#CFFAFE',
    pillBg: '#ECFEFF',
    pillBorder: '#A5F3FC',
    pillText: '#0E7490',
    cta: '#0891B2',
  },
  warning: {
    bar: ['#F59E0B', '#FB7185'] as [string, string],
    tint: ['#FFFBEB', '#FFFFFF', '#FFF1F2'] as [string, string, string],
    border: '#FEF3C7',
    pillBg: '#FFFBEB',
    pillBorder: '#FDE68A',
    pillText: '#B45309',
    cta: '#D97706',
  },
  danger: {
    bar: ['#EF4444', '#F59E0B'] as [string, string],
    tint: ['#FEF2F2', '#FFFFFF', '#FFFBEB'] as [string, string, string],
    border: '#FEE2E2',
    pillBg: '#FEF2F2',
    pillBorder: '#FECACA',
    pillText: '#B91C1C',
    cta: '#DC2626',
  },
} as const;

export type LifestyleTone = keyof typeof TONE_MAP;

const cardShadow = { boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)' };

/** Banner minh hoạ lối sống khoẻ đồng bộ với LifestyleStripBanner của Web. */
export function LifestyleStripBanner({
  art,
  eyebrow,
  title,
  description,
  tone = 'primary',
}: {
  art: LifestyleArtKey;
  eyebrow: string;
  title: string;
  description: string;
  tone?: LifestyleTone;
}) {
  const palette = TONE_MAP[tone];
  return (
    <View
      className="relative overflow-hidden rounded-2xl border"
      style={{ borderColor: palette.border, ...cardShadow }}
    >
      <LinearGradient
        colors={palette.tint}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="flex-row items-center pl-4 pr-3 py-3.5"
        style={{ gap: 12 }}
      >
        <LinearGradient
          colors={palette.bar}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 }}
        />

        <View className="flex-1 min-w-0 pl-1" style={{ gap: 4 }}>
          <View
            className="self-start rounded-full border px-2.5 py-0.5"
            style={{ backgroundColor: palette.pillBg, borderColor: palette.pillBorder }}
          >
            <Text
              className="text-[10px] font-bold uppercase tracking-wider"
              style={{ color: palette.pillText }}
              numberOfLines={1}
            >
              {eyebrow}
            </Text>
          </View>
          <Text className="text-sm font-extrabold text-slate-900 leading-5" numberOfLines={2}>
            {title}
          </Text>
          <Text className="text-[11px] text-slate-600 leading-4" numberOfLines={3}>
            {description}
          </Text>
        </View>

        <View className="rounded-xl border border-slate-200/80 bg-white p-1" style={{ width: 108 }}>
          <Image
            source={LIFESTYLE_ART[art]}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 8 }}
            contentFit="cover"
            transition={200}
          />
        </View>
      </LinearGradient>
    </View>
  );
}

/** Thẻ lối tắt có hình minh hoạ lớn đồng bộ với LifestyleNavCard của Web (dùng dạng lưới 2 cột). */
export function LifestyleNavCard({
  art,
  badge,
  title,
  description,
  cta,
  tone = 'primary',
  onPress,
}: {
  art: LifestyleArtKey;
  badge: string;
  title: string;
  description: string;
  cta: string;
  tone?: LifestyleTone;
  onPress: () => void;
}) {
  const palette = TONE_MAP[tone];
  return (
    <Pressable
      onPress={onPress}
      className="w-[48%] mb-3 rounded-2xl bg-white border border-slate-200/90 overflow-hidden active:opacity-85"
      style={cardShadow}
    >
      <LinearGradient
        colors={palette.bar}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ height: 4, width: '100%' }}
      />
      <View className="p-2.5 pb-1 bg-white">
        <Image
          source={LIFESTYLE_ART[art]}
          style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }}
          contentFit="cover"
          transition={200}
        />
      </View>
      <View className="px-3 pt-1.5 pb-3 flex-1 justify-between" style={{ gap: 6 }}>
        <View style={{ gap: 4 }}>
          <View
            className="self-start rounded-full border px-2 py-0.5"
            style={{ backgroundColor: palette.pillBg, borderColor: palette.pillBorder }}
          >
            <Text
              className="text-[9px] font-bold uppercase tracking-wider"
              style={{ color: palette.pillText }}
              numberOfLines={1}
            >
              {badge}
            </Text>
          </View>
          <Text className="text-xs font-extrabold text-slate-900 leading-4" numberOfLines={2}>
            {title}
          </Text>
          <Text className="text-[11px] text-slate-500 leading-4" numberOfLines={2}>
            {description}
          </Text>
        </View>
        <View className="flex-row items-center pt-1" style={{ gap: 3 }}>
          <Text className="text-[11px] font-bold" style={{ color: palette.cta }} numberOfLines={1}>
            {cta}
          </Text>
          <ArrowUpRight size={13} color={palette.cta} strokeWidth={2.5} />
        </View>
      </View>
    </Pressable>
  );
}

/** Banner chào theo giờ trong ngày nền Flagship Navy đồng bộ MemberGreetingBanner của Web. */
export function MemberGreetingHero({
  hour,
  badge,
  greetingText,
  displayName,
  subtext,
  historyCta,
  consultCta,
  onPressHistory,
  onPressConsult,
}: {
  hour: number;
  badge: string;
  greetingText: string;
  displayName: string;
  subtext: string;
  historyCta: string;
  consultCta: string;
  onPressHistory: () => void;
  onPressConsult: () => void;
}) {
  const artKey: LifestyleArtKey =
    hour >= 5 && hour < 12
      ? 'familyPark'
      : hour >= 12 && hour < 18
        ? 'kidsActive'
        : 'familySleepPeace';

  return (
    <View
      className="rounded-3xl overflow-hidden mb-5 border border-slate-800/40"
      style={{ boxShadow: '0 14px 32px rgba(11, 22, 44, 0.28)' }}
    >
      <LinearGradient
        colors={['#0B162C', '#12284B', '#153463']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="p-4"
      >
        <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
          <View className="flex-1 min-w-0" style={{ gap: 6 }}>
            <View
              className="self-start rounded-full px-2.5 py-0.5 border"
              style={{ backgroundColor: 'rgba(255,255,255,0.10)', borderColor: 'rgba(255,255,255,0.20)' }}
            >
              <Text className="text-[10px] font-bold text-cyan-200 tracking-wide" numberOfLines={1}>
                {badge}
              </Text>
            </View>
            <Text className="text-lg font-extrabold text-white leading-6" numberOfLines={2}>
              {greetingText},{' '}
              <Text className="text-cyan-300">{displayName}</Text>
            </Text>
            <Text className="text-[11px] text-slate-200 leading-4" numberOfLines={2}>
              {subtext}
            </Text>
          </View>

          <View
            className="rounded-2xl bg-white p-1 border-2 border-white/90"
            style={{ width: 106, transform: [{ rotate: '1.5deg' }] }}
          >
            <Image
              source={LIFESTYLE_ART[artKey]}
              style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }}
              contentFit="cover"
              transition={200}
            />
          </View>
        </View>

        <View className="flex-row mt-3.5" style={{ gap: 8 }}>
          <Pressable
            onPress={onPressHistory}
            className="flex-1 h-9 rounded-xl bg-white flex-row items-center justify-center active:opacity-85"
            style={{ gap: 6 }}
          >
            <HeartPulse size={14} color="#E11D48" strokeWidth={2.4} />
            <Text className="text-xs font-bold text-[#1D4ED8]" numberOfLines={1}>
              {historyCta}
            </Text>
          </Pressable>
          <Pressable
            onPress={onPressConsult}
            className="flex-1 h-9 rounded-xl border flex-row items-center justify-center active:opacity-85"
            style={{
              gap: 6,
              backgroundColor: 'rgba(255,255,255,0.12)',
              borderColor: 'rgba(255,255,255,0.25)',
            }}
          >
            <MessageSquareHeart size={14} color="#A5F3FC" strokeWidth={2.3} />
            <Text className="text-xs font-semibold text-white" numberOfLines={1}>
              {consultCta}
            </Text>
          </Pressable>
        </View>
      </LinearGradient>
    </View>
  );
}

/** Thẻ minh hoạ ấm áp ở đầu trang Đăng ký / Đăng nhập. */
export function AuthWelcomeBanner({
  art,
  eyebrow,
  title,
  description,
}: {
  art: LifestyleArtKey;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <View
      className="rounded-2xl overflow-hidden mb-4 border border-slate-200/80"
      style={cardShadow}
    >
      <LinearGradient
        colors={['#0B162C', '#14305A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="flex-row items-center p-3.5"
        style={{ gap: 12 }}
      >
        <View className="flex-1 min-w-0" style={{ gap: 4 }}>
          <Text className="text-[10px] font-bold uppercase tracking-wider text-cyan-300" numberOfLines={1}>
            {eyebrow}
          </Text>
          <Text className="text-sm font-extrabold text-white leading-5" numberOfLines={2}>
            {title}
          </Text>
          <Text className="text-[11px] text-slate-300 leading-4" numberOfLines={2}>
            {description}
          </Text>
        </View>
        <View className="rounded-xl bg-white p-1" style={{ width: 96 }}>
          <Image
            source={LIFESTYLE_ART[art]}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 8 }}
            contentFit="cover"
            transition={200}
          />
        </View>
      </LinearGradient>
    </View>
  );
}

export interface AuthCarouselSlide {
  key: string;
  art: LifestyleArtKey;
  tone: LifestyleTone;
  badge: string;
  title: string;
  description: string;
}

/** Carousel minh hoạ tràn viền ở màn hình chào Đăng nhập (tự chuyển mượt + vuốt tay). */
export function AuthIllustrationCarousel({
  slides,
  paused = false,
}: {
  slides: AuthCarouselSlide[];
  paused?: boolean;
}) {
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const isDraggingRef = useRef(false);

  const slideWidth = Math.max(280, width - 40);

  const scrollToSlide = useCallback(
    (index: number) => {
      activeIndexRef.current = index;
      setActiveIndex(index);
      scrollRef.current?.scrollTo({ x: index * slideWidth, animated: true });
    },
    [slideWidth]
  );

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = setInterval(() => {
      if (isDraggingRef.current) return;
      const next = (activeIndexRef.current + 1) % slides.length;
      scrollToSlide(next);
    }, 4200);
    return () => clearInterval(timer);
  }, [paused, slides.length, scrollToSlide]);

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const idx = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
      const clamped = Math.max(0, Math.min(slides.length - 1, idx));
      activeIndexRef.current = clamped;
      setActiveIndex(clamped);
    },
    [slideWidth, slides.length]
  );

  return (
    <View className="w-full items-center">
      <View style={{ width: slideWidth }} className="overflow-hidden rounded-3xl">
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScrollBeginDrag={() => {
            isDraggingRef.current = true;
          }}
          onScrollEndDrag={() => {
            isDraggingRef.current = false;
          }}
          onMomentumScrollEnd={handleMomentumEnd}
          decelerationRate="fast"
        >
          {slides.map((slide) => {
            const palette = TONE_MAP[slide.tone];
            return (
              <View key={slide.key} style={{ width: slideWidth }} className="px-0.5">
                <View
                  className="rounded-3xl bg-white border border-slate-200/90 overflow-hidden"
                  style={{ boxShadow: '0 10px 28px rgba(15, 23, 42, 0.08)' }}
                >
                  <LinearGradient
                    colors={palette.bar}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ height: 5, width: '100%' }}
                  />
                  <View className="p-3 pb-1 bg-white">
                    <Image
                      source={LIFESTYLE_ART[slide.art]}
                      style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18 }}
                      contentFit="cover"
                      transition={200}
                    />
                  </View>
                  <View className="px-5 pt-2.5 pb-5 items-center" style={{ gap: 8 }}>
                    <View
                      className="rounded-full border px-3 py-1"
                      style={{ backgroundColor: palette.pillBg, borderColor: palette.pillBorder }}
                    >
                      <Text
                        className="text-[10px] font-bold uppercase tracking-wider"
                        style={{ color: palette.pillText }}
                      >
                        {slide.badge}
                      </Text>
                    </View>
                    <Text className="text-xl font-extrabold text-slate-900 text-center leading-7">
                      {slide.title}
                    </Text>
                    <Text className="text-xs text-slate-600 text-center leading-5 px-1">
                      {slide.description}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </ScrollView>
      </View>

      {/* Dot pagination */}
      <View className="flex-row items-center justify-center mt-4" style={{ gap: 6 }}>
        {slides.map((slide, idx) => {
          const active = idx === activeIndex;
          return (
            <Pressable
              key={slide.key}
              onPress={() => scrollToSlide(idx)}
              hitSlop={8}
              style={{
                height: 7,
                width: active ? 24 : 7,
                borderRadius: 999,
                backgroundColor: active ? '#0D6EFD' : '#CBD5E1',
              }}
            />
          );
        })}
      </View>
    </View>
  );
}
