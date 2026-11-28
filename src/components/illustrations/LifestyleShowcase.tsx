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

/** Bảng màu trích trực tiếp từ bộ tranh minh họa (xanh lá bạc hà, xanh da trời, san hô ấm, nắng vàng, tím oải hương). */
const TONE_MAP = {
  primary: {
    bar: ['#1877D2', '#26B5D8'] as [string, string],
    tint: ['#EBF6FE', '#FFFFFF', '#E9FAF3'] as [string, string, string],
    artBg: '#EFF8FF',
    border: '#C8E2FA',
    pillBg: '#E6F3FE',
    pillBorder: '#B7DAFB',
    pillText: '#145EA8',
    cta: '#1877D2',
  },
  success: {
    bar: ['#16A37A', '#34D399'] as [string, string],
    tint: ['#E8FAF2', '#FFFFFF', '#F3FBF7'] as [string, string, string],
    artBg: '#ECFDF5',
    border: '#BDECD8',
    pillBg: '#E2F8EE',
    pillBorder: '#A6E6CB',
    pillText: '#0F7A5B',
    cta: '#16A37A',
  },
  cyan: {
    bar: ['#1CA3C8', '#16A37A'] as [string, string],
    tint: ['#E9F9FD', '#FFFFFF', '#EBFBF4'] as [string, string, string],
    artBg: '#ECFAFE',
    border: '#BBE9F5',
    pillBg: '#E3F7FC',
    pillBorder: '#A5E1F2',
    pillText: '#0E7490',
    cta: '#158FAD',
  },
  warning: {
    bar: ['#F5B041', '#F26B5B'] as [string, string],
    tint: ['#FFF8E7', '#FFFFFF', '#FFF1EE'] as [string, string, string],
    artBg: '#FFFBEB',
    border: '#FDE0A6',
    pillBg: '#FFF4D6',
    pillBorder: '#FBD38D',
    pillText: '#B45309',
    cta: '#D97706',
  },
  danger: {
    bar: ['#F26B5B', '#F5B041'] as [string, string],
    tint: ['#FFF1EE', '#FFFFFF', '#FFF8E7'] as [string, string, string],
    artBg: '#FFF3F1',
    border: '#FFD2CA',
    pillBg: '#FFE8E4',
    pillBorder: '#FDBAB0',
    pillText: '#C23B2B',
    cta: '#E25343',
  },
  lavender: {
    bar: ['#8B74E8', '#3AA6DC'] as [string, string],
    tint: ['#F4F1FF', '#FFFFFF', '#EDF7FE'] as [string, string, string],
    artBg: '#F5F2FF',
    border: '#DCD3FC',
    pillBg: '#EFEAFE',
    pillBorder: '#D2C5FB',
    pillText: '#6247C6',
    cta: '#7A61DF',
  },
} as const;

export type LifestyleTone = keyof typeof TONE_MAP;

const cardShadow = { boxShadow: '0 6px 18px rgba(19, 42, 66, 0.06)' };

/** Banner minh hoạ lối sống khoẻ với màu nền pastel hài hoà theo tranh. */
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
      className="relative overflow-hidden rounded-3xl border"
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
          <Text className="text-sm font-extrabold text-[#132A42] leading-5" numberOfLines={2}>
            {title}
          </Text>
          <Text className="text-[11px] text-[#4B6175] leading-4" numberOfLines={1}>
            {description}
          </Text>
        </View>

        <View
          className="rounded-2xl bg-white p-1.5 border"
          style={{ width: 116, borderColor: palette.border }}
        >
          <Image
            source={LIFESTYLE_ART[art]}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
          />
        </View>
      </LinearGradient>
    </View>
  );
}

/** Banner minh họa gọn cho các màn chức năng (đo AFib, quét BLE, đăng ký tư vấn, tập luyện). */
export function IllustratedMiniBanner({
  art,
  eyebrow,
  title,
  description,
  tone = 'success',
  onPress,
}: {
  art: LifestyleArtKey;
  eyebrow?: string;
  title: string;
  description?: string;
  tone?: LifestyleTone;
  onPress?: () => void;
}) {
  const palette = TONE_MAP[tone];
  const inner = (
    <LinearGradient
      colors={palette.tint}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      className="flex-row items-center px-3.5 py-3"
      style={{ gap: 12 }}
    >
      <View
        className="rounded-2xl bg-white p-1 border"
        style={{ width: 84, borderColor: palette.border }}
      >
        <Image
          source={LIFESTYLE_ART[art]}
          style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={0}
        />
      </View>
      <View className="flex-1 min-w-0" style={{ gap: 2 }}>
        {eyebrow ? (
          <Text
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: palette.pillText }}
            numberOfLines={1}
          >
            {eyebrow}
          </Text>
        ) : null}
        <Text className="text-[13px] font-extrabold text-[#132A42] leading-4" numberOfLines={2}>
          {title}
        </Text>
        {description ? (
          <Text className="text-[11px] text-[#52697D] leading-4" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
      </View>
      {onPress ? <ArrowUpRight size={16} color={palette.cta} strokeWidth={2.4} /> : null}
    </LinearGradient>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        className="overflow-hidden rounded-2xl border active:opacity-85"
        style={{ borderColor: palette.border, ...cardShadow }}
      >
        {inner}
      </Pressable>
    );
  }

  return (
    <View
      className="overflow-hidden rounded-2xl border"
      style={{ borderColor: palette.border, ...cardShadow }}
    >
      {inner}
    </View>
  );
}

