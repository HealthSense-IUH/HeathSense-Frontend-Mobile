import React, { useState } from 'react';
import {
  View,
  Text,
  Animated,
  StyleProp,
  ViewStyle,
  RefreshControlProps,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { THEME } from '@/constants/theme';

export interface ScreenWrapperProps {
  title?: string;
  titleLeft?: React.ReactNode;
  description?: string;
  children: React.ReactNode;
  stickyHeader?: React.ReactNode;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  stickyHeaderHeight?: number;
  statusBarStyle?: 'light' | 'dark' | 'auto';
  backgroundComponent?: React.ReactNode;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  titleClassName?: string;
  className?: string;
  withKeyboardHandling?: boolean;
  withBottomNav?: boolean;
  scrollable?: boolean;
}

function KeyboardContainer({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  if (!enabled) return <>{children}</>;
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: THEME.colors.canvas }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

function BackgroundLayer({ backgroundComponent }: { backgroundComponent?: React.ReactNode }) {
  if (!backgroundComponent) return null;
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: -1 }}>
      {backgroundComponent}
    </View>
  );
}

function UntitledScreenContent({
  className,
  statusBarStyle,
  backgroundComponent,
  withBottomNav,
  children,
}: {
  className: string;
  statusBarStyle: 'light' | 'dark' | 'auto';
  backgroundComponent?: React.ReactNode;
  withBottomNav: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: THEME.colors.canvas }} className={className}>
      <StatusBar style={statusBarStyle} animated />
      <BackgroundLayer backgroundComponent={backgroundComponent} />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right', 'bottom']}>
        {children}
        {withBottomNav && <View style={{ height: THEME.layout.dockHeight }} />}
      </SafeAreaView>
    </View>
  );
}

function ScreenTitleHeader({
  title,
  titleLeft,
  description,
  headerLeft,
  headerRight,
  titleClassName,
  fadeAnim,
  titleOpacity,
  titlePt,
  titlePb,
}: {
  title: string;
  titleLeft?: React.ReactNode;
  description?: string;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
  titleClassName: string;
  fadeAnim: Animated.Value;
  titleOpacity: Animated.AnimatedInterpolation<number>;
  titlePt: number;
  titlePb: number;
}) {
  return (
    <>
      {headerLeft && (
        <Animated.View
          style={{ opacity: fadeAnim, zIndex: 100, top: titlePt }}
          className="absolute left-5"
        >
          {headerLeft}
        </Animated.View>
      )}

      {headerRight && (
        <Animated.View
          style={{ opacity: fadeAnim, zIndex: 100, top: titlePt }}
          className="absolute right-5"
        >
          {headerRight}
        </Animated.View>
      )}

      <Animated.View className="absolute left-0 right-0 z-40" style={{ top: 0, opacity: titleOpacity }}>
        <View className="px-5 flex-row justify-between items-center" style={{ paddingTop: titlePt, paddingBottom: titlePb }}>
          <View className="flex-row items-center">
            {headerLeft && <View className="w-12" />}
            <View className="flex-row items-center" style={{ gap: 9 }}>
              {titleLeft}
              <View>
                <Text className={`text-[20px] font-bold text-foreground tracking-tight ${titleClassName}`.trim()}>{title}</Text>
                {description && <Text className="text-xs text-muted-foreground mt-0.5">{description}</Text>}
              </View>
            </View>
          </View>
          <View className="h-10 w-10" />
        </View>
      </Animated.View>
    </>
  );
}

function ScreenMainBody({
  scrollable,
  topInset,
  bottomInset,
  headerBaseHeight,
  stickyHeader,
  stickyHeaderHeight,
  withBottomNav,
  contentContainerStyle,
  scrollY,
  onScrollBeginDrag,
  onScrollEnd,
  refreshControl,
  children,
}: {
  scrollable: boolean;
  topInset: number;
  bottomInset: number;
  headerBaseHeight: number;
  stickyHeader?: React.ReactNode;
  stickyHeaderHeight: number;
  withBottomNav: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollY: Animated.Value;
  onScrollBeginDrag: () => void;
  onScrollEnd: () => void;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  children: React.ReactNode;
}) {
  const paddingBottom = withBottomNav ? 120 + bottomInset : 48 + bottomInset;
  const paddingTop = stickyHeader
    ? headerBaseHeight + stickyHeaderHeight - topInset
    : headerBaseHeight - topInset;

  return (
    <View style={{ flex: 1, marginTop: scrollable ? topInset : headerBaseHeight, overflow: 'hidden' }}>
      {scrollable ? (
        <Animated.ScrollView
          contentContainerStyle={[
            // Thanh tab cao thêm insets.bottom (CustomTabBar) nên nội dung cũng chừa thêm phần đó;
            // màn hình con (không có bottom nav) cũng chừa insets.bottom để không bị nút Home / thanh điều hướng đè
            { flexGrow: 1, paddingBottom },
            { paddingTop },
            contentContainerStyle,
          ]}
          showsVerticalScrollIndicator={false}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { y: scrollY } } }],
            { useNativeDriver: true }
          )}
          onScrollBeginDrag={onScrollBeginDrag}
          onScrollEndDrag={onScrollEnd}
          onMomentumScrollEnd={onScrollEnd}
          scrollEventThrottle={16}
          refreshControl={refreshControl}
        >
          {children}
        </Animated.ScrollView>
      ) : (
        <View style={[{ flex: 1, paddingBottom: withBottomNav ? 0 : bottomInset }, contentContainerStyle]}>
          {children}
        </View>
      )}
    </View>
  );
}

export function ScreenWrapper({
  title,
  titleLeft,
  description,
  children,
  stickyHeader,
  headerLeft,
  headerRight,
  contentContainerStyle,
  stickyHeaderHeight = 110,
  statusBarStyle = 'dark',
  backgroundComponent,
  refreshControl,
  titleClassName = '',
  className = '',
  withKeyboardHandling = false,
  withBottomNav = false,
  scrollable = true,
}: ScreenWrapperProps) {
  const [fadeAnim] = useState(() => new Animated.Value(1));
  const [scrollY] = useState(() => new Animated.Value(0));
  const insets = useSafeAreaInsets();

  // If no title provided (e.g. Auth, Simple Screen), render clean safe-area container
  if (!title) {
    return (
      <KeyboardContainer enabled={withKeyboardHandling}>
        <UntitledScreenContent
          className={className}
          statusBarStyle={statusBarStyle}
          backgroundComponent={backgroundComponent}
          withBottomNav={withBottomNav}
        >
          {children}
        </UntitledScreenContent>
      </KeyboardContainer>
    );
  }

  // Dynamic heights based on device safe area for Header Title screen
  const TITLE_PT = insets.top + 12;
  const TITLE_PB = 16;
  const HEADER_BASE_HEIGHT = TITLE_PT + 40 + TITLE_PB;
  const CLAMP_Y = Math.max(0, HEADER_BASE_HEIGHT - insets.top);

  const tabsTranslateY = scrollY.interpolate({
    inputRange: [0, CLAMP_Y],
    outputRange: [0, -CLAMP_Y],
    extrapolate: 'clamp',
  });

  const titleOpacity = scrollY.interpolate({
    inputRange: [0, CLAMP_Y * 0.8],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const handleScrollBeginDrag = () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true,
    }).start();
  };

  const handleScrollEnd = () => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  return (
    <KeyboardContainer enabled={withKeyboardHandling}>
      <View style={{ flex: 1, backgroundColor: THEME.colors.canvas }} className={className}>
        <StatusBar style={statusBarStyle} animated />
        <BackgroundLayer backgroundComponent={backgroundComponent} />

        <ScreenTitleHeader
          title={title}
          titleLeft={titleLeft}
          description={description}
          headerLeft={headerLeft}
          headerRight={headerRight}
          titleClassName={titleClassName}
          fadeAnim={fadeAnim}
          titleOpacity={titleOpacity}
          titlePt={TITLE_PT}
          titlePb={TITLE_PB}
        />

        {stickyHeader && (
          <Animated.View
            className="absolute left-0 right-0 z-50"
            style={{
              top: HEADER_BASE_HEIGHT,
              transform: [{ translateY: tabsTranslateY }],
            }}
          >
            <View className="pb-2">{stickyHeader}</View>
          </Animated.View>
        )}

        <ScreenMainBody
          scrollable={scrollable}
          topInset={insets.top}
          bottomInset={insets.bottom}
          headerBaseHeight={HEADER_BASE_HEIGHT}
          stickyHeader={stickyHeader}
          stickyHeaderHeight={stickyHeaderHeight}
          withBottomNav={withBottomNav}
          contentContainerStyle={contentContainerStyle}
          scrollY={scrollY}
          onScrollBeginDrag={handleScrollBeginDrag}
          onScrollEnd={handleScrollEnd}
          refreshControl={refreshControl}
        >
          {children}
        </ScreenMainBody>
      </View>
    </KeyboardContainer>
  );
}