/** Trạng thái rỗng có tranh minh họa ấm áp thay cho icon xám đơn điệu. */
export function IllustratedEmptyState({
  art,
  title,
  description,
  ctaLabel,
  onPressCta,
  tone = 'success',
}: {
  art: LifestyleArtKey;
  title: string;
  description?: string;
  ctaLabel?: string;
  onPressCta?: () => void;
  tone?: LifestyleTone;
}) {
  const palette = TONE_MAP[tone];
  return (
    <View
      className="rounded-3xl border overflow-hidden"
      style={{ borderColor: palette.border, ...cardShadow }}
    >
      <LinearGradient
        colors={palette.tint}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="py-6 px-5 items-center"
        style={{ gap: 10 }}
      >
        <View
          className="rounded-2xl bg-white p-2 border"
          style={{ width: 168, borderColor: palette.border }}
        >
          <Image
            source={LIFESTYLE_ART[art]}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
          />
        </View>
        <Text className="text-sm font-extrabold text-[#132A42] text-center mt-1">
          {title}
        </Text>
        {description ? (
          <Text className="text-xs text-[#52697D] text-center leading-5 max-w-[280px]">
            {description}
          </Text>
        ) : null}
        {ctaLabel && onPressCta ? (
          <Pressable
            onPress={onPressCta}
            className="mt-1 px-5 h-10 rounded-xl items-center justify-center active:opacity-85"
            style={{ backgroundColor: palette.cta }}
          >
            <Text className="text-white text-xs font-bold">{ctaLabel}</Text>
          </Pressable>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/** Thẻ lối tắt có hình minh hoạ lớn dạng lưới 2 cột, màu đồng bộ bảng màu tranh. */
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
  description?: string;
  cta: string;
  tone?: LifestyleTone;
  onPress: () => void;
}) {
  const palette = TONE_MAP[tone];
  return (
    <Pressable
      onPress={onPress}
      className="w-[48%] mb-3 rounded-3xl bg-white border overflow-hidden active:opacity-85"
      style={{ borderColor: palette.border, ...cardShadow }}
    >
      <LinearGradient
        colors={palette.bar}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ height: 4, width: '100%' }}
      />
      <View className="p-2.5 pb-1.5" style={{ backgroundColor: palette.artBg }}>
        <View className="rounded-2xl overflow-hidden bg-white p-1 border border-white/80">
          <Image
            source={LIFESTYLE_ART[art]}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
          />
        </View>
      </View>
      <View className="px-3 pt-2 pb-3 flex-1 justify-between bg-white" style={{ gap: 6 }}>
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
          <Text className="text-[13px] font-extrabold text-[#132A42] leading-4" numberOfLines={2}>
            {title}
          </Text>
          {description ? (
            <Text className="text-[11px] text-[#5B7083] leading-4" numberOfLines={1}>
              {description}
            </Text>
          ) : null}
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

/** Banner chào theo giờ trong ngày nền pastel sáng hài hòa với tranh minh họa. */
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
  footerSlot,
}: {
  hour: number;
  badge: string;
  greetingText: string;
  displayName: string;
  subtext: string;
  historyCta?: string;
  consultCta?: string;
  onPressHistory?: () => void;
  onPressConsult?: () => void;
  footerSlot?: React.ReactNode;
}) {
  const artKey: LifestyleArtKey =
    hour >= 5 && hour < 12
      ? 'familyPark'
      : hour >= 12 && hour < 18
        ? 'kidsActive'
        : 'familySleepPeace';

  const heroColors: [string, string, string] =
    hour >= 5 && hour < 12
      ? ['#E6FAF1', '#FFFFFF', '#FFF7E4']
      : hour >= 12 && hour < 18
        ? ['#E8F6FE', '#FFFFFF', '#E9FAF3']
        : ['#F1EEFF', '#FFFFFF', '#EAF5FE'];

  const accentColor =
    hour >= 5 && hour < 12 ? '#16A37A' : hour >= 12 && hour < 18 ? '#1877D2' : '#7A61DF';
  const borderColor =
    hour >= 5 && hour < 12 ? '#BCECD8' : hour >= 12 && hour < 18 ? '#C2E2FA' : '#D9CFFB';

  return (
    <View
      className="rounded-3xl overflow-hidden mb-5 border"
      style={{ borderColor, boxShadow: '0 10px 26px rgba(22, 163, 122, 0.10)' }}
    >
      <LinearGradient
        colors={heroColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="p-4"
      >
        <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
          <View className="flex-1 min-w-0" style={{ gap: 6 }}>
            <View
              className="self-start rounded-full px-2.5 py-0.5 border bg-white/85"
              style={{ borderColor }}
            >
              <Text
                className="text-[10px] font-bold tracking-wide uppercase"
                style={{ color: accentColor }}
                numberOfLines={1}
              >
                {badge}
              </Text>
            </View>
            <Text className="text-lg font-extrabold text-[#132A42] leading-6" numberOfLines={2}>
              {greetingText},{' '}
              <Text style={{ color: accentColor }}>{displayName}</Text>
            </Text>
            <Text className="text-[11.5px] text-[#4C6378] leading-4" numberOfLines={1}>
              {subtext}
            </Text>
          </View>

          <View
            className="rounded-2xl bg-white p-1.5 border"
            style={{
              width: 122,
              borderColor,
              transform: [{ rotate: '1.5deg' }],
              boxShadow: '0 6px 14px rgba(19, 42, 66, 0.08)',
            }}
          >
            <Image
              source={LIFESTYLE_ART[artKey]}
              style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 11 }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={0}
            />
          </View>
        </View>

        {footerSlot ? <View className="mt-3">{footerSlot}</View> : null}

        {historyCta && consultCta && onPressHistory && onPressConsult ? (
          <View className="flex-row mt-3.5" style={{ gap: 8 }}>
            <Pressable
              onPress={onPressHistory}
              className="flex-1 h-9 rounded-xl bg-white border flex-row items-center justify-center active:opacity-85"
              style={{ gap: 6, borderColor }}
            >
              <HeartPulse size={14} color="#F26B5B" strokeWidth={2.4} />
              <Text className="text-xs font-bold text-[#132A42]" numberOfLines={1}>
                {historyCta}
              </Text>
            </Pressable>
            <Pressable
              onPress={onPressConsult}
              className="flex-1 h-9 rounded-xl flex-row items-center justify-center active:opacity-85"
              style={{ gap: 6, backgroundColor: accentColor }}
            >
              <MessageSquareHeart size={14} color="#FFFFFF" strokeWidth={2.3} />
              <Text className="text-xs font-bold text-white" numberOfLines={1}>
                {consultCta}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}

/** Thẻ minh hoạ ấm áp ở đầu trang Đăng ký / Đăng nhập (đồng bộ tông sáng pastel của tranh). */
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
      className="rounded-3xl overflow-hidden mb-4 border"
      style={{ borderColor: '#C2E2FA', ...cardShadow }}
    >
      <LinearGradient
        colors={['#EAF7FE', '#FFFFFF', '#E9FAF3']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        className="flex-row items-center p-3.5"
        style={{ gap: 12 }}
      >
        <View className="flex-1 min-w-0" style={{ gap: 4 }}>
          <Text className="text-[10px] font-bold uppercase tracking-wider text-[#16A37A]" numberOfLines={1}>
            {eyebrow}
          </Text>
          <Text className="text-sm font-extrabold text-[#132A42] leading-5" numberOfLines={2}>
            {title}
          </Text>
          <Text className="text-[11px] text-[#4B6175] leading-4" numberOfLines={1}>
            {description}
          </Text>
        </View>
        <View className="rounded-2xl bg-white p-1.5 border border-[#C8E2FA]" style={{ width: 102 }}>
          <Image
            source={LIFESTYLE_ART[art]}
            style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 10 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={0}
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
                  className="rounded-3xl bg-white border overflow-hidden"
                  style={{ borderColor: palette.border, boxShadow: '0 10px 28px rgba(19, 42, 66, 0.08)' }}
                >
                  <LinearGradient
                    colors={palette.bar}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ height: 5, width: '100%' }}
                  />
                  <View className="p-3 pb-1.5" style={{ backgroundColor: palette.artBg }}>
                    <View className="rounded-2xl overflow-hidden bg-white p-1">
                      <Image
                        source={LIFESTYLE_ART[slide.art]}
                        style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 16 }}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        transition={0}
                      />
                    </View>
                  </View>
                  <View className="px-5 pt-2.5 pb-5 items-center bg-white" style={{ gap: 8 }}>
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
                    <Text className="text-xl font-extrabold text-[#132A42] text-center leading-7">
                      {slide.title}
                    </Text>
                    <Text className="text-xs text-[#4C6378] text-center leading-5 px-1">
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
          const palette = TONE_MAP[slide.tone];
          return (
            <Pressable
              key={slide.key}
              onPress={() => scrollToSlide(idx)}
              hitSlop={8}
              style={{
                height: 7,
                width: active ? 24 : 7,
                borderRadius: 999,
                backgroundColor: active ? palette.cta : '#C7DBD4',
              }}
            />
          );
        })}
      </View>
    </View>
  );
}
